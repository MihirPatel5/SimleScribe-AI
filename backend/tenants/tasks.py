"""
Celery tasks for tenant management
Handles async tenant provisioning and setup
"""

import logging

from celery import shared_task
from core.models import NoteTemplate
from django.contrib.auth import get_user_model
from django.utils import timezone
from django_tenants.utils import get_public_schema_name, schema_context

from .models import Tenant, TenantUser

User = get_user_model()
logger = logging.getLogger(__name__)


@shared_task(bind=True)
def monitor_tenant_health(self, tenant_id):  # pylint: disable = unused-argument
    """
    Monitor tenant health and perform maintenance tasks
    """
    try:
        with schema_context(get_public_schema_name()):
            tenant = Tenant.objects.get(id=tenant_id)

        health_status = {"tenant_id": tenant_id, "status": "healthy", "issues": []}

        # Check if tenant schema exists and is accessible
        with schema_context(tenant.schema_name):
            # Test database connectivity
            user_count = User.objects.count()
            health_status["user_count"] = user_count

            # Check for admin users
            admin_users = TenantUser.objects.filter(
                tenant=tenant, role="tenant_admin"
            ).count()

            if admin_users == 0:
                health_status["status"] = "warning"
                health_status["issues"].append("No admin users found")

            health_status["admin_user_count"] = admin_users

        return health_status

    except Exception as exc:  # pylint: disable = broad-exception-caught
        logger.error(
            "Health check failed for tenant %s: %s", tenant_id, exc, exc_info=True
        )
        return {"tenant_id": tenant_id, "status": "unhealthy", "error": str(exc)}


@shared_task
def periodic_tenant_maintenance():
    """
    Periodic maintenance task for all tenants
    Run this daily via cron or celery beat
    """
    try:
        with schema_context(get_public_schema_name()):
            active_tenants = Tenant.objects.filter(is_active=True)

        maintenance_results = []

        for tenant in active_tenants:
            try:
                # Run health check for each tenant
                result = monitor_tenant_health.delay(tenant.id)
                maintenance_results.append(
                    {"tenant_id": tenant.id, "task_id": result.id, "status": "queued"}
                )
            except Exception as e:  # pylint: disable = broad-exception-caught
                logger.error(
                    "Failed to queue maintenance for tenant %s: %s",
                    tenant.id,
                    e,
                    exc_info=True,
                )
                maintenance_results.append(
                    {"tenant_id": tenant.id, "status": "failed", "error": str(e)}
                )

        # Trigger subscription expiry check as part of daily maintenance
        try:
            check_tenant_subscription_expiry.delay()
        except Exception as e:
            logger.error("Failed to queue subscription expiry check: %s", e)

        return {
            "total_tenants": len(maintenance_results),
            "results": maintenance_results,
        }

    except Exception as exc:
        logger.error("Error in periodic tenant maintenance: %s", exc, exc_info=True)
        raise


@shared_task
def check_tenant_subscription_expiry():
    """
    Check all tenants for subscription expiry and send warning emails.
    Thresholds: 7, 3, and 1 day remaining.
    """
    from authentication.utils import (  # pylint: disable=import-outside-toplevel
        send_subscription_expiry_email,
    )

    try:
        with schema_context(get_public_schema_name()):
            # Only check active tenants that are either in trial or have a paid subscription
            tenants = Tenant.objects.filter(
                is_active=True, subscription_status__in=["active", "trial"]
            )

            processed_count = 0
            emails_sent = 0

            for tenant in tenants:
                processed_count += 1

                # 1. Determine end date and days remaining
                if tenant.subscription_status == "trial":
                    expiry_date = tenant.trial_end
                    is_trial = True
                else:
                    expiry_date = tenant.current_period_end
                    is_trial = False

                if not expiry_date:
                    continue

                # 2. Calculate remaining days
                now = timezone.now()
                delta = expiry_date - now
                days_remaining = delta.days

                # 3. Check thresholds (7, 3, 1)
                if days_remaining in [7, 3, 1]:
                    # Find recipient (Billing Email -> Primary Admin)
                    to_email = tenant.billing_email
                    full_name = tenant.name

                    if not to_email:
                        # Fallback: notify the primary admin user of this tenant
                        admin_user = tenant.get_admin_users().first()
                        if admin_user:
                            to_email = admin_user.user.email
                            full_name = admin_user.user.full_name

                    if to_email:
                        logger.info(
                            "Subscription Expiry Task: Sending %s-day warning to %s for tenant %s",
                            days_remaining,
                            to_email,
                            tenant.name,
                        )
                        success = send_subscription_expiry_email(
                            to_email=to_email,
                            full_name=full_name,
                            days_remaining=days_remaining,
                            expiry_date=expiry_date.strftime("%Y-%m-%d"),
                            tenant_name=tenant.name,
                            is_trial=is_trial,
                        )
                        if success:
                            emails_sent += 1

            return {
                "status": "success",
                "tenants_checked": processed_count,
                "emails_sent": emails_sent,
            }

    except Exception as exc:
        logger.error("Error in subscription expiry task: %s", exc, exc_info=True)
        raise


@shared_task(bind=True)
def sync_global_template_to_tenants_async(  # pylint: disable=inconsistent-return-statements
    self, global_template_id
):  # pylint: disable = unused-argument
    """
    Async task to sync a global template update to all tenant schemas
    """
    try:
        # Get the updated global template
        with schema_context(get_public_schema_name()):
            try:
                global_template = (  # pylint: disable = unused-variable
                    NoteTemplate.objects.get(
                        id=global_template_id, is_global_template=True
                    )
                )
            except NoteTemplate.DoesNotExist:
                logger.error("Global template %s not found", global_template_id)
                return

        # Get all active tenants
        with schema_context(get_public_schema_name()):
            active_tenants = Tenant.objects.filter(is_active=True)

            synced_count = 0

            for tenant in active_tenants:
                try:
                    with schema_context(tenant.schema_name):
                        # Find tenant templates based on this global template
                        tenant_templates = NoteTemplate.objects.filter(
                            parent_global_template_id=global_template_id,
                            sync_status__in=["synced", "outdated"],
                        )

                        for tenant_template in tenant_templates:
                            # Only update templates that are still synced (not customized)
                            # If tenant has customized, keep their version
                            if tenant_template.sync_status == "synced":
                                # Directly update the template content from global
                                # Get fresh global template data
                                with schema_context(get_public_schema_name()):
                                    fresh_global = NoteTemplate.objects.get(
                                        id=global_template_id
                                    )

                                tenant_template.template_content = (
                                    fresh_global.template_content
                                )
                                tenant_template.template_name = (
                                    fresh_global.template_name
                                )
                                tenant_template.global_template_version = (
                                    fresh_global.global_template_version
                                )
                                tenant_template.last_synced_at = timezone.now()
                                tenant_template.save()
                                synced_count += 1
                            elif tenant_template.sync_status == "outdated":
                                # Mark as outdated - tenant can choose to sync later
                                tenant_template.sync_status = "outdated"
                                tenant_template.save(update_fields=["sync_status"])
                                synced_count += 1

                except Exception as e:  # pylint: disable = broad-exception-caught
                    logger.error(
                        "Error syncing to tenant %s: %s",
                        tenant.schema_name,
                        e,
                        exc_info=True,
                    )
                    continue

        return {
            "status": "success",
            "global_template_id": global_template_id,
            "tenants_processed": active_tenants.count(),
            "templates_updated": synced_count,
        }

    except Exception as exc:
        logger.error("Error in global template sync task: %s", exc, exc_info=True)
        raise
