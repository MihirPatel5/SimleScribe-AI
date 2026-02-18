from django.urls import include, path
from rest_framework.routers import DefaultRouter

# Import other views, renaming the old GenerateNoteView to avoid conflict
from .views import (  # GenerateNoteView,
    ArchivePdfView,
    CustomVocabularyViewSet,
    DownloadPdfView,
    GenerateNoteFromKeywordsView,
    KeywordLayoutPreferenceView,
    ParseTemplateForKeywordsView,
    PatientNoteHistoryView,
    SearchTemplatesView,
    SendPdfView,
    SendReceptionistEmailView,
    SentNoteHistoryDeleteView,
    SpeechToTextView,
    TemplateValidationView,
    VocabularyTermViewSet,
)

# Create a router and register our viewsets with it.
router = DefaultRouter()
router.register(r"vocabulary", CustomVocabularyViewSet, basename="vocabulary")
router.register(r"vocabulary-terms", VocabularyTermViewSet, basename="vocabulary-term")

# The API URLs are now determined automatically by the router.
urlpatterns = [
    path("speech-to-text/", SpeechToTextView.as_view(), name="speech-to-text"),
    # path("generate-note/", GenerateNoteView.as_view(), name="generate-note"),
    path(
        "generate-note-from-keywords/",
        GenerateNoteFromKeywordsView.as_view(),
        name="generate-note-from-keywords",
    ),
    path("search-templates/", SearchTemplatesView.as_view(), name="search-templates"),
    path("send/", SendPdfView.as_view(), name="send-note"),
    path(
        "send-receptionist/",
        SendReceptionistEmailView.as_view(),
        name="send-receptionist-email",
    ),
    path("archive-pdf/", ArchivePdfView.as_view(), name="archive-pdf"),
    path("download/<str:token>/", DownloadPdfView.as_view(), name="download-note"),
    path(
        "patient-note-history/<int:patient_id>/",
        PatientNoteHistoryView.as_view(),
        name="patient-note-history",
    ),
    path(
        "sent-note-history/<int:pk>/delete/",
        SentNoteHistoryDeleteView.as_view(),
        name="sent-note-history-delete",
    ),
    path(
        "validate-template/", TemplateValidationView.as_view(), name="validate-template"
    ),
    path(
        "note-templates/<int:template_id>/parse-keywords/",
        ParseTemplateForKeywordsView.as_view(),
        name="parse-template-for-keywords",
    ),
    path(
        "keyword-layout-preferences/",
        KeywordLayoutPreferenceView.as_view(),
        name="keyword-layout-preferences",
    ),
    path("", include(router.urls)),
]
