"""
URL configuration for public schema (main domain)
Handles webhooks, admin interface, and other non-tenant specific endpoints
"""

from core import views as core_views
from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.contrib.auth import views as auth_views
from django.urls import include, path
from drf_yasg import openapi
from drf_yasg.views import get_schema_view
from rest_framework import permissions

# API Documentation
schema_view = get_schema_view(
    openapi.Info(
        title="SmileScribe AI - Public API",
        default_version="v1",
        description="API documentation for SmileScribe AI public endpoints",
    ),
    public=True,
    permission_classes=[permissions.AllowAny],
)

urlpatterns = [
    # Admin interface (public schema only)
    path("admin/", admin.site.urls),
    # Django admin login (required for admin interface)
    path(
        "accounts/login/",
        auth_views.LoginView.as_view(template_name="admin/login.html"),
        name="login",
    ),
    path("accounts/logout/", auth_views.LogoutView.as_view(), name="logout"),
    # Authentication endpoints (needed for both public and tenant access)
    path("api/auth/", include("authentication.urls")),
    # Core API endpoints (also available in public schema for development)
    path("api/", include("core.urls")),
    path("api/notes/", include("notes.urls")),
    # Webhook endpoints
    path("webhooks/", include("tenants.urls")),
    # API Documentation
    path(
        "swagger<format>/", schema_view.without_ui(cache_timeout=0), name="schema-json"
    ),
    path(
        "swagger/",
        schema_view.with_ui("swagger", cache_timeout=0),
        name="schema-swagger-ui",
    ),
    path("redoc/", schema_view.with_ui("redoc", cache_timeout=0), name="schema-redoc"),
    # Health check endpoint
    path("health/", core_views.HealthCheckView.as_view(), name="health_check"),
    # Admin System Dashboard Stats
    path(
        "api/admin/stats/",
        core_views.AdminDashboardStatsView.as_view(),
        name="admin-dashboard-stats",
    ),
]

# Serve media files (e.g. uploaded post-op instruction PDFs) during development.
# In production, media should be served by the web server / CDN instead.
if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
