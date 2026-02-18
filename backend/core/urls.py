from django.urls import include, path
from rest_framework_nested import routers

from .views import (
    AllGenericTermsView,
    AssistantViewSet,
    CareCallInstructionViewSet,
    DentistViewSet,
    GenericTermViewSet,
    InfoSheetSearchView,
    KeywordLayoutPreferenceViewSet,
    ManufacturerViewSet,
    NoteTemplateViewSet,
    PatientViewSet,
    PlaceholderViewSet,
    PostOperativeInstructionViewSet,
    PostOpInstructionPDFView,
    ProductUploadViewSet,
    ProductViewSet,
    SMTPHealthCheckView,
    WorkplaceEmailConfirmationView,
    WorkplacePreferenceViewSet,
    WorkplaceRequestAccessView,
    WorkplaceTermMappingViewSet,
    WorkplaceVerifyAccessView,
    WorkplaceViewSet,
    serve_info_sheet_pdf,
)

# Create a top-level router and register the main viewsets
router = routers.DefaultRouter()
router.register(r"workplaces", WorkplaceViewSet, basename="workplace")
router.register(r"note-templates", NoteTemplateViewSet, basename="note-template")
router.register(r"products", ProductViewSet, basename="product")
router.register(r"generic-terms", GenericTermViewSet)
router.register(r"manufacturers", ManufacturerViewSet)
router.register(r"placeholders", PlaceholderViewSet, basename="placeholder")
router.register(
    r"post-op-instructions",
    PostOperativeInstructionViewSet,
    basename="post-op-instruction",
)
router.register(
    r"care-call-instructions",
    CareCallInstructionViewSet,
    basename="care-call-instruction",
)
router.register(r"dentists", DentistViewSet, basename="dentist")
router.register(
    r"keyword-layout-preferences",
    KeywordLayoutPreferenceViewSet,
    basename="keyword-layout-preference",
)

# Create a nested router for patients and templates under workplaces
workplaces_router = routers.NestedDefaultRouter(
    router, r"workplaces", lookup="workplace"
)
workplaces_router.register(r"patients", PatientViewSet, basename="workplace-patients")
workplaces_router.register(
    r"assistants", AssistantViewSet, basename="workplace-assistants"
)
workplaces_router.register(
    r"note-templates", NoteTemplateViewSet, basename="workplace-note-templates"
)
workplaces_router.register(
    r"term-mappings",
    WorkplaceTermMappingViewSet,
    basename="workplace-term-mappings",
)

# The API URLs are now determined automatically by the router.
urlpatterns = [
    path("all-generic-terms/", AllGenericTermsView.as_view(), name="all-generic-terms"),
    # SMTP health-check endpoint (admin only)
    path("health/smtp/", SMTPHealthCheckView.as_view(), name="smtp-health-check"),
    path(
        "products/bulk-upload/",
        ProductUploadViewSet.as_view(),
        name="product-bulk-upload",
    ),
    # Workplace Preferences URL
    path(
        "workplaces/<str:workplace_id>/preferences/",
        WorkplacePreferenceViewSet.as_view(
            {"get": "retrieve", "put": "update", "patch": "partial_update"}
        ),
        name="workplace-preferences",
    ),
    # Workplace Security Challenge URLs
    path(
        "workplaces/<int:workplace_id>/request-access/",
        WorkplaceRequestAccessView.as_view(),
        name="workplace-request-access",
    ),
    path(
        "workplaces/<int:workplace_id>/verify-access/",
        WorkplaceVerifyAccessView.as_view(),
        name="workplace-verify-access",
    ),
    # Workplace Email Confirmation URL
    path(
        "workplace/confirm/<str:token>/",
        WorkplaceEmailConfirmationView.as_view(),
        name="workplace-email-confirmation",
    ),
    # Info sheet / linked post-op search
    path(
        "info-sheets/search/",
        InfoSheetSearchView.as_view(),
        name="info-sheets-search",
    ),
    path(
        "info-sheets/pdf/<int:sheet_id>/",
        serve_info_sheet_pdf,
        name="serve_info_sheet_pdf",
    ),
    # Secure PDF proxy endpoints
    path(
        "post-op-instructions/pdfs/<int:pk>/",
        PostOpInstructionPDFView.as_view(),
        name="post-op-instruction-pdf",
    ),
    # Router URLs are last
    path("", include(router.urls)),
    path("", include(workplaces_router.urls)),
]
