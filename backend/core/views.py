
from django.shortcuts import render 
from rest_framework import viewsets, status, generics, permissions
from rest_framework.response import Response
from rest_framework.decorators import action, api_view, permission_classes
from rest_framework.permissions import IsAuthenticatedOrReadOnly, AllowAny, IsAuthenticated, BasePermission
from rest_framework.parsers import MultiPartParser, FormParser, JSONParser
from rest_framework.throttling import SimpleRateThrottle
from django.core.cache import cache
from django.core.files.base import ContentFile
from django.db import connections
from django.db.models import Q
import hashlib
import hmac
import io
import sys
import time
import threading
import uuid
from .models import Organization, Section, NeedItem, DocumentUpload, Donation, Notification, NewsBroadcast, CommunityIssueReport, PlatformTheme
from django.contrib.auth import get_user_model
from rest_framework_simplejwt.tokens import RefreshToken
from django.contrib.auth.tokens import default_token_generator
from django.utils.http import urlsafe_base64_encode, urlsafe_base64_decode
from django.utils.encoding import force_bytes, force_str
from django.utils import timezone
from django.utils.timezone import localtime
import logging
from django.core.mail import send_mail
from django.conf import settings
 
logger = logging.getLogger(__name__)
from .serializers import (
    OrganizationSerializer, 
    SectionSerializer, 
    NeedItemSerializer, 
    DocumentUploadSerializer,
    DonationSerializer,
    RegisterSerializer,
    OrgAdminRegisterSerializer,
    AdminApprovalSerializer,
    UserSerializer,
    DonorUserSerializer,
    UpdateProfileSerializer,
    NotificationSerializer,
    NewsBroadcastSerializer,
    CommunityIssueReportSerializer,
    PlatformThemeSerializer,
)
from .serializers_jwt import get_tokens_for_user
from .email_service import send_broadcast_emails_async

User = get_user_model()


# --- Custom Permissions ---

class IsAdminOrReadOnly(BasePermission):
    """Allow read access to anyone (including anonymous), but write access only to ADMIN / ORG_ADMIN."""
    def has_permission(self, request, view):
        if request.method in ('GET', 'HEAD', 'OPTIONS'):
            return True
        return request.user and request.user.is_authenticated and hasattr(request.user, 'role') and request.user.role in ('ADMIN', 'ORG_ADMIN')


class IsAdminUser(BasePermission):
    """Full access for ADMIN / ORG_ADMIN only."""
    def has_permission(self, request, view):
        return request.user and request.user.is_authenticated and request.user.role in ('ADMIN', 'ORG_ADMIN')


class IsSystemAdminUser(BasePermission):
    """Full access for SYSTEM ADMIN only."""
    def has_permission(self, request, view):
        return request.user and request.user.is_authenticated and request.user.role == 'ADMIN'


class IsOrgAdminOfThisOrg(BasePermission):
    """ORG_ADMIN can only manage their own organization. ADMIN can manage all."""
    def has_permission(self, request, view):
        return request.user and request.user.is_authenticated and request.user.role in ('ADMIN', 'ORG_ADMIN')

    def has_object_permission(self, request, view, obj):
        # ADMIN can access everything
        if request.user.role == 'ADMIN':
            return True
        # ORG_ADMIN can only access their own organization
        if request.user.role == 'ORG_ADMIN':
            return obj == request.user.organization
        return False
# --- Auth Views ---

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
        return Response(UserSerializer(user).data)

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
        except Exception as e:
            print(f"[Notifications] Error creating registration request notification: {e}")
        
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
    from rest_framework_simplejwt.views import TokenObtainPairView
    from django.db.models import Q
    
    username = request.data.get('username')
    password = request.data.get('password')
    
    if not username or not password:
        return Response(
            {'error': 'Username/Email and password are required'},
            status=status.HTTP_400_BAD_REQUEST
        )
    
    try:
        # Allow login by either username or email
        user = User.objects.get(Q(username=username) | Q(email=username))
    except User.DoesNotExist:
        return Response(
            {'error': 'Invalid credentials'},
            status=status.HTTP_401_UNAUTHORIZED
        )
    except User.MultipleObjectsReturned:
        # If multiple users have the same username, fallback to checking email
        # This shouldn't typically happen if email is unique, but handles legacy cases
        user = User.objects.filter(Q(username=username) | Q(email=username)).first()
    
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
    
    # Verify password
    if not user.check_password(password):
        return Response(
            {'error': 'Invalid credentials'},
            status=status.HTTP_401_UNAUTHORIZED
        )
    
    # Generate tokens with custom claims
    token_data = get_tokens_for_user(user)
    
    return Response(token_data, status=status.HTTP_200_OK)

@api_view(['POST'])
@permission_classes([AllowAny])
def forgot_password(request):
    email = request.data.get('email', '').strip()
    if not email:
        return Response({'error': 'Email is required.'}, status=status.HTTP_400_BAD_REQUEST)

    try:
        user = User.objects.filter(email=email).first()
        if user:
            token = default_token_generator.make_token(user)
            uid = urlsafe_base64_encode(force_bytes(user.pk))
            frontend_url = getattr(settings, 'FRONTEND_URL', 'http://localhost:3000')
            reset_link = f"{frontend_url}/reset-password?uid={uid}&token={token}"

            try:
                send_mail(
                    subject="Password Reset Request – NeedTracker",
                    message=(
                        f"Hi {user.username},\n\n"
                        f"We received a request to reset your password.\n\n"
                        f"Click the link below to set a new password (valid for 1 hour):\n{reset_link}\n\n"
                        f"If you did not request this, you can safely ignore this email.\n\n"
                        f"— The NeedTracker Team"
                    ),
                    from_email=settings.DEFAULT_FROM_EMAIL,
                    recipient_list=[email],
                    fail_silently=False,
                )
            except Exception as e:
                # Log email sending errors to investigate without revealing to the client
                print(f"Failed to send email to {email}: {str(e)}")
                pass
    except Exception as e:
        print(f"Error finding user {email}: {str(e)}")
        pass  # Don't reveal any other errors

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
    return Response({'message': 'Password reset successful. You can now log in.'}, status=status.HTTP_200_OK)


# --- ViewSets ---

# 1. Organization ViewSet (Public can read, Admin can edit)
class OrganizationViewSet(viewsets.ModelViewSet):
    queryset = Organization.objects.all()
    serializer_class = OrganizationSerializer
    permission_classes = [IsAdminOrReadOnly]

    def get_queryset(self):
        """Filter organizations based on user role"""
        queryset = Organization.objects.all()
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
            
        if User.objects.filter(username=username).exists():
            return Response({"detail": "User with this username already exists."}, status=status.HTTP_400_BAD_REQUEST)
            
        if User.objects.filter(email=email).exists():
            return Response({"detail": "User with this email already exists."}, status=status.HTTP_400_BAD_REQUEST)
            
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
        try:
            frontend_url = settings.FRONTEND_URL
            login_url = f"{frontend_url}/login"
            
            subject = f"Invitation to manage {org.name} on NeedTracker"
            message = (
                f"Hello {first_name or username},\n\n"
                f"You have been invited to manage '{org.name}' on the NeedTracker Hospital Donation Platform.\n\n"
                f"Your account has been created with the following temporary credentials:\n"
                f"Username: {username}\n"
                f"Password: {password}\n\n"
                f"Please log in using this link: {login_url}\n\n"
                f"We recommend changing your password immediately after logging in.\n\n"
                f"Thank you,\nThe NeedTracker Team"
            )
            
            send_mail(
                subject=subject,
                message=message,
                from_email=settings.DEFAULT_FROM_EMAIL,
                recipient_list=[email],
                fail_silently=False,
            )
        except Exception as e:
            # We don't want to fail the user creation if email fails, 
            # but we should log it
            print(f"Failed to send invitation email: {e}")
        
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


