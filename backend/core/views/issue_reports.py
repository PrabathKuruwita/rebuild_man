"""Community issue reports: spam protection, photo handling and automatic clean-up."""
import hashlib
import hmac
import io
import logging
import sys
import threading
import time
import uuid

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.core.files.base import ContentFile
from django.db import connections
from django.db.models import Q
from django.utils import timezone

from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import SimpleRateThrottle

from ..limits import client_ip
from ..models import CommunityIssueReport, NeedItem, Notification, Section
from ..serializers import CommunityIssueReportSerializer

logger = logging.getLogger(__name__)
User = get_user_model()


def _hash_ip(ip_addr):
    secret = str(getattr(settings, 'SECRET_KEY', 'fallback'))
    return hmac.new(secret.encode('utf-8'), ip_addr.encode('utf-8'), hashlib.sha256).hexdigest()


def _generate_issue_challenge_token():
    """Generate a signed HMAC timestamp + nonce + lightweight math question for anti-bot protection."""
    import random
    ts = int(time.time())
    nonce = uuid.uuid4().hex[:12]
    a = random.randint(2, 9)
    b = random.randint(1, 9)
    expected_answer = str(a + b)
    payload = f"{ts}:{nonce}:{expected_answer}"
    secret = str(getattr(settings, 'SECRET_KEY', 'fallback')).encode('utf-8')
    sig = hmac.new(secret, payload.encode('utf-8'), hashlib.sha256).hexdigest()[:24]
    token = f"{ts}:{nonce}:{sig}"
    return {
        'challenge_token': token,
        'question': f"What is {a} + {b}?",
        'min_delay_seconds': 2,
    }


def _verify_issue_challenge_token(token, answer):
    """Verify signed HMAC token, enforce minimum human fill time (>=2s), expiry (<=30m), and prevent replay."""
    if not token or not answer:
        return False, "Please complete the quick human verification challenge."
    parts = str(token).split(':')
    if len(parts) != 3:
        return False, "Invalid security token. Please refresh the form and try again."
    ts_str, nonce, provided_sig = parts
    try:
        ts = int(ts_str)
    except ValueError:
        return False, "Invalid security token timestamp."

    now = int(time.time())
    elapsed = now - ts
    if elapsed < 2:
        return False, "Form submitted too quickly. Please wait a moment and try again."
    if elapsed > 1800:
        return False, "Verification token expired. Please reload the verification check."

    clean_answer = str(answer).strip()
    payload = f"{ts}:{nonce}:{clean_answer}"
    secret = str(getattr(settings, 'SECRET_KEY', 'fallback')).encode('utf-8')
    expected_sig = hmac.new(secret, payload.encode('utf-8'), hashlib.sha256).hexdigest()[:24]

    if not hmac.compare_digest(provided_sig, expected_sig):
        return False, "Incorrect verification answer. Please try again."

    # Prevent replay attacks using the same nonce twice
    replay_key = f"issue_challenge_used:{nonce}"
    if cache.get(replay_key):
        return False, "This verification token has already been used. Please refresh the check."
    cache.set(replay_key, True, timeout=1800)
    return True, None


def _compress_and_validate_issue_photo(uploaded_file):
    """
    Validate magic bytes via Pillow, strip EXIF metadata, resize to max 1280px,
    and compress to WebP/JPEG (~150-250KB) to prevent disk exhaustion attacks.
    """
    from PIL import Image, ImageOps

    max_raw_bytes = 5 * 1024 * 1024  # 5 MB raw upload ceiling
    if uploaded_file.size > max_raw_bytes:
        raise ValueError("Image exceeds 5 MB maximum upload limit. Please select a smaller photo.")

    try:
        uploaded_file.seek(0)
        img = Image.open(uploaded_file)
        img.verify()
        uploaded_file.seek(0)
        img = Image.open(uploaded_file)
        img = ImageOps.exif_transpose(img)
    except Exception:
        raise ValueError("Invalid or corrupted image file. Only JPG, PNG, or WebP photos are accepted.")

    if img.mode in ('RGBA', 'P', 'LA'):
        background = Image.new('RGB', img.size, (255, 255, 255))
        if img.mode == 'P':
            img = img.convert('RGBA')
        background.paste(img, mask=img.split()[-1] if img.mode in ('RGBA', 'LA') else None)
        img = background
    elif img.mode != 'RGB':
        img = img.convert('RGB')

    max_dim = 1280
    if img.width > max_dim or img.height > max_dim:
        img.thumbnail((max_dim, max_dim), Image.Resampling.LANCZOS)

    out_buf = io.BytesIO()
    try:
        img.save(out_buf, format='WEBP', quality=78, method=4)
        ext = 'webp'
    except Exception:
        out_buf = io.BytesIO()
        img.save(out_buf, format='JPEG', quality=78, optimize=True)
        ext = 'jpg'

    out_buf.seek(0)
    filename = f"{uuid.uuid4().hex}.{ext}"
    return ContentFile(out_buf.read(), name=filename)


