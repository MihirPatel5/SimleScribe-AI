"""URL patterns for the authentication app's OTP flow."""

from django.urls import include, path
from rest_framework import routers
from rest_framework_simplejwt.views import TokenRefreshView

from .views import (
    Admin2FADisableView,
    Admin2FADownloadBackupCodesView,
    Admin2FARegenerateBackupCodesView,
    Admin2FASetupInitView,
    Admin2FASetupVerifyView,
    Admin2FAStatusView,
    AdminLoginView,
    FrontendConfigView,
    GenerateStripeCheckoutView,
    GetCSRFToken,
    LoginView,
    LogoutView,
    PasswordResetConfirmView,
    PasswordResetRequestView,
    PasswordResetSendOTPView,
    PasswordResetTokenValidateView,
    RegisterView,
    ResendEmailOTPView,
    ResendMobileOTPView,
    SendEmailOtpView,
    SessionExtendView,
    SessionStatusView,
    StripeWebhookView,
    SuperAdminViewSet,
    UserProfileView,
    UserViewSet,
    VerifyEmailOTPView,
    VerifyMobileOTPView,
)

router = routers.DefaultRouter()
router.register(r"users", UserViewSet, basename="admin-user")
router.register(r"super-admins", SuperAdminViewSet, basename="super-admin")

urlpatterns = [
    path("register/", RegisterView.as_view(), name="register"),
    path("config/frontend/", FrontendConfigView.as_view(), name="frontend_config"),
    path("verify-mobile-otp/", VerifyMobileOTPView.as_view(), name="verify-mobile-otp"),
    path("verify-email-otp/", VerifyEmailOTPView.as_view(), name="verify-email-otp"),
    path("resend-mobile-otp/", ResendMobileOTPView.as_view(), name="resend-mobile-otp"),
    path("resend-email-otp/", ResendEmailOTPView.as_view(), name="resend-email-otp"),
    path("csrf/", GetCSRFToken.as_view(), name="get-csrf-token"),
    # Custom JWT Login
    path("login/", LoginView.as_view(), name="login"),
    # Admin-specific paths - MUST come BEFORE the router to ensure they match first
    path("admin/login/", AdminLoginView.as_view(), name="admin_login"),
    # # Admin 2FA management (superadmin only)
    path("admin/2fa/status/", Admin2FAStatusView.as_view(), name="admin_2fa_status"),
    path(
        "admin/2fa/setup/init/",
        Admin2FASetupInitView.as_view(),
        name="admin_2fa_setup_init",
    ),
    path(
        "admin/2fa/setup/verify/",
        Admin2FASetupVerifyView.as_view(),
        name="admin_2fa_setup_verify",
    ),
    path("admin/2fa/disable/", Admin2FADisableView.as_view(), name="admin_2fa_disable"),
    path(
        "admin/2fa/backup/regenerate/",
        Admin2FARegenerateBackupCodesView.as_view(),
        name="admin_2fa_regenerate_backup_codes",
    ),
    path(
        "admin/2fa/backup/download/",
        Admin2FADownloadBackupCodesView.as_view(),
        name="admin_2fa_download_backup_codes",
    ),
    path("token/refresh/", TokenRefreshView.as_view(), name="token_refresh"),
    path("logout/", LogoutView.as_view(), name="logout"),
    # Stripe Payment Link integration
    path(
        "stripe/checkout/",
        GenerateStripeCheckoutView.as_view(),
        name="stripe-checkout",
    ),
    path(
        "stripe/webhook/",
        StripeWebhookView.as_view(),
        name="stripe-webhook",
    ),
    # path("stripe/webhook-fn/", stripe_webhook, name="stripe-webhook-fn"),
    # User Profile
    path("profile/", UserProfileView.as_view(), name="user_profile"),
    # Password Reset
    path(
        "password-reset/",
        PasswordResetRequestView.as_view(),
        name="password_reset_request",
    ),
    path(
        "password-reset/send-otp/<uidb64>/<token>/",
        PasswordResetSendOTPView.as_view(),
        name="password_reset_send_otp",
    ),
    path(
        "password-reset/<uidb64>/<token>/validate/",
        PasswordResetTokenValidateView.as_view(),
        name="password_reset_token_validate",
    ),
    path(
        "password-reset/confirm/<uidb64>/<token>/",
        PasswordResetConfirmView.as_view(),
        name="password_reset_confirm",
    ),
    path("send-email-otp/", SendEmailOtpView.as_view(), name="send-email-otp"),
    # Session management (SEC-034)
    path("session/status/", SessionStatusView.as_view(), name="session-status"),
    path("session/extend/", SessionExtendView.as_view(), name="session-extend"),
    # Password Setup for Tenant Admins
    path("password-setup/", include("authentication.password_setup_urls")),
    # Admin user management (viewset) - MUST come AFTER specific admin paths
    path("admin/", include(router.urls)),
]