# 2. Section ViewSet
class SectionViewSet(viewsets.ModelViewSet):
    queryset = Section.objects.all()
    serializer_class = SectionSerializer
    permission_classes = [IsAdminOrReadOnly]

    def get_queryset(self):
        """Filter sections based on user role and organization ownership"""
        queryset = Section.objects.select_related('organization')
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
        serializer.save(created_by=self.request.user)


# 3. Needs ViewSet
class NeedItemViewSet(viewsets.ModelViewSet):
    serializer_class = NeedItemSerializer
    permission_classes = [IsAdminOrReadOnly]
    queryset = NeedItem.objects.all()  # Required for router registration

    def get_queryset(self):
        """Filter needs based on user role and organization ownership"""
        from django.db.models import Sum, Q
        from django.db.models.functions import Coalesce
        queryset = NeedItem.objects.select_related('section', 'section__organization').annotate(
            quantity_confirmed=Coalesce(
                Sum('donations__quantity', filter=Q(donations__status__in=['CONFIRMED', 'FULFILLED'])),
                0
            )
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


# 4. Document Upload View (For AI Processing)
class DocumentUploadViewSet(viewsets.ModelViewSet):
    queryset = DocumentUpload.objects.all()
    serializer_class = DocumentUploadSerializer
    permission_classes = [IsAdminOrReadOnly]
    
    def create(self, request, *args, **kwargs):
        """
        Override create to provide helpful error messages for file upload issues.
        """
        # Check if file is in the request
        if 'file' not in request.FILES:
            return Response({
                'error': 'Missing file',
                'message': 'No file was uploaded in the request.',
                'help': {
                    'issue': 'You need to include a PDF file in your request.',
                    'solution': 'Make sure you are using multipart/form-data format.',
                    'examples': {
                        'curl': 'curl -X POST http://localhost:8000/api/documents/ -u username:password -F "organization=1" -F "file=@document.pdf"',
                        'python': 'requests.post(url, auth=(user, pass), files={"file": open("doc.pdf", "rb")}, data={"organization": 1})',
                        'postman': 'Body tab → select "form-data" → add key "file" with type "File"'
                    }
                }
            }, status=status.HTTP_400_BAD_REQUEST)
        
        # Check if organization is in the request
        if 'organization' not in request.data:
            return Response({
                'error': 'Missing organization',
                'message': 'Please specify which organization this document belongs to.',
                'help': {
                    'solution': 'Add "organization" field with the organization ID.',
                    'example_curl': 'curl ... -F "organization=1" -F "file=@document.pdf"',
                    'example_python': 'data = {"organization": 1}; requests.post(url, data=data, files=files)'
                }
            }, status=status.HTTP_400_BAD_REQUEST)
        
        # Check Content-Type header
        content_type = request.content_type
        if content_type and 'multipart/form-data' not in content_type:
            return Response({
                'error': 'Invalid Content-Type',
                'message': f'Received Content-Type: "{content_type}". For file uploads, you must use "multipart/form-data".',
                'help': {
                    'issue': 'You are using the wrong format to send files.',
                    'wrong_approaches': [
                        '❌ Don\'t use: Content-Type: application/json',
                        '❌ Don\'t use: Content-Type: application/pdf',
                        '❌ Don\'t send file path as string'
                    ],
                    'correct_approach': '✅ Use: Content-Type: multipart/form-data (set automatically)',
                    'how_to_fix': {
                        'curl': 'Use -F flag instead of -d or --data: curl -F "file=@document.pdf"',
                        'python_requests': 'Use files parameter, not json: requests.post(url, files={"file": open(...)}, data={...})',
                        'postman': 'Body tab → select "form-data" (not "raw" or "binary")',
                        'javascript': 'Use FormData: const form = new FormData(); form.append("file", file);'
                    }
                }
            }, status=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE)
        
        # Proceed with normal creation
        return super().create(request, *args, **kwargs)
    
    def perform_create(self, serializer):
        # Automatically set the uploaded_by field to the current user
        serializer.save(uploaded_by=self.request.user)
    
    @action(detail=True, methods=['post'])
    def process_with_ai(self, request, pk=None):
        """
        Process the uploaded document with AI to extract need items.
        """
        from .ai_service import get_document_processor
        
        document = self.get_object()
        
        # Check if already processed
        if document.status == 'PROCESSED':
            return Response({
                'message': 'Document already processed',
                'data': document.ai_extracted_json
            }, status=status.HTTP_200_OK)
        
        # Update status to pending
        document.status = 'PENDING'
        document.save()
        
        try:
            # Process the document
            processor = get_document_processor()
            result = processor.process_document(document)
            
            if result['status'] == 'success':
                # Save the extracted JSON
                document.ai_extracted_json = result
                document.status = 'PROCESSED'
                document.save()
                
                return Response({
                    'message': 'Document processed successfully',
                    'data': result
                }, status=status.HTTP_200_OK)
            else:
                document.status = 'FAILED'
                document.save()
                return Response({
                    'message': 'Processing failed',
                    'error': result.get('error')
                }, status=status.HTTP_400_BAD_REQUEST)
                
        except Exception as e:
            logger.exception("Document AI processing failed for document %s", document.id)
            document.status = 'FAILED'
            document.save()
            return Response({
                'message': 'Processing failed',
                'error': str(e) if settings.DEBUG else 'An unexpected error occurred while processing the document. Please try again.'
            }, status=status.HTTP_500_INTERNAL_SERVER_ERROR)
    
    @action(detail=True, methods=['post'])
    def approve_and_create_needs(self, request, pk=None):
        """
        Approve the AI-extracted data and create actual NeedItem entries.
        Only admins can approve.
        """
        from .ai_service import get_document_processor
        
        document = self.get_object()
        
        # Check if user is admin
        if request.user.role not in ['ADMIN', 'ORG_ADMIN']:
            return Response({
                'message': 'Only admins can approve documents'
            }, status=status.HTTP_403_FORBIDDEN)
        
        # Check if document is processed
        if document.status != 'PROCESSED':
            return Response({
                'message': 'Document must be processed before approval'
            }, status=status.HTTP_400_BAD_REQUEST)
        
        try:
            processor = get_document_processor()
            created_items = processor.create_needs_from_json(
                document.ai_extracted_json,
                document
            )
            
            # Update document status
            document.status = 'APPROVED'
            document.save()
            
            return Response({
                'message': f'Successfully created {len(created_items)} need items',
                'items_created': len(created_items)
            }, status=status.HTTP_201_CREATED)
            
        except Exception as e:
            logger.exception("Failed creating needs from document %s", document.id)
            return Response({
                'message': 'Failed to create needs',
                'error': str(e) if settings.DEBUG else 'An unexpected error occurred while creating needs. Please try again.'
            }, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

class DonorUserViewSet(viewsets.ReadOnlyModelViewSet):
    """
    API endpoint that allows admins to view donor users.
    """
    serializer_class = DonorUserSerializer
    permission_classes = [IsAdminUser]

    def get_queryset(self):
        from django.db.models import Count
        return User.objects.filter(role='DONOR').annotate(
            received_donations_total=Count('donations', filter=Q(donations__status='FULFILLED'))
        ).order_by('-date_joined')

# 4.5 Admin Approval ViewSet (for managing org admin approval requests)
class AdminApprovalViewSet(viewsets.ViewSet):
    """
    ViewSet for ADMIN users to review and approve/reject org admin registration requests.
    """
    permission_classes = [IsAdminUser]
    
    def list(self, request):
        """List all pending org admin approval requests"""
        pending_users = User.objects.filter(
            role='ORG_ADMIN',
            approval_status='PENDING'
        ).select_related('requested_organization')
        
        serializer = AdminApprovalSerializer(pending_users, many=True)
        return Response(serializer.data)
    
    def retrieve(self, request, pk=None):
        """Get details of a specific approval request"""
        try:
            user = User.objects.get(id=pk, role='ORG_ADMIN')
        except User.DoesNotExist:
            return Response(
                {'error': 'Request not found'},
                status=status.HTTP_404_NOT_FOUND
            )
        
        serializer = AdminApprovalSerializer(user)
        return Response(serializer.data)
    
    @action(detail=True, methods=['post'])
    def approve(self, request, pk=None):
        """Approve an org admin registration request"""
        try:
            user = User.objects.get(id=pk, role='ORG_ADMIN')
        except User.DoesNotExist:
            return Response(
                {'error': 'Request not found'},
                status=status.HTTP_404_NOT_FOUND
            )
        
        if user.approval_status != 'PENDING':
            return Response(
                {'error': f'Can only approve pending requests. Current status: {user.approval_status}'},
                status=status.HTTP_400_BAD_REQUEST
            )
        
        # Approve the user and assign them to the organization
        from django.utils import timezone
        user.approval_status = 'APPROVED'
        user.rejection_reason = ''
        user.approval_decided_at = timezone.now()
        user.approval_decided_by = request.user
        
        # Link the user to the organization
        if user.requested_organization:
            user.organization = user.requested_organization
            org_name = user.requested_organization.name
        else:
            org_name = 'Not assigned'
            
        user.save()
        
        # Create DB notification for approved user
        try:
            Notification.objects.create(
                recipient=user,
                sender=request.user,
                notification_type='REGISTRATION_DECISION',
                title='Registration Request Approved!',
                message=f"Your request to register as an Organization Administrator for {org_name} has been approved.",
                action_url="/org-admin"
            )
        except Exception as e:
            print(f"[Notifications] Error creating approval notification: {e}")
        
        # Send approval email
        try:
            frontend_url = getattr(settings, 'FRONTEND_URL', 'http://localhost:3000')
            login_url = f"{frontend_url}/login"
            
            # Localize to Asia/Colombo timezone
            approval_time = localtime(user.approval_decided_at)
            
            email_subject = "Your ORG_ADMIN Registration Request Has Been Approved – NeedTracker"
            email_message = (
                f"Dear {user.first_name or user.username},\n\n"
                f"Great news! Your request to register as an Organization Administrator has been approved by the NeedTracker System Administrator.\n\n"
                f"--- APPROVAL DETAILS ---\n"
                f"Username: {user.username}\n"
                f"Email: {user.email}\n"
                f"Organization Name: {user.requested_organization_name or 'Not specified'}\n"
                f"Organization Type: {user.requested_organization_type or 'Not specified'}\n"
                f"Approval Date: {approval_time.strftime('%B %d, %Y at %I:%M %p')} (Asia/Colombo)\n"
                f"Approved By: System Admin\n\n"
                f"--- NEXT STEPS ---\n"
                f"1. Log in to your NeedTracker account using your credentials\n"
                f"2. Navigate to the Organizations section to manage your organization's needs\n"
                f"3. You can now create sections, add needs, and manage your organization's dashboard\n\n"
                f"Login URL: {login_url}\n\n"
                f"--- ACCOUNT INFORMATION ---\n"
                f"Your account is now fully active and ready to use. You have access to:\n"
                f"• Organization management and configuration\n"
                f"• Need creation and management\n"
                f"• Document uploads and AI processing\n"
                f"• Organization dashboard and statistics\n\n"
                f"If you have any questions or encounter any issues, please contact our support team.\n\n"
                f"Welcome to NeedTracker!\n"
                f"— The NeedTracker Team"
            )
            
            html_message = f"""
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>{email_subject}</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f1f5f9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; color: #334155; line-height: 1.6;">
  <table border="0" cellpadding="0" cellspacing="0" width="100%" style="table-layout: fixed; background-color: #f1f5f9; padding: 40px 10px;">
    <tr>
      <td align="center">
        <table border="0" cellpadding="0" cellspacing="0" width="100%" style="max-width: 600px; background-color: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 10px 15px -3px rgba(0,0,0,0.05), 0 4px 6px -4px rgba(0,0,0,0.05); border: 1px solid #e2e8f0;">
          
          <!-- Header Banner -->
          <tr>
            <td align="center" style="background-color: #10b981; padding: 30px 20px; color: #ffffff;">
              <h1 style="margin: 0; font-size: 24px; font-weight: 800; tracking: -0.025em; letter-spacing: 0.5px;">NeedTracker</h1>
              <p style="margin: 5px 0 0 0; font-size: 11px; font-weight: 700; tracking: 0.1em; text-transform: uppercase; opacity: 0.85;">Donation Management Platform</p>
            </td>
          </tr>
          
          <!-- Body Content -->
          <tr>
            <td style="padding: 40px 30px;">
              <p style="margin: 0 0 20px 0; font-size: 16px; font-weight: 700; color: #0f172a;">Dear {user.first_name or user.username},</p>
              
              <!-- Highlight Box -->
              <div style="background-color: #ecfdf5; border-left: 4px solid #10b981; padding: 20px; border-radius: 8px; margin-bottom: 25px;">
                <p style="margin: 0; font-size: 15px; color: #065f46; font-weight: 500; line-height: 1.5;">
                  Great news! Your request to register as an Organization Administrator for <strong>{org_name}</strong> has been approved by the NeedTracker System Administrator.
                </p>
              </div>

              <!-- Details Section -->
              <h3 style="font-size: 14px; font-weight: 700; text-transform: uppercase; color: #475569; margin: 0 0 10px 0; letter-spacing: 0.5px;">Approval Details</h3>
              <table border="0" cellpadding="0" cellspacing="0" width="100%" style="background-color: #f8fafc; border-radius: 8px; padding: 15px; margin-bottom: 25px; border: 1px solid #f1f5f9; font-size: 14px;">
                <tr>
                  <td style="padding: 4px 0; color: #64748b; font-weight: 600; width: 140px;">Username:</td>
                  <td style="padding: 4px 0; color: #334155;">{user.username}</td>
                </tr>
                <tr>
                  <td style="padding: 4px 0; color: #64748b; font-weight: 600;">Email:</td>
                  <td style="padding: 4px 0; color: #334155;">{user.email}</td>
                </tr>
                <tr>
                  <td style="padding: 4px 0; color: #64748b; font-weight: 600;">Organization:</td>
                  <td style="padding: 4px 0; color: #334155;">{user.requested_organization_name or 'Not specified'}</td>
                </tr>
                <tr>
                  <td style="padding: 4px 0; color: #64748b; font-weight: 600;">Org Type:</td>
                  <td style="padding: 4px 0; color: #334155;">{user.requested_organization_type or 'Not specified'}</td>
                </tr>
                <tr>
                  <td style="padding: 4px 0; color: #64748b; font-weight: 600;">Approval Date:</td>
                  <td style="padding: 4px 0; color: #334155;">{approval_time.strftime('%B %d, %Y at %I:%M %p')} (Asia/Colombo)</td>
                </tr>
              </table>

              <!-- Next Steps Section -->
              <h3 style="font-size: 14px; font-weight: 700; text-transform: uppercase; color: #475569; margin: 0 0 10px 0; letter-spacing: 0.5px;">Next Steps</h3>
              <ol style="margin: 0 0 25px 0; padding-left: 20px; font-size: 14px; color: #475569; line-height: 1.6;">
                <li style="margin-bottom: 8px;">Log in to your NeedTracker account using your credentials.</li>
                <li style="margin-bottom: 8px;">Navigate to the <strong>Organizations section</strong> to manage your organization's needs.</li>
                <li style="margin-bottom: 8px;">You can now create sections, add needs, and manage your organization's dashboard.</li>
              </ol>

              <!-- Account Capabilities Section -->
              <h3 style="font-size: 14px; font-weight: 700; text-transform: uppercase; color: #475569; margin: 0 0 10px 0; letter-spacing: 0.5px;">Your Account Features</h3>
              <ul style="margin: 0 0 25px 0; padding-left: 20px; font-size: 14px; color: #475569; line-height: 1.6; list-style-type: square;">
                <li style="margin-bottom: 6px;">Organization management and configuration.</li>
                <li style="margin-bottom: 6px;">Need item creation and priority updates.</li>
                <li style="margin-bottom: 6px;">Document uploads and AI processing.</li>
                <li style="margin-bottom: 6px;">Real-time dashboard and fulfillment stats.</li>
              </ul>

              <!-- Action Button -->
              <div style="text-align: center; margin: 30px 0 10px 0;">
                <a href="{login_url}" style="background-color: #10b981; color: #ffffff; padding: 12px 30px; border-radius: 8px; font-size: 14px; font-weight: bold; text-decoration: none; display: inline-block; box-shadow: 0 4px 6px -1px rgba(16, 185, 129, 0.2);">Log In to NeedTracker</a>
              </div>

              <p style="margin: 25px 0 0 0; font-size: 14px; color: #64748b;">
                Welcome to NeedTracker!<br>
                <strong>The NeedTracker Team</strong>
              </p>
            </td>
          </tr>
          
          <!-- Footer -->
          <tr>
            <td align="center" style="background-color: #f8fafc; padding: 25px; border-top: 1px solid #f1f5f9; color: #94a3b8; font-size: 11px;">
              <p style="margin: 0 0 5px 0;">This is an automatically generated email from NeedTracker.</p>
              <p style="margin: 0;">&copy; 2026 NeedTracker. All rights reserved.</p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>
"""
            
            send_mail(
                subject=email_subject,
                message=email_message,
                from_email=settings.DEFAULT_FROM_EMAIL,
                recipient_list=[user.email],
                fail_silently=False,
                html_message=html_message
            )
        except Exception as e:
            logger.error(f"Failed to send approval email to {user.email}: {e}", exc_info=True)
        
        return Response({
            'message': f'Org admin {user.username} approved and assigned to {org_name}',
            'user': AdminApprovalSerializer(user).data
        }, status=status.HTTP_200_OK)
    
    @action(detail=True, methods=['post'])
    def reject(self, request, pk=None):
        """Reject an org admin registration request and delete the user account"""
        try:
            user = User.objects.get(id=pk, role='ORG_ADMIN')
        except User.DoesNotExist:
            return Response(
                {'error': 'Request not found'},
                status=status.HTTP_404_NOT_FOUND
            )
        
        if user.approval_status != 'PENDING':
            return Response(
                {'error': f'Can only reject pending requests. Current status: {user.approval_status}'},
                status=status.HTTP_400_BAD_REQUEST
            )
        
        reason = request.data.get('reason', 'No reason provided')
        
        import re
        # Store clean user info for email and record retention
        user_email = re.sub(r'^rejected_[0-9a-fA-F]{8}_', '', user.email or '')
        user_username = re.sub(r'_rejected_[0-9a-fA-F]{8}$', '', user.username or '')
        user_first_name = user.first_name or user_username
        user_org_name = user.requested_organization_name or 'Not specified'
        user_org_type = user.requested_organization_type or 'Not specified'
        
        # Send rejection email BEFORE updating status
        email_sent = False
        try:
            frontend_url = getattr(settings, 'FRONTEND_URL', 'http://localhost:3000')
            
            # Localize to Asia/Colombo timezone
            rejection_time = localtime(timezone.now())
            
            email_subject = "Your ORG_ADMIN Registration Request Has Been Rejected – NeedTracker"
            email_message = (
                f"Dear {user_first_name},\n\n"
                f"We regret to inform you that your request to register as an Organization Administrator on the NeedTracker platform has been reviewed and rejected by the System Administrator.\n\n"
                f"--- REJECTION DETAILS ---\n"
                f"Username: {user_username}\n"
                f"Email: {user_email}\n"
                f"Organization Requested: {user_org_name}\n"
                f"Organization Type: {user_org_type}\n"
                f"Rejection Date: {rejection_time.strftime('%B %d, %Y at %I:%M %p')} (Asia/Colombo)\n"
                f"Rejected By: System Admin\n\n"
                f"--- REJECTION REASON ---\n"
                f"{reason}\n\n"
                f"--- WHAT HAPPENS NEXT ---\n"
                f"You can re-register with the same email address after addressing the rejection reason. \n"
                f"Your previous account has been removed from the system.\n"
                f"Please contact the System Administrator if you would like to appeal this decision.\n\n"
                f"--- CONTACT INFORMATION ---\n"
                f"If you have any questions or would like to appeal this decision, please reach out to the NeedTracker support team.\n"
                f"Platform: {frontend_url}\n\n"
                f"We appreciate your interest in joining the NeedTracker platform.\n"
                f"— The NeedTracker Team"
            )
            
            html_message = f"""
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>{email_subject}</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f1f5f9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; color: #334155; line-height: 1.6;">
  <table border="0" cellpadding="0" cellspacing="0" width="100%" style="table-layout: fixed; background-color: #f1f5f9; padding: 40px 10px;">
    <tr>
      <td align="center">
        <table border="0" cellpadding="0" cellspacing="0" width="100%" style="max-width: 600px; background-color: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 10px 15px -3px rgba(0,0,0,0.05), 0 4px 6px -4px rgba(0,0,0,0.05); border: 1px solid #e2e8f0;">
          
          <!-- Header Banner -->
          <tr>
            <td align="center" style="background-color: #ef4444; padding: 30px 20px; color: #ffffff;">
              <h1 style="margin: 0; font-size: 24px; font-weight: 800; tracking: -0.025em; letter-spacing: 0.5px;">NeedTracker</h1>
              <p style="margin: 5px 0 0 0; font-size: 11px; font-weight: 700; tracking: 0.1em; text-transform: uppercase; opacity: 0.85;">Donation Management Platform</p>
            </td>
          </tr>
          
          <!-- Body Content -->
          <tr>
            <td style="padding: 40px 30px;">
              <p style="margin: 0 0 20px 0; font-size: 16px; font-weight: 700; color: #0f172a;">Dear {user_first_name},</p>
              
              <!-- Highlight Box -->
              <div style="background-color: #fef2f2; border-left: 4px solid #ef4444; padding: 20px; border-radius: 8px; margin-bottom: 25px;">
                <p style="margin: 0; font-size: 15px; color: #991b1b; font-weight: 500; line-height: 1.5;">
                  We regret to inform you that your request to register as an Organization Administrator on the NeedTracker platform has been reviewed and rejected by the System Administrator.
                </p>
              </div>

              <!-- Rejection Reason Section -->
              <h3 style="font-size: 14px; font-weight: 700; text-transform: uppercase; color: #991b1b; margin: 0 0 10px 0; letter-spacing: 0.5px;">Rejection Reason</h3>
              <div style="background-color: #fdf2f8; border: 1px dashed #f472b6; border-radius: 8px; padding: 15px; margin-bottom: 25px; font-size: 14px; color: #831843; font-weight: 600;">
                {reason}
              </div>

              <!-- Details Section -->
              <h3 style="font-size: 14px; font-weight: 700; text-transform: uppercase; color: #475569; margin: 0 0 10px 0; letter-spacing: 0.5px;">Rejection Details</h3>
              <table border="0" cellpadding="0" cellspacing="0" width="100%" style="background-color: #f8fafc; border-radius: 8px; padding: 15px; margin-bottom: 25px; border: 1px solid #f1f5f9; font-size: 14px;">
                <tr>
                  <td style="padding: 4px 0; color: #64748b; font-weight: 600; width: 150px;">Username:</td>
                  <td style="padding: 4px 0; color: #334155;">{user_username}</td>
                </tr>
                <tr>
                  <td style="padding: 4px 0; color: #64748b; font-weight: 600;">Email:</td>
                  <td style="padding: 4px 0; color: #334155;">{user_email}</td>
                </tr>
                <tr>
                  <td style="padding: 4px 0; color: #64748b; font-weight: 600;">Requested Org:</td>
                  <td style="padding: 4px 0; color: #334155;">{user_org_name}</td>
                </tr>
                <tr>
                  <td style="padding: 4px 0; color: #64748b; font-weight: 600;">Organization Type:</td>
                  <td style="padding: 4px 0; color: #334155;">{user_org_type}</td>
                </tr>
                <tr>
                  <td style="padding: 4px 0; color: #64748b; font-weight: 600;">Rejection Date:</td>
                  <td style="padding: 4px 0; color: #334155;">{rejection_time.strftime('%B %d, %Y at %I:%M %p')} (Asia/Colombo)</td>
                </tr>
              </table>

              <!-- What Happens Next Section -->
              <h3 style="font-size: 14px; font-weight: 700; text-transform: uppercase; color: #475569; margin: 0 0 10px 0; letter-spacing: 0.5px;">What Happens Next?</h3>
              <ul style="margin: 0 0 25px 0; padding-left: 20px; font-size: 14px; color: #475569; line-height: 1.6;">
                <li style="margin-bottom: 8px;">You can re-register on the platform after addressing the rejection reason above.</li>
                <li style="margin-bottom: 8px;">Your previous registration request data has been cleared from the active lookup list to allow you to reuse the same username/email.</li>
                <li style="margin-bottom: 8px;">If you believe this was an error or would like to appeal, please contact the support team.</li>
              </ul>

              <!-- Action Button -->
              <div style="text-align: center; margin: 30px 0 10px 0;">
                <a href="{frontend_url}" style="background-color: #64748b; color: #ffffff; padding: 12px 30px; border-radius: 8px; font-size: 14px; font-weight: bold; text-decoration: none; display: inline-block;">Return to NeedTracker</a>
              </div>

              <p style="margin: 25px 0 0 0; font-size: 14px; color: #64748b;">
                Thank you for your interest in joining NeedTracker.<br>
                <strong>The NeedTracker Team</strong>
              </p>
            </td>
          </tr>
          
          <!-- Footer -->
          <tr>
            <td align="center" style="background-color: #f8fafc; padding: 25px; border-top: 1px solid #f1f5f9; color: #94a3b8; font-size: 11px;">
              <p style="margin: 0 0 5px 0;">This is an automatically generated email from NeedTracker.</p>
              <p style="margin: 0;">&copy; 2026 NeedTracker. All rights reserved.</p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>
"""
            
            send_mail(
                subject=email_subject,
                message=email_message,
                from_email=settings.DEFAULT_FROM_EMAIL,
                recipient_list=[user_email],
                fail_silently=False,
                html_message=html_message
            )
            email_sent = True
        except Exception as e:
            email_sent = False
            logger.error(f"Failed to send rejection email to {user_email}: {e}", exc_info=True)
        
        # Mark user as REJECTED without modifying their username or email
        user.approval_status = 'REJECTED'
        user.rejection_reason = reason
        user.approval_decided_at = timezone.now()
        user.approval_decided_by = request.user
        user.username = user_username
        user.email = user_email
        user.save()
        
        return Response({
            'message': 'Org admin registration request rejected.',
            'email_sent': email_sent,
            'user': AdminApprovalSerializer(user).data
        }, status=status.HTTP_200_OK)
    
    @action(detail=False, methods=['get'])
    def approved_list(self, request):
        """List all approved org admins"""
        approved_users = User.objects.filter(
            role='ORG_ADMIN',
            approval_status='APPROVED'
        ).select_related('requested_organization', 'organization')
        
        serializer = AdminApprovalSerializer(approved_users, many=True)
        return Response(serializer.data)
    
    @action(detail=False, methods=['get'])
    def rejected_list(self, request):
        """List all rejected org admin requests"""
        rejected_users = User.objects.filter(
            role='ORG_ADMIN',
            approval_status='REJECTED'
        ).select_related('requested_organization')
        
        serializer = AdminApprovalSerializer(rejected_users, many=True)
        return Response(serializer.data)

# 5. Donation ViewSet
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
        donations = Donation.objects.all().order_by('-created_at')
        data = []
        for donation in donations:
            data.append({
                'id': donation.id,
                'status': donation.status,
                'donor_type': donation.donor_type,
                'donor_name': donation.donor_name,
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
        if self.action in ['create', 'list', 'retrieve', 'cancel', 'update', 'partial_update']:
            return [IsAuthenticated()]
        return [IsAdminUser()]
    
    def perform_create(self, serializer):
        """Automatically set the donor to the current user if they're authenticated"""
        donation = serializer.save(donor=self.request.user) if self.request.user.is_authenticated else serializer.save()
        
        # Notify organization admins of the new pledge
        try:
            org = donation.need_item.section.organization
            for admin in org.admins.all():
                Notification.objects.create(
                    recipient=admin,
                    sender=donation.donor if donation.donor else None,
                    notification_type='PLEDGE_CREATED',
                    title='New Donation Pledge Received',
                    message=f"A new pledge of {donation.quantity} {donation.need_item.unit}(s) of '{donation.need_item.name}' has been registered for your organization.",
                    action_url=f"/admin/donations?donation={donation.id}"
                )
        except Exception as e:
            print(f"[Notifications] Error creating pledge notification: {e}")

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
        from django.core.mail import send_mail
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
        quantity = donation.quantity
        unit = donation.need_item.unit
        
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
            subject = "Donation Confirmed: {} – NeedTracker".format(org_name)
            message = (
                "Dear {donor_name},\n\n"
                "Great news! Your donation pledge of {quantity} {unit}(s) of '{need_name}' for {section_name} "
                "has been confirmed by the administrators at {org_name}.\n\n"
                "They are now expecting your contribution. Please arrange the delivery "
                "as per the guidelines provided by the organization.\n\n"
                "Thank you for your generous support. Your contribution makes a real difference!\n\n"
                "— The NeedTracker Team"
            ).format(
                donor_name=donor_name,
                quantity=quantity,
                unit=unit,
                need_name=need_name,
                section_name=section_name,
                org_name=org_name
            )
            
            theme_color = "#10b981"
            box_bg = "#ecfdf5"
            box_text_color = "#065f46"
            headline_text = f"Great news! Your donation pledge of <strong>{quantity} {unit}(s)</strong> of <strong>'{need_name}'</strong> for <strong>{section_name}</strong> has been confirmed by the administrators at <strong>{org_name}</strong>."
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
            subject = "Donation Cancelled: {} – NeedTracker".format(org_name)
            
            # Fetch up to 3 most important unfulfilled needs for this organization
            from django.db.models import F, Q, Sum, Case, When, Value, IntegerField
            from django.db.models.functions import Coalesce
            from .models import NeedItem
            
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
                    "If you are able to help with any of the above, please visit the NeedTracker platform to make a new pledge."
                ).format(org_name=org.name, needs_bullet_points=needs_bullet_points)
                
                # HTML needs rendering
                needs_rows_list = []
                for n in needs_qs:
                    priority_color = "#ef4444" if n.priority == "CRITICAL" else ("#f59e0b" if n.priority == "ESSENTIAL" else "#3b82f6")
                    needs_rows_list.append(
                        f"<tr>"
                        f"  <td style='padding: 10px 0; border-bottom: 1px solid #f1f5f9; font-weight: 600; color: #1e293b;'>{n.name}</td>"
                        f"  <td style='padding: 10px 0; border-bottom: 1px solid #f1f5f9; text-align: right;'>"
                        f"    <span style='background-color: {priority_color}10; color: {priority_color}; font-size: 10px; font-weight: bold; padding: 3px 8px; border-radius: 4px; text-transform: uppercase; letter-spacing: 0.5px;'>{n.get_priority_display()}</span>"
                        f"    <span style='font-size: 12px; color: #64748b; margin-left: 8px;'>for {n.section.name}</span>"
                        f"  </td>"
                        f"</tr>"
                    )
                needs_table_rows = "".join(needs_rows_list)
                
                important_needs_html = (
                    f"<div style='margin-top: 30px; border-top: 1px dashed #e2e8f0; padding-top: 25px;'>"
                    f"  <h4 style='margin: 0 0 15px 0; font-size: 13px; font-weight: 700; color: #0f172a; text-transform: uppercase; letter-spacing: 0.05em;'>Most Urgent Needs at {org_name}</h4>"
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
                    "We wanted to inform you that your donation pledge of {quantity} {unit}(s) of '{need_name}' for {section_name} "
                    "of {org_name} has been cancelled by you.\n\n"
                    "Reason for cancellation: {cancellation_reason}\n\n"
                    "We truly appreciate your willingness to help. Please check the NeedTracker platform "
                    "for other most important needs that you can support.{important_needs_str}\n\n"
                    "— The NeedTracker Team"
                ).format(
                    donor_name=donor_name,
                    quantity=quantity,
                    unit=unit,
                    need_name=need_name,
                    section_name=section_name,
                    org_name=org_name,
                    cancellation_reason=cancellation_reason_text,
                    important_needs_str=important_needs_str
                )
                headline_text = f"We wanted to inform you that your donation pledge of <strong>{quantity} {unit}(s)</strong> of <strong>'{need_name}'</strong> for <strong>{section_name}</strong> of <strong>{org_name}</strong> has been cancelled by you."
            else:
                message = (
                    "Dear {donor_name},\n\n"
                    "We wanted to inform you that your donation pledge of {quantity} {unit}(s) of '{need_name}' for {section_name} "
                    "has been cancelled by the administrators at {org_name}.\n\n"
                    "Reason for cancellation: {cancellation_reason}\n\n"
                    "We truly appreciate your willingness to help. Please check the NeedTracker platform "
                    "for other most important needs that you can support.{important_needs_str}\n\n"
                    "— The NeedTracker Team"
                ).format(
                    donor_name=donor_name,
                    quantity=quantity,
                    unit=unit,
                    need_name=need_name,
                    section_name=section_name,
                    org_name=org_name,
                    cancellation_reason=cancellation_reason_text,
                    important_needs_str=important_needs_str
                )
                headline_text = f"We wanted to inform you that your donation pledge of <strong>{quantity} {unit}(s)</strong> of <strong>'{need_name}'</strong> for <strong>{section_name}</strong> has been cancelled by the administrators at <strong>{org_name}</strong>."
            
            theme_color = "#ef4444"
            box_bg = "#fef2f2"
            box_text_color = "#991b1b"
            extra_sections = (
                f"<div style='margin-bottom: 25px;'>"
                f"  <span style='font-size: 11px; font-weight: bold; color: #ef4444; letter-spacing: 0.05em; text-transform: uppercase; display: block; margin-bottom: 8px;'>Reason for Cancellation</span>"
                f"  <div style='background-color: #f8fafc; border: 1px solid #e2e8f0; padding: 15px; border-radius: 8px; font-style: italic; color: #475569; font-size: 14px;'>"
                f"    \"{cancellation_reason_text}\""
                f"  </div>"
                f"</div>"
                f"<p style='margin: 0 0 20px 0; font-size: 14px; color: #475569;'>"
                f"  We truly appreciate your willingness to help. Please check the NeedTracker platform for other most important needs that you can support."
                f"</p>"
                f"{important_needs_html}"
            )
            
        elif action == 'receive':
            subject = "Donation Received: Thank You! – NeedTracker"
            message = (
                "Dear {donor_name},\n\n"
                "We are pleased to inform you that your donation of {quantity} {unit}(s) of '{need_name}' "
                "has been safely received by the team at {org_name}.\n\n"
                "Your generous support helps us continue our services and fulfill critical needs. We truly "
                "appreciate your contribution!\n\n"
                "A receipt and confirmation of delivery has been logged in the NeedTracker platform.\n\n"
                "— The NeedTracker Team"
            ).format(
                donor_name=donor_name,
                quantity=quantity,
                unit=unit,
                need_name=need_name,
                section_name=section_name,
                org_name=org_name
            )
            
            theme_color = "#8b5cf6"
            box_bg = "#f5f3ff"
            box_text_color = "#5b21b6"
            headline_text = f"We are pleased to inform you that your donation of <strong>{quantity} {unit}(s)</strong> of <strong>'{need_name}'</strong> has been safely received by the team at <strong>{org_name}</strong>."
            extra_sections = (
                f"<p style='margin: 0 0 20px 0; font-size: 14px; color: #475569;'>"
                f"Your generous support helps us continue our services and fulfill critical needs. We truly appreciate your contribution!"
                f"</p>"
                f"<p style='margin: 0 0 25px 0; font-size: 14px; color: #475569;'>"
                f"A receipt and confirmation of delivery has been logged in the NeedTracker platform."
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
              <h1 style="margin: 0; font-size: 24px; font-weight: 800; tracking: -0.025em; letter-spacing: 0.5px;">NeedTracker</h1>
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
                <strong>The NeedTracker Team</strong>
              </p>
            </td>
          </tr>
          
          <!-- Footer -->
          <tr>
            <td align="center" style="background-color: #f8fafc; padding: 25px; border-top: 1px solid #f1f5f9; color: #94a3b8; font-size: 11px;">
              <p style="margin: 0 0 5px 0;">This is an automatically generated email from NeedTracker.</p>
              <p style="margin: 0;">&copy; 2026 NeedTracker. All rights reserved.</p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>
""".format(
            subject=subject,
            theme_color=theme_color,
            donor_name=donor_name,
            box_bg=box_bg,
            box_text_color=box_text_color,
            headline_text=headline_text,
            extra_sections=extra_sections
        )
            
        try:
            send_mail(
                subject=subject,
                message=message,
                from_email=settings.DEFAULT_FROM_EMAIL,
                recipient_list=[donor_email],
                fail_silently=False,
                html_message=html_message
            )
        except Exception as e:
            print(f"Failed to send donation {action} email to {donor_email}: {str(e)}")
    
    @action(detail=True, methods=['post'])
    def confirm(self, request, pk=None):
        """Confirm a donation and update the NeedItem's quantity_received. 
        When need reaches 100% fulfillment, automatically mark all confirmed donations as FULFILLED"""
        donation = self.get_object()
        if donation.status == 'PENDING':
            need_item = donation.need_item
            
            # Read confirmed quantity (defaults to full amount)
            confirmed_quantity = int(request.data.get('confirmed_quantity', donation.quantity))
            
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
                        message=f"Your pledge of {donation.quantity} {donation.need_item.unit}(s) of '{donation.need_item.name}' has been verified and confirmed by {donation.need_item.section.organization.name}.",
                        action_url=f"/?donation={donation.id}"
                    )
                except Exception as e:
                    print(f"[Notifications] Error creating confirm notification: {e}")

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
                            message=f"Donor {donation.donor.username} has cancelled their pledge of {donation.quantity} {donation.need_item.unit}(s) of '{donation.need_item.name}'.{reason_str}",
                            action_url=f"/admin/donations?donation={donation.id}"
                        )
                except Exception as e:
                    print(f"[Notifications] Error creating donor cancel notification: {e}")
            # If admin cancels, notify donor
            else:
                if donation.donor:
                    try:
                        Notification.objects.create(
                            recipient=donation.donor,
                            sender=request.user,
                            notification_type='PLEDGE_CANCELLED',
                            title='Donation Pledge Cancelled by Hospital',
                            message=f"Your pledge of {donation.quantity} {donation.need_item.unit}(s) of '{donation.need_item.name}' has been cancelled by the organization. Reason: {reason}",
                            action_url=f"/?donation={donation.id}"
                        )
                    except Exception as e:
                        print(f"[Notifications] Error creating admin cancel notification: {e}")
            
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
                        message=f"Thank you! Your donation of {donation.quantity} {donation.need_item.unit}(s) of '{donation.need_item.name}' has been successfully received by the team at {donation.need_item.section.organization.name}.",
                        action_url=f"/?donation={donation.id}"
                    )
                except Exception as e:
                    print(f"[Notifications] Error creating received notification: {e}")
            
            # Send physical receipt email to donor
            self._send_donation_email(donation, 'receive')
            
            return Response({'status': 'Donation marked as received'}, status=status.HTTP_200_OK)
        return Response({'status': 'Only confirmed donations can be marked as received'}, status=status.HTTP_400_BAD_REQUEST)


@api_view(['GET'])
@permission_classes([AllowAny])
def system_stats(request):
    """
    Get system-wide statistics for the landing page.
    """
    # 1. Count unique provinces covered
    district_to_province = {
        # Western
        'colombo': 'Western', 'gampaha': 'Western', 'kalutara': 'Western',
        # Central
        'kandy': 'Central', 'matale': 'Central', 'nuwara eliya': 'Central',
        # Southern
        'galle': 'Southern', 'matara': 'Southern', 'hambantota': 'Southern',
        # Northern
        'jaffna': 'Northern', 'kilinochchi': 'Northern', 'mannar': 'Northern',
        'mullaitivu': 'Northern', 'vavuniya': 'Northern',
        # Eastern
        'trincomalee': 'Eastern', 'batticaloa': 'Eastern', 'ampara': 'Eastern',
        # North Western
        'kurunegala': 'North Western', 'puttalam': 'North Western',
        # North Central
        'anuradhapura': 'North Central', 'polonnaruwa': 'North Central',
        # Uva
        'badulla': 'Uva', 'moneragala': 'Uva',
        # Sabaragamuwa
        'ratnapura': 'Sabaragamuwa', 'kegalle': 'Sabaragamuwa'
    }
    
    provinces = {
        'western', 'central', 'southern', 'northern', 'eastern', 
        'north western', 'north central', 'uva', 'sabaragamuwa'
    }

    districts = Organization.objects.values_list('district', flat=True).distinct()
    unique_provinces = set()
    for d in districts:
        if d:
            d_norm = d.strip().lower()
            if d_norm in district_to_province:
                unique_provinces.add(district_to_province[d_norm])
            elif d_norm in provinces:
                unique_provinces.add(d.strip().title())
            else:
                unique_provinces.add(d.strip().title())
                
    provinces_count = len(unique_provinces)
    
    # 2. Count verified hospitals (organizations)
    verified_hospitals = Organization.objects.count()
    
    # 3. Count unique active donors (registered donors + unique direct donors in donations)
    registered_donors = set(User.objects.filter(role='DONOR').values_list('id', flat=True))
    linked_donors = set(Donation.objects.filter(donor__isnull=False).values_list('donor_id', flat=True))
    try:
        guest_donors = set(Donation.objects.filter(donor__isnull=True).exclude(
            donor_email='', donor_name='', donor_organization='', organization_email='', organization_name=''
        ).values_list('donor_email', 'donor_name', 'donor_organization', 'organization_email', 'organization_name'))
    except Exception:
        guest_donors = set(Donation.objects.filter(donor__isnull=True).exclude(
            donor_email='', donor_name='', donor_organization=''
        ).values_list('donor_email', 'donor_name', 'donor_organization'))
    
    donors_count = len(registered_donors | linked_donors) + len(guest_donors)
    if donors_count == 0 and User.objects.filter(role='DONOR').exists():
        donors_count = User.objects.filter(role='DONOR').count()
    
    # 4. Calculate delivery success rate based on real platform donations
    fulfilled = Donation.objects.filter(status='FULFILLED').count()
    
    # Filter out cancellations that are NOT donor delivery failures (e.g. surplus, met by other means, duplicate)
    from django.db.models import Q
    cancelled_failures = Donation.objects.filter(status='CANCELLED').exclude(
        Q(cancellation_reason__icontains='surplus') |
        Q(cancellation_reason__icontains='exceeding') |
        Q(cancellation_reason__icontains='already met') |
        Q(cancellation_reason__icontains='already fulfilled') |
        Q(cancellation_reason__icontains='no longer needed') |
        Q(cancellation_reason__icontains='change in requirement') |
        Q(cancellation_reason__icontains='duplicate')
    ).count()
    
    total_relevant = fulfilled + cancelled_failures
    if total_relevant > 0:
        delivery_success_rate = round((fulfilled / total_relevant) * 100)
    else:
        delivery_success_rate = 100 if Donation.objects.exists() else 100
        
    # 5. Monthly donation volume trends for the last 6 calendar months
    from django.db.models import Sum
    now = timezone.now()
    monthly_trends = []
    for i in range(5, -1, -1):
        year = now.year
        month = now.month - i
        while month <= 0:
            month += 12
            year -= 1
        
        month_start = timezone.datetime(year, month, 1, tzinfo=timezone.get_current_timezone())
        if month == 12:
            next_month_start = timezone.datetime(year + 1, 1, 1, tzinfo=timezone.get_current_timezone())
        else:
            next_month_start = timezone.datetime(year, month + 1, 1, tzinfo=timezone.get_current_timezone())
            
        month_label = month_start.strftime('%b')
        
        # Count of pledged donations in this month across all registered donors
        pledged_count = Donation.objects.filter(
            created_at__gte=month_start,
            created_at__lt=next_month_start
        ).count()
        
        # Count of fulfilled donations in this month across all registered donors
        fulfilled_count = Donation.objects.filter(
            status='FULFILLED',
            created_at__gte=month_start,
            created_at__lt=next_month_start
        ).count()
        
        monthly_trends.append({
            'month': month_label,
            'donations': pledged_count,
            'fulfilled': fulfilled_count
        })

    return Response({
        'provinces_covered': provinces_count,
        'verified_hospitals': verified_hospitals,
        'donors_onboarded': donors_count,
        'delivery_success_rate': delivery_success_rate,
        'monthly_trends': monthly_trends,
    })


# 6. Notification ViewSet
class NotificationViewSet(viewsets.ModelViewSet):
    serializer_class = NotificationSerializer
    permission_classes = [IsAuthenticated]
    pagination_class = None

    def get_queryset(self):
        return Notification.objects.filter(recipient=self.request.user).order_by('-created_at')

    def perform_create(self, serializer):
        serializer.save(recipient=self.request.user)

    @action(detail=True, methods=['post', 'patch'])
    def mark_as_read(self, request, pk=None):
        notification = self.get_object()
        if not notification.is_read:
            notification.is_read = True
            notification.read_at = timezone.now()
            notification.save()
        return Response({'status': 'notification marked as read'}, status=status.HTTP_200_OK)

    @action(detail=False, methods=['post'])
    def mark_all_as_read(self, request):
        unread_notifications = Notification.objects.filter(recipient=request.user, is_read=False)
        unread_notifications.update(is_read=True, read_at=timezone.now())
        return Response({'status': 'all notifications marked as read'}, status=status.HTTP_200_OK)

    @action(detail=False, methods=['post', 'delete'])
    def clear_all(self, request):
        Notification.objects.filter(recipient=request.user).delete()
        return Response({'status': 'all notifications cleared'}, status=status.HTTP_200_OK)

    @action(detail=False, methods=['post'], permission_classes=[IsSystemAdminUser])
    def broadcast(self, request):
        audience = request.data.get('audience', 'ALL')
        title = request.data.get('title', '')
        message = request.data.get('message', '')

        if not title or not message:
            return Response({'error': 'Title and message are required'}, status=status.HTTP_400_BAD_REQUEST)

        users = User.objects.filter(is_active=True)
        if audience == 'ORG_ADMIN':
            users = users.filter(role='ORG_ADMIN')
        elif audience == 'DONOR':
            users = users.filter(role='DONOR')
        elif audience == 'ALL':
            users = users.filter(role__in=['ORG_ADMIN', 'DONOR'])
        else:
            return Response({'error': 'Invalid audience'}, status=status.HTTP_400_BAD_REQUEST)

        notifications = [
            Notification(
                recipient=user,
                sender=request.user,
                notification_type='SYSTEM_BROADCAST',
                title=title,
                message=message,
                action_url='#'
            ) for user in users
        ]
        
        Notification.objects.bulk_create(notifications)
        return Response({'status': f'Broadcast sent to {len(notifications)} users'}, status=status.HTTP_200_OK)


# 7. NewsBroadcast ViewSet
class NewsBroadcastViewSet(viewsets.ModelViewSet):
    queryset = NewsBroadcast.objects.select_related('created_by').all().order_by('-created_at')
    serializer_class = NewsBroadcastSerializer
    parser_classes = [MultiPartParser, FormParser, JSONParser]
    pagination_class = None

    def get_permissions(self):
        if self.action in ['latest_popup', 'latest_popup_underscore']:
            return [AllowAny()]
        return [IsSystemAdminUser()]

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data, context={'request': request})
        serializer.is_valid(raise_exception=True)
        broadcast = serializer.save(created_by=request.user)

        # Create in-app notifications for target audience so the bell menu also shows the news post
        try:
            audience = broadcast.audience or 'ALL'
            users_qs = User.objects.filter(is_active=True)
            if audience == 'ORG_ADMIN':
                users_qs = users_qs.filter(role='ORG_ADMIN')
            elif audience == 'DONOR':
                users_qs = users_qs.filter(role='DONOR')
            else:
                users_qs = users_qs.filter(role__in=['ORG_ADMIN', 'DONOR'])

            action_url = broadcast.cta_link if broadcast.cta_link else '/needs'
            notifications = [
                Notification(
                    recipient=u,
                    sender=request.user,
                    notification_type='SYSTEM_BROADCAST',
                    title=broadcast.title[:150],
                    message=broadcast.content,
                    action_url=action_url,
                )
                for u in users_qs
            ]
            if notifications:
                Notification.objects.bulk_create(notifications)
        except Exception as notif_err:
            logger.warning(f"[NewsBroadcast] Failed creating in-app notifications: {notif_err}")

        # Queue HTML emails to all registered donors if send_email is True
        emails_queued = 0
        if broadcast.send_email:
            donor_emails = list(
                User.objects.filter(is_active=True, role='DONOR')
                .exclude(email__isnull=True)
                .exclude(email__exact='')
                .values_list('email', flat=True)
                .distinct()
            )
            emails_queued = len(donor_emails)
            broadcast.emails_queued = emails_queued
            broadcast.save(update_fields=['emails_queued'])

            serialized_data = self.get_serializer(broadcast, context={'request': request}).data
            resolved_img = serialized_data.get('imageUrl', '') or broadcast.image_url

            send_broadcast_emails_async(
                recipient_emails=donor_emails,
                title=broadcast.title,
                category=broadcast.category,
                content=broadcast.content,
                image_url=resolved_img,
                cta_text=broadcast.cta_text,
                cta_link=broadcast.cta_link,
            )

        out_serializer = self.get_serializer(broadcast, context={'request': request})
        return Response(out_serializer.data, status=status.HTTP_201_CREATED)

    @action(detail=False, methods=['get'], url_path='latest-popup', permission_classes=[AllowAny])
    def latest_popup(self, request):
        latest = (
            NewsBroadcast.objects.filter(is_active=True, show_popup=True)
            .order_by('-created_at')
            .first()
        )
        if not latest:
            return Response(None, status=status.HTTP_200_OK)
        serializer = self.get_serializer(latest, context={'request': request})
        return Response(serializer.data, status=status.HTTP_200_OK)

    @action(detail=False, methods=['get'], url_path='latest_popup', permission_classes=[AllowAny])
    def latest_popup_underscore(self, request):
        return self.latest_popup(request)


# ==============================================================================
# 8. COMMUNITY ISSUE & IMPROVEMENT REPORTS (Anti-Bot + Image Compression + TTL)
# ==============================================================================

def _get_client_ip(request):
    x_forwarded_for = request.META.get('HTTP_X_FORWARDED_FOR')
    if x_forwarded_for:
        return x_forwarded_for.split(',')[0].strip()
    return request.META.get('REMOTE_ADDR', '0.0.0.0')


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
        return f"throttle_issue_burst_{_hash_ip(_get_client_ip(request))}"


class IssueReportAnonHourlyThrottle(SimpleRateThrottle):
    scope = 'issue_report_anon_hourly'
    rate = '5/hour'

    def get_cache_key(self, request, view):
        if request.method != 'POST':
            return None
        if request.user and request.user.is_authenticated:
            return None
        return f"throttle_issue_hour_{_hash_ip(_get_client_ip(request))}"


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
            qs = qs.filter(
                Q(title__icontains=search_param)
                | Q(message__icontains=search_param)
                | Q(location_detail__icontains=search_param)
                | Q(reporter_name__icontains=search_param)
                | Q(organization__name__icontains=search_param)
                | Q(reference_code__icontains=search_param)
            )

        return qs

    @action(detail=False, methods=['get'], url_path='challenge', permission_classes=[AllowAny])
    def challenge(self, request):
        """Return a signed HMAC challenge token + simple math question for guest anti-bot verification."""
        return Response(_generate_issue_challenge_token(), status=status.HTTP_200_OK)

    def create(self, request, *args, **kwargs):
        _lazy_purge_expired_issues_async()

        is_authenticated = bool(request.user and request.user.is_authenticated)
        client_ip = _get_client_ip(request)
        ip_hash = _hash_ip(client_ip)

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
                pass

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
                    pass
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
                pass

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


@api_view(['GET', 'PATCH', 'PUT'])
@permission_classes([AllowAny])
def platform_theme(request):
    """
    Global platform color palette endpoint.
    - GET: Publicly readable by all visitors/roles so everyone receives the Admin-selected theme.
    - PATCH/PUT: Strictly restricted to authenticated System Admins (role == 'ADMIN').
    """
    theme = PlatformTheme.get_current()

    if request.method == 'GET':
        serializer = PlatformThemeSerializer(theme)
        response = Response(serializer.data, status=status.HTTP_200_OK)
        response['Cache-Control'] = 'no-store, no-cache, must-revalidate, max-age=0'
        return response

    if not request.user or not request.user.is_authenticated:
        return Response(
            {'detail': 'Authentication credentials were not provided.'},
            status=status.HTTP_401_UNAUTHORIZED,
        )
    if getattr(request.user, 'role', None) != 'ADMIN':
        return Response(
            {'detail': 'Only System Admins can update the platform color palette.'},
            status=status.HTTP_403_FORBIDDEN,
        )

    serializer = PlatformThemeSerializer(
        theme,
        data=request.data,
        partial=(request.method == 'PATCH'),
    )
    serializer.is_valid(raise_exception=True)
    serializer.save(updated_by=request.user)
    response = Response(serializer.data, status=status.HTTP_200_OK)
    response['Cache-Control'] = 'no-store, no-cache, must-revalidate, max-age=0'
    return response