def _lazy_purge_expired_issues_async():
    """Run opportunistic TTL cleanup at most once every 5 minutes without blocking requests."""
    if (
        getattr(settings, 'TESTING', False)
        or 'test' in sys.argv
        or 'sqlite3' in str(settings.DATABASES.get('default', {}).get('ENGINE', ''))
    ):
        # Avoid cross-thread DB connections/locks during tests and SQLite dev; run synchronously if due
        if cache.get('issue_reports_purge_lock'):
            return
        cache.set('issue_reports_purge_lock', True, timeout=300)
        try:
            purged = CommunityIssueReport.purge_expired()
            if purged:
                logger.info(f"[IssueReports TTL] Auto-purged {purged} expired issue report(s) and freed disk images.")
        except Exception as err:
            logger.warning(f"[IssueReports TTL] Purge failed: {err}")
        return

    if cache.get('issue_reports_purge_lock'):
        return
    cache.set('issue_reports_purge_lock', True, timeout=300)

    def _run():
        try:
            purged = CommunityIssueReport.purge_expired()
            if purged:
                logger.info(f"[IssueReports TTL] Auto-purged {purged} expired issue report(s) and freed disk images.")
        except Exception as err:
            logger.warning(f"[IssueReports TTL] Background purge failed: {err}")
        finally:
            # Close this background thread's Django DB connections so PostgreSQL sessions don't leak
            connections.close_all()

    threading.Thread(target=_run, daemon=True).start()


class IssueReportAnonBurstThrottle(SimpleRateThrottle):
    scope = 'issue_report_anon_burst'
    rate = '1/min'

    def get_cache_key(self, request, view):
        if request.method != 'POST':
            return None
        if request.user and request.user.is_authenticated:
            return None
        return f"throttle_issue_burst_{_hash_ip(client_ip(request))}"


class IssueReportAnonHourlyThrottle(SimpleRateThrottle):
    scope = 'issue_report_anon_hourly'
    rate = '5/hour'

    def get_cache_key(self, request, view):
        if request.method != 'POST':
            return None
        if request.user and request.user.is_authenticated:
            return None
        return f"throttle_issue_hour_{_hash_ip(client_ip(request))}"


class IssueReportAuthHourlyThrottle(SimpleRateThrottle):
    scope = 'issue_report_auth_hourly'
    rate = '12/hour'

    def get_cache_key(self, request, view):
        if request.method != 'POST':
            return None
        if not (request.user and request.user.is_authenticated):
            return None
        return f"throttle_issue_user_{request.user.id}"


