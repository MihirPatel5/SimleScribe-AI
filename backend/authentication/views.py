# pylint: disable = too-many-lines
"""Views for the authentication app, featuring a multi-step OTP flow."""
import base64
import json
import logging
import secrets
import time
from datetime import datetime, timedelta
from datetime import timezone as datetime_timezone
from io import BytesIO
from threading import Thread

import qrcode
import requests
import stripe
from django.conf import settings
from django.contrib.auth import authenticate, login
from django.contrib.auth.tokens import default_token_generator
from django.core import signing
from django.core.cache import cache
from django.core.exceptions import ValidationError
from django.core.signing import BadSignature, SignatureExpired
from django.db import IntegrityError, connection, transaction
from django.utils import timezone
from django.utils.decorators import method_decorator
from django.utils.encoding import force_bytes, force_str
from django.utils.http import urlsafe_base64_decode, urlsafe_base64_encode
from django.views.decorators.csrf import csrf_exempt, ensure_csrf_cookie
from django_otp.plugins.otp_static.models import StaticDevice, StaticToken
from django_otp.plugins.otp_totp.models import TOTPDevice
from django_tenants.utils import get_public_schema_name, schema_context
from drf_yasg import openapi
from drf_yasg.utils import swagger_auto_schema
from rest_framework import generics, permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle, ScopedRateThrottle
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken
from tenants.models import (
    Domain,
    Invoice,
    StripeEventLog,
    Subscription,
    Tenant,
    TenantUser,
)
from tenants.utils import (  # pylint: disable=import-outside-toplevel
    create_tenant_admin_user,
    generate_schema_name,
    setup_tenant_default_data,
)

from .models import User
from .permissions import IsAdminUser, IsSuperAdmin
from .serializers import (
    AdminTokenObtainPairSerializer,
    AdminUserSerializer,
    LoginSerializer,
    PasswordResetConfirmSerializer,
    PasswordResetRequestSerializer,
    TenantSignupSerializer,
    UserProfileSerializer,
)
from .throttling import (
    EmailScopedRateThrottle,
    LoginRateThrottle,
    OTPRequestThrottle,
    PasswordResetThrottle,
    SignupThrottle,
)
from .utils import (
    generate_otp,
    send_backup_codes_email,
    send_custom_email,
    send_forgot_password_email,
    send_invoice_success_email,
    send_sms_otp,
    validate_otp_input,
)

logger = logging.getLogger(__name__)

stripe.api_key = settings.STRIPE_SECRET_KEY


class FrontendConfigView(APIView):
    """
    Public endpoint to expose safe frontend configuration.
    """

    permission_classes = [permissions.AllowAny]

    def get(self, request):
        return Response({"recaptcha_site_key": settings.RECAPTCHA_SITE_KEY})


class SendEmailOtpView(APIView):
    """Send an email OTP to the user's email address."""

    permission_classes = [
        permissions.AllowAny,
    ]

    def get(self, request):  # pylint: disable=unused-argument
        otp = generate_otp()

        send_custom_email("testuser1@yopmail.com", otp)
        return Response(
            {"success": "Email OTP sent successfully."}, status=status.HTTP_200_OK
        )


def send_email_otp(user):
    """Generate, save, and send an email OTP."""
    otp = generate_otp()
    user.email_verification_code = otp
    user.email_otp_created_at = timezone.now()
    user.save()

    # Send email asynchronously
    def send_email_async():
        try:
            send_custom_email(user.email, otp)
        except Exception as e:  # pylint: disable=broad-exception-caught
            logger.warning(
                "Failed to send email OTP to %s: %s", user.email, e, exc_info=True
            )

    email_thread = Thread(target=send_email_async)
    email_thread.daemon = True
    email_thread.start()


OTP_TOKEN_MAX_AGE_SECONDS = 600  # 10 minutes


def _get_user_from_signed_token(  # pylint: disable=too-many-statements
    token: str, expected_action: str
) -> User:  # pylint: disable = too-many-statements
    """Resolve a User from a signed, short-lived verification token.

    The token payload is expected to contain at least:
    {"user_id": <int>, "action": <str>}.

    This function searches for the user across all schemas (public and tenants)
    to handle cases where the user was created in a tenant schema but verification
    is called from a different schema context.
    """
    logger.debug(
        "_get_user_from_signed_token called with expected_action=%s", expected_action
    )

    try:
        data = signing.loads(
            token, max_age=OTP_TOKEN_MAX_AGE_SECONDS, salt="otp_verification"
        )
        logger.debug(
            "Token decoded successfully: user_id=%s, action=%s",
            data.get("user_id"),
            data.get("action"),
        )
    except SignatureExpired as exc:  # pragma: no cover - defensive
        logger.warning("Token expired: %s", exc)
        raise PermissionDenied("Verification token has expired.") from exc
    except BadSignature as exc:  # pragma: no cover - defensive
        logger.warning("Invalid token signature: %s", exc)
        raise PermissionDenied("Invalid verification token.") from exc

    user_id = data.get("user_id")
    token_action = data.get("action")

    if not user_id or token_action != expected_action:
        logger.warning(
            "Token validation failed: user_id=%s, token_action=%s, expected_action=%s",
            user_id,
            token_action,
            expected_action,
        )
        raise PermissionDenied("Invalid verification token.")

    # Try to find user in current schema first
    public_schema = get_public_schema_name()
    current_schema = getattr(connection, "schema_name", public_schema)
    logger.debug(
        "Searching for user_id=%s in current schema: %s", user_id, current_schema
    )

    try:
        user = User.objects.get(id=user_id)
        logger.debug(
            "Found user in current schema (%s): %s", current_schema, user.email
        )
        return user
    except User.DoesNotExist:
        logger.debug(
            "User not found in current schema (%s), searching other schemas...",
            current_schema,
        )

        # Search in public schema if not already there
        if current_schema != public_schema:
            logger.debug("Searching in public schema: %s", public_schema)
            try:
                with schema_context(public_schema):
                    user = User.objects.get(id=user_id)
                    logger.debug("Found user in public schema: %s", user.email)
                    return user
            except User.DoesNotExist:
                logger.debug("User not found in public schema")
            except Exception as e:  # pylint: disable=broad-exception-caught
                logger.warning("Error searching public schema: %s", e, exc_info=True)

        # Search in all tenant schemas
        logger.debug("Searching in tenant schemas...")
        try:
            with schema_context(public_schema):
                try:
                    tenants = Tenant.objects.filter(is_active=True)
                    tenant_count = tenants.count()
                    logger.debug("Found %d active tenant(s) to search", tenant_count)

                    for tenant in tenants:
                        logger.debug(
                            "Searching in tenant schema: %s (tenant_id=%s)",
                            tenant.schema_name,
                            tenant.id,
                        )
                        try:
                            with schema_context(tenant.schema_name):
                                user = User.objects.get(id=user_id)
                                logger.debug(
                                    "Found user in tenant schema %s: %s",
                                    tenant.schema_name,
                                    user.email,
                                )
                                return user
                        except User.DoesNotExist:
                            logger.debug(
                                "User not found in tenant schema %s",
                                tenant.schema_name,
                            )
                            continue
                        except Exception as e:  # pylint: disable=broad-exception-caught
                            logger.warning(
                                "Error searching tenant schema %s: %s",
                                tenant.schema_name,
                                e,
                                exc_info=True,
                            )
                            continue
                except Exception as e:  # pylint: disable=broad-exception-caught
                    logger.warning("Error querying Tenant model: %s", e, exc_info=True)
        except Exception as e:  # pylint: disable=broad-exception-caught
            logger.warning("Error accessing tenant schemas: %s", e, exc_info=True)

        # User not found in any schema
        logger.error(
            "User with id=%s not found in any schema (current=%s, public=%s)",
            user_id,
            current_schema,
            public_schema,
        )
        raise PermissionDenied("Invalid verification token.") from None


