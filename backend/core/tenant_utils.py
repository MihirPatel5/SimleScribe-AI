"""
Tenant administration utilities for role assignment and permissions
"""

from django.contrib.auth import get_user_model
from django.db import connection, transaction
from django_tenants.utils import get_public_schema_name, schema_context
from tenants.models import Tenant

from .models import Workplace

User = get_user_model()


def find_workplace_by_id(workplace_id, user=None, query_params=None):
    """
    Find workplace across tenant schemas. Supports:
    1. Composite IDs: "tenantId_workplaceId" or "public_workplaceId"
    2. Regular IDs: "123" (searches current schema, then all schemas for admins)

    Returns (workplace, tenant_schema_name) or (None, None).
    """

    # 1. Handle composite ID
    if isinstance(workplace_id, str) and "_" in workplace_id:
        try:
            if workplace_id.startswith("public_"):
                actual_id = workplace_id.split("_")[1]
                with schema_context(get_public_schema_name()):
                    workplace = Workplace.objects.get(pk=actual_id)
                    return workplace, get_public_schema_name()
            else:
                tenant_id, actual_id = workplace_id.split("_")
                with schema_context(get_public_schema_name()):
                    tenant = Tenant.objects.get(pk=tenant_id)
                with schema_context(tenant.schema_name):
                    workplace = Workplace.objects.get(pk=actual_id)
                    return workplace, tenant.schema_name
        except (ValueError, IndexError, Tenant.DoesNotExist, Workplace.DoesNotExist):
            pass

    # 2. Try current schema first
    try:
        workplace = Workplace.objects.get(pk=workplace_id)
        return workplace, connection.schema_name
    except (Workplace.DoesNotExist, ValueError):
        pass

    # 3. If admin and not found, search other schemas
    if user and (user.is_staff or user.is_superuser):
        # Check query params for explicit schema
        if query_params:
            tenant_schema_param = query_params.get("tenant_schema")
            if tenant_schema_param:
                try:
                    with schema_context(get_public_schema_name()):
                        tenant = Tenant.objects.get(schema_name=tenant_schema_param)
                    with schema_context(tenant.schema_name):
                        workplace = Workplace.objects.get(pk=workplace_id)
                        return workplace, tenant.schema_name
                except (Tenant.DoesNotExist, Workplace.DoesNotExist, ValueError):
                    pass

        # Search all tenant schemas as fallback
        with schema_context(get_public_schema_name()):
            tenants = list(Tenant.objects.all())

        for tenant in tenants:
            if tenant.schema_name == connection.schema_name:
                continue
            try:
                with schema_context(tenant.schema_name):
                    workplace = Workplace.objects.get(pk=workplace_id)
                    return workplace, tenant.schema_name
            except (Workplace.DoesNotExist, ValueError):
                continue

    return None, None


def create_tenant_admin(email, password, workplace=None, **extra_fields):
    """
    Create a tenant admin user with proper role and permissions

    Args:
        email: Admin email address
        password: Admin password
        workplace: Associated workplace (optional)
        **extra_fields: Additional user fields

    Returns:
        User: Created tenant admin user
    """
    with transaction.atomic():
        # Set tenant admin defaults
        defaults = {
            "role": "Tenant Admin",
            "status": "Active",
            "is_staff": True,
            "is_active": True,
            "is_superuser": False,  # Tenant admins are NOT superusers
        }
        defaults.update(extra_fields)

        # Create user
        user = User.objects.create_user(email=email, password=password, **defaults)

        # Associate with workplace if provided
        if workplace:
            workplace.members.add(user)
            # If no owner, make this user the owner
            if not workplace.owner:
                workplace.owner = user
                workplace.save()

        return user


def assign_tenant_admin_role(user, workplace=None):
    """
    Assign tenant admin role to an existing user

    Args:
        user: User instance
        workplace: Associated workplace (optional)
    """
    with transaction.atomic():
        user.role = "Tenant Admin"
        user.status = "Active"
        user.is_staff = True
        user.is_active = True
        user.is_superuser = False  # Remove superuser if set
        user.save()

        # Associate with workplace if provided
        if workplace:
            workplace.members.add(user)


def check_tenant_admin_permissions(user, action, resource=None):
    """
    Check if tenant admin has permission for specific action

    Args:
        user: User instance
        action: Action to check ('create', 'read', 'update', 'delete')
        resource: Resource type ('template', 'placeholder', 'product', etc.)

    Returns:
        bool: True if permission granted
    """
    if user.role == "Super Admin":
        return True

    if user.role != "Tenant Admin":
        return False

    # Tenant Admin permissions
    allowed_resources = {
        "template": ["create", "read", "update", "delete"],
        "workplace": ["read", "update"],
        "patient": ["create", "read", "update", "delete"],
        "note": ["create", "read", "update", "delete"],
    }

    # Restricted resources (Super Admin only)
    restricted_resources = [
        "placeholder",
        "product",
        "manufacturer",
        "generic_term",
        "global_settings",
    ]

    if resource in restricted_resources:
        return False

    if resource in allowed_resources:
        return action in allowed_resources[resource]

    return False


def get_tenant_admin_accessible_resources():
    """
    Get list of resources accessible to tenant admins

    Returns:
        dict: Resource permissions mapping
    """
    return {
        "templates": {
            "can_create": False,
            "can_read": True,
            "can_update": False,
            "can_delete": False,
            "restrictions": ["Cannot modify global templates"],
        },
        "patients": {
            "can_create": True,
            "can_read": True,
            "can_update": True,
            "can_delete": True,
            "restrictions": ["Only within assigned workplace"],
        },
        "notes": {
            "can_create": True,
            "can_read": True,
            "can_update": True,
            "can_delete": True,
            "restrictions": ["Only for workplace patients"],
        },
        "workplace": {
            "can_create": False,
            "can_read": True,
            "can_update": True,
            "can_delete": False,
            "restrictions": ["Only assigned workplace"],
        },
        "restricted": {
            "placeholders": "Super Admin only",
            "products": "Super Admin only",
            "manufacturers": "Super Admin only",
            "global_settings": "Super Admin only",
        },
    }
