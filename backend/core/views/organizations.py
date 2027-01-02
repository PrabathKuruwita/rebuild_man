"""Organizations, their sections and their needs."""
from django.conf import settings
from django.contrib.auth import get_user_model
from django.db.models import Q, Prefetch, Sum
from django.db.models.functions import Coalesce
from django.utils import timezone

from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from ..email_service import send_email_later
from ..models import NeedItem, Organization, Section
from ..permissions import IsAdminOrReadOnly, IsOrgAdminOfThisOrg, ensure_can_manage_organization
from ..serializers import NeedItemSerializer, OrganizationSerializer, SectionSerializer

User = get_user_model()


def needs_with_confirmed_quantity():
    """Needs, each with the quantity that donors have confirmed or delivered"""
    return NeedItem.objects.annotate(
        quantity_confirmed=Coalesce(
            Sum('donations__quantity', filter=Q(donations__status__in=['CONFIRMED', 'FULFILLED'])),
            0
        )
    ).order_by('id')


def sections_with_needs():
    """Sections and their needs, loaded in a few queries instead of several per row"""
    return Section.objects.select_related('organization', 'created_by').prefetch_related(
        Prefetch('needs', queryset=needs_with_confirmed_quantity())
    ).order_by('id')


class OrganizationViewSet(viewsets.ModelViewSet):
    queryset = Organization.objects.all()
    serializer_class = OrganizationSerializer
    permission_classes = [IsAdminOrReadOnly]

    def get_queryset(self):
        """Filter organizations based on user role"""
        # A fixed order, so that no organization is skipped or repeated between pages
        queryset = Organization.objects.order_by('id').prefetch_related(
            'admins', Prefetch('sections', queryset=sections_with_needs())
        )
        user = self.request.user

        # Allow fetching all organizations when explicitly requested (for public impact, map, etc.)
        all_param = self.request.query_params.get('all')
        if all_param and all_param.lower() in ('true', '1'):
            return queryset

        # Handle unauthenticated users
        if not user.is_authenticated:
            return queryset  # Return all for public viewing

        # ADMIN users see all organizations
        if hasattr(user, 'role') and user.role == 'ADMIN':
            return queryset

        # ORG_ADMIN users only see their own organization
        if hasattr(user, 'role') and user.role == 'ORG_ADMIN':
            return queryset.filter(admins=user)

        # DONOR users see all organizations (for viewing/donating)
        return queryset

    def create(self, request, *args, **kwargs):
        # ORG_ADMIN users can only create one organization
        if (hasattr(request.user, 'role') and request.user.role == 'ORG_ADMIN'):
            if request.user.organization is not None:
                return Response(
                    {"detail": "You can only create one organization. You already have an organization."},
                    status=status.HTTP_400_BAD_REQUEST
                )
        return super().create(request, *args, **kwargs)

    def perform_create(self, serializer):
        """Set the organization on the user if they're an ORG_ADMIN"""
        org = serializer.save()
        if hasattr(self.request.user, 'role') and self.request.user.role == 'ORG_ADMIN':
            self.request.user.organization = org
            self.request.user.save(update_fields=['organization'])

    # Custom action to get hierarchy (Org -> Sections -> Needs)
    @action(detail=True, methods=['get'])
    def hierarchy(self, request, pk=None):
        org = self.get_object()
        serializer = self.get_serializer(org)
        return Response(serializer.data)

    @action(detail=True, methods=['post'], permission_classes=[IsOrgAdminOfThisOrg])
    def invite_admin(self, request, pk=None):
        """Allows an existing Org Admin to invite another admin to the same organization."""
        org = self.get_object()

        email = request.data.get('email')
        username = request.data.get('username')
        password = request.data.get('password')
        first_name = request.data.get('first_name', '')
        last_name = request.data.get('last_name', '')
        phone_number = request.data.get('phone_number', '')

        if not email or not username or not password:
            return Response(
                {"detail": "Email, username, and password are required."},
                status=status.HTTP_400_BAD_REQUEST
            )

        if User.objects.filter(username__iexact=username).exists():
            return Response({"detail": "User with this username already exists."}, status=status.HTTP_400_BAD_REQUEST)

        if User.objects.filter(email__iexact=email).exists():
            return Response({"detail": "User with this email already exists."}, status=status.HTTP_400_BAD_REQUEST)

        from django.contrib.auth.password_validation import validate_password
        from django.core.exceptions import ValidationError as DjangoValidationError
        try:
            validate_password(password, user=User(username=username, email=email, first_name=first_name, last_name=last_name))
        except DjangoValidationError as exc:
            return Response({"detail": " ".join(exc.messages)}, status=status.HTTP_400_BAD_REQUEST)

        user = User.objects.create_user(
            username=username,
            email=email,
            password=password,
            role='ORG_ADMIN',
            approval_status='APPROVED',
            organization=org,
            requested_organization=org,
            requested_organization_name=org.name,
            requested_organization_type=org.org_type,
            approval_decided_at=timezone.now(),
            approval_decided_by=request.user,
            first_name=first_name,
            last_name=last_name,
            phone_number=phone_number
        )

        # Send invitation email
        frontend_url = settings.FRONTEND_URL
        login_url = f"{frontend_url}/login"

        subject = f"Invitation to manage {org.name} on NeedMap"
        message = (
            f"Hello {first_name or username},\n\n"
            f"You have been invited to manage '{org.name}' on the NeedMap Hospital Donation Platform.\n\n"
            f"Your account has been created with the following temporary credentials:\n"
            f"Username: {username}\n"
            f"Password: {password}\n\n"
            f"Please log in using this link: {login_url}\n\n"
            f"We recommend changing your password immediately after logging in.\n\n"
            f"Thank you,\nThe NeedMap Team"
        )
        send_email_later(subject, message, email)

        return Response(
            {"detail": "Admin invited successfully.", "user_id": user.id, "username": user.username}, 
            status=status.HTTP_201_CREATED
        )

    @action(detail=True, methods=['get'], permission_classes=[IsOrgAdminOfThisOrg])
    def admins(self, request, pk=None):
        """List all admins who manage this organization."""
        org = self.get_object()
        data = [
            {"id": a.id, "username": a.username, "email": a.email, "first_name": a.first_name, "last_name": a.last_name}
            for a in org.admins.all()
        ]
        return Response(data)


