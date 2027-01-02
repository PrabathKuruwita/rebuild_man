"""Sign-up, sign-in, own profile, password reset and the donor list."""
import logging

from django.conf import settings
from django.contrib.auth import get_user_model
from django.contrib.auth.hashers import make_password
from django.contrib.auth.tokens import default_token_generator
from django.db.models import Q
from django.utils.encoding import force_bytes, force_str
from django.utils.http import urlsafe_base64_decode, urlsafe_base64_encode

from rest_framework import generics, status, viewsets
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response

from ..email_service import send_email_later
from ..limits import clear_password_attempts, count_password_attempt, count_reset_email
from ..models import Notification
from ..permissions import IsSystemAdminUser
from ..serializers import (
    AdminApprovalSerializer,
    DonorUserSerializer,
    OrgAdminRegisterSerializer,
    RegisterSerializer,
    UpdateProfileSerializer,
    UserSerializer,
)
from ..serializers_jwt import get_tokens_for_user

logger = logging.getLogger(__name__)
User = get_user_model()


class RegisterView(generics.CreateAPIView):
    queryset = User.objects.all()
    permission_classes = [AllowAny]
    serializer_class = RegisterSerializer

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()

        # Generate tokens with custom claims
        token_data = get_tokens_for_user(user)

        return Response(token_data, status=status.HTTP_201_CREATED)