class CommunityIssueReportViewSet(viewsets.ModelViewSet):
    queryset = CommunityIssueReport.objects.select_related(
        'organization', 'reported_by', 'reviewed_by', 'pledged_by', 'converted_need_item'
    ).all()
    serializer_class = CommunityIssueReportSerializer
    parser_classes = [MultiPartParser, FormParser, JSONParser]
    pagination_class = None
    # No PUT or PATCH: a report only changes through verify, resolve, reject and contribute
    http_method_names = ['get', 'post', 'delete', 'head', 'options']

    def get_permissions(self):
        if self.action in ['create', 'challenge']:
            return [AllowAny()]
        return [IsAuthenticated()]

    def get_throttles(self):
        if self.action == 'create':
            return [
                IssueReportAnonBurstThrottle(),
                IssueReportAnonHourlyThrottle(),
                IssueReportAuthHourlyThrottle(),
            ]
        return []

    def get_queryset(self):
        # Opportunistically purge expired RESOLVED / REJECTED reports in the background
        _lazy_purge_expired_issues_async()

        user = self.request.user
        base_qs = CommunityIssueReport.objects.select_related(
            'organization', 'reported_by', 'reviewed_by', 'pledged_by', 'converted_need_item'
        ).order_by('-created_at')

        if not user or not user.is_authenticated:
            return base_qs.none()

        role = getattr(user, 'role', None)

        # System Super Admin: sees ALL reports across ALL organizations
        if role == 'ADMIN':
            qs = base_qs
        # Organization Admin: sees ONLY reports targeting their own organization
        elif role == 'ORG_ADMIN':
            org = getattr(user, 'organization', None) or getattr(user, 'requested_organization', None)
            if not org:
                return base_qs.none()
            qs = base_qs.filter(organization=org)
        # Registered Donor: sees ALL verified/in-progress issues across orgs + ALL issues they personally reported
        else:
            scope = self.request.query_params.get('scope', 'all')
            if scope == 'mine':
                qs = base_qs.filter(reported_by=user)
            elif scope == 'verified':
                qs = base_qs.filter(status__in=['VERIFIED_OPEN', 'IN_PROGRESS'])
            else:
                qs = base_qs.filter(
                    Q(status__in=['VERIFIED_OPEN', 'IN_PROGRESS']) | Q(reported_by=user)
                )

        # Optional query filters
        status_param = self.request.query_params.get('status')
        if status_param and status_param != 'ALL':
            qs = qs.filter(status=status_param)

        org_param = self.request.query_params.get('organization')
        if org_param and org_param != 'ALL':
            qs = qs.filter(organization_id=org_param)

        category_param = self.request.query_params.get('category')
        if category_param and category_param != 'ALL':
            qs = qs.filter(category=category_param)

        search_param = self.request.query_params.get('search', '').strip()
        if search_param:
            matches = (
                Q(title__icontains=search_param)
                | Q(message__icontains=search_param)
                | Q(location_detail__icontains=search_param)
                | Q(organization__name__icontains=search_param)
                | Q(reference_code__icontains=search_param)
            )
            # Donors only see first names, so they cannot search by full name
            if role in ('ADMIN', 'ORG_ADMIN'):
                matches |= Q(reporter_name__icontains=search_param)
            qs = qs.filter(matches)

        return qs

    @action(detail=False, methods=['get'], url_path='challenge', permission_classes=[AllowAny])
    def challenge(self, request):
        """Return a signed HMAC challenge token + simple math question for guest anti-bot verification."""
        return Response(_generate_issue_challenge_token(), status=status.HTTP_200_OK)

    def create(self, request, *args, **kwargs):
        _lazy_purge_expired_issues_async()

        is_authenticated = bool(request.user and request.user.is_authenticated)
        reporter_ip = client_ip(request)
        ip_hash = _hash_ip(reporter_ip)

        # Layer 1: Honeypot trap (hidden field 'website_url' must be empty)
        honeypot = (request.data.get('website_url') or '').strip()
        if honeypot:
            logger.warning(f"[AntiBot] Honeypot triggered on issue report from ip_hash={ip_hash[:12]}")
            return Response(
                {'error': 'Invalid submission detected.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        # Layer 2: Anti-Bot challenge verification for unauthenticated guests
        if not is_authenticated:
            token = request.data.get('challenge_token', '')
            answer = request.data.get('challenge_answer', '')
            ok, err_msg = _verify_issue_challenge_token(token, answer)
            if not ok:
                return Response({'error': err_msg}, status=status.HTTP_400_BAD_REQUEST)

            # Layer 3: Quarantine flood cap per organization for anonymous traffic
            org_id = request.data.get('organization')
            if org_id:
                one_hour_ago = timezone.now() - timezone.timedelta(hours=1)
                recent_anon_pending = CommunityIssueReport.objects.filter(
                    organization_id=org_id,
                    reported_by__isnull=True,
                    status='PENDING_REVIEW',
                    created_at__gte=one_hour_ago,
                ).count()
                if recent_anon_pending >= 25:
                    return Response(
                        {'error': 'This organization currently has a high volume of unreviewed guest reports. Please try again shortly or sign in as a donor.'},
                        status=status.HTTP_429_TOO_MANY_REQUESTS
                    )

        # Build mutable payload
        data = request.data.copy()

        # Auto-fill reporter details if user is logged in (Donor / Org Admin / Admin)
        if is_authenticated:
            full_name = f"{request.user.first_name} {request.user.last_name}".strip() or request.user.username
            if not (data.get('reporter_name') or '').strip():
                data['reporter_name'] = full_name
            if not (data.get('reporter_email') or '').strip() and request.user.email:
                data['reporter_email'] = request.user.email
            if not (data.get('reporter_contact') or '').strip():
                data['reporter_contact'] = request.user.phone_number or request.user.email or ''

        # Validate & compress uploaded photo on server via Pillow
        uploaded_photo = request.FILES.get('photo')
        compressed_photo = None
        if uploaded_photo:
            try:
                compressed_photo = _compress_and_validate_issue_photo(uploaded_photo)
                data['photo'] = compressed_photo
            except ValueError as img_err:
                return Response({'error': str(img_err)}, status=status.HTTP_400_BAD_REQUEST)

        serializer = self.get_serializer(data=data, context={'request': request})
        serializer.is_valid(raise_exception=True)
        report = serializer.save(
            reported_by=request.user if is_authenticated else None,
            reporter_ip_hash=ip_hash,
            status='PENDING_REVIEW',
        )

        # Notify Organization Admins of the target organization & System Super Admins
        try:
            org = report.organization
            recipients = list(
                User.objects.filter(
                    Q(role='ADMIN', is_active=True)
                    | Q(role='ORG_ADMIN', is_active=True, organization=org)
                ).distinct()
            )
            reporter_label = (
                f"Verified Donor ({report.reporter_name})"
                if report.reported_by
                else f"Community Visitor ({report.reporter_name})"
            )
            notifications = [
                Notification(
                    recipient=u,
                    sender=request.user if is_authenticated else None,
                    notification_type='ISSUE_REPORTED',
                    title=f"New Issue Reported for {org.name}"[:150],
                    message=f"{reporter_label} reported '{report.title}' ({report.reference_code}). Please review and verify.",
                    action_url='/org-admin' if u.role == 'ORG_ADMIN' else '/admin',
                )
                for u in recipients
                if not is_authenticated or u.id != request.user.id
            ]
            if notifications:
                Notification.objects.bulk_create(notifications)
        except Exception as notif_err:
            logger.warning(f"[IssueReports] Failed creating notifications: {notif_err}")

        out = self.get_serializer(report, context={'request': request}).data
        return Response(out, status=status.HTTP_201_CREATED)

    def _can_manage_report(self, user, report):
        role = getattr(user, 'role', None)
        if role == 'ADMIN':
            return True
        if role == 'ORG_ADMIN':
            org = getattr(user, 'organization', None) or getattr(user, 'requested_organization', None)
            return bool(org and org.id == report.organization_id)
        return False

    @action(detail=True, methods=['post'], url_path='verify')
    def verify(self, request, pk=None):
        """Approve a PENDING_REVIEW report -> VERIFIED_OPEN so Registered Donors can see & contribute."""
        report = self.get_object()
        if not self._can_manage_report(request.user, report):
            return Response({'error': 'You do not have permission to verify this report.'}, status=status.HTTP_403_FORBIDDEN)

        report.status = 'VERIFIED_OPEN'
        report.reviewed_by = request.user
        report.reviewed_at = timezone.now()
        report.review_notes = request.data.get('review_notes', report.review_notes)
        report.expires_at = None
        report.save()

        # Notify reporting donor if submitted by a registered user
        if report.reported_by and report.reported_by_id != request.user.id:
            try:
                Notification.objects.create(
                    recipient=report.reported_by,
                    sender=request.user,
                    notification_type='ISSUE_VERIFIED',
                    title=f"Issue Verified: {report.title}"[:150],
                    message=f"{report.organization.name} verified your issue report ({report.reference_code}) and opened it for donor support!",
                    action_url='/',
                )
            except Exception:
                logger.exception("Could not create the verified notification for issue %s", report.pk)

        return Response(self.get_serializer(report, context={'request': request}).data, status=status.HTTP_200_OK)

    @action(detail=True, methods=['post'], url_path='resolve')
    def resolve(self, request, pk=None):
        """Mark an issue as RESOLVED (starts 7-day automatic DB & image cleanup countdown, or custom days)."""
        report = self.get_object()
        if not self._can_manage_report(request.user, report):
            return Response({'error': 'You do not have permission to resolve this report.'}, status=status.HTTP_403_FORBIDDEN)

        retention_days = request.data.get('retention_days', 7)
        try:
            retention_days = max(0, min(30, int(retention_days)))
        except (TypeError, ValueError):
            retention_days = 7

        now = timezone.now()
        report.status = 'RESOLVED'
        report.resolved_at = now
        report.reviewed_by = request.user
        report.reviewed_at = now
        if 'review_notes' in request.data:
            report.review_notes = request.data.get('review_notes', '')

        if retention_days == 0:
            # Immediate cleanup requested
            ref = report.reference_code
            title = report.title
            reporter = report.reported_by
            org_name = report.organization.name
            report.delete()
            if reporter and reporter.id != request.user.id:
                try:
                    Notification.objects.create(
                        recipient=reporter,
                        sender=request.user,
                        notification_type='ISSUE_RESOLVED',
                        title=f"Issue Solved: {title}"[:150],
                        message=f"Great news! {org_name} has resolved issue {ref}.",
                        action_url='/',
                    )
                except Exception:
                    logger.exception("Could not create the solved notification for issue %s", ref)
            return Response({'status': 'resolved_and_deleted', 'reference_code': ref}, status=status.HTTP_200_OK)

        report.expires_at = now + timezone.timedelta(days=retention_days)
        report.save()

        # Notify reporting user and pledged donor
        notify_users = set()
        if report.reported_by and report.reported_by_id != request.user.id:
            notify_users.add(report.reported_by)
        if report.pledged_by and report.pledged_by_id != request.user.id:
            notify_users.add(report.pledged_by)
        for u in notify_users:
            try:
                Notification.objects.create(
                    recipient=u,
                    sender=request.user,
                    notification_type='ISSUE_RESOLVED',
                    title=f"Issue Solved: {report.title}"[:150],
                    message=f"{report.organization.name} marked '{report.title}' ({report.reference_code}) as resolved. Record will auto-clean in {retention_days} days.",
                    action_url='/',
                )
            except Exception:
                logger.exception("Could not create the solved notification for issue %s", report.pk)

        return Response(self.get_serializer(report, context={'request': request}).data, status=status.HTTP_200_OK)

    @action(detail=True, methods=['post'], url_path='reject')
    def reject(self, request, pk=None):
        """Reject spam/invalid report -> schedules 24-hour auto-deletion of DB row & disk photo."""
        report = self.get_object()
        if not self._can_manage_report(request.user, report):
            return Response({'error': 'You do not have permission to reject this report.'}, status=status.HTTP_403_FORBIDDEN)

        now = timezone.now()
        report.status = 'REJECTED'
        report.resolved_at = now
        report.expires_at = now + timezone.timedelta(hours=24)
        report.reviewed_by = request.user
        report.reviewed_at = now
        report.review_notes = request.data.get('review_notes', 'Marked as invalid or spam.')
        report.save()

        return Response(self.get_serializer(report, context={'request': request}).data, status=status.HTTP_200_OK)

    @action(detail=True, methods=['post'], url_path='contribute')
    def contribute(self, request, pk=None):
        """Allow a registered Donor to offer support / pledge to fix a VERIFIED_OPEN community issue."""
        report = self.get_object()
        if report.status not in ('VERIFIED_OPEN', 'IN_PROGRESS'):
            return Response(
                {'error': 'This issue must be verified by the organization before donors can contribute.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        if report.pledged_by_id and report.pledged_by_id != request.user.id:
            return Response(
                {'error': 'Another donor has already offered to help with this issue.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        pledge_note = (request.data.get('pledge_note') or '').strip()
        if not pledge_note:
            return Response(
                {'error': 'Please describe how you would like to contribute or help fix this issue.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        report.status = 'IN_PROGRESS'
        report.pledged_by = request.user
        report.pledge_note = pledge_note
        report.pledged_at = timezone.now()
        report.save()

        # Notify Organization Admins & Super Admins about donor contribution
        try:
            org = report.organization
            recipients = list(
                User.objects.filter(
                    Q(role='ADMIN', is_active=True)
                    | Q(role='ORG_ADMIN', is_active=True, organization=org)
                ).distinct()
            )
            donor_name = f"{request.user.first_name} {request.user.last_name}".strip() or request.user.username
            notifications = [
                Notification(
                    recipient=u,
                    sender=request.user,
                    notification_type='ISSUE_CONTRIBUTION',
                    title=f"Donor Support Offered: {report.title}"[:150],
                    message=f"{donor_name} offered to help with '{report.title}' ({report.reference_code}): {pledge_note[:160]}",
                    action_url='/org-admin' if u.role == 'ORG_ADMIN' else '/admin',
                )
                for u in recipients
                if u.id != request.user.id
            ]
            if notifications:
                Notification.objects.bulk_create(notifications)
        except Exception as err:
            logger.warning(f"[IssueReports] Failed creating contribution notification: {err}")

        return Response(self.get_serializer(report, context={'request': request}).data, status=status.HTTP_200_OK)

    @action(detail=True, methods=['post'], url_path='convert-to-need')
    def convert_to_need(self, request, pk=None):
        """1-Click conversion of a verified community issue into an official NeedItem for full quantity tracking."""
        report = self.get_object()
        if not self._can_manage_report(request.user, report):
            return Response({'error': 'You do not have permission to convert this report.'}, status=status.HTTP_403_FORBIDDEN)

        if report.converted_need_item:
            return Response(
                {'error': 'This issue has already been converted into an official need item.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        section_id = request.data.get('section_id')
        section = None
        if section_id:
            section = Section.objects.filter(id=section_id, organization=report.organization).first()
        if not section:
            section = Section.objects.filter(organization=report.organization).first()
        if not section:
            section = Section.objects.create(
                organization=report.organization,
                name='General Maintenance & Community Needs',
                head_of_section='Organization Admin',
                created_by=request.user,
            )

        priority = request.data.get('priority', 'CRITICAL' if report.category in ('BROKEN_EQUIPMENT', 'SUPPLY_SHORTAGE', 'SANITATION_SAFETY') else 'ESSENTIAL')
        if priority not in ('CRITICAL', 'ESSENTIAL', 'NICE'):
            priority = 'ESSENTIAL'

        try:
            qty = max(1, int(request.data.get('quantity_required', 1)))
        except (TypeError, ValueError):
            qty = 1

        unit = request.data.get('unit', 'UNIT')
        if unit not in ('UNIT', 'BOX', 'KG', 'LITER'):
            unit = 'UNIT'

        need = NeedItem.objects.create(
            section=section,
            name=report.title[:200],
            priority=priority,
            quantity_required=qty,
            unit=unit,
            description=f"[From Community Issue {report.reference_code}] {report.location_detail + ' - ' if report.location_detail else ''}{report.message}",
        )

        report.converted_need_item = need
        if report.status == 'PENDING_REVIEW':
            report.status = 'VERIFIED_OPEN'
            report.reviewed_by = request.user
            report.reviewed_at = timezone.now()
            report.expires_at = None
        report.save()

        return Response(self.get_serializer(report, context={'request': request}).data, status=status.HTTP_200_OK)

    @action(detail=False, methods=['post'], url_path='purge-expired')
    def purge_expired(self, request):
        """Admin-only manual trigger to purge all expired reports immediately."""
        if getattr(request.user, 'role', None) != 'ADMIN':
            return Response({'error': 'Only System Admins can trigger manual purges.'}, status=status.HTTP_403_FORBIDDEN)
        deleted_count = CommunityIssueReport.purge_expired()
        return Response({'purged_count': deleted_count}, status=status.HTTP_200_OK)

    def destroy(self, request, *args, **kwargs):
        report = self.get_object()
        if not self._can_manage_report(request.user, report):
            # Allow the original donor to delete their own still-pending report
            if not (report.reported_by_id == request.user.id and report.status == 'PENDING_REVIEW'):
                return Response({'error': 'You do not have permission to delete this report.'}, status=status.HTTP_403_FORBIDDEN)
        return super().destroy(request, *args, **kwargs)
