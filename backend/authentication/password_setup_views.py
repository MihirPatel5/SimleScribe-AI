"""
Password setup views for tenant admin account creation.

Handles secure password setup flow with token validation.
"""

import logging

from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.db import transaction
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from tenants.models import Tenant, TenantUser
from tenants.utils import send_tenant_setup_email_with_token

logger = logging.getLogger(__name__)
User = get_user_model()


@api_view(["GET", "POST"])
@permission_classes([AllowAny])
def validate_setup_token(request):
    """
    Validate password setup token without consuming it
    """
    token = request.GET.get("token") or request.data.get("token")

    if not token:
        return Response(
            {"error": "Token is required"}, status=status.HTTP_400_BAD_REQUEST
        )

    try:
        user = User.objects.get(password_setup_token=token)

        if user.is_token_valid(token):
            return Response(
                {
                    "valid": True,
                    "user": {
                        "email": user.email,
                        "full_name": user.full_name,
                        "login_url": None,  # Will be set if needed
                    },
                    "expires_at": user.password_setup_expires,
                    "setup_completed": user.account_setup_completed,
                }
            )
        # Token expired - check if we can generate new one
        can_generate, message = user.can_generate_new_token()

        return Response(
            {
                "valid": False,
                "message": message,
                "can_regenerate": can_generate,
                "user_email": user.email if can_generate else None,
            },
            status=status.HTTP_400_BAD_REQUEST,
        )

    except User.DoesNotExist:
        return Response(
            {"valid": False, "message": "Invalid token"},
            status=status.HTTP_404_NOT_FOUND,
        )
    except Exception as exc:  # pylint: disable = broad-exception-caught
        logger.error("Error in password setup: %s", exc, exc_info=True)
        return Response(
            {"error": "Internal server error"},
            status=status.HTTP_500_INTERNAL_SERVER_ERROR,
        )


@api_view(["POST"])
@permission_classes([AllowAny])
def setup_password(request):  # pylint: disable = too-many-return-statements
    """
    Set password using valid setup token
    """
    token = request.data.get("token")
    password = request.data.get("password")
    confirm_password = request.data.get("confirm_password")

    # Validate input
    if not all([token, password, confirm_password]):
        return Response(
            {"error": "Token, password, and confirm_password are required"},
            status=status.HTTP_400_BAD_REQUEST,
        )

    if password != confirm_password:
        return Response(
            {"error": "Passwords do not match"}, status=status.HTTP_400_BAD_REQUEST
        )

    try:
        with transaction.atomic():
            user = User.objects.select_for_update().get(password_setup_token=token)

            # Validate token
            if not user.is_token_valid(token):
                return Response(
                    {"error": "Token is invalid or expired"},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            # Validate password strength
            try:
                validate_password(password, user)
            except ValidationError as e:
                return Response(
                    {"error": "Password validation failed", "details": e.messages},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            # Complete setup
            user.complete_password_setup(password)

            return Response(
                {
                    "success": True,
                    "message": "Password setup completed successfully",
                    "user": {
                        "email": user.email,
                        "full_name": user.full_name,
                        "role": user.role,
                    },
                }
            )

    except User.DoesNotExist:
        return Response({"error": "Invalid token"}, status=status.HTTP_404_NOT_FOUND)
    except Exception as exc:  # pylint: disable = broad-exception-caught
        logger.error("Error in password setup: %s", exc, exc_info=True)
        return Response(
            {"error": "Internal server error"},
            status=status.HTTP_500_INTERNAL_SERVER_ERROR,
        )


@api_view(["POST"])
@permission_classes([AllowAny])
def resend_setup_token(request):  # pylint: disable = too-many-return-statements
    """
    Generate and send new password setup token for expired links
    """
    email = request.data.get("email")

    if not email:
        return Response(
            {"error": "Email is required"}, status=status.HTTP_400_BAD_REQUEST
        )

    try:
        user = User.objects.get(email=email, account_setup_completed=False)

        # Check if user can generate new token
        can_generate, message = user.can_generate_new_token()

        if not can_generate:
            return Response(
                {"error": message}, status=status.HTTP_429_TOO_MANY_REQUESTS
            )

        try:
            new_token = user.generate_password_setup_token()

            # Get tenant info
            try:
                tenant_user = TenantUser.objects.get(user=user, role="tenant_admin")
                tenant = tenant_user.tenant
                domain = tenant.get_primary_domain()

                send_tenant_setup_email_with_token(user, tenant, domain, new_token)

                return Response(
                    {
                        "status": "success",
                        "message": "New setup link sent to your email",
                        "attempt_number": user.token_generation_count,
                    }
                )

            except (TenantUser.DoesNotExist, Tenant.DoesNotExist) as exc:
                logger.error(
                    "Tenant info not found for user %s: %s",
                    user.email,
                    exc,
                    exc_info=True,
                )
                return Response(
                    {"error": "Account setup information not found"},
                    status=status.HTTP_404_NOT_FOUND,
                )

        except ValueError as e:
            return Response({"error": str(e)}, status=status.HTTP_429_TOO_MANY_REQUESTS)

    except User.DoesNotExist:
        # Don't reveal if email exists or not for security
        return Response(
            {
                "status": "success",
                "message": "If an account exists, a new setup link has been sent",
            }
        )
    except Exception as exc:  # pylint: disable = broad-exception-caught
        logger.error("Error in token resend: %s", exc, exc_info=True)
        return Response(
            {"error": "Internal server error"},
            status=status.HTTP_500_INTERNAL_SERVER_ERROR,
        )


@api_view(["GET"])
@permission_classes([AllowAny])
def setup_status(request):
    """
    Check setup status for a user by email (for frontend flow control)
    """
    email = request.GET.get("email")

    if not email:
        return Response(
            {"error": "Email is required"}, status=status.HTTP_400_BAD_REQUEST
        )

    try:
        user = User.objects.get(email=email)

        return Response(
            {
                "setup_completed": user.account_setup_completed,
                "is_active": user.is_active,
                "token_generation_count": user.token_generation_count,
                "can_regenerate_token": user.can_generate_new_token()[0],
            }
        )

    except User.DoesNotExist:
        return Response({"error": "User not found"}, status=status.HTTP_404_NOT_FOUND)
