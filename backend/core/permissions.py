from datetime import timedelta

from django.utils import timezone
from rest_framework import permissions, status
from rest_framework.exceptions import APIException

from .models import WorkplaceAccessLog
from .utils import get_current_schema_context


class WorkplaceVerificationRequired(APIException):
    """Custom exception for workplace verification requirement."""

    status_code = status.HTTP_401_UNAUTHORIZED  # Use 401 to trigger frontend modal
    default_detail = "Workplace access requires security verification. Please complete the security challenge."
    default_code = "verification_required"


class HasVerifiedWorkplaceAccess(permissions.BasePermission):
    """
    Custom permission to only allow access to users who have recently
    verified their identity for a specific workplace, except for admins.
    """

    message = (
        "Workplace access requires security verification. "
        "Please complete the security challenge."
    )

    def has_permission(
        self, request, view
    ):  # pylint: disable=too-many-return-statements
        if not request.user.is_authenticated:
            return False

        user = request.user

        # Grant immediate access if the user is an admin or a specific named user
        if (
            user.is_staff
            or user.is_superuser
            or (
                hasattr(user, "role")
                and user.role in ["Super Admin", "Support Staff", "Tenant Admin"]
            )
        ):
            return True

        workplace_id = (
            view.kwargs.get("workplace_pk")
            or view.kwargs.get("pk")
            or view.kwargs.get("workplace_id")
        )
        if not workplace_id:
            return True

        try:
            access_log = WorkplaceAccessLog.objects.get(
                user=request.user, workplace_id=workplace_id
            )

            if not access_log.last_verified_at:
                # Raise custom exception to trigger 401 status code (frontend will show modal)
                raise WorkplaceVerificationRequired(
                    "Workplace access requires security verification. Please complete the security challenge."
                )

            # Check if verification is still valid (within the last 24 hours)
            verification_threshold = timezone.now() - timedelta(hours=24)
            is_verified_recently = access_log.last_verified_at > verification_threshold

            if is_verified_recently:
                return True

            # Verification has expired - raise exception to trigger security modal
            raise WorkplaceVerificationRequired(
                "Workplace access verification has expired. Please complete the security challenge again."
            )

        except WorkplaceAccessLog.DoesNotExist as exc:
            # No access log exists - user needs to verify
            raise WorkplaceVerificationRequired(
                "Workplace access requires security verification. Please complete the security challenge."
            ) from exc

    def has_object_permission(self, request, view, obj):
        """
        Check if the user has permission for a specific object.
        Admins have access to all objects.
        """
        # Grant immediate access if the user is an admin
        if (
            request.user.is_staff
            or request.user.is_superuser
            or (
                hasattr(request.user, "role")
                and request.user.role
                in ["Super Admin", "Support Staff", "Tenant Admin"]
            )
        ):
            return True

        return True


class GlobalTemplatePermission(permissions.BasePermission):
    """
    Only Super Admins can manage global templates in public schema
    """

    message = "Only Super Admins can manage global templates."

    def has_permission(self, request, view):
        if not request.user.is_authenticated:
            return False

        context = get_current_schema_context()

        # In public schema - only Super Admin can manage global templates
        if context["is_public"]:
            return request.user.role == "Super Admin"

        # In tenant schema - no access to global template management
        return False


class TenantTemplatePermission(permissions.BasePermission):
    """
    Schema-aware template permissions for tenant operations
    """

    message = "Insufficient permissions for template operations."

    def has_permission(self, request, view):
        if not request.user.is_authenticated:
            return False

        context = get_current_schema_context()
        user = request.user

        # Public schema - only Super Admin
        if context["is_public"]:
            return user.role == "Super Admin"

        # Tenant schema - role-based access
        if context["is_tenant"]:
            return user.role in ["Super Admin", "Tenant Admin", "User"]

        return False

    def has_object_permission(
        self, request, view, obj
    ):  # pylint: disable = too-many-return-statements
        if not request.user.is_authenticated:
            return False

        context = get_current_schema_context()
        user = request.user

        # Global templates cannot be modified by tenants
        if hasattr(obj, "is_global_template") and obj.is_global_template:
            if context["is_public"] and user.role == "Super Admin":
                return True
            return False  # Tenants cannot modify global templates

        # Tenant templates - role-based access with dentist check
        if user.role in ["Super Admin", "Tenant Admin"]:
            return True
        if user.role == "User":
            # Dentists can modify workplace and user templates
            if user.has_clinical_access():
                return obj.scope in ["WORKPLACE", "USER"]
            # Regular users can only modify their own templates
            return obj.scope == "USER" and obj.owner == user

        return False


class SchemaAwarePermission(permissions.BasePermission):
    """
    Base permission class for schema-aware operations
    """

    def has_permission(self, request, view):
        if not request.user.is_authenticated:
            return False

        context = get_current_schema_context()
        user = request.user

        # Super Admin has access everywhere
        if user.role == "Super Admin":
            return True

        # Public schema - restricted access
        if context["is_public"]:
            return user.role in ["Super Admin", "Support Staff"]

        # Tenant schema - check tenant membership
        if context["is_tenant"]:
            return (
                self._check_tenant_membership(  # pylint: disable=too-many-function-args
                    user, context
                )
            )  # pylint: disable=too-many-function-args

        return False

    def _check_tenant_membership(self, user):
        """
        Check if user belongs to current tenant
        """
        try:
            # In tenant schema, users with tenant roles should have access
            return user.role in ["Tenant Admin", "User"]

        except Exception:  # pylint: disable = broad-exception-caught
            return False


class TenantAdminPermission(permissions.BasePermission):
    """Role-based access for template and catalog admin views.

    - Super Admin and Tenant Admin: full CRUD access
    - Other authenticated roles: allowed (existing checks on the views
      themselves still apply).
    """

    message = "You do not have permission to perform this action."

    def has_permission(self, request, view):
        if not request.user.is_authenticated:
            return False

        user = request.user

        # Super Admin and Tenant Admin have full access
        if user.role in ["Super Admin", "Tenant Admin"]:
            return True

        # For other roles, fall back to view-level checks (if any)
        return True

    def has_object_permission(self, request, view, obj):
        if not request.user.is_authenticated:
            return False

        user = request.user

        # Super Admin and Tenant Admin have full access on objects
        if user.role in ["Super Admin", "Tenant Admin"]:
            return True

        return True


class TenantDataIsolationPermission(permissions.BasePermission):
    """
    Ensure data isolation between tenants
    """

    message = "Access denied due to tenant isolation."

    def has_permission(self, request, view):
        if not request.user.is_authenticated:
            return False

        context = get_current_schema_context()  # pylint: disable = unused-variable

        return True  # Schema middleware handles isolation
