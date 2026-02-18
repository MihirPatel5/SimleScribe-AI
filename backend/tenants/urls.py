"""
URL configuration for tenant management and webhooks
"""

from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import (
    AddDentistBillingView,
    BillingWebhookProxyView,
    TenantAvailabilityView,
    TenantViewSet,
    WebhookLogViewSet,
    WordPressWebhookView,
    test_tenant_creation,
    webhook_return_endpoint,
    webhook_test_endpoint,
)

# Create router for API endpoints
router = DefaultRouter()
router.register(r"tenants", TenantViewSet, basename="tenant")
router.register(r"webhook-logs", WebhookLogViewSet, basename="webhook-log")

urlpatterns = [
    # WordPress webhook endpoint
    path("wordpress", WordPressWebhookView.as_view(), name="wordpress-webhook"),
    # Outgoing billing webhook proxy (SmileScribe -> WordPress/PMPro)
    path(
        "billing/",
        BillingWebhookProxyView.as_view(),
        name="billing-webhook-proxy",
    ),
    # Dedicated endpoint for extra-dentist billing flow
    path(
        "billing/add-dentist/",
        AddDentistBillingView.as_view(),
        name="billing-add-dentist",
    ),
    # Availability check endpoint for WordPress (schema_name / domain / phone)
    path(
        "availability/",
        TenantAvailabilityView.as_view(),
        name="tenant-availability",
    ),
    # Return URL endpoint (for payment redirects)
    path("return/", webhook_return_endpoint, name="webhook-return"),
    # Test endpoints
    path("test/", webhook_test_endpoint, name="webhook-test"),
    path("test-creation/", test_tenant_creation, name="test-tenant-creation"),
    # API endpoints
    path("api/", include(router.urls)),
]
