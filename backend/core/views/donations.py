"""Donation pledges: create, confirm, receive and cancel."""
import logging
import uuid

from django.db import IntegrityError, transaction
from django.utils import timezone
from django.utils.html import escape

from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response

from ..email_service import send_email_later
from ..files import private_file_response
from ..models import Donation, Notification
from ..permissions import IsAdminUser
from ..serializers import DonationSerializer

logger = logging.getLogger(__name__)


class DonationViewSet(viewsets.ModelViewSet):
    queryset = Donation.objects.select_related('donor', 'need_item').all().order_by('-created_at')
    serializer_class = DonationSerializer
    pagination_class = None

    @action(detail=False, methods=['get'], permission_classes=[AllowAny])
    def public_recent(self, request):
        """Get the latest confirmed or fulfilled donations across diverse organizations for the landing page ticker"""
        all_donations = Donation.objects.filter(
            status__in=['CONFIRMED', 'FULFILLED']
        ).select_related('need_item__section__organization').order_by('-created_at')

        # Group donations by organization to ensure fair representation across different organizations
        org_donations = {}
        for donation in all_donations:
            if not donation.need_item or not donation.need_item.section or not donation.need_item.section.organization:
                continue
            org_id = donation.need_item.section.organization_id
            if org_id not in org_donations:
                org_donations[org_id] = []
            if len(org_donations[org_id]) < 8:
                org_donations[org_id].append(donation)

        # Interleave donations across organizations round-robin so the ticker showcases diverse organizations
        interleaved_donations = []
        max_len = max((len(lst) for lst in org_donations.values()), default=0)
        for i in range(max_len):
            for org_id, d_list in org_donations.items():
                if i < len(d_list):
                    interleaved_donations.append(d_list[i])
                    if len(interleaved_donations) >= 20:
                        break
            if len(interleaved_donations) >= 20:
                break

        # Fallback if no organization-linked donations found
        if not interleaved_donations:
            interleaved_donations = list(all_donations[:10])

        data = []
        for donation in interleaved_donations:
            donor_display = "Anonymous Donor"
            is_org_donor = donation.donor_type in ('organization', 'government') or bool(donation.donor_organization)
            if donation.donor_type in ('organization', 'government') and donation.organization_name:
                donor_display = donation.organization_name
            elif donation.donor_organization:
                donor_display = donation.donor_organization
            elif donation.donor_name:
                # Keep only first name for public privacy
                parts = donation.donor_name.split()
                donor_display = parts[0] if parts else "Private Donor"

            normalized_donor_type = 'organization' if is_org_donor else 'private'

            org_name = (
                donation.need_item.section.organization.name
                if donation.need_item and donation.need_item.section and donation.need_item.section.organization
                else "Verified Organization"
            )
            item_name = donation.need_item.name if donation.need_item else "Essential Supplies"
            item_unit = donation.need_item.unit if donation.need_item else "units"

            data.append({
                'id': donation.id,
                'donor_name': donor_display,
                'donor_type': normalized_donor_type,
                'need_item_name': item_name,
                'quantity': donation.quantity,
                'unit': item_unit,
                'organization_name': org_name,
                'created_at': donation.created_at.strftime('%Y-%m-%d %H:%M:%S') if donation.created_at else "",
                'status': donation.status
            })
        return Response(data)

    @action(detail=False, methods=['get'], permission_classes=[AllowAny])
    def public_impact(self, request):
        """Get sanitized donation data for the public impact page"""
        donations = Donation.objects.filter(status__in=['CONFIRMED', 'FULFILLED']).order_by('-created_at')
        data = []
        for donation in donations:
            data.append({
                'id': donation.id,
                'status': donation.status,
                'donor_type': donation.donor_type,
                # First name only, for public privacy
                'donor_name': (donation.donor_name.split() or [''])[0],
                'donor_organization': donation.donor_organization,
                'organization_name': donation.organization_name,
                'government_department': donation.organization_name,
                'need_item': donation.need_item_id,
                'quantity': donation.quantity,
                'created_at': donation.created_at.isoformat()
            })
        return Response(data)

    def get_queryset(self):
        """Filter donations based on user role and organization ownership"""
        queryset = Donation.objects.select_related('donor', 'need_item').all()
        user = self.request.user

        if not user.is_authenticated:
            return Donation.objects.none()

        if hasattr(user, 'role') and user.role == 'ADMIN':
            return queryset

        if hasattr(user, 'role') and user.role == 'ORG_ADMIN':
            return queryset.filter(need_item__section__organization__admins=user)

        if hasattr(user, 'role') and user.role == 'DONOR':
            return queryset.filter(donor=user)

        return Donation.objects.none()

    def get_permissions(self):
        """Allow authenticated users to create donations and view their own, admins can manage all"""
        if self.action in ['public_recent', 'public_impact']:
            return [AllowAny()]
        if self.action in ['create', 'list', 'retrieve', 'letter', 'cancel', 'update', 'partial_update']:
            return [IsAuthenticated()]
        return [IsAdminUser()]

    @action(detail=True, methods=['get'])
    def letter(self, request, pk=None):
        """Download the donation letter. get_object() only finds donations this user may see."""
        return private_file_response(self.get_object().donation_letter_file)

    def create(self, request, *args, **kwargs):
        """Save a pledge once, even when the browser sends it again after a timeout"""
        key = request.data.get('submission_key') or None
        if key is not None:
            try:
                key = uuid.UUID(key)
            except (ValueError, TypeError, AttributeError):
                return Response({'submission_key': ['Invalid submission key.']}, status=status.HTTP_400_BAD_REQUEST)

        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        earlier = self._earlier_pledge(key)
        if earlier is None:
            try:
                with transaction.atomic():
                    donation = serializer.save(donor=request.user, submission_key=key)
            except IntegrityError:
                # The first request was still being saved
                earlier = self._earlier_pledge(key)
                if earlier is None:
                    raise
            else:
                self._notify_new_pledge(donation)
                return Response(serializer.data, status=status.HTTP_201_CREATED)

        changed = any(
            getattr(earlier, field) != value
            for field, value in serializer.validated_data.items() if field != 'donation_letter_file'
        )
        if changed:
            return Response(
                {'detail': f'Your earlier pledge of {earlier.quantity} {earlier.need_item.get_unit_display()} '
                           'was already received. To change it, open My Pledges.'},
                status=status.HTTP_409_CONFLICT
            )
        return Response(self.get_serializer(earlier).data, status=status.HTTP_200_OK)

    def _earlier_pledge(self, key):
        if key is None:
            return None
        return Donation.objects.filter(donor=self.request.user, submission_key=key).first()

    def _notify_new_pledge(self, donation):
        # Notify organization admins of the new pledge
        try:
            org = donation.need_item.section.organization
            for admin in org.admins.all():
                Notification.objects.create(
                    recipient=admin,
                    sender=donation.donor if donation.donor else None,
                    notification_type='PLEDGE_CREATED',
                    title='New Donation Pledge Received',
                    message=f"A new pledge of {donation.need_item.amount(donation.quantity)} of '{donation.need_item.name}' has been registered for your organization.",
                    action_url=f"/admin/donations?donation={donation.id}"
                )
        except Exception:
            logger.exception("Could not create the new-pledge notification for donation %s", donation.pk)

    def update(self, request, *args, **kwargs):
        donation = self.get_object()
        user = request.user

        # If user is a DONOR, enforce rules
        if hasattr(user, 'role') and user.role == 'DONOR':
            if donation.donor != user:
                return Response({'status': 'You can only edit your own donations'}, status=status.HTTP_403_FORBIDDEN)
            if donation.status != 'PENDING':
                return Response({'status': 'You can only edit donations that are still pending verification'}, status=status.HTTP_400_BAD_REQUEST)

        return super().update(request, *args, **kwargs)

    def _send_donation_email(self, donation, action):
        from django.conf import settings

        # Get donor email and name
        if donation.donor:
            donor_email = donation.donor.email
            donor_name = donation.donor.first_name or donation.donor.username
        elif donation.donor_type == 'private':
            donor_email = donation.donor_email
            donor_name = donation.donor_name
        elif donation.donor_type in ('organization', 'government'):
            donor_email = donation.organization_email or donation.government_email
            donor_name = donation.organization_officer_name or donation.organization_name
        else:
            return

        if not donor_email:
            return

        need_name = donation.need_item.name
        section_name = donation.need_item.section.name
        org_name = donation.need_item.section.organization.name
        amount = donation.need_item.amount(donation.quantity)

        frontend_url = getattr(settings, 'FRONTEND_URL', 'http://localhost:3000')
        login_url = f"{frontend_url}/login"

        # Default fallback values for HTML layout
        theme_color = "#3b82f6"
        box_bg = "#eff6ff"
        box_text_color = "#1e3a8a"
        headline_text = ""
        extra_sections = ""
        important_needs_str = ""

        if action == 'confirm':
            subject = "Donation Confirmed: {} – NeedMap".format(org_name)
            message = (
                "Dear {donor_name},\n\n"
                "Great news! Your donation pledge of {amount} of '{need_name}' for {section_name} "
                "has been confirmed by the administrators at {org_name}.\n\n"
                "They are now expecting your contribution. Please arrange the delivery "
                "as per the guidelines provided by the organization.\n\n"
                "Thank you for your generous support. Your contribution makes a real difference!\n\n"
                "— The NeedMap Team"
            ).format(
                donor_name=donor_name,
                amount=amount,
                need_name=need_name,
                section_name=section_name,
                org_name=org_name
            )

            theme_color = "#10b981"
            box_bg = "#ecfdf5"
            box_text_color = "#065f46"
            headline_text = f"Great news! Your donation pledge of <strong>{amount}</strong> of <strong>'{escape(need_name)}'</strong> for <strong>{escape(section_name)}</strong> has been confirmed by the administrators at <strong>{escape(org_name)}</strong>."
            extra_sections = (
                f"<p style='margin: 0 0 20px 0; font-size: 14px; color: #475569;'>"
                f"They are now expecting your contribution. Please arrange the delivery as per the guidelines provided by the organization."
                f"</p>"
                f"<p style='margin: 0 0 25px 0; font-size: 14px; color: #475569;'>"
                f"Your contribution makes a real difference!"
                f"</p>"
                f"<div style='text-align: center; margin: 25px 0 10px 0;'>"
                f"  <a href='{login_url}' style='background-color: #10b981; color: #ffffff; padding: 12px 30px; border-radius: 8px; font-size: 14px; font-weight: bold; text-decoration: none; display: inline-block;'>View Pledge on Dashboard</a>"
                f"</div>"
            )

        elif action == 'cancel':
            subject = "Donation Cancelled: {} – NeedMap".format(org_name)

            # Fetch up to 3 most important unfulfilled needs for this organization
            from django.db.models import F, Q, Sum, Case, When, Value, IntegerField
            from django.db.models.functions import Coalesce
            from ..models import NeedItem

            org = donation.need_item.section.organization
            needs_qs = NeedItem.objects.filter(
                section__organization=org
            ).annotate(
                confirmed_qty=Coalesce(
                    Sum('donations__quantity', filter=Q(donations__status__in=['CONFIRMED', 'FULFILLED'])),
                    0
                )
            ).filter(
                confirmed_qty__lt=F('quantity_required')
            )

            # Sort by priority: CRITICAL -> ESSENTIAL -> NICE
            needs_qs = needs_qs.annotate(
                priority_order=Case(
                    When(priority='CRITICAL', then=Value(1)),
                    When(priority='ESSENTIAL', then=Value(2)),
                    When(priority='NICE', then=Value(3)),
                    default=Value(4),
                    output_field=IntegerField(),
                )
            ).order_by('priority_order', 'created_at')[:3]

            needs_list = []
            for n in needs_qs:
                needs_list.append(f"- {n.name} ({n.get_priority_display()}) for {n.section.name}")

            important_needs_str = ""
            important_needs_html = ""
            if needs_list:
                needs_bullet_points = "\n".join(needs_list)
                important_needs_str = (
                    "\n\nHere are some of the most important needs at {org_name} that still require support:\n"
                    "{needs_bullet_points}\n\n"
                    "If you are able to help with any of the above, please visit the NeedMap platform to make a new pledge."
                ).format(org_name=org.name, needs_bullet_points=needs_bullet_points)

                # HTML needs rendering
                needs_rows_list = []
                for n in needs_qs:
                    priority_color = "#ef4444" if n.priority == "CRITICAL" else ("#f59e0b" if n.priority == "ESSENTIAL" else "#3b82f6")
                    needs_rows_list.append(
                        f"<tr>"
                        f"  <td style='padding: 10px 0; border-bottom: 1px solid #f1f5f9; font-weight: 600; color: #1e293b;'>{escape(n.name)}</td>"
                        f"  <td style='padding: 10px 0; border-bottom: 1px solid #f1f5f9; text-align: right;'>"
                        f"    <span style='background-color: {priority_color}10; color: {priority_color}; font-size: 10px; font-weight: bold; padding: 3px 8px; border-radius: 4px; text-transform: uppercase; letter-spacing: 0.5px;'>{n.get_priority_display()}</span>"
                        f"    <span style='font-size: 12px; color: #64748b; margin-left: 8px;'>for {escape(n.section.name)}</span>"
                        f"  </td>"
                        f"</tr>"
                    )
                needs_table_rows = "".join(needs_rows_list)

                important_needs_html = (
                    f"<div style='margin-top: 30px; border-top: 1px dashed #e2e8f0; padding-top: 25px;'>"
                    f"  <h4 style='margin: 0 0 15px 0; font-size: 13px; font-weight: 700; color: #0f172a; text-transform: uppercase; letter-spacing: 0.05em;'>Most Urgent Needs at {escape(org_name)}</h4>"
                    f"  <table border='0' cellpadding='0' cellspacing='0' width='100%' style='font-size: 14px; color: #475569; border-collapse: collapse;'>"
                    f"    {needs_table_rows}"
                    f"  </table>"
                    f"  <div style='text-align: center; margin-top: 25px; margin-bottom: 10px;'>"
                    f"    <a href='{frontend_url}/needs' style='background-color: #3b82f6; color: #ffffff; padding: 12px 30px; border-radius: 8px; font-size: 14px; font-weight: bold; text-decoration: none; display: inline-block;'>Make a New Pledge</a>"
                    f"  </div>"
                    f"</div>"
                )

            cancellation_reason_text = donation.cancellation_reason or "No specific reason was provided."
            is_donor_cancelled = False
            if donation.cancelled_by and donation.donor and donation.cancelled_by == donation.donor:
                is_donor_cancelled = True

            if is_donor_cancelled:
                message = (
                    "Dear {donor_name},\n\n"
                    "We wanted to inform you that your donation pledge of {amount} of '{need_name}' for {section_name} "
                    "of {org_name} has been cancelled by you.\n\n"
                    "Reason for cancellation: {cancellation_reason}\n\n"
                    "We truly appreciate your willingness to help. Please check the NeedMap platform "
                    "for other most important needs that you can support.{important_needs_str}\n\n"
                    "— The NeedMap Team"
                ).format(
                    donor_name=donor_name,
                    amount=amount,
                    need_name=need_name,
                    section_name=section_name,
                    org_name=org_name,
                    cancellation_reason=cancellation_reason_text,
                    important_needs_str=important_needs_str
                )
                headline_text = f"We wanted to inform you that your donation pledge of <strong>{amount}</strong> of <strong>'{escape(need_name)}'</strong> for <strong>{escape(section_name)}</strong> of <strong>{escape(org_name)}</strong> has been cancelled by you."
            else:
                message = (
                    "Dear {donor_name},\n\n"
                    "We wanted to inform you that your donation pledge of {amount} of '{need_name}' for {section_name} "
                    "has been cancelled by the administrators at {org_name}.\n\n"
                    "Reason for cancellation: {cancellation_reason}\n\n"
                    "We truly appreciate your willingness to help. Please check the NeedMap platform "
                    "for other most important needs that you can support.{important_needs_str}\n\n"
                    "— The NeedMap Team"
                ).format(
                    donor_name=donor_name,
                    amount=amount,
                    need_name=need_name,
                    section_name=section_name,
                    org_name=org_name,
                    cancellation_reason=cancellation_reason_text,
                    important_needs_str=important_needs_str
                )
                headline_text = f"We wanted to inform you that your donation pledge of <strong>{amount}</strong> of <strong>'{escape(need_name)}'</strong> for <strong>{escape(section_name)}</strong> has been cancelled by the administrators at <strong>{escape(org_name)}</strong>."

            theme_color = "#ef4444"
            box_bg = "#fef2f2"
            box_text_color = "#991b1b"
            extra_sections = (
                f"<div style='margin-bottom: 25px;'>"
                f"  <span style='font-size: 11px; font-weight: bold; color: #ef4444; letter-spacing: 0.05em; text-transform: uppercase; display: block; margin-bottom: 8px;'>Reason for Cancellation</span>"
                f"  <div style='background-color: #f8fafc; border: 1px solid #e2e8f0; padding: 15px; border-radius: 8px; font-style: italic; color: #475569; font-size: 14px;'>"
                f"    \"{escape(cancellation_reason_text)}\""
                f"  </div>"
                f"</div>"
                f"<p style='margin: 0 0 20px 0; font-size: 14px; color: #475569;'>"
                f"  We truly appreciate your willingness to help. Please check the NeedMap platform for other most important needs that you can support."
                f"</p>"
                f"{important_needs_html}"
            )

        elif action == 'receive':
            subject = "Donation Received: Thank You! – NeedMap"
            message = (
                "Dear {donor_name},\n\n"
                "We are pleased to inform you that your donation of {amount} of '{need_name}' "
                "has been safely received by the team at {org_name}.\n\n"
                "Your generous support helps us continue our services and fulfill critical needs. We truly "
                "appreciate your contribution!\n\n"
                "A receipt and confirmation of delivery has been logged in the NeedMap platform.\n\n"
                "— The NeedMap Team"
            ).format(
                donor_name=donor_name,
                amount=amount,
                need_name=need_name,
                section_name=section_name,
                org_name=org_name
            )

            theme_color = "#8b5cf6"
            box_bg = "#f5f3ff"
            box_text_color = "#5b21b6"
            headline_text = f"We are pleased to inform you that your donation of <strong>{amount}</strong> of <strong>'{escape(need_name)}'</strong> has been safely received by the team at <strong>{escape(org_name)}</strong>."
            extra_sections = (
                f"<p style='margin: 0 0 20px 0; font-size: 14px; color: #475569;'>"
                f"Your generous support helps us continue our services and fulfill critical needs. We truly appreciate your contribution!"
                f"</p>"
                f"<p style='margin: 0 0 25px 0; font-size: 14px; color: #475569;'>"
                f"A receipt and confirmation of delivery has been logged in the NeedMap platform."
                f"</p>"
                f"<div style='text-align: center; margin: 25px 0 10px 0;'>"
                f"  <a href='{login_url}' style='background-color: #8b5cf6; color: #ffffff; padding: 12px 30px; border-radius: 8px; font-size: 14px; font-weight: bold; text-decoration: none; display: inline-block;'>View Donation History</a>"
                f"</div>"
            )

        else:
            return

        html_message = """
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>{subject}</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f1f5f9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; color: #334155; line-height: 1.6;">
  <table border="0" cellpadding="0" cellspacing="0" width="100%" style="table-layout: fixed; background-color: #f1f5f9; padding: 40px 10px;">
    <tr>
      <td align="center">
        <table border="0" cellpadding="0" cellspacing="0" width="100%" style="max-width: 600px; background-color: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 10px 15px -3px rgba(0,0,0,0.05), 0 4px 6px -4px rgba(0,0,0,0.05); border: 1px solid #e2e8f0;">

          <!-- Header Banner -->
          <tr>
            <td align="center" style="background-color: {theme_color}; padding: 30px 20px; color: #ffffff;">
              <h1 style="margin: 0; font-size: 24px; font-weight: 800; tracking: -0.025em; letter-spacing: 0.5px;">NeedMap</h1>
              <p style="margin: 5px 0 0 0; font-size: 11px; font-weight: 700; tracking: 0.1em; text-transform: uppercase; opacity: 0.85;">Donation Management Platform</p>
            </td>
          </tr>

          <!-- Body Content -->
          <tr>
            <td style="padding: 40px 30px;">
              <p style="margin: 0 0 20px 0; font-size: 16px; font-weight: 700; color: #0f172a;">Dear {donor_name},</p>

              <!-- Highlight Box -->
              <div style="background-color: {box_bg}; border-left: 4px solid {theme_color}; padding: 20px; border-radius: 8px; margin-bottom: 25px;">
                <p style="margin: 0; font-size: 15px; color: {box_text_color}; font-weight: 500; line-height: 1.5;">
                  {headline_text}
                </p>
              </div>

              {extra_sections}

              <p style="margin: 25px 0 0 0; font-size: 14px; color: #64748b;">
                Thank you for your kindness and support.<br>
                <strong>The NeedMap Team</strong>
              </p>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td align="center" style="background-color: #f8fafc; padding: 25px; border-top: 1px solid #f1f5f9; color: #94a3b8; font-size: 11px;">
              <p style="margin: 0 0 5px 0;">This is an automatically generated email from NeedMap.</p>
              <p style="margin: 0;">&copy; 2026 NeedMap. All rights reserved.</p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>
""".format(
            subject=escape(subject),
            theme_color=theme_color,
            donor_name=escape(donor_name),
            box_bg=box_bg,
            box_text_color=box_text_color,
            headline_text=headline_text,
            extra_sections=extra_sections
        )

        send_email_later(subject, message, donor_email, html_message)

    @action(detail=True, methods=['post'])
    def confirm(self, request, pk=None):
        """Confirm a donation and update the NeedItem's quantity_received. 
        When need reaches 100% fulfillment, automatically mark all confirmed donations as FULFILLED"""
        donation = self.get_object()
        if donation.status == 'PENDING':
            need_item = donation.need_item

            # Read confirmed quantity (defaults to full amount)
            try:
                confirmed_quantity = int(request.data.get('confirmed_quantity', donation.quantity))
            except (TypeError, ValueError):
                return Response(
                    {'error': 'confirmed_quantity must be a whole number.'},
                    status=status.HTTP_400_BAD_REQUEST
                )

            # Ensure we don't confirm more than the requested amount or less than 1
            confirmed_quantity = max(1, min(confirmed_quantity, donation.quantity))

            if confirmed_quantity < donation.quantity:
                # Create surplus record
                surplus = donation.quantity - confirmed_quantity
                Donation.objects.create(
                    donor=donation.donor,
                    need_item=donation.need_item,
                    quantity=surplus,
                    status='CANCELLED',
                    message=donation.message,
                    estimated_delivery_date=donation.estimated_delivery_date,
                    donor_type=donation.donor_type,
                    donor_name=donation.donor_name,
                    donor_contact=donation.donor_contact,
                    donor_organization=donation.donor_organization,
                    donor_address=donation.donor_address,
                    donor_email=donation.donor_email,
                    donor_phone=donation.donor_phone,
                    organization_name=donation.organization_name,
                    organization_program=donation.organization_program,
                    organization_officer_name=donation.organization_officer_name,
                    organization_officer_designation=donation.organization_officer_designation,
                    organization_officer_contact=donation.organization_officer_contact,
                    organization_email=donation.organization_email,
                    cancelled_by=request.user,
                    cancellation_reason='Surplus quantity exceeding the required need.',
                    cancelled_at=timezone.now()
                )

                # Adjust original donation
                donation.quantity = confirmed_quantity

            # Set this donation to CONFIRMED
            donation.status = 'CONFIRMED'
            donation.confirmed_by = request.user
            donation.save()

            # Notify the donor that the pledge was confirmed
            if donation.donor:
                try:
                    Notification.objects.create(
                        recipient=donation.donor,
                        sender=request.user,
                        notification_type='PLEDGE_CONFIRMED',
                        title='Donation Pledge Confirmed',
                        message=f"Your pledge of {donation.need_item.amount(donation.quantity)} of '{donation.need_item.name}' has been verified and confirmed by {donation.need_item.section.organization.name}.",
                        action_url=f"/?donation={donation.id}"
                    )
                except Exception:
                    logger.exception("Could not create the confirmation notification for donation %s", donation.pk)

            # Send confirmation email to donor
            self._send_donation_email(donation, 'confirm')

            return Response({
                'status': 'Donation confirmed', 
                'donation_status': donation.status,
                'need_item': need_item.quantity_received,
                'need_fulfilled': need_item.quantity_received >= need_item.quantity_required
            }, status=status.HTTP_200_OK)
        return Response({'status': 'Donation not in pending state'}, status=status.HTTP_400_BAD_REQUEST)

    @action(detail=True, methods=['post'])
    def cancel(self, request, pk=None):
        """Cancel a pending or confirmed donation"""
        donation = self.get_object()

        # Security check: If request user is a DONOR, they can only cancel their own donation
        if hasattr(request.user, 'role') and request.user.role == 'DONOR' and donation.donor != request.user:
            return Response({'status': 'You do not have permission to cancel this donation'}, status=status.HTTP_403_FORBIDDEN)

        if donation.status in ['PENDING', 'CONFIRMED']:
            reason = request.data.get('reason', '')
            donation.status = 'CANCELLED'
            donation.cancelled_by = request.user
            donation.cancellation_reason = reason
            donation.cancelled_at = timezone.now()
            donation.save()

            # If donor cancels, notify org admins
            if request.user.role == 'DONOR':
                try:
                    org = donation.need_item.section.organization
                    reason_str = f" Reason: {reason}" if reason else ""
                    for admin in org.admins.all():
                        Notification.objects.create(
                            recipient=admin,
                            sender=request.user,
                            notification_type='PLEDGE_CANCELLED',
                            title='Donation Pledge Cancelled by Donor',
                            message=f"Donor {donation.donor.username} has cancelled their pledge of {donation.need_item.amount(donation.quantity)} of '{donation.need_item.name}'.{reason_str}",
                            action_url=f"/admin/donations?donation={donation.id}"
                        )
                except Exception:
                    logger.exception("Could not create the donor-cancelled notification for donation %s", donation.pk)
            # If admin cancels, notify donor
            else:
                if donation.donor:
                    try:
                        Notification.objects.create(
                            recipient=donation.donor,
                            sender=request.user,
                            notification_type='PLEDGE_CANCELLED',
                            title='Donation Pledge Cancelled by Hospital',
                            message=f"Your pledge of {donation.need_item.amount(donation.quantity)} of '{donation.need_item.name}' has been cancelled by the organization. Reason: {reason}",
                            action_url=f"/?donation={donation.id}"
                        )
                    except Exception:
                        logger.exception("Could not create the cancelled-by-organization notification for donation %s", donation.pk)

            # Send cancellation email to donor
            self._send_donation_email(donation, 'cancel')

            return Response({'status': 'Donation cancelled'}, status=status.HTTP_200_OK)
        return Response({'status': 'Only pending or confirmed donations can be cancelled'}, status=status.HTTP_400_BAD_REQUEST)

    @action(detail=True, methods=['post'])
    def receive(self, request, pk=None):
        """Mark a confirmed donation as physically received (status FULFILLED)"""
        donation = self.get_object()
        if donation.status == 'CONFIRMED':
            donation.status = 'FULFILLED'
            donation.received_by = request.user
            donation.received_at = timezone.now()
            donation.save()

            # Refresh need_item to get updated quantity_received value from the signal
            donation.need_item.refresh_from_db()

            # Notify the donor that their donation was marked received
            if donation.donor:
                try:
                    Notification.objects.create(
                        recipient=donation.donor,
                        sender=request.user,
                        notification_type='PLEDGE_RECEIVED',
                        title='Donation Received!',
                        message=f"Thank you! Your donation of {donation.need_item.amount(donation.quantity)} of '{donation.need_item.name}' has been successfully received by the team at {donation.need_item.section.organization.name}.",
                        action_url=f"/?donation={donation.id}"
                    )
                except Exception:
                    logger.exception("Could not create the received notification for donation %s", donation.pk)

            # Send physical receipt email to donor
            self._send_donation_email(donation, 'receive')

            return Response({'status': 'Donation marked as received'}, status=status.HTTP_200_OK)
        return Response({'status': 'Only confirmed donations can be marked as received'}, status=status.HTTP_400_BAD_REQUEST)
