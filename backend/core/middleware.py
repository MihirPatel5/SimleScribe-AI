"""
Custom middleware for handling CSRF trusted origins dynamically.
"""

import re

from django.conf import settings
from django.contrib.auth import logout
from django.http import JsonResponse
from django.middleware.csrf import CsrfViewMiddleware
from django.utils import timezone


class DynamicCSRFMiddleware(CsrfViewMiddleware):
    """
    Custom CSRF middleware that dynamically allows localhost subdomains in DEBUG mode.
    This allows tenant subdomains like test-tenant-5.localhost:5173 without
    needing to add each one to CSRF_TRUSTED_ORIGINS.

    Also exempts DRF API endpoints and webhook endpoints from CSRF cookie requirements.
    """

    def process_view(self, request, callback, callback_args, callback_kwargs):
        """
        Override to exempt API endpoints and webhooks from CSRF cookie checks.
        """
        # Exempt DRF APIViews (they handle their own CSRF exemption)
        if getattr(callback, "csrf_exempt", False):
            return None

        # Exempt webhook endpoints (they use token authentication)
        if request.path.startswith("/webhooks/"):
            return None

        # Exempt API endpoints that use token authentication
        if request.path.startswith("/api/") and request.META.get("HTTP_AUTHORIZATION"):
            return None

        # Call parent method for normal CSRF processing
        return super().process_view(request, callback, callback_args, callback_kwargs)

    def _origin_verified(self, request):
        """
        Override to add dynamic localhost subdomain checking in DEBUG mode.
        """
        # First, try the default CSRF origin checking
        if super()._origin_verified(request):
            return True

        # If DEBUG mode and origin checking failed, check if it's a localhost subdomain
        if settings.DEBUG:
            origin = request.META.get("HTTP_ORIGIN")
            if origin:
                # Allow any subdomain of localhost with common ports
                localhost_patterns = [
                    r"^http://[a-zA-Z0-9][a-zA-Z0-9_-]*\.localhost:\d+$",
                    r"^http://localhost:\d+$",
                    r"^http://127\.0\.0\.1:\d+$",
                ]
                for pattern in localhost_patterns:
                    if re.match(pattern, origin):
                        return True

        return False


class SessionActivityMiddleware:
    """
    Middleware to enforce session timeouts based on activity.
    Implements HIPAA Security Rule 164.312(a)(2)(iii).

    Features:
    - Idle timeout: Logout after X minutes of inactivity
    - Absolute timeout: Logout after X hours regardless of activity
    - Activity tracking: Updates last_activity on each request
    """

    def __init__(self, get_response):
        self.get_response = get_response
        self.idle_timeout = getattr(settings, "SESSION_IDLE_TIMEOUT", 1800)  # 30 min
        self.absolute_timeout = getattr(
            settings, "SESSION_ABSOLUTE_TIMEOUT", 28800
        )  # 8 hours

    def __call__(self, request):
        # Skip for anonymous users
        if not request.user.is_authenticated:
            return self.get_response(request)

        now = timezone.now()

        # Get session timestamps
        last_activity = request.session.get("last_activity")
        session_start = request.session.get("session_start")

        # Initialize session start if not set
        if not session_start:
            request.session["session_start"] = now.isoformat()
            request.session["last_activity"] = now.isoformat()
            return self.get_response(request)

        # Parse timestamps
        try:
            last_activity_time = timezone.datetime.fromisoformat(last_activity)
            session_start_time = timezone.datetime.fromisoformat(session_start)
        except (ValueError, TypeError):
            # Invalid timestamps - reset session
            request.session["session_start"] = now.isoformat()
            request.session["last_activity"] = now.isoformat()
            return self.get_response(request)

        # Check idle timeout (inactivity)
        idle_duration = (now - last_activity_time).total_seconds()
        if idle_duration > self.idle_timeout:
            # Session expired due to inactivity
            logout(request)
            return JsonResponse(
                {
                    "error": "Session expired due to inactivity",
                    "reason": "idle_timeout",
                    "idle_minutes": int(idle_duration / 60),
                    "require_login": True,
                },
                status=401,
            )

        # Check absolute timeout (maximum session duration)
        session_duration = (now - session_start_time).total_seconds()
        if session_duration > self.absolute_timeout:
            # Session expired due to maximum duration
            logout(request)
            return JsonResponse(
                {
                    "error": "Session expired. Please login again.",
                    "reason": "absolute_timeout",
                    "session_hours": int(session_duration / 3600),
                    "require_login": True,
                },
                status=401,
            )

        # Update last activity timestamp
        request.session["last_activity"] = now.isoformat()

        # Add session info to response headers (for frontend)
        response = self.get_response(request)

        # Calculate time until expiration
        time_until_idle_timeout = self.idle_timeout - idle_duration
        time_until_absolute_timeout = self.absolute_timeout - session_duration
        time_until_expiration = min(
            time_until_idle_timeout, time_until_absolute_timeout
        )

        # Add custom headers for frontend
        response["X-Session-Expires-In"] = int(time_until_expiration)

        warning_threshold = getattr(settings, "SESSION_TIMEOUT_WARNING", 300)
        response["X-Session-Warning"] = (
            "true" if time_until_expiration < warning_threshold else "false"
        )

        return response
