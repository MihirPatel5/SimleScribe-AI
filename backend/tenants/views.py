# pylint: disable = too-many-lines
"""Views for tenant management, WordPress webhooks, and billing webhooks."""

import json
import logging
import secrets
from datetime import datetime

import requests
import stripe
from authentication.models import User
from django.conf import settings
from django.contrib.auth import get_user_model
from django.db import connection
from django.http import HttpResponse, JsonResponse
from django.utils import timezone
from django_tenants.utils import get_public_schema_name, schema_context
from rest_framework import status, viewsets
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Domain, Tenant, TenantUser, WebhookLog
from .serializers import (
    TenantSerializer,
    WebhookLogSerializer,
    WordPressWebhookSerializer,
)
from .utils import (
    copy_global_templates_to_tenant,
    create_tenant_admin_user,
    decrypt_wp_password,
    setup_tenant_default_data,
    validate_subdomain,
)

User = get_user_model()
logger = logging.getLogger(__name__)

# Configure Stripe API key for this module
stripe.api_key = getattr(settings, "STRIPE_SECRET_KEY", "")


class TenantAvailabilityView(APIView):
    """Check if requested tenant identifiers are available.

    This endpoint is intended for WordPress to call *before* creating a
    subscription / tenant. It validates that the desired schema_name,
    domain, and phone number do not already exist in our database.

    Expected payload (all fields optional, but at least one must be provided):

    {
        "schema_name": "rahul_dental_care",
        "domain": "rahul-dental-care.dentalnote.ai",
        "phone": "+61123456789"
    }
    """

    permission_classes = [AllowAny]

    def post(self, request):  # pylint: disable=missing-function-docstring
        schema_name = request.data.get("schema_name")
        domain = request.data.get("domain")
        phone = request.data.get("phone")

        if not schema_name and not domain and not phone:
            return Response(
                {"detail": "At least one of schema_name, domain or phone is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        errors: dict[str, str] = {}
        available = True

        if schema_name:
            if Tenant.objects.filter(schema_name__iexact=schema_name).exists():
                available = False
                errors["schema_name"] = "This clinic ID already exists."

        if domain:
            if Domain.objects.filter(domain__iexact=domain).exists():
                available = False
                errors["domain"] = "This domain is already in use."

        if phone:
            if User.objects.filter(mobile_phone_number=phone).exists():
                available = False
                errors["phone"] = "This mobile number is already in use."

        return Response(
            {
                "available": available,
                "errors": errors,
            },
            status=status.HTTP_200_OK,
        )


class WordPressWebhookView(APIView):
    """
    Handle WordPress webhook for tenant provisioning
    """

    permission_classes = [AllowAny]

    def post(self, request):
        """
        Process WordPress webhook for subscription events

        Expected payload structure:
        {
            "event": "subscription_created",
            "user": {
                "email": "john@example.com",
                "full_name": "Dr. John Smith",
                "wp_user_id": 123,
                "phone": "+1234567890"
            },
            "subscription": {
                "id": "sub_123",
                "plan": "premium",
                "status": "active"
            },
            "organization": {
                "name": "Smith Dentistry",
                "subdomain": "smith-dentistry"
            }
        }
        """
        # Log the webhook request
        webhook_log = WebhookLog.objects.create(
            webhook_type="wordpress_webhook", payload=request.data, status="received"
        )

        try:
            # Validate webhook data
            serializer = WordPressWebhookSerializer(data=request.data)
            if not serializer.is_valid():
                webhook_log.status = "failed"
                webhook_log.error_message = f"Validation errors: {serializer.errors}"
                webhook_log.save()

                return Response(
                    {"error": "Invalid webhook payload", "details": serializer.errors},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            webhook_log.status = "processing"
            webhook_log.save()

            # Extract validated data
            event_type = serializer.validated_data["event"]
            user_data = serializer.validated_data["user"]
            org_data = serializer.validated_data["organization"]
            subscription_data = serializer.validated_data["subscription"]

            # Handle different event types
            if event_type == "subscription_created":
                result = self.handle_subscription_created(
                    user_data, org_data, subscription_data
                )
            elif event_type == "subscription_updated":
                result = self.handle_subscription_updated(
                    user_data, org_data, subscription_data
                )
            elif event_type == "subscription_cancelled":
                result = self.handle_subscription_cancelled(subscription_data)
            elif event_type == "subscription_renewed":
                result = self.handle_subscription_renewed(subscription_data)
            elif event_type == "payment_success":
                result = self.handle_payment_success(subscription_data)
            elif event_type == "payment_failed":
                result = self.handle_payment_failed(subscription_data)
            else:
                result = {"error": f"Unhandled event type: {event_type}"}

            if "error" in result:
                webhook_log.status = "failed"
                webhook_log.error_message = result["error"]
                webhook_log.save()

                # Use appropriate status code
                if "existing_tenant" in result:
                    status_code = status.HTTP_409_CONFLICT  # Conflict for duplicates
                else:
                    status_code = (
                        status.HTTP_400_BAD_REQUEST
                    )  # Bad request for validation errors

                return Response(result, status=status_code)

            webhook_log.status = "completed"
            webhook_log.processed_at = timezone.now()
            webhook_log.tenant_created = result.get("tenant")
            webhook_log.save()

            return Response(result, status=status.HTTP_201_CREATED)

        except Exception as e:  # pylint: disable = broad-exception-caught
            webhook_log.status = "failed"
            webhook_log.error_message = str(e)
            webhook_log.processed_at = timezone.now()
            webhook_log.save()

            return Response(
                {"error": "Internal server error", "message": str(e)},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )

    def handle_subscription_created(  # pylint: disable=too-many-locals
        self, user_data, org_data, subscription_data
    ):
        """Handle new subscription creation - create tenant and admin user."""
        try:
            # Check if tenant already exists
            subdomain = org_data["subdomain"]

            # Validate subdomain format
            is_valid, error_message = validate_subdomain(subdomain)
            if not is_valid:
                return {
                    "error": f"Invalid subdomain: {error_message}",
                    "subdomain": subdomain,
                }

            schema_name = subdomain.replace("-", "_")

            if Tenant.objects.filter(schema_name=schema_name).exists():
                return {
                    "error": f"Tenant with subdomain {subdomain} already exists",
                    "existing_tenant": True,
                }

            # Create tenant
            tenant = Tenant.objects.create(
                schema_name=schema_name,
                name=org_data["name"],
                description="Auto-created from WordPress subscription",
                wp_user_id=user_data["wp_user_id"],
                wp_subscription_id=subscription_data["id"],
                subscription_status=subscription_data["status"],
                subscription_plan=subscription_data.get("plan", "basic"),
                ahpra_registration_number=org_data.get("ahpra_registration_number", ""),
            )

            # Create primary domain
            # Get domain suffix from settings (default: dentalnote.ai)
            # For development: use localhost:5173 or localhost:8000
            domain_suffix = getattr(settings, "TENANT_DOMAIN_SUFFIX", "dentalnote.ai")
            domain = Domain.objects.create(
                domain=f"{subdomain}.{domain_suffix}", tenant=tenant, is_primary=True
            )

            # Decrypt password from WordPress (password_encrypted)
            raw_password = None
            encrypted = user_data.get("password_encrypted")
            if encrypted:
                try:
                    raw_password = decrypt_wp_password(encrypted)
                except Exception:  # pylint: disable = broad-exception-caught
                    return {
                        "error": "Invalid encrypted password received from WordPress"
                    }

            # Switch to tenant schema for user creation and setup
            with schema_context(tenant.schema_name):
                # Create tenant admin user IN TENANT SCHEMA
                admin_user = create_tenant_admin_user(
                    email=user_data["email"],
                    full_name=user_data["full_name"],
                    phone=user_data.get("phone", ""),
                    raw_password=raw_password,
                )

                # Copy global templates to tenant schema
                copy_global_templates_to_tenant()

                # Setup default tenant data
                setup_tenant_default_data(tenant.schema_name)

            # Create TenantUser relationship in PUBLIC schema (for cross-schema reference)
            with schema_context(get_public_schema_name()):
                TenantUser.objects.create(
                    tenant=tenant,
                    user=admin_user,  # Reference to user in tenant schema
                    role="tenant_admin",  # Fixed: use 'tenant_admin' not 'admin'
                    is_primary_admin=True,
                )

            # Determine protocol and login URL based on environment
            protocol = "https" if not settings.DEBUG else "http"

            if settings.DEBUG:
                frontend_port = getattr(settings, "FRONTEND_PORT", "5173")
                login_url = f"{protocol}://{domain.domain}:{frontend_port}/login/"
            else:
                login_url = f"{protocol}://{domain.domain}/login/"

            return {
                "status": "success",
                "message": "Tenant created successfully",
                "tenant_id": tenant.id,
                "tenant_name": tenant.name,
                "schema_name": tenant.schema_name,
                "domain": domain.domain,
                "admin_user_id": admin_user.id,
                "login_url": login_url,
            }

        except Exception as e:  # pylint: disable=broad-exception-caught
            return {"error": f"Failed to create tenant: {e}"}

    def handle_subscription_updated(self, user_data, org_data, subscription_data):
        """
        Handle subscription updates - can update subscription, user, or organization info
        """
        try:
            wp_subscription_id = subscription_data["id"]
            tenant = Tenant.objects.get(wp_subscription_id=wp_subscription_id)

            # Update subscription info
            tenant.subscription_status = subscription_data["status"]
            tenant.subscription_plan = subscription_data.get(
                "plan", tenant.subscription_plan
            )

            # Reactivate if subscription becomes active again
            if subscription_data["status"] == "active" and not tenant.is_active:
                tenant.is_active = True

            # Update organization name if provided and different
            if org_data.get("name") and org_data["name"] != tenant.name:
                tenant.name = org_data["name"]

            # Update AHPRA registration number if provided
            if org_data.get("ahpra_registration_number"):
                tenant.ahpra_registration_number = org_data["ahpra_registration_number"]

            tenant.save()

            # Update user info if needed (in tenant schema)
            if user_data:
                with schema_context(tenant.schema_name):
                    try:
                        admin_user = User.objects.get(
                            wp_user_id=user_data["wp_user_id"]
                        )
                        updated = False

                        if (
                            user_data.get("email")
                            and user_data["email"] != admin_user.email
                        ):
                            admin_user.email = user_data["email"]
                            updated = True

                        if (
                            user_data.get("full_name")
                            and user_data["full_name"] != admin_user.full_name
                        ):
                            admin_user.full_name = user_data["full_name"]
                            updated = True

                        if (
                            user_data.get("phone")
                            and user_data["phone"] != admin_user.mobile_phone_number
                        ):
                            admin_user.mobile_phone_number = user_data["phone"]
                            updated = True

                        if updated:
                            admin_user.save()

                    except User.DoesNotExist:
                        pass

            return {
                "status": "success",
                "message": "Tenant subscription updated",
                "tenant_id": tenant.id,
            }

        except Tenant.DoesNotExist:
            return {"error": f"Tenant not found for subscription {wp_subscription_id}"}
        except Exception as e:  # pylint: disable = broad-exception-caught
            return {"error": f"Failed to update tenant: {e}"}

    def handle_subscription_cancelled(self, subscription_data):
        """
        Handle subscription cancellation - deactivates tenant but doesn't delete
        """
        try:
            wp_subscription_id = subscription_data["id"]
            tenant = Tenant.objects.get(wp_subscription_id=wp_subscription_id)

            # Update tenant status (deactivate, don't delete)
            tenant.subscription_status = "cancelled"
            tenant.is_active = False
            tenant.save()

            return {
                "status": "success",
                "message": "Tenant subscription cancelled",
                "tenant_id": tenant.id,
            }

        except Tenant.DoesNotExist:
            return {"error": f"Tenant not found for subscription {wp_subscription_id}"}
        except Exception as e:  # pylint: disable = broad-exception-caught
            return {"error": f"Failed to cancel tenant: {e}"}

    def handle_subscription_renewed(self, subscription_data):
        """
        Handle subscription renewal - reactivates tenant if it was cancelled
        """
        try:
            wp_subscription_id = subscription_data["id"]
            tenant = Tenant.objects.get(wp_subscription_id=wp_subscription_id)

            # Reactivate tenant
            tenant.subscription_status = "active"
            tenant.is_active = True
            tenant.subscription_plan = subscription_data.get(
                "plan", tenant.subscription_plan
            )
            tenant.save()

            return {
                "status": "success",
                "message": "Tenant subscription renewed",
                "tenant_id": tenant.id,
            }

        except Tenant.DoesNotExist:
            return {"error": f"Tenant not found for subscription {wp_subscription_id}"}
        except Exception as e:  # pylint: disable = broad-exception-caught
            return {"error": f"Failed to renew tenant: {e}"}

    def handle_payment_success(self, subscription_data):
        """
        Handle successful payment - activates/reactivates subscription
        """
        try:
            wp_subscription_id = subscription_data["id"]
            tenant = Tenant.objects.get(wp_subscription_id=wp_subscription_id)

            # Activate/reactivate tenant
            tenant.subscription_status = "active"
            tenant.is_active = True

            # Update subscription plan if provided
            if subscription_data.get("plan"):
                tenant.subscription_plan = subscription_data["plan"]

            tenant.save()

            return {
                "status": "success",
                "message": "Payment successful - tenant activated",
                "tenant_id": tenant.id,
                "subscription_status": tenant.subscription_status,
            }

        except Tenant.DoesNotExist:
            return {"error": f"Tenant not found for subscription {wp_subscription_id}"}
        except Exception as e:  # pylint: disable = broad-exception-caught
            return {"error": f"Failed to process payment success: {e}"}

    def handle_payment_failed(self, subscription_data):
        """
        Handle failed payment - suspends subscription but doesn't cancel
        """
        try:
            wp_subscription_id = subscription_data["id"]
            tenant = Tenant.objects.get(wp_subscription_id=wp_subscription_id)

            # Suspend tenant (but don't cancel - they can retry payment)
            tenant.subscription_status = "suspended"
            # Keep is_active=True so they can still access to retry payment
            # Only set to False if multiple failures or specific business logic

            tenant.save()

            return {
                "status": "success",
                "message": "Payment failed - tenant suspended",
                "tenant_id": tenant.id,
                "subscription_status": tenant.subscription_status,
            }

        except Tenant.DoesNotExist:
            return {"error": f"Tenant not found for subscription {wp_subscription_id}"}
        except Exception as e:  # pylint: disable = broad-exception-caught
            return {"error": f"Failed to process payment failure: {e}"}


class TenantViewSet(viewsets.ModelViewSet):  # pylint: disable=too-many-ancestors
    """
    ViewSet for tenant management (admin only)
    """

    serializer_class = TenantSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        # Handle Schema Generation (AnonymousUser)
        if getattr(self, "swagger_fake_view", False):
            return Tenant.objects.none()

        if not self.request.user.is_authenticated:
            return Tenant.objects.none()

        # Check if user has role attribute
        if not hasattr(self.request.user, "role"):
            return Tenant.objects.none()

        # Only super admins can view all tenants
        if self.request.user.role == "Super Admin":
            return Tenant.objects.all()
        return Tenant.objects.none()


class WebhookLogViewSet(
    viewsets.ReadOnlyModelViewSet
):  # pylint: disable=too-many-ancestors
    """
    ViewSet for webhook log monitoring (admin only)
    """

    serializer_class = WebhookLogSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        # Handle Schema Generation (AnonymousUser)
        if getattr(self, "swagger_fake_view", False):
            return WebhookLog.objects.none()

        if not self.request.user.is_authenticated:
            return WebhookLog.objects.none()

        # Check if user has role attribute
        if not hasattr(self.request.user, "role"):
            return WebhookLog.objects.none()

        if self.request.user.role == "Super Admin":
            return WebhookLog.objects.all()
        return WebhookLog.objects.none()


class BillingWebhookProxyView(APIView):
    """Proxy billing events (like ADD_DENTIST) to WordPress/PMPro.

    This endpoint is called by the frontend after the manager authorizes a
    billing-impacting action (e.g. adding an extra dentist). It forwards the
    payload to the configured WordPress billing webhook URL and logs the
    request/response using WebhookLog.

    Expected payload (example):

    {
        "action": "ADD_DENTIST",
        "workplaceId": "dentalnote-albury-wp123",
        "pmproSubscriptionId": "pmpro-sub-987",
        "newDentistCount": 2,
        "additionalMonthlyFee": 100
    }
    """

    permission_classes = [IsAuthenticated]

    def post(self, request):  # pylint: disable=missing-function-docstring
        user = request.user

        # Only users allowed to manage billing can trigger this
        if (
            not getattr(user, "can_manage_billing", None)
            or not user.can_manage_billing()
        ):
            return Response(
                {"error": "You do not have permission to trigger billing webhooks."},
                status=status.HTTP_403_FORBIDDEN,
            )

        billing_url = getattr(settings, "WORDPRESS_BILLING_WEBHOOK_URL", None)
        if not billing_url:
            return Response(
                {"error": "Billing webhook URL is not configured on the server."},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )

        payload = request.data

        # Log outgoing webhook
        log_entry = WebhookLog.objects.create(
            webhook_type="billing_webhook", payload=payload, status="processing"
        )

        try:
            response = requests.post(billing_url, json=payload, timeout=10)
            response_data = {
                "status_code": response.status_code,
                "body": None,
            }
            try:
                response_data["body"] = response.json()
            except Exception:  # pylint: disable = broad-exception-caught
                response_data["body"] = response.text

            if 200 <= response.status_code < 300:
                log_entry.status = "completed"
                log_entry.save()
                return Response(
                    {
                        "status": "success",
                        "forwarded_to": billing_url,
                        "wordpress_response": response_data,
                    },
                    status=status.HTTP_200_OK,
                )

            log_entry.status = "failed"
            log_entry.error_message = (
                f"Non-2xx response from WordPress: {response.status_code}"
            )
            log_entry.save()
            return Response(
                {
                    "status": "error",
                    "message": "Billing webhook call failed",
                    "wordpress_response": response_data,
                },
                status=status.HTTP_502_BAD_GATEWAY,
            )

        except requests.RequestException as exc:  # pragma: no cover - network failure
            log_entry.status = "failed"
            log_entry.error_message = str(exc)
            log_entry.save()
            return Response(
                {
                    "status": "error",
                    "message": "Could not contact billing provider.",
                },
                status=status.HTTP_502_BAD_GATEWAY,
            )


class AddDentistBillingView(APIView):
    """Specialised endpoint to trigger billing when adding an extra dentist.

    This wraps the generic BillingWebhookProxy behaviour but provides a
    dedicated URL and a slightly stricter contract focussed on the
    "ADD_DENTIST" action. The actual dentist creation still happens in the
    regular DentistViewSet after this call succeeds.
    """

    permission_classes = [IsAuthenticated]

    def post(  # pylint: disable=too-many-branches, too-many-statements
        self, request
    ):  # pylint: disable=missing-function-docstring, too-many-locals
        user = request.user

        # Only users allowed to manage billing can trigger this
        if (
            not getattr(user, "can_manage_billing", None)
            or not user.can_manage_billing()
        ):
            return Response(
                {"error": "You do not have permission to trigger billing webhooks."},
                status=status.HTTP_403_FORBIDDEN,
            )

        # Ensure action is always ADD_DENTIST, even if frontend omits or overrides it
        payload = {
            **request.data,
            "action": "ADD_DENTIST",
        }

        # Determine current tenant based on schema (similar to GenerateStripeCheckoutView)
        public_schema = get_public_schema_name()
        current_schema = getattr(connection, "schema_name", public_schema)

        if current_schema == public_schema:
            return Response(
                {"error": "Checkout is only available from a clinic (tenant) domain."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        # Get tenant and primary domain from public schema
        with schema_context(public_schema):
            try:
                tenant = Tenant.objects.get(schema_name=current_schema)
                domain = tenant.primary_domain.domain

                # Rule: Check if subscription is Active or Trial
                if tenant.subscription_status not in ["active", "trial"]:
                    return Response(
                        {
                            "error": f"You cannot add dentists while your subscription is {tenant.subscription_status}. Please contact support."
                        },
                        status=status.HTTP_403_FORBIDDEN,
                    )
            except Tenant.DoesNotExist:
                return Response(
                    {"error": "Tenant not found."},
                    status=status.HTTP_404_NOT_FOUND,
                )

        # Create webhook log entry in public schema (webhook logs should be centralized)
        # Use schema_context to ensure we're in the public schema for logging
        log_entry = None
        try:
            with schema_context(get_public_schema_name()):
                log_entry = WebhookLog.objects.create(
                    webhook_type="billing_webhook_add_dentist",
                    payload=payload,
                    status="processing",
                )
        except Exception as log_error:  # pylint: disable = broad-exception-caught
            # If logging fails, continue anyway - don't block the webhook

            logger.error("Failed to create webhook log: %s", log_error)

        # Build success and cancel URLs for Stripe Checkout, similar to GenerateStripeCheckoutView
        if settings.DEBUG:
            protocol = "http"
            frontend_port = getattr(settings, "FRONTEND_PORT", "5173")
            success_url = (
                f"{protocol}://{domain}:{frontend_port}/dashboard/"
                f"?session_id={{CHECKOUT_SESSION_ID}}"
            )
            cancel_url = f"{protocol}://{domain}:{frontend_port}/billing?canceled=true"
        else:
            protocol = "https"
            success_url = (
                f"{protocol}://{domain}/dashboard"
                f"?session_id={{CHECKOUT_SESSION_ID}}"
            )
            cancel_url = f"{protocol}://{domain}/billing?canceled=true"

        # Determine quantity of additional dentists, defaulting to 1
        try:
            additional_dentists = int(payload.get("additional_dentists", 1))
            if additional_dentists <= 0:
                additional_dentists = 1
        except (TypeError, ValueError):
            additional_dentists = 1

        # Extract optional dentist data from payload so we can create the
        # dentist user after successful payment in the Stripe webhook.
        dentist_data = payload.get("dentist_data") or {}

        # Prepare metadata for Stripe (includes dentist data for webhook processing)
        metadata = {
            "tenant_id": str(tenant.id),
            "tenant_schema": tenant.schema_name,
            "user_id": str(user.id),
            "action": "ADD_DENTIST",
            "additional_dentists": str(additional_dentists),
        }

        # Store dentist_data as JSON string in metadata (parsed in StripeWebhookView)
        if isinstance(dentist_data, dict) and dentist_data:

            dentist_metadata = {
                "name": dentist_data.get("name", ""),
                "email": dentist_data.get("email", ""),
                "mobile": dentist_data.get("mobile", ""),
                "dentist_category": dentist_data.get("dentist_category", ""),
                "default_assistant": dentist_data.get("default_assistant", ""),
            }

            metadata["dentist_data"] = json.dumps(dentist_metadata)

        # Extract dentist data from payload if provided
        dentist_data = payload.get("dentist_data")

        # Prepare metadata for Stripe (includes dentist data for webhook processing)
        metadata = {
            "tenant_id": str(tenant.id),
            "tenant_schema": tenant.schema_name,
            "user_id": str(user.id),
            "action": "ADD_DENTIST",
            "additional_dentists": str(additional_dentists),
        }

        # Store dentist data in metadata (Stripe allows up to 500 chars per key)
        # We'll store it as JSON string in a single metadata field
        if dentist_data:
            # Store essential dentist fields
            dentist_metadata = {
                "name": dentist_data.get("name", ""),
                "email": dentist_data.get("email", ""),
                "mobile": dentist_data.get("mobile", ""),
                "dentist_category": dentist_data.get("dentist_category", ""),
                "default_assistant": dentist_data.get("default_assistant", ""),
            }
            # Store as JSON string (will be parsed in webhook)
            metadata["dentist_data"] = json.dumps(dentist_metadata)

        try:
            # Create a Stripe Checkout Session for the add-dentist addon price
            # Here we define an inline recurring price of $110 per dentist
            checkout_session = stripe.checkout.Session.create(
                payment_method_types=["card"],
                line_items=[
                    {
                        "price_data": {
                            "currency": "aud",  # adjust if needed
                            "unit_amount": 11000,  # $110.00 = 11000 cents
                            "recurring": {"interval": "month"},
                            "product_data": {
                                "name": "Additional Dentist Seat",
                            },
                        },
                        "quantity": additional_dentists,
                    }
                ],
                mode="subscription",
                success_url=success_url,
                cancel_url=cancel_url,
                client_reference_id=f"{tenant.schema_name}__{user.id}__ADD_DENTIST",
                metadata=metadata,
            )

            if log_entry:
                with schema_context(public_schema):
                    log_entry.status = "completed"
                    log_entry.save()

            return Response(
                {
                    "status": "success",
                    "checkout_url": checkout_session.url,
                },
                status=status.HTTP_200_OK,
            )

        except Exception as exc:  # pylint: disable=broad-exception-caught

            logger.error(
                "Unexpected error in AddDentistBillingView (Stripe): %s",
                exc,
                exc_info=True,
            )
            if log_entry:
                try:
                    with schema_context(public_schema):
                        log_entry.status = "failed"
                        log_entry.error_message = str(exc)
                        log_entry.save()
                except Exception as e:  # pylint: disable=broad-exception-caught
                    logger.warning("Error saving log entry: %s", e, exc_info=True)
            return Response(
                {
                    "status": "error",
                    "message": "Unable to create Stripe checkout session.",
                    "error": str(exc) if settings.DEBUG else None,
                },
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )


@api_view(["GET"])
@permission_classes([AllowAny])
def webhook_test_endpoint(request):
    """
    Test endpoint for webhook connectivity
    """
    return Response(
        {
            "status": "ok",
            "message": "Webhook endpoint is accessible",
            "timestamp": timezone.now().isoformat(),
            "server_time": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
        }
    )


@api_view(["POST"])
@permission_classes([AllowAny])
def test_tenant_creation(request):
    """
    Test endpoint for manual tenant creation (development only)
    """
    if not settings.DEBUG:
        return Response(
            {"error": "This endpoint is only available in debug mode"},
            status=status.HTTP_403_FORBIDDEN,
        )

    # Sample test data
    test_data = {
        "event": "subscription_created",
        "user": {
            "email": request.data.get("email", "test@example.com"),
            "full_name": request.data.get("full_name", "Test User"),
            "wp_user_id": request.data.get("wp_user_id", 999),
            "phone": request.data.get("phone", "+1234567890"),
        },
        "subscription": {
            "id": f"test_sub_{secrets.token_hex(8)}",
            "plan": request.data.get("plan", "premium"),
            "status": "active",
        },
        "organization": {
            "name": request.data.get("org_name", "Test Organization"),
            "subdomain": request.data.get("subdomain", f"test-{secrets.token_hex(4)}"),
        },
    }

    # Process through webhook handler
    webhook_view = WordPressWebhookView()
    mock_request = type("MockRequest", (), {"data": test_data})()

    response = webhook_view.post(mock_request)
    return response


@api_view(["GET"])
@permission_classes([AllowAny])
def webhook_return_endpoint(request):
    """
    Handle return URL redirects from WordPress after payment completion.
    This is a fallback endpoint for legacy WordPress configurations.

    Expected parameters:
    - email: User's email address
    - wp_user_id: WordPress user ID
    - status: Payment status (success/failed)
    - verification_token: HMAC verification token (optional)
    - ts: Timestamp
    """
    try:
        # Extract parameters
        email = request.GET.get("email")
        wp_user_id = request.GET.get("wp_user_id")

        if not email or not wp_user_id:
            return JsonResponse(
                {"error": "Missing required parameters: email and wp_user_id"},
                status=400,
            )

        # Try to find existing tenant by wp_user_id
        try:
            tenant = Tenant.objects.get(wp_user_id=wp_user_id)

            # Get the primary domain for redirect
            primary_domain = Domain.objects.filter(
                tenant=tenant, is_primary=True
            ).first()

            if primary_domain:
                protocol = "https" if not settings.DEBUG else "http"

                if settings.DEBUG:
                    frontend_port = getattr(settings, "FRONTEND_PORT", "5173")
                    login_url = (
                        f"{protocol}://{primary_domain.domain}:{frontend_port}/login/"
                    )
                else:
                    login_url = f"{protocol}://{primary_domain.domain}/login/"

                # Return HTML redirect page
                html_content = f"""
                <!DOCTYPE html>
                <html>
                <head>
                    <title>Redirecting to Your Account</title>
                    <meta http-equiv="refresh" content="3;url={login_url}">
                    <style>
                        body {{
                            font-family: Arial, sans-serif;
                            text-align: center;
                            padding: 50px;
                            background-color: #f5f5f5;
                        }}
                        .container {{
                            max-width: 600px;
                            margin: 0 auto;
                            background: white;
                            padding: 40px;
                            border-radius: 10px;
                            box-shadow: 0 2px 10px rgba(0,0,0,0.1);
                        }}
                        .success {{
                            color: #28a745;
                            font-size: 24px;
                            margin-bottom: 20px;
                        }}
                        .loading {{
                            color: #007bff;
                            font-size: 18px;
                            margin-bottom: 20px;
                        }}
                        .spinner {{
                            border: 4px solid #f3f3f3;
                            border-top: 4px solid #007bff;
                            border-radius: 50%;
                            width: 40px;
                            height: 40px;
                            animation: spin 1s linear infinite;
                            margin: 20px auto;
                        }}
                        @keyframes spin {{
                            0% {{ transform: rotate(0deg); }}
                            100% {{ transform: rotate(360deg); }}
                        }}
                        .manual-link {{
                            margin-top: 20px;
                        }}
                        .manual-link a {{
                            color: #007bff;
                            text-decoration: none;
                            font-weight: bold;
                        }}
                    </style>
                </head>
                <body>
                    <div class="container">
                        <div class="success">✅ Payment Successful!</div>
                        <div class="loading">Setting up your account...</div>
                        <div class="spinner"></div>
                        <p>You will be automatically redirected to your SmileScribe AI account in 3 seconds.</p>
                        <div class="manual-link">
                            <p>If you're not redirected automatically, <a href="{login_url}">click here to access your account</a>.</p>
                        </div>
                    </div>
                    <script>
                        setTimeout(function() {{
                            window.location.href = '{login_url}';
                        }}, 3000);
                    </script>
                </body>
                </html>
                """

                return HttpResponse(html_content, content_type="text/html")

            logger.error(
                "No primary domain found for tenant: %s", tenant.name, exc_info=True
            )
            return JsonResponse(
                {"error": "Account setup incomplete - no domain configured"},
                status=500,
            )

        except Tenant.DoesNotExist:
            logger.warning("No tenant found for wp_user_id: %s", wp_user_id)

            # Return a message indicating account is being set up
            html_content = f"""
            <!DOCTYPE html>
            <html>
            <head>
                <title>Account Setup in Progress</title>
                <style>
                    body {{
                        font-family: Arial, sans-serif;
                        text-align: center;
                        padding: 50px;
                        background-color: #f5f5f5;
                    }}
                    .container {{
                        max-width: 600px;
                        margin: 0 auto;
                        background: white;
                        padding: 40px;
                        border-radius: 10px;
                        box-shadow: 0 2px 10px rgba(0,0,0,0.1);
                    }}
                    .info {{
                        color: #17a2b8;
                        font-size: 24px;
                        margin-bottom: 20px;
                    }}
                    .message {{
                        color: #6c757d;
                        font-size: 16px;
                        line-height: 1.6;
                    }}
                </style>
            </head>
            <body>
                <div class="container">
                    <div class="info">🚀 Account Setup in Progress</div>
                    <div class="message">
                        <p>Thank you for your payment! Your SmileScribe AI account is being set up.</p>
                        <p>You will receive an email with login instructions shortly at: <strong>{email}</strong></p>
                        <p>This process usually takes a few minutes. Please check your email for further instructions.</p>
                    </div>
                </div>
            </body>
            </html>
            """

            return HttpResponse(html_content, content_type="text/html")

    except Exception as e:  # pylint: disable = broad-exception-caught
        logger.error("Error in webhook return endpoint: %s", e, exc_info=True)

        # Return error page
        html_content = """
        <!DOCTYPE html>
        <html>
        <head>
            <title>Setup Error</title>
            <style>
                body {{
                    font-family: Arial, sans-serif;
                    text-align: center;
                    padding: 50px;
                    background-color: #f5f5f5;
                }}
                .container {{
                    max-width: 600px;
                    margin: 0 auto;
                    background: white;
                    padding: 40px;
                    border-radius: 10px;
                    box-shadow: 0 2px 10px rgba(0,0,0,0.1);
                }}
                .error {{
                    color: #dc3545;
                    font-size: 24px;
                    margin-bottom: 20px;
                }}
                .message {{
                    color: #6c757d;
                    font-size: 16px;
                    line-height: 1.6;
                }}
            </style>
        </head>
        <body>
            <div class="container">
                <div class="error">⚠️ Setup Error</div>
                <div class="message">
                    <p>There was an issue setting up your account. Please contact support for assistance.</p>
                    <p>Reference: Return endpoint error</p>
                </div>
            </div>
        </body>
        </html>
        """

        return HttpResponse(html_content, content_type="text/html", status=500)