class SectionViewSet(viewsets.ModelViewSet):
    queryset = Section.objects.all()
    serializer_class = SectionSerializer
    permission_classes = [IsAdminOrReadOnly]

    def get_queryset(self):
        """Filter sections based on user role and organization ownership"""
        queryset = sections_with_needs()
        user = self.request.user

        # Handle unauthenticated users
        if not user.is_authenticated:
            return queryset  # Return all for public viewing

        # ADMIN users see all sections
        if hasattr(user, 'role') and user.role == 'ADMIN':
            return queryset

        # ORG_ADMIN users only see sections from their organization
        if hasattr(user, 'role') and user.role == 'ORG_ADMIN':
            return queryset.filter(organization__admins=user)

        # DONOR users see all sections (for viewing/donating)
        return queryset

    def perform_create(self, serializer):
        """Automatically set the created_by field to the current user"""
        ensure_can_manage_organization(self.request.user, serializer.validated_data['organization'])
        serializer.save(created_by=self.request.user)

    def perform_update(self, serializer):
        """An ORG_ADMIN cannot move a section into another organization"""
        if 'organization' in serializer.validated_data:
            ensure_can_manage_organization(self.request.user, serializer.validated_data['organization'])
        serializer.save()


class NeedItemViewSet(viewsets.ModelViewSet):
    serializer_class = NeedItemSerializer
    permission_classes = [IsAdminOrReadOnly]
    queryset = NeedItem.objects.all()  # Required for router registration

    def get_queryset(self):
        """Filter needs based on user role and organization ownership"""
        queryset = needs_with_confirmed_quantity().select_related(
            'section__organization', 'section__created_by'
        )
        user = self.request.user

        # Handle explicit all query param for public impact and needs pages
        all_param = self.request.query_params.get('all')
        if all_param and all_param.lower() in ('true', '1'):
            pass  # Return all
        # Handle unauthenticated users
        elif not user.is_authenticated:
            pass  # Return all for public viewing
        # ADMIN users see all needs
        elif hasattr(user, 'role') and user.role == 'ADMIN':
            pass  # Return all
        # ORG_ADMIN users only see needs from their organization
        elif hasattr(user, 'role') and user.role == 'ORG_ADMIN':
            queryset = queryset.filter(section__organization__admins=user)
        # DONOR users see all needs (for viewing/donating)

        # Filter by priority if requested
        priority = self.request.query_params.get('priority')
        if priority:
            queryset = queryset.filter(priority=priority)

        # Filter out fulfilled needs if requested (when quantity_confirmed >= quantity_required)
        exclude_fulfilled = self.request.query_params.get('exclude_fulfilled')
        if exclude_fulfilled and exclude_fulfilled.lower() in ('true', '1'):
            # Only return needs that are NOT fulfilled (based on confirmed pledges)
            from django.db.models import F
            queryset = queryset.exclude(quantity_confirmed__gte=F('quantity_required'))

        return queryset

    def perform_create(self, serializer):
        """An ORG_ADMIN can only add needs to their own organization"""
        ensure_can_manage_organization(self.request.user, serializer.validated_data['section'].organization)
        serializer.save()

    def perform_update(self, serializer):
        """An ORG_ADMIN cannot move a need into another organization"""
        if 'section' in serializer.validated_data:
            ensure_can_manage_organization(self.request.user, serializer.validated_data['section'].organization)
        serializer.save()
