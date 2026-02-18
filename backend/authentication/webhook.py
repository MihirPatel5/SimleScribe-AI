import logging

import stripe
from django.conf import settings
from django.db import IntegrityError
from django.http import HttpResponse
from django.utils import timezone
from django.views.decorators.csrf import csrf_exempt
from django_tenants.utils import get_public_schema_name, schema_context
from tenants.models import StripeEventLog, Subscription, Tenant

logger = logging.getLogger(__name__)


@csrf_exempt
def stripe_webhook(request):  # pylint: disable=too-many-return-statements
    """
    Stripe webhook handler with idempotency and comprehensive error handling.
    CRITICAL: Always returns 200 to prevent infinite retries from Stripe.
    """
    payload = request.body
    sig_header = request.META.get("HTTP_STRIPE_SIGNATURE")
    endpoint_secret = settings.STRIPE_WEBHOOK_SECRET

    # Verify webhook signature
    try:
        event = stripe.Webhook.construct_event(payload, sig_header, endpoint_secret)
    except ValueError:
        logger.error("Stripe webhook: Invalid payload")
        return HttpResponse(status=400)
    except stripe.error.SignatureVerificationError:
        logger.error("Stripe webhook: Invalid signature")
        return HttpResponse(status=400)

    event_type = event.get("type", "unknown")
    event_id = event.get("id", "unknown")

    try:
        # Idempotency check - prevent duplicate processing using atomic get_or_create

        with schema_context(get_public_schema_name()):
            event_log, created = StripeEventLog.objects.get_or_create(
                event_id=event_id,
                defaults={
                    "event_type": event_type,
                    "payload": event,
                    "status": "processing",
                },
            )

            if not created:
                logger.warning("Stripe: Duplicate event %s ignored", event_id)
                return HttpResponse(status=200)

        # Process specific event types
        if event_type == "checkout.session.completed":
            session = event["data"]["object"]
            tenant_id = session.get("metadata", {}).get("tenant_id")

            if not tenant_id:
                logger.warning("Stripe: Missing tenant_id in event %s", event_id)
                return HttpResponse(status=200)

            with schema_context(get_public_schema_name()):
                try:
                    tenant = Tenant.objects.get(id=tenant_id)
                except Tenant.DoesNotExist:
                    logger.error(
                        "Stripe: Tenant %s not found for event %s", tenant_id, event_id
                    )
                    return HttpResponse(status=200)

                subscription_id = session.get("subscription")
                if subscription_id:
                    try:
                        Subscription.objects.update_or_create(
                            tenant=tenant,
                            defaults={
                                "provider": "stripe",
                                "provider_subscription_id": subscription_id,
                                "plan_code": tenant.subscription_plan or "Pro Plan",
                                "status": "active",
                                "current_period_start": timezone.now(),
                                "current_period_end": timezone.now(),
                            },
                        )
                        tenant.subscription_status = "active"
                        tenant.save(update_fields=["subscription_status", "updated_at"])

                        # Mark event as processed
                        StripeEventLog.objects.filter(event_id=event_id).update(
                            status="processed", processed_at=timezone.now()
                        )
                    except Exception as e:  # pylint: disable=broad-exception-caught
                        logger.error(
                            "Stripe: Failed to update subscription for tenant %s: %s",
                            tenant_id,
                            e,
                        )
                        # Still return 200 to prevent retries
                        return HttpResponse(status=200)

    except IntegrityError:
        # Race condition caught by database constraint
        logger.warning(
            "Stripe: Duplicate event %s caught by race condition constraint", event_id
        )
        return HttpResponse(status=200)
    except Exception as e:  # pylint: disable=broad-exception-caught
        # CRITICAL: Catch ALL exceptions to prevent 500 responses
        logger.critical("Stripe: Unhandled exception in webhook %s: %s", event_id, e)
        # Still return 200 to prevent infinite retries
        return HttpResponse(status=200)

    return HttpResponse(status=200)
