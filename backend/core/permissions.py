from rest_framework import permissions
from rest_framework.exceptions import PermissionDenied


def is_approved_admin(user) -> bool:
    """True for a system ADMIN, or for an ORG_ADMIN whose registration was approved."""
    if not user or not user.is_authenticated:
        return False
    role = getattr(user, 'role', None)
    if role == 'ADMIN':
        return True
    return role == 'ORG_ADMIN' and user.approval_status == 'APPROVED'


def ensure_can_manage_organization(user, organization) -> None:
    """
    Stop an ORG_ADMIN from creating or moving records in another organization.
    Object permissions only cover existing objects, so creates and moves need this check.
    """
    if getattr(user, 'role', None) == 'ADMIN':
        return
    if user.organization_id is None or organization.pk != user.organization_id:
        raise PermissionDenied('You can only manage your own organization.')


class IsAdminOrReadOnly(permissions.BasePermission):
    """
    Custom permission to only allow admins to edit objects.
    Read-only access for everyone else.
    ORG_ADMIN users can only edit their own organization's data.
    """
    def has_permission(self, request, view) -> bool:
        # Read permissions are allowed for any request
        if request.method in permissions.SAFE_METHODS:
            return True
        # Write permissions for system admins and approved org admins
        return is_approved_admin(request.user)

    def has_object_permission(self, request, view, obj) -> bool:
        # Read permissions are allowed for any request
        if request.method in permissions.SAFE_METHODS:
            return True
        
        # Check if user has role attribute
        if not hasattr(request.user, 'role'):
            return False
        
        # System admins can edit anything
        if request.user.role == 'ADMIN':
            return True
        
        # Org admins can only edit their own organization's data
        if request.user.role == 'ORG_ADMIN':
            # For Organization objects
            if obj.__class__.__name__ == 'Organization':
                return obj == request.user.organization
            # For Section, NeedItem, and other objects with organization reference
            elif hasattr(obj, 'organization'):
                return obj.organization == request.user.organization
            # For Section checking
            elif hasattr(obj, 'section') and hasattr(obj.section, 'organization'):
                return obj.section.organization == request.user.organization
        
        return False


class IsAdminUser(permissions.BasePermission):
    """Full access for ADMIN / approved ORG_ADMIN only."""
    def has_permission(self, request, view):
        return is_approved_admin(request.user)


class IsSystemAdminUser(permissions.BasePermission):
    """Full access for SYSTEM ADMIN only."""
    def has_permission(self, request, view):
        return request.user and request.user.is_authenticated and request.user.role == 'ADMIN'


class IsOrgAdminOfThisOrg(permissions.BasePermission):
    """ORG_ADMIN can only manage their own organization. ADMIN can manage all."""
    def has_permission(self, request, view):
        return is_approved_admin(request.user)

    def has_object_permission(self, request, view, obj):
        # ADMIN can access everything
        if request.user.role == 'ADMIN':
            return True
        # ORG_ADMIN can only access their own organization
        if request.user.role == 'ORG_ADMIN':
            return obj == request.user.organization
        return False