class RegisterView(APIView):
    """Self-service signup endpoint that creates a tenant and primary admin.

    This replaces the previous disabled registration flow and implements the
    Django-only signup + tenant creation described in the new requirements.

    Flow:
    - Validate user + clinic fields via TenantSignupSerializer.
    - Create Tenant (schema + metadata) and primary Domain.
    - Within the tenant schema, create a Tenant Admin user using the
      existing create_tenant_admin_user helper.
    - Copy global templates and setup default tenant data.
    - In public schema, create a TenantUser link for cross-schema reference.

    All operations run inside a single transaction; if any step fails the
    entire signup is rolled back.
    """

    permission_classes = [
        permissions.AllowAny,
    ]
    authentication_classes = []  # Explicitly disable session auth/CSRF for registration
    throttle_classes = [SignupThrottle, EmailScopedRateThrottle]

    @swagger_auto_schema(request_body=TenantSignupSerializer)
    def post(  # pylint: disable=unused-argument, too-many-locals, too-many-return-statements,too-many-branches
        self, request
    ):
        serializer = TenantSignupSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        data = serializer.validated_data

        email = data["email"].lower()
        full_name = data["full_name"]
        mobile = data["mobile_phone_number"]
        raw_password = data["password"]
        clinic_name = data["clinic_name"]
        subdomain = data["subdomain"].lower()
        ahpra_number = data["ahpra_registration_number"]

        # Derive schema name and domain from subdomain
        schema_name = generate_schema_name(subdomain)
        domain_suffix = getattr(settings, "TENANT_DOMAIN_SUFFIX", "dentalnote.ai")

        try:
            with transaction.atomic():
                # Check for existing records to prevent enumeration and duplicates
                if User.objects.filter(email__iexact=email).exists():
                    raise IntegrityError("email")

                if User.objects.filter(mobile_phone_number=mobile).exists():
                    raise IntegrityError("mobile_phone_number")

                if Tenant.objects.filter(
                    ahpra_registration_number__iexact=ahpra_number
                ).exists():
                    raise IntegrityError("ahpra_registration_number")

                # Create tenant organization in public schema
                tenant = Tenant.objects.create(
                    schema_name=schema_name,
                    name=clinic_name,
                    description="Self-service signup tenant",
                    ahpra_registration_number=ahpra_number,
                    subscription_status="trial",
                    is_active=True,
                    trial_start_date=timezone.now(),
                )

                # Create primary domain mapping
                domain = Domain.objects.create(
                    domain=f"{subdomain}.{domain_suffix}",
                    tenant=tenant,
                    is_primary=True,
                )

                # Switch to tenant schema and create the admin user + default data
                with schema_context(tenant.schema_name):
                    admin_user = create_tenant_admin_user(
                        email=email,
                        full_name=full_name,
                        phone=mobile,
                        raw_password=raw_password,
                    )

                    admin_user.role = "Tenant Admin"
                    admin_user.is_staff = (
                        False  # Restricted to tenant schema, no public staff access
                    )
                    admin_user.save(update_fields=["role", "is_staff"])

                    # Initialize mobile OTP
                    otp = generate_otp()
                    admin_user.mobile_verification_code = otp
                    admin_user.mobile_otp_created_at = timezone.now()
                    admin_user.is_active = False
                    admin_user.status = "Inactive"
                    admin_user.save()

                    # Send SMS asynchronously
                    def send_sms_async():
                        try:
                            send_sms_otp(admin_user.mobile_phone_number, otp)
                        except Exception as e:  # pylint: disable=broad-exception-caught
                            logger.warning("Failed to send SMS OTP: %s", e)

                    sms_thread = Thread(target=send_sms_async)
                    sms_thread.daemon = True
                    sms_thread.start()

                    # Copy global templates and default tenant data
                    setup_tenant_default_data(tenant.schema_name)
                    admin_user_id = admin_user.id

                # Create TenantUser link in public schema
                with schema_context(get_public_schema_name()):
                    try:
                        TenantUser.objects.create(
                            tenant=tenant,
                            user_id=admin_user_id,
                            role="tenant_admin",
                            is_primary_admin=True,
                        )
                    except Exception as e:  # pylint: disable=broad-exception-caught
                        logger.error("Error creating TenantUser link: %s", e)
                        raise

        except IntegrityError:
            time.sleep(0.1)
            return Response(
                {
                    "detail": "Registration failed. The information provided may already be in use. Please check your details and try again.",
                    "error_code": "REGISTRATION_CONFLICT",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        except ValidationError as e:
            logger.error("Tenant validation failed: %s", e)
            return Response(
                {
                    "detail": "Invalid tenant data provided. Please check your information and try again."
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        except Exception as e:  # pylint: disable=broad-exception-caught
            logger.critical("Unexpected error during tenant creation: %s", e)
            return Response(
                {"detail": "Failed to create clinic account. Please contact support."},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )

        # Success response
        protocol = "https" if not settings.DEBUG else "http"

        if settings.DEBUG:
            frontend_port = getattr(settings, "FRONTEND_PORT", "5173")
            login_url = f"{protocol}://{domain.domain}:{frontend_port}/login/"
        else:
            login_url = f"{protocol}://{domain.domain}/login/"

        mobile_token = signing.dumps(
            {"user_id": admin_user_id, "action": "mobile_otp"},
            salt="otp_verification",
        )

        with schema_context(tenant.schema_name):
            admin_user_email = User.objects.get(id=admin_user_id).email

        return Response(
            {
                "status": "success",
                "message": "Tenant and admin user created successfully. A mobile OTP has been sent; please verify your mobile, then verify your email before logging in.",
                "tenant_id": tenant.id,
                "tenant_name": tenant.name,
                "schema_name": tenant.schema_name,
                "domain": domain.domain,
                "admin_email": admin_user_email,
                "login_url": login_url,
                "mobile_verification_token": mobile_token,
            },
            status=status.HTTP_201_CREATED,
        )


class VerifyMobileOTPView(APIView):
    """Handles Step 2: Verifying mobile OTP and sending email OTP."""

    permission_classes = [
        permissions.AllowAny,
    ]
    authentication_classes = []
    throttle_classes = [AnonRateThrottle, ScopedRateThrottle]
    throttle_scope = "otp_request"

    @swagger_auto_schema(
        request_body=openapi.Schema(
            type=openapi.TYPE_OBJECT,
            required=["token", "otp"],
            properties={
                "token": openapi.Schema(
                    type=openapi.TYPE_STRING,
                    description="Signed mobile verification token from registration",
                ),
                "otp": openapi.Schema(type=openapi.TYPE_STRING),
            },
        )
    )
    def post(self, request):
        """Verify mobile OTP and trigger email OTP sending."""
        token = request.data.get("token")
        raw_otp = request.data.get("otp")

        # Validate and sanitize OTP
        is_valid, otp, error = validate_otp_input(raw_otp)
        if not is_valid:
            # Add constant-time delay to prevent timing attacks
            time.sleep(0.1)
            return Response({"error": error}, status=status.HTTP_400_BAD_REQUEST)

        if not token:
            time.sleep(0.1)
            return Response(
                {"error": "token is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        # Add timing attack mitigation
        time.sleep(0.1)

        try:
            user = _get_user_from_signed_token(token, expected_action="mobile_otp")
        except PermissionDenied as exc:  # pragma: no cover - defensive
            return Response({"error": str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        # Ensure we actually have an active OTP on record
        if not user.mobile_verification_code or not user.mobile_otp_created_at:
            return Response(
                {"error": "No active OTP found. Please request a new code."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        # Check if OTP is expired (e.g., valid for 10 minutes)
        if user.mobile_otp_created_at < timezone.now() - timedelta(minutes=10):
            return Response(
                {"error": "OTP has expired."}, status=status.HTTP_400_BAD_REQUEST
            )

        if user.mobile_verification_code != otp:
            return Response(
                {"error": "Invalid OTP."}, status=status.HTTP_400_BAD_REQUEST
            )

        user.is_mobile_verified = True
        user.mobile_verification_code = None  # Clear OTP after use
        user.save()

        # Send email OTP for the next step
        new_otp = generate_otp()
        user.email_verification_code = new_otp
        user.email_otp_created_at = timezone.now()
        user.save()

        email_token = signing.dumps(
            {"user_id": user.id, "action": "email_otp"},
            salt="otp_verification",
        )

        # Send email asynchronously
        def send_email_async():
            try:
                send_custom_email(user.email, new_otp)
            except Exception as e:  # pylint: disable=broad-exception-caught
                logger.warning(
                    "Failed to send email OTP to %s: %s", user.email, e, exc_info=True
                )

        email_thread = Thread(target=send_email_async)
        email_thread.daemon = True
        email_thread.start()

        return Response(
            {
                "success": "Mobile number verified. Please check your email for the next OTP.",
                "email_verification_token": email_token,
            },
            status=status.HTTP_200_OK,
        )


class VerifyEmailOTPView(APIView):
    """Handles Step 3: Verifying email OTP and activating the account."""

    permission_classes = [
        permissions.AllowAny,
    ]
    authentication_classes = []
    throttle_classes = [AnonRateThrottle, ScopedRateThrottle]
    throttle_scope = "otp_request"

    @swagger_auto_schema(
        request_body=openapi.Schema(
            type=openapi.TYPE_OBJECT,
            required=["token", "otp"],
            properties={
                "token": openapi.Schema(
                    type=openapi.TYPE_STRING,
                    description="Signed email verification token from mobile verification",
                ),
                "otp": openapi.Schema(type=openapi.TYPE_STRING),
            },
        )
    )
    def post(self, request):
        """Verify email OTP and activate the user's account."""
        token = request.data.get("token")
        raw_otp = request.data.get("otp")

        # Validate and sanitize OTP
        is_valid, otp, error = validate_otp_input(raw_otp)
        if not is_valid:
            # Add constant-time delay to prevent timing attacks
            time.sleep(0.1)
            return Response({"error": error}, status=status.HTTP_400_BAD_REQUEST)

        if not token:
            time.sleep(0.1)
            return Response(
                {"error": "token is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        # Add timing attack mitigation
        time.sleep(0.1)

        try:
            user = _get_user_from_signed_token(token, expected_action="email_otp")
        except PermissionDenied as exc:  # pragma: no cover - defensive
            return Response({"error": str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        # Ensure an active email OTP exists
        if not user.email_verification_code or not user.email_otp_created_at:
            return Response(
                {"error": "No active OTP found. Please request a new code."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if user.email_otp_created_at < timezone.now() - timedelta(minutes=10):
            return Response(
                {"error": "OTP has expired."}, status=status.HTTP_400_BAD_REQUEST
            )

        if user.email_verification_code != otp:
            return Response(
                {"error": "Invalid OTP."}, status=status.HTTP_400_BAD_REQUEST
            )

        user.is_email_verified = True
        user.is_active = True  # Activate the account
        user.status = "Active"  # Set status to Active
        user.email_verification_code = None
        user.save()

        return Response(
            {
                "success": "Email verified. Your account is now active and you can log in."
            },
            status=status.HTTP_200_OK,
        )


class ResendMobileOTPView(APIView):
    """Handles resending the mobile OTP."""

    permission_classes = [
        permissions.AllowAny,
    ]
    authentication_classes = []
    throttle_scope = "otp_request"

    @swagger_auto_schema(
        request_body=openapi.Schema(
            type=openapi.TYPE_OBJECT,
            required=["token"],
            properties={
                "token": openapi.Schema(
                    type=openapi.TYPE_STRING,
                    description="Signed mobile verification token from registration",
                )
            },
        )
    )
    def post(self, request):
        """Generate and resend a new mobile OTP."""
        token = request.data.get("token")
        if not token:
            return Response(
                {"error": "token is required."}, status=status.HTTP_400_BAD_REQUEST
            )

        user = _get_user_from_signed_token(token, expected_action="mobile_otp")

        otp = generate_otp()
        user.mobile_verification_code = otp
        user.mobile_otp_created_at = timezone.now()
        user.save()

        # Send SMS asynchronously
        def send_sms_async():
            try:
                send_sms_otp(user.mobile_phone_number, otp)
            except Exception as e:  # pylint: disable=broad-exception-caught
                logger.warning(
                    "Failed to send SMS OTP to %s: %s",
                    user.mobile_phone_number,
                    e,
                    exc_info=True,
                )

        sms_thread = Thread(target=send_sms_async)
        sms_thread.daemon = True
        sms_thread.start()

        return Response(
            {"success": "A new OTP has been sent to your mobile."},
            status=status.HTTP_200_OK,
        )


@method_decorator(ensure_csrf_cookie, name="dispatch")
class GetCSRFToken(APIView):
    """
    View to ensure the CSRF cookie is set for the client.
    """

    permission_classes = [permissions.AllowAny]

    def get(self, request):
        return Response({"success": "CSRF cookie set"})


class LoginView(APIView):
    """API view for user login and token generation with enhanced rate limiting."""

    permission_classes = [
        permissions.AllowAny,
    ]
    authentication_classes = []
    throttle_classes = [LoginRateThrottle]

    @swagger_auto_schema(request_body=LoginSerializer)
    def post(self, request):  # pylint: disable=too-many-locals
        """Handle user login and return JWT tokens on success."""
        serializer = LoginSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        email = serializer.validated_data["email"].lower().strip()
        password = serializer.validated_data["password"]
        recaptcha_token = serializer.validated_data.get("recaptcha_token")

        # 1. Check failed attempts threshold and lockout status from cache
        failure_cache_key = f"failed_login_attempts:{email}"
        lockout_cache_key = f"lockout:{email}"

        failed_attempts = cache.get(failure_cache_key, 0)
        lockout_time = cache.get(lockout_cache_key)

        # 2. Hard Lockout Check (Step 5+)
        if lockout_time:
            now = timezone.now().timestamp()
            remaining = int(max(0, lockout_time - now))

            if remaining > 0:
                return Response(
                    {
                        "error": "too_many_requests",
                        "detail": f"Account temporarily locked due to multiple failed attempts. Please try again in {remaining} seconds.",
                        "retry_after": remaining,
                    },
                    status=status.HTTP_429_TOO_MANY_REQUESTS,
                )
            else:
                # Lockout expired, clear it
                cache.delete(lockout_cache_key)

        if failed_attempts >= 5:
            # Set a 30-minute hard lockout (timestamp-based for precision)
            lockout_expiry = timezone.now().timestamp() + 1800
            cache.set(lockout_cache_key, lockout_expiry, 1800)

            return Response(
                {
                    "error": "too_many_requests",
                    "detail": "Too many failed attempts. Account locked for 30 minutes.",
                    "retry_after": 1800,
                },
                status=status.HTTP_429_TOO_MANY_REQUESTS,
            )

        # 3. reCAPTCHA Requirement (Step 3 & 4)
        if failed_attempts >= 3:
            if not recaptcha_token:
                return Response(
                    {
                        "error": "captcha_required",
                        "detail": "Multiple failed attempts detected. Please complete the CAPTCHA.",
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )

            if settings.DEBUG and recaptcha_token == "PASSTHROUGH":
                pass
            elif settings.RECAPTCHA_PRIVATE_KEY:
                data = {
                    "secret": settings.RECAPTCHA_PRIVATE_KEY,
                    "response": recaptcha_token,
                }
                try:
                    r = requests.post(
                        "https://www.google.com/recaptcha/api/siteverify",
                        data=data,
                        timeout=5,
                    )
                    result = r.json()
                    if not result.get("success"):
                        return Response(
                            {"error": "Invalid CAPTCHA. Please try again."},
                            status=status.HTTP_400_BAD_REQUEST,
                        )
                except Exception as e:
                    logger.error(f"CAPTCHA verification failed: {e}")
                    pass

        # Search for user across schemas (public and tenants)
        user_obj = None
        public_schema = get_public_schema_name()
        current_schema = getattr(connection, "schema_name", public_schema)
        user_schema = None  # Track which schema the user was found in

        logger.debug(
            "LoginView: Searching for user with email=%s in schema=%s",
            email,
            current_schema,
        )

        # Try current schema first
        try:
            user_obj = User.objects.get(email=email)
            user_schema = current_schema
            logger.debug("Found user in current schema: %s", user_obj.email)
        except User.DoesNotExist:
            logger.debug("User not found in current schema, searching other schemas...")

            # Search in public schema if not already there
            if current_schema != public_schema:
                try:
                    with schema_context(public_schema):
                        user_obj = User.objects.get(email=email)
                        user_schema = public_schema
                        logger.debug("Found user in public schema: %s", user_obj.email)
                except User.DoesNotExist:
                    pass

            # Search in all tenant schemas
            if user_obj is None:
                try:
                    with schema_context(public_schema):
                        # Tenant is already imported at top of file, no need to re-import
                        tenants = Tenant.objects.filter(is_active=True)
                        logger.debug(
                            "Searching %s tenant schemas for user", tenants.count()
                        )

                        for tenant in tenants:
                            try:
                                with schema_context(tenant.schema_name):
                                    user_obj = User.objects.get(email=email)
                                    user_schema = tenant.schema_name
                                    logger.debug(
                                        "Found user in tenant schema %s: %s",
                                        tenant.schema_name,
                                        user_obj.email,
                                    )
                                    break
                            except User.DoesNotExist:
                                continue
                except Exception as e:  # pylint: disable=broad-exception-caught
                    logger.warning(
                        "Error searching tenant schemas: %s", e, exc_info=True
                    )

        if user_obj is None:
            logger.warning("User not found with email=%s in any schema", email)

            cache.set(failure_cache_key, failed_attempts + 1, 3600)

            return Response(
                {"error": "Invalid username or password."},
                status=status.HTTP_401_UNAUTHORIZED,
            )

        if current_schema == public_schema:
            allowed_public_roles = [
                "Super Admin",
                "Support Staff",
                "Content Manager",
                "Billing Manager",
            ]

            if not (user_obj.is_superuser or user_obj.role in allowed_public_roles):
                # Block tenant users (Tenant Admin, User) from logging in on public URLs
                # Provide a helpful message as requested by the user
                if user_obj.role in ["Tenant Admin", "User"]:
                    return Response(
                        {
                            "error": "This account must log in via your clinic's specific subdomain."
                        },
                        status=status.HTTP_403_FORBIDDEN,
                    )

                # Fallback for any other unauthorized role at public schema
                raise PermissionDenied("Invalid email or password.")

        else:
            with schema_context(public_schema):
                try:
                    tenant = Tenant.objects.get(schema_name=current_schema)
                except Tenant.DoesNotExist:
                    tenant = None

                if tenant is not None:
                    is_member = TenantUser.objects.filter(
                        tenant=tenant,
                        user_id=user_obj.id,
                        is_active=True,
                    ).exists()
                    if not is_member:
                        raise PermissionDenied("Invalid email or password.")

        # First, check if the user account is active.
        if not user_obj.is_active:
            if user_obj.status == "Inactive":
                message = "This account is blocked. Please contact the administrator."
            else:
                message = "This account is not active. Please complete the verification process."

            return Response(
                {"error": message},
                status=status.HTTP_401_UNAUTHORIZED,
            )

        # If the account is active, then try to authenticate.
        logger.debug(
            "Attempting to authenticate user: %s, username=%s, schema=%s",
            user_obj.email,
            user_obj.username,
            user_schema,
        )

        # Authenticate in the schema where the user was found
        user = None
        if user_schema and user_schema != current_schema:
            # User is in a different schema, authenticate there
            logger.debug("Authenticating in user's schema: %s", user_schema)
            try:
                with schema_context(user_schema):
                    user = authenticate(username=user_obj.email, password=password)
                    if user:
                        logger.debug("Authentication successful in user schema")
                    else:
                        logger.warning(
                            "Authentication failed in user schema %s for email %s",
                            user_schema,
                            user_obj.email,
                        )
            except Exception as e:  # pylint: disable=broad-exception-caught
                logger.warning(
                    "Error authenticating in user schema %s: %s",
                    user_schema,
                    e,
                    exc_info=True,
                )

        # If not authenticated yet, try current schema
        if user is None:
            logger.debug("Authenticating in current schema: %s", current_schema)
            user = authenticate(username=user_obj.email, password=password)
            if user:
                logger.debug("Authentication successful in current schema")

        if user is None:
            # This means the password was incorrect.
            logger.warning("Authentication failed for user: %s", user_obj.email)

            # Increment failed attempts in cache (expires in 1 hour)
            cache.set(failure_cache_key, failed_attempts + 1, 3600)

            return Response(
                {"error": "Invalid username or password."},
                status=status.HTTP_401_UNAUTHORIZED,
            )

        logger.debug("Authentication successful for user: %s", user.email)

        # Reset failed attempts and lockout on success
        cache.delete(failure_cache_key)
        cache.delete(failure_cache_key)
        cache.delete(lockout_cache_key)

        # Establish a Django session for inactivity tracking (HIPAA)
        login(request, user)

        refresh = RefreshToken.for_user(user)
        refresh["role"] = user.role
        refresh["is_superuser"] = user.is_superuser
        refresh["token_version"] = getattr(user, "token_version", 0)

        access_token = refresh.access_token
        access_token["role"] = user.role
        access_token["is_superuser"] = user.is_superuser
        access_token["token_version"] = getattr(user, "token_version", 0)

        return Response(
            {
                "refresh": str(refresh),
                "access": str(refresh.access_token),
                "role": user.role,
            },
            status=status.HTTP_200_OK,
        )


class PasswordResetRequestView(APIView):
    """Step 1: Request a password reset link to be sent via email."""

    permission_classes = [
        permissions.AllowAny,
    ]
    authentication_classes = []
    throttle_classes = [OTPRequestThrottle, EmailScopedRateThrottle]

    @swagger_auto_schema(request_body=PasswordResetRequestSerializer)
    def post(self, request):
        """Validate email and send a password reset link."""
        serializer = PasswordResetRequestSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        email = serializer.validated_data["email"]
        try:
            user = User.objects.get(email=email)
        except User.DoesNotExist:
            # Do not reveal that the user does not exist
            return Response(
                {
                    "success": "If an account with that email exists, we have sent instructions."
                },
                status=status.HTTP_200_OK,
            )

        # Generate token and URL
        uidb64 = urlsafe_base64_encode(force_bytes(user.pk))
        token = default_token_generator.make_token(user)
        frontend_url = settings.FRONTEND_URL  # You must set this in your .env file
        reset_url = f"{frontend_url}/reset-password/?uidb64={uidb64}&token={token}"

        # Send email asynchronously
        def send_email_async():
            try:
                send_forgot_password_email(user.email, reset_url)
            except Exception as e:  # pylint: disable=broad-exception-caught
                logger.warning(
                    "Failed to send password reset email to %s: %s",
                    user.email,
                    e,
                    exc_info=True,
                )

        email_thread = Thread(target=send_email_async)
        email_thread.daemon = True
        email_thread.start()

        return Response(
            {
                "success": "If an account with that email exists, we have sent instructions."
            },
            status=status.HTTP_200_OK,
        )


class PasswordResetTokenValidateView(APIView):
    """Validate the password reset token from the email link."""

    permission_classes = [
        permissions.AllowAny,
    ]

    def get(self, request, uidb64, token):  # pylint: disable=unused-argument
        try:
            uid = force_str(urlsafe_base64_decode(uidb64))
            user = User.objects.get(pk=uid)
        except (TypeError, ValueError, OverflowError, User.DoesNotExist):
            user = None

        if user is not None and default_token_generator.check_token(user, token):
            return Response({"success": "Token is valid."}, status=status.HTTP_200_OK)
        return Response(
            {"error": "Invalid or expired password reset link."},
            status=status.HTTP_400_BAD_REQUEST,
        )


class PasswordResetSendOTPView(APIView):
    """Step 2: Validate the reset token and send an SMS OTP for final verification."""

    permission_classes = [
        permissions.AllowAny,
    ]
    authentication_classes = []
    # Use composite fingerprint throttling
    throttle_classes = [OTPRequestThrottle]

    def post(self, _request, uidb64, token):
        """Verify the token from the email link and send an SMS OTP."""
        try:
            uid = force_str(urlsafe_base64_decode(uidb64))
            user = User.objects.get(pk=uid)
        except (TypeError, ValueError, OverflowError, User.DoesNotExist):
            user = None

        if user is not None and default_token_generator.check_token(user, token):
            # Token is valid, now send SMS OTP for final verification
            otp = generate_otp()
            user.password_reset_otp = otp
            user.password_reset_otp_created_at = timezone.now()
            user.save()

            # Send SMS asynchronously
            def send_sms_async():
                try:
                    send_sms_otp(user.mobile_phone_number, otp)
                except Exception:  # pylint: disable=broad-exception-caught
                    pass  # Log error if needed, but don't fail the request

            sms_thread = Thread(target=send_sms_async)
            sms_thread.daemon = True
            sms_thread.start()

            return Response(
                {"success": "A verification code has been sent to your mobile."},
                status=status.HTTP_200_OK,
            )

        return Response(
            {"error": "Invalid or expired password reset link."},
            status=status.HTTP_400_BAD_REQUEST,
        )


class PasswordResetConfirmView(APIView):
    """Step 3: Verify the SMS OTP and set the new password."""

    permission_classes = [
        permissions.AllowAny,
    ]
    authentication_classes = []
    throttle_classes = [PasswordResetThrottle]

    @swagger_auto_schema(request_body=PasswordResetConfirmSerializer)
    def post(self, request, uidb64, token):
        """Verify OTP and reset the user's password."""
        serializer = PasswordResetConfirmSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        try:
            uid = force_str(urlsafe_base64_decode(uidb64))
            user = User.objects.get(pk=uid)
        except (TypeError, ValueError, OverflowError, User.DoesNotExist):
            user = None

        # Re-check the email token to ensure this request is still valid
        if not (user is not None and default_token_generator.check_token(user, token)):
            return Response(
                {"error": "Invalid or expired password reset link."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        # Validate and sanitize OTP
        raw_otp = request.data.get("otp")
        is_valid, otp, error = validate_otp_input(raw_otp)

        if not is_valid:
            time.sleep(0.1)
            return Response({"error": error}, status=status.HTTP_400_BAD_REQUEST)

        # Add timing attack mitigation
        time.sleep(0.1)

        # Check the password reset OTP
        if user.password_reset_otp != otp:
            return Response(
                {"error": "Invalid OTP."}, status=status.HTTP_400_BAD_REQUEST
            )

        # Check if OTP is expired
        if user.password_reset_otp_created_at < timezone.now() - timedelta(minutes=10):
            return Response(
                {"error": "OTP has expired."}, status=status.HTTP_400_BAD_REQUEST
            )

        # If all checks pass, check for password reuse
        new_password = serializer.validated_data["password"]
        if user.check_password(new_password):
            return Response(
                {
                    "error": "This password has been used previously. Please use a new password."
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        # Reset the password
        user.set_password(new_password)
        user.password_reset_otp = None  # Clear OTP after use
        user.save()

        return Response(
            {"success": "Your password has been reset successfully."},
            status=status.HTTP_200_OK,
        )


class UserProfileView(generics.RetrieveUpdateAPIView):
    """View to retrieve and update the user's profile."""

    serializer_class = UserProfileSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_object(self):
        """This view should return an object instance of the currently authenticated user."""
        return self.request.user


class ResendEmailOTPView(APIView):
    """Handles resending the email OTP."""

    permission_classes = [
        permissions.AllowAny,
    ]
    authentication_classes = []
    throttle_scope = "otp_request"

    @swagger_auto_schema(
        request_body=openapi.Schema(
            type=openapi.TYPE_OBJECT,
            required=["token"],
            properties={
                "token": openapi.Schema(
                    type=openapi.TYPE_STRING,
                    description="Signed email verification token from mobile verification",
                )
            },
        )
    )
    def post(self, request):
        """Generate and resend a new email OTP."""
        token = request.data.get("token")
        if not token:
            return Response(
                {"error": "token is required."}, status=status.HTTP_400_BAD_REQUEST
            )

        user = _get_user_from_signed_token(token, expected_action="email_otp")

        send_email_otp(user)

        return Response({"success": "A new OTP has been sent to your email."})


class UserViewSet(viewsets.ModelViewSet):  # pylint: disable=too-many-ancestors
    """General user management endpoint used by admins.

    - Superadmins can manage all users.
    - Other admin roles can only see regular users (role="User").
    """

    def get_queryset(self):
        user = self.request.user
        if user.is_superuser:
            return User.objects.all().order_by("-date_joined")
        return User.objects.filter(role="User").order_by("-date_joined")

    serializer_class = AdminUserSerializer

    def get_permissions(self):
        """Assign permissions based on action type."""

        if self.action in ["create", "update", "partial_update", "destroy"]:
            self.permission_classes = [IsSuperAdmin]
        else:
            self.permission_classes = [IsAdminUser]
        return super().get_permissions()

    @action(detail=True, methods=["post"], permission_classes=[IsSuperAdmin])
    def disable(self, request, pk=None):  # pylint: disable=unused-argument
        """Disable a user account (set status to Inactive and is_active False)."""

        user = self.get_object()
        user.status = "Inactive"
        user.is_active = False
        user.save(update_fields=["status", "is_active"])

        return Response(
            {"id": user.id, "status": user.status}, status=status.HTTP_200_OK
        )

    @action(detail=True, methods=["post"], permission_classes=[IsSuperAdmin])
    def enable(self, request, pk=None):  # pylint: disable=unused-argument
        """Re-enable a previously disabled user account."""

        user = self.get_object()
        user.status = "Active"
        user.is_active = True
        user.save(update_fields=["status", "is_active"])

        return Response(
            {"id": user.id, "status": user.status}, status=status.HTTP_200_OK
        )


class LogoutView(APIView):
    """
    Blacklists the user's refresh token to log them out.
    """

    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        """
        Accepts a refresh token and adds it to the blacklist.
        """
        try:
            refresh_token = request.data["refresh"]
            token = RefreshToken(refresh_token)
            token.blacklist()
            return Response(status=status.HTTP_204_NO_CONTENT)
        except (KeyError, TokenError):
            return Response(status=status.HTTP_400_BAD_REQUEST)


class SuperAdminViewSet(viewsets.ModelViewSet):  # pylint: disable=too-many-ancestors
    """Dedicated endpoint to manage Super Admin users only.

    This is used by the Admin Management UI to create and edit superadmin
    accounts explicitly, without mixing in tenant users.
    """

    serializer_class = AdminUserSerializer
    permission_classes = [IsSuperAdmin]

    def get_queryset(self):
        return User.objects.filter(role="Super Admin").order_by("-date_joined")

    def perform_destroy(self, instance):  # type: ignore[override]
        """Safely delete a superadmin.

        If the user is still referenced by other models (e.g. tenant_organization
        admin_user FK), converting this to a hard delete will raise an
        IntegrityError. In that case, we instead mark the user inactive and
        return a 400 response from the view layer.
        """

        try:
            return super().perform_destroy(instance)
        except IntegrityError as exc:  # pragma: no cover - defensive
            # Soft-delete fallback: mark user inactive but keep the row.
            instance.status = "Inactive"
            instance.is_active = False
            instance.save(update_fields=["status", "is_active"])

            raise PermissionDenied(
                "This superadmin is still linked to one or more organizations "
                "and cannot be fully deleted. The account has been disabled "
                "instead. Update related tenant records first if you need a "
                "permanent delete."
            ) from exc


class Admin2FAStatusView(APIView):
    """Return whether 2FA (TOTP) is enabled for the current admin user."""

    permission_classes = [permissions.IsAuthenticated, IsSuperAdmin]

    def get(self, request):
        user = request.user
        is_enabled = TOTPDevice.objects.filter(user=user, confirmed=True).exists()
        return Response({"enabled": is_enabled}, status=status.HTTP_200_OK)


class Admin2FASetupInitView(APIView):
    """Initialise TOTP-based 2FA setup for a superadmin.

    Creates (or reuses) an unconfirmed TOTP device and returns the otpauth URI
    so the user can scan it with an authenticator app.
    """

    permission_classes = [permissions.IsAuthenticated, IsSuperAdmin]

    def post(self, request):  # pylint: disable=unused-argument
        user = request.user

        # If there is already a confirmed device, simply report enabled status.
        if TOTPDevice.objects.filter(user=user, confirmed=True).exists():
            return Response({"enabled": True}, status=status.HTTP_200_OK)

        device, _created = TOTPDevice.objects.get_or_create(
            user=user,
            name="admin-2fa",
            defaults={"confirmed": False},
        )

        otpauth_url = device.config_url

        # Generate a QR code PNG for the otpauth URL and return it as base64.
        # This allows API clients (Postman / frontend) to render the QR directly.
        buffer = BytesIO()
        img = qrcode.make(otpauth_url)
        img.save(buffer, format="PNG")
        qr_base64 = base64.b64encode(buffer.getvalue()).decode("ascii")
        qr_data_url = f"data:image/png;base64,{qr_base64}"

        return Response(
            {
                "enabled": False,
                "otpauth_uri": otpauth_url,
                "qr_image": qr_data_url,
            },
            status=status.HTTP_200_OK,
        )


class Admin2FASetupVerifyView(APIView):
    """Verify the TOTP code and finalise 2FA setup for a superadmin.

    Also generates a set of backup codes which are emailed to the admin.
    """

    permission_classes = [permissions.IsAuthenticated, IsSuperAdmin]

    @swagger_auto_schema(
        request_body=openapi.Schema(
            type=openapi.TYPE_OBJECT,
            required=["otp"],
            properties={
                "otp": openapi.Schema(type=openapi.TYPE_STRING),
            },
        )
    )
    def post(self, request):
        user = request.user
        otp = request.data.get("otp")

        if not otp:
            return Response(
                {"error": "OTP is required."}, status=status.HTTP_400_BAD_REQUEST
            )

        try:
            device = TOTPDevice.objects.get(user=user, name="admin-2fa")
        except TOTPDevice.DoesNotExist:
            return Response(
                {"error": "2FA setup has not been initialised."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if not device.verify_token(otp):
            return Response(
                {"error": "Invalid 2FA code."}, status=status.HTTP_400_BAD_REQUEST
            )

        device.confirmed = True
        device.save(update_fields=["confirmed"])

        # Generate backup codes using StaticDevice/StaticToken
        static_device, _ = StaticDevice.objects.get_or_create(
            user=user,
            name="admin-backup-codes",
        )
        # Clear existing tokens so codes are one-time use across regenerations
        static_device.token_set.all().delete()

        backup_codes = []
        for _ in range(5):  # generate 5 backup codes
            code = secrets.token_hex(4)  # 8-char hex string
            StaticToken.objects.create(device=static_device, token=code)
            backup_codes.append(code)

        # Email backup codes to the admin
        def send_backup_email():
            try:
                send_backup_codes_email(user.email, backup_codes)
            except Exception as e:  # pylint: disable=broad-exception-caught
                logger.warning(
                    f"Failed to send backup codes email to {user.email}: {e}",
                    exc_info=True,
                )
                # Do not fail setup because of email issues

        email_thread = Thread(target=send_backup_email)
        email_thread.daemon = True
        email_thread.start()

        return Response({"enabled": True}, status=status.HTTP_200_OK)


class Admin2FADisableView(APIView):
    """Disable 2FA for the current superadmin user by removing TOTP and backup devices."""

    permission_classes = [permissions.IsAuthenticated, IsSuperAdmin]

    def post(self, request):  # pylint: disable=unused-argument
        user = request.user

        # Remove TOTP devices for this admin
        TOTPDevice.objects.filter(user=user, name="admin-2fa").delete()

        # Remove any backup-code devices
        StaticDevice.objects.filter(user=user, name="admin-backup-codes").delete()

        return Response({"enabled": False}, status=status.HTTP_200_OK)


class Admin2FARegenerateBackupCodesView(APIView):
    """Regenerate backup codes for a superadmin who already has 2FA enabled.

    This keeps the TOTP device as-is but clears and recreates the StaticToken
    backup codes, then emails the new codes to the admin.
    """

    permission_classes = [permissions.IsAuthenticated, IsSuperAdmin]

    def post(self, request):  # pylint: disable=unused-argument
        user = request.user

        # Ensure TOTP 2FA is actually enabled
        if not TOTPDevice.objects.filter(user=user, confirmed=True).exists():
            return Response(
                {"error": "Two-factor authentication is not enabled."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        static_device, _ = StaticDevice.objects.get_or_create(
            user=user,
            name="admin-backup-codes",
        )
        static_device.token_set.all().delete()

        backup_codes = []
        for _ in range(5):
            code = secrets.token_hex(4)
            StaticToken.objects.create(device=static_device, token=code)
            backup_codes.append(code)

        def send_backup_email():
            try:
                send_backup_codes_email(user.email, backup_codes)
            except Exception as e:  # pylint: disable=broad-exception-caught
                logger.warning(
                    f"Failed to send backup codes email to {user.email}: {e}",
                    exc_info=True,
                )

        email_thread = Thread(target=send_backup_email)
        email_thread.daemon = True
        email_thread.start()

        return Response({"success": "Backup codes regenerated and emailed."})


class Admin2FADownloadBackupCodesView(APIView):
    """Return the current backup codes for the superadmin.

    This does NOT consume the codes; it simply returns the existing StaticToken
    values for the admin-backup-codes device so the frontend can let the user
    download or view them.
    """

    permission_classes = [permissions.IsAuthenticated, IsSuperAdmin]

    def get(self, request):  # pylint: disable=unused-argument
        user = request.user

        static_device = StaticDevice.objects.filter(
            user=user,
            name="admin-backup-codes",
        ).first()

        if not static_device:
            return Response(
                {"error": "No backup codes have been generated yet."},
                status=status.HTTP_404_NOT_FOUND,
            )

        codes = list(static_device.token_set.values_list("token", flat=True))

        if not codes:
            return Response(
                {"error": "No active backup codes are available."},
                status=status.HTTP_404_NOT_FOUND,
            )

        return Response({"codes": codes}, status=status.HTTP_200_OK)


class AdminLoginView(APIView):
    """Handles admin login and token generation for admin users."""

    permission_classes = [
        permissions.AllowAny,
    ]
    authentication_classes = []
    throttle_classes = [LoginRateThrottle]

    @swagger_auto_schema(
        request_body=openapi.Schema(
            type=openapi.TYPE_OBJECT,
            required=["email", "password"],
            properties={
                "email": openapi.Schema(type=openapi.TYPE_STRING),
                "password": openapi.Schema(type=openapi.TYPE_STRING),
                "otp": openapi.Schema(
                    type=openapi.TYPE_STRING,
                    description="TOTP code from authenticator app (required if 2FA enabled)",
                ),
                "backup_code": openapi.Schema(
                    type=openapi.TYPE_STRING,
                    description="Backup code (one-time code, alternative to OTP)",
                ),
            },
        )
    )
    def post(
        self, request
    ):  # pylint: disable=too-many-return-statements, too-many-branches
        """Handle admin login and return JWT tokens on success."""
        serializer = LoginSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        email = serializer.validated_data["email"].lower().strip()
        password = serializer.validated_data["password"]
        recaptcha_token = serializer.validated_data.get("recaptcha_token")

        # 1. Check failed attempts threshold and lockout status from cache
        failure_cache_key = f"failed_login_attempts:{email}"
        lockout_cache_key = f"lockout:{email}"

        failed_attempts = cache.get(failure_cache_key, 0)
        lockout_time = cache.get(lockout_cache_key)

        # 2. Hard Lockout Check (Step 5+)
        if lockout_time:
            now = timezone.now().timestamp()
            remaining = int(max(0, lockout_time - now))

            if remaining > 0:
                return Response(
                    {
                        "error": "too_many_requests",
                        "detail": f"Account temporarily locked due to multiple failed attempts. Please try again in {remaining} seconds.",
                        "retry_after": remaining,
                    },
                    status=status.HTTP_429_TOO_MANY_REQUESTS,
                )
            else:
                # Lockout expired, clear it
                cache.delete(lockout_cache_key)

        if failed_attempts >= 5:
            # Set a 30-minute hard lockout (timestamp-based for precision)
            lockout_expiry = timezone.now().timestamp() + 1800
            cache.set(lockout_cache_key, lockout_expiry, 1800)

            return Response(
                {
                    "error": "too_many_requests",
                    "detail": "Too many failed attempts. Account locked for 30 minutes.",
                    "retry_after": 1800,
                },
                status=status.HTTP_429_TOO_MANY_REQUESTS,
            )

        if failed_attempts >= 3:
            if not recaptcha_token:
                return Response(
                    {
                        "error": "captcha_required",
                        "detail": "Multiple failed attempts detected. Please complete the CAPTCHA.",
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )

            if settings.DEBUG and recaptcha_token == "PASSTHROUGH":
                pass
            elif settings.RECAPTCHA_PRIVATE_KEY:
                data = {
                    "secret": settings.RECAPTCHA_PRIVATE_KEY,
                    "response": recaptcha_token,
                }
                try:
                    r = requests.post(
                        "https://www.google.com/recaptcha/api/siteverify",
                        data=data,
                        timeout=5,
                    )
                    result = r.json()
                    if not result.get("success"):
                        return Response(
                            {"error": "Invalid CAPTCHA. Please try again."},
                            status=status.HTTP_400_BAD_REQUEST,
                        )
                except Exception as e:
                    logger.error(f"CAPTCHA verification failed: {e}")
                    pass

        try:
            user = User.objects.get(email=email)
            user = authenticate(request, username=user.username, password=password)
        except User.DoesNotExist:
            user = None

        if not user:
            # Increment failed attempts in cache
            cache.set(failure_cache_key, failed_attempts + 1, 3600)
            return Response(
                {"error": "Invalid credentials"},
                status=status.HTTP_401_UNAUTHORIZED,
            )

        # Check for admin role and active status (schema-aware)
        allowed_roles = [
            "Super Admin",
            "Support Staff",
            "Content Manager",
            "Billing Manager",
        ]

        if user.role not in allowed_roles or user.status != "Active":
            return Response(
                {"error": "Access denied. Not an active authorized admin user."},
                status=status.HTTP_403_FORBIDDEN,
            )

        otp = request.data.get("otp")
        backup_code = request.data.get("backup_code")

        # If this is a superadmin and they have enabled TOTP 2FA, require
        # either an OTP from the authenticator app or a valid backup code.
        if user.is_superuser:
            has_2fa = TOTPDevice.objects.filter(user=user, confirmed=True).exists()

            if has_2fa:
                if not otp and not backup_code:
                    return Response(
                        {
                            "error": "Two-factor code required.",
                            "two_factor_required": True,
                        },
                        status=status.HTTP_400_BAD_REQUEST,
                    )

                if otp:
                    try:
                        device = TOTPDevice.objects.get(
                            user=user, confirmed=True, name="admin-2fa"
                        )
                    except TOTPDevice.DoesNotExist:
                        device = None

                    if not device or not device.verify_token(otp):
                        return Response(
                            {"error": "Invalid two-factor authentication code."},
                            status=status.HTTP_400_BAD_REQUEST,
                        )
                else:
                    # Fallback to backup code verification
                    static_device = StaticDevice.objects.filter(
                        user=user, name="admin-backup-codes"
                    ).first()

                    valid_backup = False
                    if static_device and backup_code:
                        try:
                            token_obj = StaticToken.objects.get(
                                device=static_device, token=backup_code
                            )
                            # Backup codes are one-time use
                            token_obj.delete()
                            valid_backup = True
                        except StaticToken.DoesNotExist:
                            valid_backup = False

                    if not valid_backup:
                        return Response(
                            {
                                "error": "This backup code is no longer valid. Backup codes can only be used once. Please do not use the same backup code again.",
                            },
                            status=status.HTTP_400_BAD_REQUEST,
                        )

        # Reset failed attempts and lockout on success
        cache.delete(failure_cache_key)
        cache.delete(lockout_cache_key)

        # Establish a Django session for inactivity tracking (HIPAA)
        login(request, user)

        refresh = AdminTokenObtainPairSerializer.get_token(user)

        return Response(
            {
                "refresh": str(refresh),
                "access": str(refresh.access_token),
                "role": user.role,
            },
            status=status.HTTP_200_OK,
        )


class GenerateStripeCheckoutView(APIView):
    """
    Generate a Stripe Checkout Session URL for subscription
    """

    def get(self, request):  # pylint: disable = too-many-locals
        # Get the current tenant
        public_schema = get_public_schema_name()
        current_schema = getattr(connection, "schema_name", public_schema)

        if current_schema == public_schema:
            return Response(
                {"error": "Checkout is only available from a clinic (tenant) domain."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        # Get tenant details
        with schema_context(public_schema):
            try:
                tenant = Tenant.objects.get(schema_name=current_schema)
                domain = tenant.primary_domain.domain
                # Basic guard: avoid starting a new checkout if there is already
                # an active paid subscription on this tenant.
                if tenant.has_active_subscription:
                    return Response(
                        {
                            "error": "Subscription is already active for this clinic.",
                            "code": "subscription_active",
                        },
                        status=status.HTTP_400_BAD_REQUEST,
                    )
            except Tenant.DoesNotExist:
                return Response(
                    {"error": "Tenant not found."}, status=status.HTTP_404_NOT_FOUND
                )

        # Get price IDs from settings
        subscription_price = settings.STRIPE_SUBSCRIPTION_PRICE_ID
        addon_price = settings.STRIPE_ADDON_PRICE_ID

        # Count billable dentists (have dentist_category, belong to at least one workplace, and optionally filtered by a specific workplace id).
        workplace_id = request.query_params.get("workplace")

        with schema_context(current_schema):
            dentists_qs = (
                User.objects.filter(dentist_category__isnull=False)
                .exclude(dentist_category="")
                .filter(workplaces__isnull=False)
            )

            if workplace_id is not None and str(workplace_id).strip() != "":
                try:
                    workplace_id_int = int(workplace_id)
                except (TypeError, ValueError):
                    workplace_id_int = None

                if workplace_id_int is not None:
                    dentists_qs = dentists_qs.filter(workplaces__id=workplace_id_int)

            total_dentists = dentists_qs.distinct().count()

        free_seats = 1  # tenant admin seat
        extra_dentists = max(total_dentists - free_seats, 0)

        # Always charge at least one addon on initial subscription, and
        # increase quantity if multiple extra dentists already exist.
        addon_quantity = max(extra_dentists, 1)

        # Determine protocol and frontend URL based on environment
        if settings.DEBUG:
            protocol = "http"
            frontend_port = getattr(settings, "FRONTEND_PORT", "5173")
            success_url = (
                f"{protocol}://{domain}:{frontend_port}/dashboard"
                f"?session_id={{CHECKOUT_SESSION_ID}}"
            )
            cancel_url = f"{protocol}://{domain}:{frontend_port}/pricing?canceled=true"
        else:
            protocol = "https"
            success_url = (
                f"{protocol}://{domain}/dashboard"
                f"?session_id={{CHECKOUT_SESSION_ID}}"
            )
            cancel_url = f"{protocol}://{domain}/pricing?canceled=true"

        # Create Checkout Session
        try:
            user: User = request.user

            # Create Stripe Checkout Session. Paid plan starts immediately per USER request.
            checkout_session = stripe.checkout.Session.create(
                payment_method_types=["card"],
                line_items=[
                    {
                        "price": subscription_price,
                        "quantity": 1,
                    },
                    {
                        "price": addon_price,
                        "quantity": addon_quantity,
                    },
                ],
                mode="subscription",
                success_url=success_url,
                cancel_url=cancel_url,
                # keep client_reference_id for backwards compatibility, but
                # primary mapping will use metadata below
                client_reference_id=f"{tenant.schema_name}__{user.id}",
                metadata={
                    "tenant_id": str(tenant.id),
                    "tenant_schema": tenant.schema_name,
                    "user_id": str(user.id),
                },
            )

            return Response({"checkout_url": checkout_session.url})

        except Exception as e:  # pylint: disable = broad-exception-caught
            logger.error("Stripe Checkout error: %s", e)
            return Response(
                {"error": "Unable to create checkout session."},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )


class StripeWebhookView(APIView):
    """Handle Stripe webhook events for the subscription Payment Link.

    Expects checkout.session.completed events where client_reference_id is of the
    form TENANT_ID__USER_ID. When such an event is received, we switch to the
    correct tenant schema and mark that user's subscription_active flag True.
    """

    # Stripe will not send authentication, so allow anonymous access here.
    permission_classes = [permissions.AllowAny]

    def post(  # pylint: disable=too-many-locals
        self, request, *args, **kwargs
    ):  # pylint: disable=unused-argument, too-many-statements, too-many-branches, too-many-return-statements, too-many-locals
        payload = request.body
        sig_header = request.META.get("HTTP_STRIPE_SIGNATURE")
        endpoint_secret = getattr(settings, "STRIPE_WEBHOOK_SECRET", "")

        try:
            stripe_event = stripe.Webhook.construct_event(
                payload, sig_header, endpoint_secret
            )
        except (ValueError, stripe.error.SignatureVerificationError):
            return Response(status=status.HTTP_400_BAD_REQUEST)

        event = stripe_event

        event_id = event.get("id")
        public_schema = get_public_schema_name()
        stripe_log = None

        if event_id:
            try:
                with schema_context(public_schema):
                    stripe_log, created = StripeEventLog.objects.get_or_create(
                        event_id=event_id,
                        defaults={
                            "event_type": event.get("type", ""),
                            "payload": event,
                        },
                    )

                    if not created and stripe_log.status in [
                        "processing",
                        "processed",
                    ]:
                        return Response({"status": "ok"})

                    stripe_log.status = "processing"
                    stripe_log.save(update_fields=["status"])
            except IntegrityError:
                logger.warning("Stripe: Race condition caught for event %s", event_id)
                return Response({"status": "ok"})

        event_type = event.get("type")
        data_object = event.get("data", {}).get("object", {})

        # --- Handle initial checkout completion --- #
        if event_type == "checkout.session.completed":
            # New preferred path: use metadata from the Checkout Session
            metadata = data_object.get("metadata", {})
            tenant_schema = metadata.get("tenant_schema")
            user_id_from_meta = metadata.get("user_id")
            tenant_id_from_meta = metadata.get("tenant_id")
            checkout_action = metadata.get("action")
            stripe_subscription_id = data_object.get("subscription")
            stripe_customer_id = data_object.get("customer")

            # Handle ADD_DENTIST action: create dentist after payment
            if checkout_action == "ADD_DENTIST" and tenant_schema and user_id_from_meta:
                try:
                    user_id = int(user_id_from_meta)
                except (TypeError, ValueError):
                    logger.error(
                        f"Stripe Webhook: Invalid user_id in metadata: {user_id_from_meta}"
                    )
                    return Response(
                        {"error": "Invalid user_id in metadata"},
                        status=status.HTTP_400_BAD_REQUEST,
                    )

                # Extract dentist data from metadata
                dentist_data_json = metadata.get("dentist_data")
                if not dentist_data_json:
                    return Response(
                        {"error": "Dentist data not found in payment metadata"},
                        status=status.HTTP_400_BAD_REQUEST,
                    )

                try:
                    dentist_data = json.loads(dentist_data_json)
                except (json.JSONDecodeError, TypeError):
                    return Response(
                        {"error": "Invalid dentist data format in metadata"},
                        status=status.HTTP_400_BAD_REQUEST,
                    )

                # Create dentist in the tenant schema
                with schema_context(tenant_schema):
                    try:
                        manager_user = User.objects.get(pk=user_id)
                    except User.DoesNotExist:
                        return Response(
                            {"error": "Manager user not found"},
                            status=status.HTTP_400_BAD_REQUEST,
                        )

                    # Check if dentist with this email already exists
                    dentist_email = dentist_data.get("email", "").strip()
                    if not dentist_email:
                        return Response(
                            {"error": "Dentist email is required"},
                            status=status.HTTP_400_BAD_REQUEST,
                        )

                    # Check for existing dentist
                    existing_dentist = User.objects.filter(email=dentist_email).first()
                    if existing_dentist:
                        # Dentist already exists, ensure they're in the workplace
                        primary_workplace = manager_user.workplaces.first()
                        if (
                            primary_workplace
                            and existing_dentist not in primary_workplace.members.all()
                        ):
                            primary_workplace.members.add(existing_dentist)
                    else:
                        # Create new dentist user. Normalise dentist_category so it is
                        # never empty, ensuring the dentist appears in DentistViewSet
                        # queries which exclude blank categories.
                        raw_category = (
                            dentist_data.get("dentist_category") or ""
                        ).strip()
                        dentist_category = raw_category or "General Dentist"

                        dentist = User.objects.create(
                            email=dentist_email,
                            username=dentist_email,
                            full_name=dentist_data.get("name", ""),
                            mobile_phone_number=dentist_data.get("mobile", ""),
                            dentist_category=dentist_category,
                            role="User",
                            status="Inactive",
                        )
                        dentist.set_unusable_password()
                        dentist.save()

                        # Attach dentist to manager's primary workplace
                        primary_workplace = manager_user.workplaces.first()
                        if primary_workplace:
                            primary_workplace.members.add(dentist)

                    # Update manager's subscription status
                    manager_user.subscription_active = True
                    manager_user.save(update_fields=["subscription_active"])

                if tenant_id_from_meta and stripe_subscription_id:
                    try:
                        tenant_pk = int(tenant_id_from_meta)
                    except (TypeError, ValueError):
                        tenant_pk = None

                    if tenant_pk is not None:
                        public_schema = get_public_schema_name()
                        with schema_context(public_schema):
                            try:
                                tenant = Tenant.objects.get(pk=tenant_pk)
                            except Tenant.DoesNotExist:
                                tenant = None

                            if tenant is not None:
                                # Ensure a Subscription row exists for this tenant.
                                Subscription.objects.update_or_create(
                                    tenant=tenant,
                                    defaults={
                                        "provider": "stripe",
                                        "provider_subscription_id": stripe_subscription_id,
                                        "plan_code": tenant.subscription_plan
                                        or "Pro Plan",
                                        # status/period dates will be filled by customer.subscription.* events
                                        "status": "active",
                                        # Provide temporary placeholders; real values will be set later.
                                        "current_period_start": timezone.now(),
                                        "current_period_end": timezone.now(),
                                    },
                                )

                                tenant.subscription_status = "active"
                                if not tenant.subscription_plan:
                                    tenant.subscription_plan = "Pro Plan"
                                if stripe_customer_id:
                                    tenant.payment_customer_id = stripe_customer_id

                                # Set initial placeholders for dates
                                tenant.current_period_start = timezone.now()
                                tenant.current_period_end = timezone.now()

                                tenant.save(
                                    update_fields=[
                                        "subscription_status",
                                        "subscription_plan",
                                        "payment_customer_id",
                                        "current_period_start",
                                        "current_period_end",
                                        "updated_at",
                                    ]
                                )

                # Return success for ADD_DENTIST action
                return Response(
                    {"status": "ok", "action": "ADD_DENTIST", "dentist_created": True}
                )

            # Regular subscription activation (non-ADD_DENTIST)
            if tenant_schema and user_id_from_meta:

                try:
                    user_id = int(user_id_from_meta)
                except (TypeError, ValueError):
                    logger.error(
                        f"Stripe Webhook: Invalid user_id in metadata: {user_id_from_meta}"
                    )
                    return Response(
                        {"error": "Invalid user_id in metadata"},
                        status=status.HTTP_400_BAD_REQUEST,
                    )

                with schema_context(tenant_schema):
                    try:
                        user = User.objects.get(pk=user_id)
                    except User.DoesNotExist:
                        return Response(
                            {"error": "User not found"},
                            status=status.HTTP_400_BAD_REQUEST,
                        )

                    user.subscription_active = True
                    user.save(update_fields=["subscription_active"])

                if tenant_id_from_meta and stripe_subscription_id:

                    try:
                        tenant_pk = int(tenant_id_from_meta)
                    except (TypeError, ValueError):
                        logger.error(
                            f"Stripe Webhook: Could not cast tenant_id {tenant_id_from_meta} to int"
                        )
                        tenant_pk = None

                    if tenant_pk is not None:
                        public_schema = get_public_schema_name()
                        with schema_context(public_schema):
                            try:
                                tenant = Tenant.objects.get(pk=tenant_pk)

                            except Tenant.DoesNotExist:
                                logger.error(
                                    f"Stripe Webhook: Tenant with ID {tenant_pk} NOT FOUND in public schema."
                                )
                                tenant = None

                            if tenant is not None:

                                Subscription.objects.update_or_create(
                                    tenant=tenant,
                                    defaults={
                                        "provider": "stripe",
                                        "provider_subscription_id": stripe_subscription_id,
                                        "plan_code": tenant.subscription_plan
                                        or "Pro Plan",
                                        "status": "active",
                                        "current_period_start": timezone.now(),
                                        "current_period_end": timezone.now(),
                                    },
                                )

                                tenant.subscription_status = "active"
                                if not tenant.subscription_plan:
                                    tenant.subscription_plan = "Pro Plan"
                                if stripe_customer_id:
                                    tenant.payment_customer_id = stripe_customer_id

                                # Set initial placeholders for dates
                                tenant.current_period_start = timezone.now()
                                tenant.current_period_end = timezone.now()

                                tenant.save(
                                    update_fields=[
                                        "subscription_status",
                                        "subscription_plan",
                                        "payment_customer_id",
                                        "current_period_start",
                                        "current_period_end",
                                        "updated_at",
                                    ]
                                )

            else:
                # Fallback: legacy Payment Link / client_reference_id behaviour
                client_ref = data_object.get("client_reference_id")
                if client_ref:
                    try:
                        tenant_id, user_id_str = client_ref.split("__")
                        user_id = int(user_id_str)
                    except (ValueError, TypeError):
                        return Response(
                            {"error": "Invalid client_reference_id format"},
                            status=status.HTTP_400_BAD_REQUEST,
                        )

                    # Resolve the tenant from the public schema
                    public_schema = get_public_schema_name()
                    with schema_context(public_schema):
                        try:
                            tenant = Tenant.objects.get(schema_name=tenant_id)
                        except Tenant.DoesNotExist:
                            return Response(
                                {"error": "Tenant not found"},
                                status=status.HTTP_400_BAD_REQUEST,
                            )

                    # Switch to the tenant schema and activate subscription
                    with schema_context(tenant.schema_name):
                        try:
                            user = User.objects.get(pk=user_id)
                        except User.DoesNotExist:
                            return Response(
                                {"error": "User not found"},
                                status=status.HTTP_400_BAD_REQUEST,
                            )

                        user.subscription_active = True
                        user.save(update_fields=["subscription_active"])

        elif event_type in [
            "customer.subscription.created",
            "customer.subscription.updated",
            "customer.subscription.deleted",
        ]:
            subscription_id = data_object.get("id")
            stripe_status = data_object.get("status")
            current_period_start = data_object.get("current_period_start")
            current_period_end = data_object.get("current_period_end")
            cancel_at_period_end = data_object.get("cancel_at_period_end", False)

            if subscription_id and stripe_status:
                public_schema = get_public_schema_name()
                with schema_context(public_schema):
                    sub = (
                        Subscription.objects.filter(
                            provider_subscription_id=subscription_id
                        )
                        .select_related("tenant")
                        .first()
                    )

                    if sub is not None:
                        # Update canonical subscription record
                        sub.status = stripe_status
                        if current_period_start:

                            sub.current_period_start = datetime.fromtimestamp(
                                int(current_period_start), tz=datetime_timezone.utc
                            )
                        if current_period_end:
                            sub.current_period_end = datetime.fromtimestamp(
                                int(current_period_end), tz=datetime_timezone.utc
                            )
                        sub.cancel_at_period_end = bool(cancel_at_period_end)
                        sub.save()

                        tenant = sub.tenant

                        # Map Stripe status to our internal Tenant subscription_status
                        new_status = tenant.subscription_status
                        if stripe_status == "trialing":
                            new_status = "trial"
                            tenant.is_active = True
                        elif stripe_status == "active":
                            new_status = "active"
                            tenant.is_active = True
                        elif stripe_status in ["past_due", "unpaid", "incomplete"]:
                            new_status = "suspended"
                        elif stripe_status in [
                            "canceled",
                            "incomplete_expired",
                        ]:
                            new_status = "cancelled"
                            tenant.is_active = False

                        tenant.subscription_status = new_status
                        tenant.last_payment_status = stripe_status

                        if sub.current_period_start:
                            tenant.current_period_start = sub.current_period_start
                        if sub.current_period_end:
                            tenant.current_period_end = sub.current_period_end
                        tenant.cancel_at_period_end = sub.cancel_at_period_end

                        tenant.save(
                            update_fields=[
                                "subscription_status",
                                "last_payment_status",
                                "is_active",
                                "current_period_start",
                                "current_period_end",
                                "cancel_at_period_end",
                                "updated_at",
                            ]
                        )

        elif event_type in [
            "invoice.payment_succeeded",
            "invoice.payment_failed",
        ]:
            # Record invoice details for this tenant/subscription.
            invoice_obj = data_object
            subscription_id = invoice_obj.get("subscription")
            invoice_id = invoice_obj.get("id")
            status_value = invoice_obj.get("status")
            amount_paid = invoice_obj.get("amount_paid") or 0
            currency = invoice_obj.get("currency")
            pdf_url = invoice_obj.get("invoice_pdf")

            lines = invoice_obj.get("lines", {}).get("data", [])
            period = lines[0].get("period", {}) if lines else {}
            period_start = period.get("start")
            period_end = period.get("end")

            if subscription_id and invoice_id:
                public_schema = get_public_schema_name()
                with schema_context(public_schema):
                    sub = (
                        Subscription.objects.filter(
                            provider_subscription_id=subscription_id
                        )
                        .select_related("tenant")
                        .first()
                    )

                    if sub is not None:
                        billing_period_start = (
                            datetime.fromtimestamp(
                                int(period_start), tz=datetime_timezone.utc
                            )
                            if period_start
                            else sub.current_period_start
                        )
                        billing_period_end = (
                            datetime.fromtimestamp(
                                int(period_end), tz=datetime_timezone.utc
                            )
                            if period_end
                            else sub.current_period_end
                        )

                        invoice, inv_created = Invoice.objects.update_or_create(
                            provider_invoice_id=invoice_id,
                            defaults={
                                "tenant": sub.tenant,
                                "subscription": sub,
                                "amount": amount_paid,
                                "currency": currency,
                                "status": status_value,
                                "billing_period_start": billing_period_start,
                                "billing_period_end": billing_period_end,
                                "invoice_pdf_url": pdf_url,
                            },
                        )

                        # Trigger invoice email notification
                        try:
                            # Use billing email if available, otherwise find the primary admin
                            to_email = sub.tenant.billing_email
                            full_name = sub.tenant.name

                            if not to_email:
                                # Fallback: notify the primary admin user of this tenant
                                admin_user = sub.tenant.get_admin_users().first()
                                if admin_user:
                                    to_email = admin_user.user.email
                                    full_name = admin_user.user.full_name

                            if to_email:
                                # stripe amount is in cents, convert to dollars for email
                                dollar_amount = float(amount_paid) / 100.0

                                send_invoice_success_email(
                                    to_email=to_email,
                                    full_name=full_name,
                                    amount=dollar_amount,
                                    currency=currency,
                                    invoice_pdf_url=pdf_url,
                                    tenant_name=sub.tenant.name,
                                )
                        except Exception as email_err:
                            logger.error(
                                f"Stripe Webhook: Failed to trigger invoice email: {email_err}"
                            )

        elif event_type in [
            "charge.refunded",
            "charge.refund.updated",
        ]:
            # Try to resolve the tenant via the subscription id on the invoice, if present.
            invoice = data_object.get("invoice")
            subscription_id = None

            try:

                if invoice:
                    invoice_obj = stripe.Invoice.retrieve(invoice)
                    subscription_id = invoice_obj.get("subscription")
            except Exception:  # pylint: disable = broad-exception-caught
                subscription_id = None

            if subscription_id:
                public_schema = get_public_schema_name()
                with schema_context(public_schema):
                    sub = (
                        Subscription.objects.filter(
                            provider_subscription_id=subscription_id
                        )
                        .select_related("tenant")
                        .first()
                    )

                    if sub is not None and sub.tenant is not None:
                        tenant = sub.tenant
                        tenant.last_payment_status = "refunded"
                        tenant.save(update_fields=["last_payment_status", "updated_at"])

        if stripe_log is not None:
            with schema_context(public_schema):
                stripe_log.status = "processed"
                stripe_log.processed_at = timezone.now()
                stripe_log.save(update_fields=["status", "processed_at"])

        return Response({"status": "ok"})


class SessionStatusView(APIView):
    """
    API endpoint to check session status.
    Returns time until expiration and warning flag.
    """

    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        now = timezone.now()

        last_activity = request.session.get("last_activity")
        session_start = request.session.get("session_start")

        if not last_activity or not session_start:
            return Response(
                {
                    "authenticated": True,
                    "time_remaining": settings.SESSION_IDLE_TIMEOUT,
                    "warning": False,
                }
            )

        try:
            last_activity_time = timezone.datetime.fromisoformat(last_activity)
            session_start_time = timezone.datetime.fromisoformat(session_start)
        except (ValueError, TypeError):
            return Response(
                {
                    "authenticated": True,
                    "time_remaining": settings.SESSION_IDLE_TIMEOUT,
                    "warning": False,
                }
            )

        # Calculate remaining time
        idle_duration = (now - last_activity_time).total_seconds()
        session_duration = (now - session_start_time).total_seconds()

        time_until_idle_timeout = settings.SESSION_IDLE_TIMEOUT - idle_duration
        time_until_absolute_timeout = (
            settings.SESSION_ABSOLUTE_TIMEOUT - session_duration
        )
        time_remaining = min(time_until_idle_timeout, time_until_absolute_timeout)

        # Should show warning if remaining time is below threshold
        warning_threshold = getattr(settings, "SESSION_TIMEOUT_WARNING", 300)
        show_warning = time_remaining < warning_threshold

        return Response(
            {
                "authenticated": True,
                "time_remaining": int(time_remaining),
                "time_remaining_minutes": int(time_remaining / 60),
                "warning": show_warning,
                "idle_timeout": settings.SESSION_IDLE_TIMEOUT,
                "absolute_timeout": settings.SESSION_ABSOLUTE_TIMEOUT,
            }
        )


class SessionExtendView(APIView):
    """
    API endpoint to extend session (like "I'm still here" button).
    """

    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        # Simply updating last_activity will extend the session
        request.session["last_activity"] = timezone.now().isoformat()

        return Response(
            {
                "success": True,
                "message": "Session extended",
                "time_remaining": settings.SESSION_IDLE_TIMEOUT,
            }
        )
