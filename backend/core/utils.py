"""
Multi-tenant utilities for schema-aware operations
"""

import logging
from functools import wraps

from django.db import connection
from django_tenants.utils import get_public_schema_name, schema_context

logger = logging.getLogger(__name__)


def get_current_schema_context():
    """
    Safely get current schema context with fallback
    """
    try:
        current_schema = connection.schema_name
        public_schema = get_public_schema_name()

        return {
            "current_schema": current_schema,
            "is_public": current_schema == public_schema,
            "is_tenant": current_schema != public_schema,
            "public_schema": public_schema,
        }
    except Exception:  # pylint: disable = broad-exception-caught
        return {
            "current_schema": "public",
            "is_public": True,
            "is_tenant": False,
            "public_schema": "public",
        }


def schema_aware_filter(queryset, user=None):
    """
    Apply schema-aware filtering to querysets
    """
    context = get_current_schema_context()

    # Handle NoteTemplate filtering
    if hasattr(queryset.model, "scope"):
        if context["is_public"]:
            # Public schema - only global templates
            queryset = queryset.filter(scope="GLOBAL", is_global_template=True)
        else:
            # Tenant schema - exclude global templates
            queryset = queryset.filter(is_global_template=False)

            if user and hasattr(user, "role"):
                if user.role == "Tenant Admin":
                    queryset = queryset.filter(
                        scope__in=["TENANT", "WORKPLACE", "USER"]
                    )
                elif (
                    user.role == "User"
                    and hasattr(user, "has_clinical_access")
                    and user.has_clinical_access()
                ):
                    # Dentists can access workplace and user templates
                    queryset = queryset.filter(scope__in=["WORKPLACE", "USER"])
                else:
                    # Regular users can only access their own templates
                    queryset = queryset.filter(scope="USER", owner=user)

    return queryset


def require_schema_context(schema_type="any"):
    """
    Decorator to ensure proper schema context
    """

    def decorator(func):
        @wraps(func)
        def wrapper(*args, **kwargs):
            context = get_current_schema_context()

            if schema_type == "public" and not context["is_public"]:
                raise ValueError("This operation requires public schema context")
            if schema_type == "tenant" and not context["is_tenant"]:
                raise ValueError("This operation requires tenant schema context")

            return func(*args, **kwargs)

        return wrapper

    return decorator


def safe_cross_schema_operation(func):
    """
    Decorator for operations that might cross schemas
    """

    @wraps(func)
    def wrapper(*args, **kwargs):
        original_schema = connection.schema_name
        try:
            return func(*args, **kwargs)
        except Exception as e:
            logger.error("Cross-schema operation failed: %s", e)
            # Ensure we're back in original schema
            if connection.schema_name != original_schema:
                with schema_context(original_schema):
                    pass
            raise
        finally:
            # Ensure we end up in the correct schema
            if connection.schema_name != original_schema:
                with schema_context(original_schema):
                    pass

    return wrapper
