"""
Custom permissions for the authentication app.
"""

from rest_framework.permissions import BasePermission


class IsSuperAdmin(BasePermission):
    """
    Allows access only to super admins.
    """

    def has_permission(self, request, view):
        return (
            request.user and request.user.is_authenticated and request.user.is_superuser
        )


class IsAdminUser(BasePermission):
    """
    Allows access only to admin users (Super Admin, Support Staff, etc.).
    """

    ADMIN_ROLES = ["Super Admin", "Support Staff", "Content Manager", "Billing Manager"]

    def has_permission(self, request, view):
        return (
            request.user
            and request.user.is_authenticated
            and request.user.role in self.ADMIN_ROLES
            and request.user.status == "Active"
        )


class IsSubscribed(BasePermission):
    """
    Allows access only to subscribed users.
    """

    def has_permission(self, request, view):
        user = request.user
        if not user or not user.is_authenticated:
            return False
        return bool(getattr(user, "subscription_active", False))
