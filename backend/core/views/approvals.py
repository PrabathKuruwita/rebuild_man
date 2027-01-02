"""System admins approve, reject and manage organization admins."""
import logging

from django.conf import settings
from django.contrib.auth import get_user_model
from django.utils import timezone
from django.utils.html import escape
from django.utils.timezone import localtime

from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from ..email_service import send_email_later
from ..models import Notification
from ..permissions import IsSystemAdminUser
from ..serializers import AdminApprovalSerializer

logger = logging.getLogger(__name__)
User = get_user_model()


class AdminApprovalViewSet(viewsets.ViewSet):
    """
    ViewSet for ADMIN users to review and approve/reject org admin registration requests.
    ORG_ADMIN users must never reach this, or they could approve themselves.
    """
    permission_classes = [IsSystemAdminUser]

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
        except Exception:
            logger.exception("Could not create the approval notification for user %s", user.pk)

        # Send approval email
        try:
            frontend_url = getattr(settings, 'FRONTEND_URL', 'http://localhost:3000')
            login_url = f"{frontend_url}/login"

            # Localize to Asia/Colombo timezone
            approval_time = localtime(user.approval_decided_at)

            email_subject = "Your ORG_ADMIN Registration Request Has Been Approved – NeedMap"
            email_message = (
                f"Dear {user.first_name or user.username},\n\n"
                f"Great news! Your request to register as an Organization Administrator has been approved by the NeedMap System Administrator.\n\n"
                f"--- APPROVAL DETAILS ---\n"
                f"Username: {user.username}\n"
                f"Email: {user.email}\n"
                f"Organization Name: {user.requested_organization_name or 'Not specified'}\n"
                f"Organization Type: {user.requested_organization_type or 'Not specified'}\n"
                f"Approval Date: {approval_time.strftime('%B %d, %Y at %I:%M %p')} (Asia/Colombo)\n"
                f"Approved By: System Admin\n\n"
                f"--- NEXT STEPS ---\n"
                f"1. Log in to your NeedMap account using your credentials\n"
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
                f"Welcome to NeedMap!\n"
                f"— The NeedMap Team"
            )

            html_message = f"""
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>{escape(email_subject)}</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f1f5f9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; color: #334155; line-height: 1.6;">
  <table border="0" cellpadding="0" cellspacing="0" width="100%" style="table-layout: fixed; background-color: #f1f5f9; padding: 40px 10px;">
    <tr>
      <td align="center">
        <table border="0" cellpadding="0" cellspacing="0" width="100%" style="max-width: 600px; background-color: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 10px 15px -3px rgba(0,0,0,0.05), 0 4px 6px -4px rgba(0,0,0,0.05); border: 1px solid #e2e8f0;">

          <!-- Header Banner -->
          <tr>
            <td align="center" style="background-color: #10b981; padding: 30px 20px; color: #ffffff;">
              <h1 style="margin: 0; font-size: 24px; font-weight: 800; tracking: -0.025em; letter-spacing: 0.5px;">NeedMap</h1>
              <p style="margin: 5px 0 0 0; font-size: 11px; font-weight: 700; tracking: 0.1em; text-transform: uppercase; opacity: 0.85;">Donation Management Platform</p>
            </td>
          </tr>

          <!-- Body Content -->
          <tr>
            <td style="padding: 40px 30px;">
              <p style="margin: 0 0 20px 0; font-size: 16px; font-weight: 700; color: #0f172a;">Dear {escape(user.first_name or user.username)},</p>

              <!-- Highlight Box -->
              <div style="background-color: #ecfdf5; border-left: 4px solid #10b981; padding: 20px; border-radius: 8px; margin-bottom: 25px;">
                <p style="margin: 0; font-size: 15px; color: #065f46; font-weight: 500; line-height: 1.5;">
                  Great news! Your request to register as an Organization Administrator for <strong>{escape(org_name)}</strong> has been approved by the NeedMap System Administrator.
                </p>
              </div>

              <!-- Details Section -->
              <h3 style="font-size: 14px; font-weight: 700; text-transform: uppercase; color: #475569; margin: 0 0 10px 0; letter-spacing: 0.5px;">Approval Details</h3>
              <table border="0" cellpadding="0" cellspacing="0" width="100%" style="background-color: #f8fafc; border-radius: 8px; padding: 15px; margin-bottom: 25px; border: 1px solid #f1f5f9; font-size: 14px;">
                <tr>
                  <td style="padding: 4px 0; color: #64748b; font-weight: 600; width: 140px;">Username:</td>
                  <td style="padding: 4px 0; color: #334155;">{escape(user.username)}</td>
                </tr>
                <tr>
                  <td style="padding: 4px 0; color: #64748b; font-weight: 600;">Email:</td>
                  <td style="padding: 4px 0; color: #334155;">{escape(user.email)}</td>
                </tr>
                <tr>
                  <td style="padding: 4px 0; color: #64748b; font-weight: 600;">Organization:</td>
                  <td style="padding: 4px 0; color: #334155;">{escape(user.requested_organization_name or 'Not specified')}</td>
                </tr>
                <tr>
                  <td style="padding: 4px 0; color: #64748b; font-weight: 600;">Org Type:</td>
                  <td style="padding: 4px 0; color: #334155;">{escape(user.requested_organization_type or 'Not specified')}</td>
                </tr>
                <tr>
                  <td style="padding: 4px 0; color: #64748b; font-weight: 600;">Approval Date:</td>
                  <td style="padding: 4px 0; color: #334155;">{approval_time.strftime('%B %d, %Y at %I:%M %p')} (Asia/Colombo)</td>
                </tr>
              </table>

              <!-- Next Steps Section -->
              <h3 style="font-size: 14px; font-weight: 700; text-transform: uppercase; color: #475569; margin: 0 0 10px 0; letter-spacing: 0.5px;">Next Steps</h3>
              <ol style="margin: 0 0 25px 0; padding-left: 20px; font-size: 14px; color: #475569; line-height: 1.6;">
                <li style="margin-bottom: 8px;">Log in to your NeedMap account using your credentials.</li>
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
                <a href="{login_url}" style="background-color: #10b981; color: #ffffff; padding: 12px 30px; border-radius: 8px; font-size: 14px; font-weight: bold; text-decoration: none; display: inline-block; box-shadow: 0 4px 6px -1px rgba(16, 185, 129, 0.2);">Log In to NeedMap</a>
              </div>

              <p style="margin: 25px 0 0 0; font-size: 14px; color: #64748b;">
                Welcome to NeedMap!<br>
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
"""

            send_email_later(email_subject, email_message, user.email, html_message)
        except Exception:
            logger.exception("Could not write the approval email for user %s", user.pk)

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

        # Write the email
        frontend_url = getattr(settings, 'FRONTEND_URL', 'http://localhost:3000')

        # Localize to Asia/Colombo timezone
        rejection_time = localtime(timezone.now())

        email_subject = "Your ORG_ADMIN Registration Request Has Been Rejected – NeedMap"
        email_message = (
            f"Dear {user_first_name},\n\n"
            f"We regret to inform you that your request to register as an Organization Administrator on the NeedMap platform has been reviewed and rejected by the System Administrator.\n\n"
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
            f"If you have any questions or would like to appeal this decision, please reach out to the NeedMap support team.\n"
            f"Platform: {frontend_url}\n\n"
            f"We appreciate your interest in joining the NeedMap platform.\n"
            f"— The NeedMap Team"
        )

        html_message = f"""
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>{escape(email_subject)}</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f1f5f9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; color: #334155; line-height: 1.6;">
  <table border="0" cellpadding="0" cellspacing="0" width="100%" style="table-layout: fixed; background-color: #f1f5f9; padding: 40px 10px;">
    <tr>
      <td align="center">
        <table border="0" cellpadding="0" cellspacing="0" width="100%" style="max-width: 600px; background-color: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 10px 15px -3px rgba(0,0,0,0.05), 0 4px 6px -4px rgba(0,0,0,0.05); border: 1px solid #e2e8f0;">

          <!-- Header Banner -->
          <tr>
            <td align="center" style="background-color: #ef4444; padding: 30px 20px; color: #ffffff;">
              <h1 style="margin: 0; font-size: 24px; font-weight: 800; tracking: -0.025em; letter-spacing: 0.5px;">NeedMap</h1>
              <p style="margin: 5px 0 0 0; font-size: 11px; font-weight: 700; tracking: 0.1em; text-transform: uppercase; opacity: 0.85;">Donation Management Platform</p>
            </td>
          </tr>

          <!-- Body Content -->
          <tr>
            <td style="padding: 40px 30px;">
              <p style="margin: 0 0 20px 0; font-size: 16px; font-weight: 700; color: #0f172a;">Dear {escape(user_first_name)},</p>

              <!-- Highlight Box -->
              <div style="background-color: #fef2f2; border-left: 4px solid #ef4444; padding: 20px; border-radius: 8px; margin-bottom: 25px;">
                <p style="margin: 0; font-size: 15px; color: #991b1b; font-weight: 500; line-height: 1.5;">
                  We regret to inform you that your request to register as an Organization Administrator on the NeedMap platform has been reviewed and rejected by the System Administrator.
                </p>
              </div>

              <!-- Rejection Reason Section -->
              <h3 style="font-size: 14px; font-weight: 700; text-transform: uppercase; color: #991b1b; margin: 0 0 10px 0; letter-spacing: 0.5px;">Rejection Reason</h3>
              <div style="background-color: #fdf2f8; border: 1px dashed #f472b6; border-radius: 8px; padding: 15px; margin-bottom: 25px; font-size: 14px; color: #831843; font-weight: 600;">
                {escape(reason)}
              </div>

              <!-- Details Section -->
              <h3 style="font-size: 14px; font-weight: 700; text-transform: uppercase; color: #475569; margin: 0 0 10px 0; letter-spacing: 0.5px;">Rejection Details</h3>
              <table border="0" cellpadding="0" cellspacing="0" width="100%" style="background-color: #f8fafc; border-radius: 8px; padding: 15px; margin-bottom: 25px; border: 1px solid #f1f5f9; font-size: 14px;">
                <tr>
                  <td style="padding: 4px 0; color: #64748b; font-weight: 600; width: 150px;">Username:</td>
                  <td style="padding: 4px 0; color: #334155;">{escape(user_username)}</td>
                </tr>
                <tr>
                  <td style="padding: 4px 0; color: #64748b; font-weight: 600;">Email:</td>
                  <td style="padding: 4px 0; color: #334155;">{escape(user_email)}</td>
                </tr>
                <tr>
                  <td style="padding: 4px 0; color: #64748b; font-weight: 600;">Requested Org:</td>
                  <td style="padding: 4px 0; color: #334155;">{escape(user_org_name)}</td>
                </tr>
                <tr>
                  <td style="padding: 4px 0; color: #64748b; font-weight: 600;">Organization Type:</td>
                  <td style="padding: 4px 0; color: #334155;">{escape(user_org_type)}</td>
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
                <a href="{frontend_url}" style="background-color: #64748b; color: #ffffff; padding: 12px 30px; border-radius: 8px; font-size: 14px; font-weight: bold; text-decoration: none; display: inline-block;">Return to NeedMap</a>
              </div>

              <p style="margin: 25px 0 0 0; font-size: 14px; color: #64748b;">
                Thank you for your interest in joining NeedMap.<br>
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
"""

        # Mark user as REJECTED without modifying their username or email
        user.approval_status = 'REJECTED'
        user.rejection_reason = reason
        user.approval_decided_at = timezone.now()
        user.approval_decided_by = request.user
        user.username = user_username
        user.email = user_email
        user.save()

        send_email_later(email_subject, email_message, user_email, html_message)

        return Response({
            'message': 'Org admin registration request rejected.',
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
