"""
URL configuration for tenant schemas (subdomains)
These URLs are available within tenant schemas (e.g., tenant.dentalnote.ai)
"""

from core import views as core_views
from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import include, path
from drf_yasg import openapi
from drf_yasg.views import get_schema_view
from rest_framework import permissions

schema_view = get_schema_view(
    openapi.Info(
        title="SmileScribe AI APIs",
        default_version="v1",
        description="AI-powered dental note summarization APIs for dentists and clinics",
        terms_of_service="https://dental-note-ai-0918c3f8881d.herokuapp.com/",
        contact=openapi.Contact(email="bodararahul@gmail.com"),
        license=openapi.License(name="SmileScribe AI License"),
    ),
    public=True,
    permission_classes=(permissions.AllowAny,),
)

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/auth/", include("authentication.urls")),
    path("api/notes/", include("notes.urls")),
    path("api/", include("core.urls")),
    path("api-auth/", include("rest_framework.urls")),
    # Webhook endpoints (needed for tenant billing operations)
    path("webhooks/", include("tenants.urls")),
    path(
        "swagger<format>/", schema_view.without_ui(cache_timeout=0), name="schema-json"
    ),
    path(
        "api-docs/",
        schema_view.with_ui("swagger", cache_timeout=0),
        name="schema-swagger-ui",
    ),
    path("redoc/", schema_view.with_ui("redoc", cache_timeout=0), name="schema-redoc"),
    # Health check endpoint
    path("health/", core_views.HealthCheckView.as_view(), name="health_check"),
]

if settings.DEBUG:
    urlpatterns += static(
        settings.STATIC_URL, document_root=settings.STATIC_ROOT
    )  # <--- Add this!