class MeView(generics.RetrieveUpdateAPIView):
    permission_classes = [IsAuthenticated]

    def get_serializer_class(self):
        if self.request.method in ('PUT', 'PATCH'):
            return UpdateProfileSerializer
        return UserSerializer

    def get_object(self):
        return self.request.user

    def update(self, request, *args, **kwargs):
        kwargs['partial'] = True
        instance = self.get_object()
        serializer = self.get_serializer(instance, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        data = dict(UserSerializer(user).data)
        if serializer.validated_data.get('new_password'):
            # The change ended every session, so give this browser a new one
            new_session = get_tokens_for_user(user)
            data['tokens'] = {'access': new_session['access'], 'refresh': new_session['refresh']}
        return Response(data)


class OrgAdminRegisterView(generics.CreateAPIView):
    queryset = User.objects.all()
    permission_classes = [AllowAny]
    serializer_class = OrgAdminRegisterSerializer

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()

        # Notify all System Admins of a new registration request
        try:
            system_admins = User.objects.filter(role='ADMIN')
            for admin in system_admins:
                Notification.objects.create(
                    recipient=admin,
                    sender=user,
                    notification_type='ADMIN_APPROVAL_REQUEST',
                    title='New Org Admin Registration Request',
                    message=f"Org Admin registration request submitted for {user.username} (organization: {user.requested_organization_name or 'New'}).",
                    action_url=f"/admin/approvals"
                )
        except Exception:
            logger.exception("Could not create the registration notification for user %s", user.pk)

        # Don't generate tokens - user must be approved first
        return Response({
            "message": "Registration successful! Your application is pending approval from the system administrator.",
            "user": AdminApprovalSerializer(user).data,
            "status": "PENDING_APPROVAL"
        }, status=status.HTTP_201_CREATED)


# Custom login view that checks approval_status
@api_view(['POST'])
@permission_classes([AllowAny])
def custom_login(request):
    """
    Custom login endpoint that checks if user is approved.
    Allows login with either username or email.
    Only approved users can login (approval_status = 'APPROVED')
    """
    username = request.data.get('username')
    password = request.data.get('password')

    if not username or not password or not isinstance(username, str) or not isinstance(password, str):
        return Response(
            {'error': 'Username/Email and password are required'},
            status=status.HTTP_400_BAD_REQUEST
        )

    # Older data may hold the same email twice, and a username may equal someone's email,
    # so more than one account can match. The password decides which one it is.
    candidates = list(User.objects.filter(Q(username=username) | Q(email__iexact=username)).order_by('id')[:5])
    account = candidates[0].pk if candidates else f'unknown:{username.lower()}'
    count_password_attempt(request, account)

    # Verify the password first, so a stranger learns nothing about the account
    user = next((candidate for candidate in candidates if candidate.check_password(password)), None)
    if user is None:
        if not candidates:
            # Take as long as a real check, so the response time does not reveal accounts
            make_password(password)
        return Response(
            {'error': 'Invalid credentials'},
            status=status.HTTP_401_UNAUTHORIZED
        )
    clear_password_attempts(request, account)

    # Check if user is approved
    if user.role == 'ORG_ADMIN':
        if user.approval_status != 'APPROVED':
            return Response(
                {
                    'error': f'Your account is {user.approval_status.lower()}. Contact system administrator.',
                    'approval_status': user.approval_status,
                    'rejection_reason': user.rejection_reason if user.approval_status == 'REJECTED' else None
                },
                status=status.HTTP_403_FORBIDDEN
            )

    # Generate tokens with custom claims
    token_data = get_tokens_for_user(user)

    return Response(token_data, status=status.HTTP_200_OK)


@api_view(['POST'])
@permission_classes([AllowAny])
def forgot_password(request):
    email = str(request.data.get('email') or '').strip()
    if not email:
        return Response({'error': 'Email is required.'}, status=status.HTTP_400_BAD_REQUEST)

    count_reset_email(request, email)

    for user in User.objects.filter(email__iexact=email, is_active=True)[:5]:
        token = default_token_generator.make_token(user)
        uid = urlsafe_base64_encode(force_bytes(user.pk))
        frontend_url = getattr(settings, 'FRONTEND_URL', 'http://localhost:3000')
        reset_link = f"{frontend_url}/reset-password?uid={uid}&token={token}"

        # The saved address, never the typed one
        send_email_later(
            subject="Password Reset Request – NeedMap",
            message=(
                f"Hi {user.username},\n\n"
                f"We received a request to reset your password.\n\n"
                f"Click the link below to set a new password (valid for 1 hour):\n{reset_link}\n\n"
                f"If you did not request this, you can safely ignore this email.\n\n"
                f"— The NeedMap Team"
            ),
            recipient=user.email,
        )

    # Always return success to prevent email enumeration
    return Response(
        {'message': 'If an account with that email exists, a password reset link has been sent.'},
        status=status.HTTP_200_OK,
    )


@api_view(['POST'])
@permission_classes([AllowAny])
def reset_password(request):
    uid = request.data.get('uid', '')
    token = request.data.get('token', '')
    new_password = request.data.get('new_password', '')

    if not uid or not token or not new_password:
        return Response({'error': 'uid, token, and new_password are required.'}, status=status.HTTP_400_BAD_REQUEST)

    if new_password != new_password.strip():
        return Response({'error': 'Password cannot start or end with spaces.'}, status=status.HTTP_400_BAD_REQUEST)

    if len(new_password) < 8:
        return Response({'error': 'Password must be at least 8 characters.'}, status=status.HTTP_400_BAD_REQUEST)

    try:
        user_id = force_str(urlsafe_base64_decode(uid))
        user = User.objects.get(pk=user_id)
    except (User.DoesNotExist, ValueError, OverflowError):
        return Response({'error': 'Invalid reset link.'}, status=status.HTTP_400_BAD_REQUEST)

    if not default_token_generator.check_token(user, token):
        return Response({'error': 'This reset link is invalid or has already been used.'}, status=status.HTTP_400_BAD_REQUEST)

    from django.contrib.auth.password_validation import validate_password
    from django.core.exceptions import ValidationError as DjangoValidationError
    try:
        validate_password(new_password, user=user)
    except DjangoValidationError as exc:
        return Response({'error': exc.messages[0]}, status=status.HTTP_400_BAD_REQUEST)

    user.set_password(new_password)
    user.save()
    clear_password_attempts(request, user.pk)
    return Response({'message': 'Password reset successful. You can now log in.'}, status=status.HTTP_200_OK)


class DonorUserViewSet(viewsets.ReadOnlyModelViewSet):
    """
    API endpoint that allows system admins to view donor users.
    """
    serializer_class = DonorUserSerializer
    permission_classes = [IsSystemAdminUser]

    def get_queryset(self):
        from django.db.models import Count
        return User.objects.filter(role='DONOR').annotate(
            received_donations_total=Count('donations', filter=Q(donations__status='FULFILLED'))
        ).order_by('-date_joined', '-id')
