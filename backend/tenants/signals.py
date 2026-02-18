"""
Django signals for tenant management
"""

import logging

from core.models import NoteTemplate
from django.db import connection
from django.db.models.signals import post_save
from django.dispatch import receiver
from django_tenants.utils import get_public_schema_name, schema_context

from .models import Tenant
from .tasks import sync_global_template_to_tenants_async

logger = logging.getLogger(__name__)


@receiver(post_save, sender=Tenant)
def tenant_post_save(created, **kwargs):
    """
    Handle tenant creation and updates
    """
    if created:

        try:
            # This will be triggered by webhook, so admin_user_data comes from webhook
            # For manual creation, handle separately
            pass
        except Exception as exc:  # pylint: disable = broad-exception-caught
            logger.error("Error queueing tenant setup: %s", exc, exc_info=True)


# @receiver(post_delete, sender=Tenant)
# def tenant_post_delete( **kwargs):
#     """
#     Handle tenant deletion cleanup
#     """
#     # No-op for now; deletion side-effects are handled elsewhere


def sync_template_to_tenants(global_template):
    """
    Sync updated global template to all tenant schemas
    """

    try:
        # Get all active tenants
        active_tenants = Tenant.objects.filter(is_active=True)

        for tenant in active_tenants:
            try:
                with schema_context(tenant.schema_name):
                    # Find existing tenant templates based on parent
                    tenant_templates = NoteTemplate.objects.filter(
                        parent_global_template_id=global_template.id,
                        sync_status__in=["synced", "outdated"],
                    )

                    for tenant_template in tenant_templates:
                        # Update template version and mark as outdated
                        tenant_template.sync_status = "outdated"
                        tenant_template.save(update_fields=["sync_status"])

            except Exception as exc:  # pylint: disable = broad-exception-caught
                logger.error(
                    "Error syncing template to tenant %s: %s",
                    tenant.schema_name,
                    exc,
                    exc_info=True,
                )

    except Exception as exc:  # pylint: disable = broad-exception-caught
        logger.error(
            "Error syncing global template %s: %s",
            global_template.id,
            exc,
            exc_info=True,
        )


# Signal for global template updates
@receiver(post_save, sender="core.NoteTemplate")
def global_template_updated(instance, created, **kwargs):
    """
    Handle global template updates
    """

    if (
        connection.schema_name == get_public_schema_name()
        and instance.is_global_template
        and not created
        and not getattr(instance, "_updating_version", False)
    ):

        # Set flag to prevent recursion
        instance._updating_version = True  # pylint: disable=protected-access

        # Update version number (this will trigger global_last_updated_at via save method)
        instance.global_template_version += 1
        instance.save(
            update_fields=["global_template_version", "global_last_updated_at"]
        )

        # Remove flag
        delattr(instance, "_updating_version")

        # Sync to all tenants (async)
        try:
            sync_global_template_to_tenants_async.delay(instance.id)
        except Exception as exc:  # pylint: disable = broad-exception-caught
            logger.error("Error queueing template sync: %s", exc, exc_info=True)
            # Fallback to synchronous sync
            sync_template_to_tenants(instance)
