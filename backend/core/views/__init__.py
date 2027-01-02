"""
The API views, one file per topic. core/urls.py imports them from here.
"""
from .accounts import (
    RegisterView,
    MeView,
    OrgAdminRegisterView,
    custom_login,
    forgot_password,
    reset_password,
    DonorUserViewSet,
)
from .approvals import AdminApprovalViewSet
from .documents import DocumentUploadViewSet
from .donations import DonationViewSet
from .issue_reports import CommunityIssueReportViewSet
from .notifications import NotificationViewSet, NewsBroadcastViewSet
from .organizations import OrganizationViewSet, SectionViewSet, NeedItemViewSet
from .platform_info import system_stats, platform_theme

__all__ = [
    "RegisterView",
    "MeView",
    "OrgAdminRegisterView",
    "custom_login",
    "forgot_password",
    "reset_password",
    "DonorUserViewSet",
    "AdminApprovalViewSet",
    "DocumentUploadViewSet",
    "DonationViewSet",
    "CommunityIssueReportViewSet",
    "NotificationViewSet",
    "NewsBroadcastViewSet",
    "OrganizationViewSet",
    "SectionViewSet",
    "NeedItemViewSet",
    "system_stats",
    "platform_theme",
]
