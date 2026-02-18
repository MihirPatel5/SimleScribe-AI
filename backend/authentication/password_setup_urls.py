"""
URL Configuration for Password Setup API
These endpoints handle secure tenant admin password setup flow
"""

from django.urls import path

from . import password_setup_views

urlpatterns = [
    path(
        "validate-token/",
        password_setup_views.validate_setup_token,
        name="validate_setup_token",
    ),
    path("setup-password/", password_setup_views.setup_password, name="setup_password"),
    path(
        "resend-token/",
        password_setup_views.resend_setup_token,
        name="resend_setup_token",
    ),
    path("setup-status/", password_setup_views.setup_status, name="setup_status"),
]
