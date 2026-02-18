import ast  # pylint: disable= too-many-lines
import base64
import csv
import io
import json
import logging
import os
import re
import uuid
from dataclasses import dataclass
from datetime import timedelta
from io import BytesIO
from threading import Thread
from zoneinfo import ZoneInfo

from authentication.utils import (
    send_Post_Instruction_email_with_attachment,
    send_receptionist_notification_email,
)
from core.models import (
    CareCallInstruction,
    KeywordLayoutPreference,
    NoteTemplate,
    Patient,
    PostOperativeInstruction,
    SentNoteHistory,
    Workplace,
)

# from core.pdf_utils import extract_text_from_pdf
from core.permissions import HasVerifiedWorkplaceAccess
from core.serializers import (
    ArchivePdfSerializer,
    FileUploadSerializer,
    PdfGenerationSerializer,
    ProductFileUploadSerializer,
    ReceptionistEmailSerializer,
    SentNoteHistorySerializer,
)
from deepgram import DeepgramClient, PrerecordedOptions, PrerecordedSource
from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.core.files.base import ContentFile
from django.db import connection
from django.http import Http404, HttpResponse
from django.urls import reverse
from django.utils import timezone
from django_tenants.utils import get_public_schema_name, schema_context
from drf_yasg import openapi
from drf_yasg.utils import swagger_auto_schema
from pypdf import PdfReader, PdfWriter
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import Frame, PageTemplate, Paragraph, SimpleDocTemplate, Spacer
from rest_framework import generics, permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.pagination import PageNumberPagination
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from .keyword_generation import generate_note_from_keywords, parse_template_for_ui
from .models import CustomVocabulary, VocabularyTerm
from .note_generate import load_template_config
from .serializers import CustomVocabularySerializer, VocabularyTermSerializer
from .template_validator import TemplateValidator, validate_template_content

# Initialize logger
logger = logging.getLogger(__name__)


# --- Pagination --- #
class StandardResultsSetPagination(PageNumberPagination):
    page_size = 10
    page_size_query_param = "page_size"
    max_page_size = 100


def _get_pdf_font_name() -> str:
    """Return the font name to use for PDFs, registering a Unicode font if available.

    We prefer a DejaVuSans TrueType font (placed under backend/fonts) so that
    emoji-style icons used in template section names render correctly in the
    generated PDF. If the font is missing or cannot be registered, we fall back
    to the default Helvetica font.
    """

    font_name = "DejaVuSans"
    # BASE_DIR is defined in Django settings; point to backend/fonts/DejaVuSans.ttf
    fonts_dir = os.path.join(settings.BASE_DIR, "backend", "fonts")
    font_path = os.path.join(fonts_dir, "DejaVuSans.ttf")

    try:
        pdfmetrics.getFont(font_name)
        return font_name
    except KeyError:
        pass

    if os.path.exists(font_path):
        try:
            pdfmetrics.registerFont(TTFont(font_name, font_path))
            return font_name
        except Exception as e:  # pylint: disable = broad-exception-caught
            logger.warning(
                "Error getting assistant name: %s", e, exc_info=True
            )  # pylint: disable = logging-fstring-interpolation

    return "Helvetica"


def encrypt_pdf(pdf_bytes: bytes, user_pwd: str) -> bytes:
    """Return encrypted copy of PDF bytes using user password only."""
    if not user_pwd:
        return pdf_bytes
    reader = PdfReader(BytesIO(pdf_bytes))
    writer = PdfWriter()
    for page in reader.pages:
        writer.add_page(page)
    writer.encrypt(
        user_pwd, owner_password="", use_128bit=True
    )  # nosec B106  # Empty string, not password
    out = BytesIO()
    writer.write(out)
    return out.getvalue()


# --- PDF Generation ---


@dataclass
class PdfContext:  # pylint: disable=too-many-instance-attributes
    """Holds all the necessary data for generating a clinical note PDF."""

    patient_name: str
    patient_id_str: str
    workplace_name: str
    dentist_name: str
    treatment_note: str
    post_op_instructions: list[str]
    dentist_salutation: str
    workplace_nurse_name: str
    transcript_note: str = ""
    include_keywords: bool = (
        True  # Flag to control whether to show Keywords Selected section
    )


def _add_pdf_header(story, styles, context: PdfContext):
    """Adds the header section to the PDF story."""
    story.append(Paragraph(context.workplace_name, styles["h1"]))
    story.append(Paragraph(f"Patient Name: {context.patient_name}", styles["Normal"]))
    story.append(Paragraph(f"Patient ID: {context.patient_id_str}", styles["Normal"]))
    story.append(Paragraph(f"Dentist: {context.dentist_name}", styles["Normal"]))


def _html_to_bulleted_lines(html: str) -> list[str]:
    """Convert basic HTML content to a list of clean lines suitable for bullets.
    - Converts <br> to newlines
    - Treats </p>, </div>, </h1-6> as paragraph breaks
    - Converts <li> items to separate bullet lines
    - Strips remaining tags and collapses whitespace
    """
    if not html:
        return []
    text = html
    # Normalize line breaks
    text = re.sub(r"<\s*br\s*/?\s*>", "\n", text, flags=re.IGNORECASE)
    # Close block elements become paragraph breaks
    text = re.sub(
        r"</\s*(p|div|section|article|h[1-6])\s*>", "\n\n", text, flags=re.IGNORECASE
    )
    # Extract list items into dedicated lines
    # Replace <li>content</li> with '\n• content\n'
    text = re.sub(r"<\s*li\s*>\s*", "\n• ", text, flags=re.IGNORECASE)
    text = re.sub(r"</\s*li\s*>", "\n", text, flags=re.IGNORECASE)
    # Remove all remaining tags
    text = re.sub(r"<[^>]+>", "", text)
    # Decode HTML entities that might appear (basic set)
    text = (
        text.replace("&nbsp;", " ")
        .replace("&amp;", "&")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
    )
    # Normalize whitespace
    text = re.sub(r"\r", "", text)
    text = re.sub(r"[\t ]+", " ", text)
    # Split into lines by double or single newlines and trim
    raw_lines = [ln.strip() for ln in re.split(r"\n+", text) if ln.strip()]
    # If no explicit bullets were present, keep as single paragraph line
    return raw_lines


def _add_pdf_body(  # pylint: disable=too-many-locals, too-many-branches, too-many-statements
    story, styles, context: PdfContext
):
    """Adds the main body content to the PDF story."""
    story.append(Spacer(1, 24))

    # Add Clinical Note (or Care Call Instructions if that's what it contains)
    if context.treatment_note:
        # Check if this is care call instructions based on content
        if context.treatment_note.startswith("CARE CALL INSTRUCTIONS"):
            # Don't add a header since the content already has "CARE CALL INSTRUCTIONS" as the first line
            pass
        else:
            story.append(Paragraph("Clinical Note", styles["h1"]))
            story.append(Spacer(1, 12))

        def _remove_mode_headings(text: str) -> str:
            # Remove square bracket content
            text = re.sub(r"\[[^\]]+\]", "", text)

            # Remove Keywords Selected section and JSON content
            # Split by "Keywords Selected" and keep only the first part
            if "Keywords Selected" in text:
                text = text.split("Keywords Selected")[0].strip()

            # Remove any JSON-like content (as fallback)
            text = re.sub(r'\{"keyword_selections".*?\}', "", text, flags=re.DOTALL)

            # Get template names from current schema
            current_names = list(
                NoteTemplate.objects.values_list("template_name", flat=True)
            )

            # If in tenant schema, also include global template names from public schema
            # Safely check schema_name (only available with django-tenants)
            current_schema = getattr(connection, "schema_name", None)
            public_schema = get_public_schema_name()

            if current_schema and current_schema != public_schema:
                try:
                    with schema_context(public_schema):
                        global_names = list(
                            NoteTemplate.objects.filter(
                                is_global_template=True
                            ).values_list("template_name", flat=True)
                        )

                    # Combine names from both schemas
                    names = current_names + global_names
                except Exception:  # pylint: disable = broad-exception-caught
                    names = current_names
            else:
                names = current_names
            name_set = {n.strip() for n in names if n}
            name_set_lower = {n.lower() for n in name_set}

            def is_template_name_line(s: str) -> bool:
                if not s:
                    return False
                ss = s.strip()
                if not ss:
                    return False
                return ss in name_set or ss.lower() in name_set_lower

            cleaned_lines = []
            for raw in re.split(r"\r?\n", text):
                if is_template_name_line(raw):
                    continue
                cleaned_lines.append(raw)
            # Collapse excessive blank lines
            cleaned = re.sub(r"(\n\s*){3,}", "\n\n", "\n".join(cleaned_lines))
            return cleaned.strip()

        cleaned_note = _remove_mode_headings(context.treatment_note)

        # Special handling for CARE CALL INSTRUCTIONS header
        if cleaned_note.startswith("CARE CALL INSTRUCTIONS"):
            # Split the content to separate header from body
            lines = cleaned_note.split("\n", 2)  # Split into max 3 parts
            if len(lines) >= 1:
                # Add the header as a proper h1 style
                story.append(Paragraph("CARE CALL INSTRUCTIONS", styles["h1"]))
                story.append(Spacer(1, 12))

                # Add the rest of the content (skip the first line which is the header)
                if len(lines) > 2:  # If there's content after the header and empty line
                    remaining_content = lines[2]  # Skip header and empty line
                    formatted_content = remaining_content.replace("\n", "<br/>")
                    story.append(Paragraph(formatted_content, styles["Normal"]))
                elif len(lines) > 1:  # If there's content on the second line
                    remaining_content = lines[1]
                    formatted_content = remaining_content.replace("\n", "<br/>")
                    story.append(Paragraph(formatted_content, styles["Normal"]))
        else:
            # Regular content formatting
            formatted_note = cleaned_note.replace("\n", "<br/>")
            story.append(Paragraph(formatted_note, styles["Normal"]))

        story.append(Spacer(1, 24))

    keywords_data = {}
    keyword_selections = {}
    text_inputs = {}

    # Only include Keywords Selected section if include_keywords flag is True
    if context.include_keywords and context.transcript_note:
        try:
            keywords_data = json.loads(context.transcript_note)
            keyword_selections = keywords_data.get("keyword_selections", {})
            text_inputs = keywords_data.get("text_inputs", {})
        except (json.JSONDecodeError, TypeError):
            # Fallback: treat as plain text (for backward compatibility)
            keyword_selections = {}
            text_inputs = {}

        if keyword_selections or text_inputs:
            story.append(Spacer(1, 15))
            story.append(Paragraph("Keywords Selected", styles["h1"]))
            story.append(Spacer(1, 12))

            # Add generated from keyword selections label
            story.append(
                Paragraph("Generated from keyword selections:", styles["Normal"])
            )
            story.append(Spacer(1, 6))

            # Display keyword selections
            if keyword_selections:
                for section_name, selected_options in keyword_selections.items():
                    if selected_options and section_name != "TEXT INPUTS":
                        formatted_line = (
                            f"{section_name.upper()}: {', '.join(selected_options)}"
                        )
                        story.append(Paragraph(formatted_line, styles["Normal"]))

            # Display text inputs
            if text_inputs:
                for input_name, input_value in text_inputs.items():
                    if input_value:
                        formatted_line = f"Text Inputs: {input_name}: {input_value}"
                        story.append(Paragraph(formatted_line, styles["Normal"]))

            story.append(Spacer(1, 12))

    # Add Post-Operative Instructions
    if context.post_op_instructions:
        story.append(Spacer(1, 24))
        story.append(Paragraph("Post-Operative Instructions", styles["h1"]))
        story.append(Spacer(1, 12))
        for instruction in context.post_op_instructions:
            lines = _html_to_bulleted_lines(instruction or "")
            if not lines:
                continue
            for ln in lines:
                # Ensure each line is a bullet; add if not starting with a bullet already
                bullet_text = ln if ln.lstrip().startswith("• ") else f"• {ln}"
                # Convert any residual newlines into <br/> for Paragraph
                bullet_text = bullet_text.replace("\n", "<br/>")
                story.append(Paragraph(bullet_text, styles["Normal"]))
                story.append(Spacer(1, 6))
            # Extra spacing between separate instructions
            story.append(Spacer(1, 6))

    # --- Add Signature Block ---
    story.append(Spacer(1, 24))

    utc_now = timezone.now()
    try:
        # Convert to Australian Eastern Time (AEDT/AEST depending on DST)
        aussie_tz = ZoneInfo("Australia/Sydney")
        aussie_now = utc_now.astimezone(aussie_tz)
        current_datetime = aussie_now.strftime("%d/%m/%Y, %I:%M %p")
    except Exception:  # pylint: disable=broad-exception-caught
        current_datetime = utc_now.strftime("%d/%m/%Y, %I:%M %p")

    signature_html = f"""
    <b>ASSISTANT:</b> {context.workplace_nurse_name}<br/>
    <b>DIGITALLY SIGNED:</b> {context.dentist_salutation}, {context.workplace_name}<br/>
    <b>Date and Time of Note Completion:</b> {current_datetime}
    """
    story.append(Paragraph(signature_html, styles["Normal"]))


def _generate_pdf(context: PdfContext):
    """Generates a PDF document from the given context."""
    buffer = BytesIO()
    font_name = _get_pdf_font_name()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=letter,
        rightMargin=72,
        leftMargin=72,
        topMargin=72,
        bottomMargin=72,
        title=f"Clinical Note - {context.patient_name}",
    )
    styles = getSampleStyleSheet()
    for style_key in ("Normal", "Heading1", "h1"):
        if style_key in styles:
            styles[style_key].fontName = font_name
    styles.add(ParagraphStyle(name="Justify", alignment=1, fontName=font_name))
    story = []

    _add_pdf_header(story, styles, context)
    _add_pdf_body(story, styles, context)

    frame = Frame(72, 72, doc.width, doc.height, id="normal")
    template = PageTemplate(id="main", frames=frame)
    doc.addPageTemplates([template])

    doc.build(story)
    buffer.seek(0)
    return buffer


class SendPdfView(APIView):
    permission_classes = [permissions.IsAuthenticated, HasVerifiedWorkplaceAccess]
    serializer_class = PdfGenerationSerializer

    @swagger_auto_schema(request_body=PdfGenerationSerializer)
    def post(
        self, request
    ):  # pylint: disable=too-many-locals, too-many-statements, too-many-return-statements, too-many-branches
        serializer = self.serializer_class(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        validated_data = serializer.validated_data
        patient_id = validated_data.get("patient_id")
        manual_patient_name = validated_data.get("manual_patient_name")
        manual_patient_id = validated_data.get("manual_patient_id")
        workplace_id = validated_data["workplace_id"]
        is_unassigned = patient_id is None

        try:
            workplace = Workplace.objects.get(id=workplace_id)
        except Workplace.DoesNotExist:
            return Response(
                {"error": "Workplace not found."}, status=status.HTTP_404_NOT_FOUND
            )

        if is_unassigned:
            patient_name = manual_patient_name or "Patient"
            patient_id_str = manual_patient_id or "N/A"
            patient_email = validated_data.get("email")

            if not patient_email:
                return Response(
                    {"error": "Email address is required for unassigned notes."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
        else:
            try:
                patient = Patient.objects.get(id=patient_id, workplace_id=workplace_id)
                patient_name = patient.patient_name
                patient_id_str = patient.patient_id
                patient_email = validated_data.get("email", patient.email)
            except Patient.DoesNotExist:
                return Response(
                    {"error": "Patient not found."}, status=status.HTTP_404_NOT_FOUND
                )

        dentist_name = request.user.get_full_name() or request.user.username

        send_clinical_note = bool(validated_data.get("send_clinical_note", False))
        send_post_op = bool(validated_data.get("send_post_op", False))

        if not send_clinical_note and not send_post_op:
            return Response(
                {
                    "error": "Nothing to send. Enable Clinical Note and/or Post-Operative Instructions."
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        treatment_note_content = (
            validated_data.get("treatment_note", "") if send_clinical_note else ""
        )

        instruction_ids = (
            validated_data.get("post_op_instruction_ids", []) if send_post_op else []
        )
        instructions = []
        pdf_instruction_files = []
        if send_post_op and instruction_ids:  # pylint: disable=too-many-nested-blocks
            instruction_qs = PostOperativeInstruction.objects.filter(
                id__in=instruction_ids
            )
            for inst in instruction_qs:
                if inst.pdf_file:
                    pdf_instruction_files.append(inst.pdf_file)
                    continue

                if inst.content:
                    instructions.append(inst.content)

        keyword_selections_data = validated_data.get("keyword_selections", {})
        text_inputs_data = validated_data.get("text_inputs", {})

        assistant_name = workplace.name  # Default fallback to workplace name
        try:
            assistant = workplace.assistants.first()
            if assistant:
                assistant_name = assistant.name
        except Exception as e:  # pylint: disable = broad-exception-caught
            logger.warning("Error getting assistant name: %s", e, exc_info=True)

        transcript_note_data = ""
        if send_clinical_note and (keyword_selections_data or text_inputs_data):
            transcript_note_data = json.dumps(
                {
                    "keyword_selections": keyword_selections_data,
                    "text_inputs": text_inputs_data,
                }
            )

        doctor_full_name = request.user.get_full_name() or dentist_name or "Unknown"
        doctor_title = (
            request.user.preferred_salutation
            if request.user.preferred_salutation
            else "Dr."
        )
        if doctor_title and not doctor_title.endswith(" "):
            doctor_signature = f"{doctor_title} {doctor_full_name}"
        else:
            doctor_signature = f"{doctor_title}{doctor_full_name}"

        file_prefix = patient_id_str if is_unassigned else patient_name

        pdf_attachments = []
        download_urls = []

        if send_clinical_note and send_post_op:
            clinical_context = PdfContext(
                patient_name=patient_name,
                patient_id_str=patient_id_str,
                workplace_name=workplace.name,
                dentist_name=dentist_name,
                treatment_note=treatment_note_content,
                post_op_instructions=[],
                dentist_salutation=doctor_signature,
                workplace_nurse_name=assistant_name,
                transcript_note=transcript_note_data,
                include_keywords=False,
            )

            clinical_pdf_buffer = _generate_pdf(clinical_context)

            pdf_password = None
            if is_unassigned:
                yob = validated_data.get("patient_year_of_birth")
                if yob and re.fullmatch(r"\d{4}", yob):
                    pdf_password = yob
            else:
                # assigned patient
                if patient and patient.date_of_birth:
                    pdf_password = str(patient.date_of_birth.year)

            clinical_pdf_bytes = clinical_pdf_buffer.getvalue()
            if pdf_password:
                try:
                    clinical_pdf_bytes = encrypt_pdf(clinical_pdf_bytes, pdf_password)
                except Exception as enc_err:  # pylint: disable=broad-exception-caught
                    logging.error("Failed to encrypt Clinical Note PDF: %s", enc_err)

            clinical_pdf_base64 = base64.b64encode(clinical_pdf_bytes).decode("utf-8")

            pdf_attachments.append(
                {
                    "filename": f"{file_prefix}_Clinical_Note.pdf",
                    "content": clinical_pdf_base64,
                    "content_type": "application/pdf",
                }
            )

            if instructions:
                postop_context = PdfContext(
                    patient_name=patient_name,
                    patient_id_str=patient_id_str,
                    workplace_name=workplace.name,
                    dentist_name=dentist_name,
                    treatment_note="",
                    post_op_instructions=instructions,
                    dentist_salutation=doctor_signature,
                    workplace_nurse_name=assistant_name,
                    transcript_note="",
                    include_keywords=False,
                )

                postop_pdf_buffer = _generate_pdf(postop_context)
                postop_pdf_bytes = postop_pdf_buffer.getvalue()
                postop_pdf_base64 = base64.b64encode(postop_pdf_bytes).decode("utf-8")

                pdf_attachments.append(
                    {
                        "filename": f"{file_prefix}_Post_Operative_Instructions.pdf",
                        "content": postop_pdf_base64,
                        "content_type": "application/pdf",
                    }
                )

        else:
            if not (send_post_op and not send_clinical_note and not instructions):
                context = PdfContext(
                    patient_name=patient_name,
                    patient_id_str=patient_id_str,
                    workplace_name=workplace.name,
                    dentist_name=dentist_name,
                    treatment_note=treatment_note_content,
                    post_op_instructions=instructions,
                    dentist_salutation=doctor_signature,
                    workplace_nurse_name=assistant_name,
                    transcript_note=transcript_note_data,
                    include_keywords=False,
                )

                pdf_buffer = _generate_pdf(context)

                pdf_password = None
                if is_unassigned:
                    yob = validated_data.get("patient_year_of_birth")
                    if yob and re.fullmatch(r"\d{4}", yob):
                        pdf_password = yob
                else:
                    # assigned patient
                    if patient and patient.date_of_birth:
                        pdf_password = str(patient.date_of_birth.year)

                pdf_bytes = pdf_buffer.getvalue()
                if pdf_password and not send_post_op:
                    try:
                        pdf_bytes = encrypt_pdf(pdf_bytes, pdf_password)
                    except (
                        Exception  # pylint: disable = broad-exception-caught
                    ) as enc_err:
                        logging.error("Failed to encrypt PDF: %s", enc_err)

                pdf_base64 = base64.b64encode(pdf_bytes).decode("utf-8")

                if send_clinical_note:
                    filename = f"{file_prefix}_Clinical_Note.pdf"
                else:
                    filename = f"{file_prefix}_Post_Operative_Instructions.pdf"

                pdf_attachments.append(
                    {
                        "filename": filename,
                        "content": pdf_base64,
                        "content_type": "application/pdf",
                    }
                )

        for pdf_field in pdf_instruction_files:
            try:
                file_storage_name = getattr(pdf_field, "name", "<unknown>")

                pdf_field.open("rb")
                original_bytes = pdf_field.read()
                pdf_field.close()
                protected_bytes = original_bytes

                base_name = (
                    os.path.basename(file_storage_name)
                    or "Post_Operative_Instructions.pdf"
                )
                original_base64 = base64.b64encode(protected_bytes).decode("utf-8")

                pdf_attachments.append(
                    {
                        "filename": base_name,
                        "content": original_base64,
                        "content_type": "application/pdf",
                    }
                )
            except Exception as exc:  # pylint: disable=broad-exception-caught
                logger.error(
                    "Failed to attach original post-op PDF '%s': %s",
                    getattr(pdf_field, "name", "<unknown>"),
                    exc,
                )

        to_email = patient_email

        if len(pdf_attachments) > 1:
            for attachment in pdf_attachments:
                temp_token = uuid.uuid4().hex

                if is_unassigned:
                    cache_key = f"unassigned_pdf_{temp_token}"
                    cache.set(
                        cache_key,
                        {
                            "pdf_base64": attachment["content"],
                            "patient_name": patient_name,
                            "patient_id": patient_id_str,
                            "workplace_name": workplace.name,
                            "created_at": timezone.now().isoformat(),
                        },
                        timeout=86400,  # 24 hours
                    )
                else:
                    if "Clinical_Note" in attachment["filename"]:
                        treatment_note_for_history = treatment_note_content
                        post_op_for_history = []
                        transcript_for_history = transcript_note_data
                    else:
                        treatment_note_for_history = ""
                        post_op_for_history = instructions
                        transcript_for_history = ""

                    history = SentNoteHistory.objects.create(
                        patient=patient,
                        workplace=workplace,
                        sent_by=request.user,
                        treatment_note=treatment_note_for_history,
                        post_op_instructions=post_op_for_history,
                        transcript_note=(
                            json.dumps(
                                {
                                    "keyword_selections": (
                                        keyword_selections_data
                                        if "Clinical_Note" in attachment["filename"]
                                        else {}
                                    ),
                                    "text_inputs": (
                                        text_inputs_data
                                        if "Clinical_Note" in attachment["filename"]
                                        else {}
                                    ),
                                    "temp_download": True,
                                }
                            )
                            if transcript_for_history
                            else json.dumps({"temp_download": True})
                        ),
                        template_names=[],
                        pdf_token=temp_token,
                    )

                    try:
                        pdf_bytes_for_storage = base64.b64decode(attachment["content"])
                        history.pdf_file.save(
                            attachment["filename"],
                            ContentFile(pdf_bytes_for_storage),
                            save=True,
                        )
                    except Exception:  # pylint: disable=broad-exception-caught
                        logger.error(
                            "Failed to persist PDF file for SentNoteHistory %s",
                            history.id,
                        )

                # Add download URL
                download_urls.append(
                    {
                        "name": attachment["filename"]
                        .replace(f"{file_prefix}_", "")
                        .replace(".pdf", ""),
                        "url": request.build_absolute_uri(
                            reverse("download-note", kwargs={"token": temp_token})
                        ),
                    }
                )
        else:
            if not pdf_attachments:
                logger.error("No PDF attachments generated for note send request")
                return Response(
                    {
                        "error": "Unable to generate PDF attachment for this request.",
                    },
                    status=status.HTTP_500_INTERNAL_SERVER_ERROR,
                )

            temp_token = uuid.uuid4().hex
            attachment = pdf_attachments[0]

            if is_unassigned:
                cache_key = f"unassigned_pdf_{temp_token}"
                cache.set(
                    cache_key,
                    {
                        "pdf_base64": attachment["content"],
                        "patient_name": patient_name,
                        "patient_id": patient_id_str,
                        "workplace_name": workplace.name,
                        "created_at": timezone.now().isoformat(),
                    },
                    timeout=86400,  # 24 hours
                )
            else:
                history = SentNoteHistory.objects.create(
                    patient=patient,
                    workplace=workplace,
                    sent_by=request.user,
                    treatment_note=treatment_note_content,
                    post_op_instructions=instructions,
                    transcript_note=json.dumps(
                        {
                            "keyword_selections": (
                                keyword_selections_data if send_clinical_note else {}
                            ),
                            "text_inputs": (
                                text_inputs_data if send_clinical_note else {}
                            ),
                            "temp_download": True,
                        }
                    ),
                    template_names=[],
                    pdf_token=temp_token,
                )

                try:
                    pdf_bytes_for_storage = base64.b64decode(attachment["content"])
                    history.pdf_file.save(
                        attachment["filename"],
                        ContentFile(pdf_bytes_for_storage),
                        save=True,
                    )
                except Exception:  # pylint: disable=broad-exception-caught
                    logger.error(
                        "Failed to persist PDF file for SentNoteHistory %s",
                        history.id,
                    )

            download_urls.append(
                {
                    "name": attachment["filename"]
                    .replace(f"{patient_name}_", "")
                    .replace(".pdf", ""),
                    "url": request.build_absolute_uri(
                        reverse("download-note", kwargs={"token": temp_token})
                    ),
                }
            )

        def send_email_async():
            try:
                if send_clinical_note and send_post_op:
                    doc_type = "both"
                elif send_post_op:
                    doc_type = "post_op"
                else:
                    doc_type = "clinical_note"

                send_Post_Instruction_email_with_attachment(
                    to_email=to_email,
                    workplace_name=workplace.name,
                    patient_name=patient_name,
                    pdf_base64=(
                        pdf_attachments[0]["content"]
                        if len(pdf_attachments) == 1
                        else None
                    ),
                    patient_id=patient_id_str,
                    download_url=(
                        download_urls[0]["url"] if len(download_urls) == 1 else None
                    ),
                    pdf_attachments=(
                        pdf_attachments if len(pdf_attachments) > 1 else None
                    ),
                    download_urls=download_urls if len(download_urls) > 1 else None,
                    document_type=doc_type,
                )
            except Exception as e:  # pylint: disable=broad-exception-caught
                logger.error("Failed to send patient email: %s", str(e), exc_info=True)
                if not is_unassigned:
                    try:
                        recent_time = timezone.now() - timedelta(minutes=5)
                        SentNoteHistory.objects.filter(
                            patient=patient,
                            workplace=workplace,
                            sent_by=request.user,
                            template_names=[],
                            sent_at__gte=recent_time,
                        ).delete()
                    except (
                        Exception
                    ) as delete_err:  # pylint: disable=broad-exception-caught
                        logger.warning(
                            "Error deleting temporary data: %s",
                            delete_err,
                            exc_info=True,
                        )

        email_thread = Thread(target=send_email_async)
        email_thread.daemon = True
        email_thread.start()

        return Response(
            {
                "message": "Note generated successfully. Email is being sent in the background.",
                "email_status": "sending",
                "email_message": f"Email is being sent to {to_email}",
                "pdf_count": len(pdf_attachments),
            },
            status=status.HTTP_200_OK,
        )


class DownloadPdfView(APIView):
    permission_classes = [permissions.AllowAny]

    def get(self, request, token):  # pylint: disable = too-many-locals
        # Try to find in database first (assigned notes)
        try:
            note_history = SentNoteHistory.objects.get(pdf_token=token)

            instructions = note_history.post_op_instructions
            if isinstance(instructions, str):
                try:
                    instructions = ast.literal_eval(instructions)
                except (ValueError, SyntaxError):
                    instructions = []  # Fallback to empty list on parsing error

            # Get workplace assistant name (not user-specific)
            assistant_name = note_history.workplace.name  # Default fallback
            try:
                # Get the first assistant for this workplace
                assistant = note_history.workplace.assistants.first()
                if assistant:
                    assistant_name = assistant.name
            except Exception as e:  # pylint: disable=broad-exception-caught
                logger.warning(
                    "Error getting assistant name, using default: %s", e, exc_info=True
                )

            # Format doctor's full name with salutation
            doctor_full_name = note_history.sent_by.get_full_name() or "Unknown"
            doctor_title = (
                note_history.sent_by.preferred_salutation
                if note_history.sent_by.preferred_salutation
                else "Dr."
            )
            # Ensure there's a space between title and name
            if doctor_title and not doctor_title.endswith(" "):
                doctor_signature = f"{doctor_title} {doctor_full_name}"
            else:
                doctor_signature = f"{doctor_title}{doctor_full_name}"

            # Check if this is a temporary download link (from email) or archived note
            # Email links should not show keywords, but archived notes should
            is_temp_download = False
            try:
                transcript_data = json.loads(note_history.transcript_note)
                is_temp_download = transcript_data.get("temp_download", False)
            except (json.JSONDecodeError, TypeError, AttributeError):
                pass

            context = PdfContext(
                patient_name=note_history.patient.patient_name,
                patient_id_str=str(note_history.patient.patient_id),
                workplace_name=note_history.workplace.name,
                dentist_name=note_history.sent_by.get_full_name(),  # Actual dentist name
                treatment_note=note_history.treatment_note,
                post_op_instructions=instructions,
                dentist_salutation=doctor_signature,  # e.g., "Dr. Aashish Singh"
                workplace_nurse_name=assistant_name,  # Assistant name
                transcript_note=note_history.transcript_note,  # Use stored transcript_note directly
                include_keywords=not is_temp_download,  # Hide keywords from email links, show in archived notes
            )

            pdf_buffer = _generate_pdf(context)
            response = HttpResponse(pdf_buffer, content_type="application/pdf")
            response["Content-Disposition"] = (
                "inline; filename=%s_note.pdf" % context.patient_name
            )
            return response

        except SentNoteHistory.DoesNotExist:

            cache_key = "unassigned_pdf_" + token
            cached_data = cache.get(cache_key)

            if not cached_data:
                return Response(
                    {
                        "error": "Invalid or expired download link. This link is only valid for 24 hours."
                    },
                    status=400,
                )

            # Decode the cached PDF from base64
            try:
                pdf_bytes = base64.b64decode(cached_data["pdf_base64"])
                patient_name = cached_data.get("patient_name", "Patient")

                response = HttpResponse(pdf_bytes, content_type="application/pdf")
                response["Content-Disposition"] = (
                    f"inline; filename={patient_name}_note.pdf"
                )
                return response

            except Exception:  # pylint: disable=broad-exception-caught
                return Response(
                    {"error": "Failed to retrieve PDF. Please contact support."},
                    status=500,
                )


class PatientNoteHistoryView(generics.ListAPIView):
    """
    API view to retrieve the note history for a specific patient (GET)
    and delete a specific note history record (DELETE).
    """

    serializer_class = SentNoteHistorySerializer
    permission_classes = [permissions.IsAuthenticated, HasVerifiedWorkplaceAccess]
    pagination_class = StandardResultsSetPagination

    def get_queryset(self):
        """
        This view should return a list of all the sent notes for the currently
        authenticated user's workplaces, filtered by the patient_id in the URL.
        """
        user = self.request.user
        patient_id = self.kwargs.get("patient_id")

        base_queryset = SentNoteHistory.objects.all()
        if not (user.is_staff or user.is_superuser):
            workplaces = user.workplaces.all()
            base_queryset = SentNoteHistory.objects.filter(workplace__in=workplaces)

        if patient_id:
            # Exclude temporary email download entries from patient history
            return (
                base_queryset.filter(patient_id=patient_id)
                .exclude(transcript_note__contains='"temp_download": true')
                .order_by("-sent_at")
            )

        # Return an empty queryset if no patient_id is provided, as this view is for patient-specific history.
        return SentNoteHistory.objects.none()


class SentNoteHistoryDeleteView(generics.DestroyAPIView):
    """API view to delete a specific sent note history record."""

    serializer_class = SentNoteHistorySerializer
    permission_classes = [permissions.IsAuthenticated]
    lookup_field = "id"  # Use the actual id field from the model
    # Align the URL kwarg with the URL pattern that uses '<int:pk>'
    lookup_url_kwarg = "pk"

    def get_queryset(self):
        """
        Base queryset that returns all notes the user has access to.
        The DestroyAPIView will use this and the 'pk' from the URL to find the record to delete.
        """
        user = self.request.user
        if not user.is_authenticated:
            return SentNoteHistory.objects.none()

        if user.is_staff or user.is_superuser:
            return SentNoteHistory.objects.all()

        workplaces = user.workplaces.all()
        return SentNoteHistory.objects.filter(workplace__in=workplaces)

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        self.perform_destroy(instance)
        return Response(
            {"message": "Note history deleted successfully."},
            status=status.HTTP_200_OK,
        )


class SearchTemplatesView(APIView):
    """
    Fast template search using trigger keywords for voice-activated selection.
    Super Admin only - Tenant Admins have no access.
    """

    permission_classes = [permissions.IsAuthenticated]

    def check_permissions(self, request):  # pylint: disable = useless-parent-delegation
        """Allow authenticated users (including Tenant Admins) to search templates.

        Original behavior explicitly blocked Tenant Admins from template
        search with a PermissionDenied error. That prevented them from
        using voice/template search while creating notes. The stricter
        checks for true template *management* (validation, editing,
        deleting) remain in other views.
        """

        # Previous behavior (now disabled, kept for reference):
        # if request.user.role == "Tenant Admin":
        #     raise PermissionDenied(
        #         "Tenant Admins do not have access to template management."
        #     )

        # Defer to the default DRF IsAuthenticated check only.
        super().check_permissions(request)

    @swagger_auto_schema(
        request_body=openapi.Schema(
            type=openapi.TYPE_OBJECT,
            properties={
                "query": openapi.Schema(
                    type=openapi.TYPE_STRING,
                    description="Search query (voice input like '314' or 'sectional tooth removal')",
                ),
            },
            required=["query"],
        ),
        responses={
            200: openapi.Response(
                "Matching templates found",
                schema=openapi.Schema(
                    type=openapi.TYPE_OBJECT,
                    properties={
                        "templates": openapi.Schema(
                            type=openapi.TYPE_ARRAY,
                            items=openapi.Schema(
                                type=openapi.TYPE_OBJECT,
                                properties={
                                    "id": openapi.Schema(type=openapi.TYPE_INTEGER),
                                    "template_name": openapi.Schema(
                                        type=openapi.TYPE_STRING
                                    ),
                                    "icon": openapi.Schema(type=openapi.TYPE_STRING),
                                    "match_score": openapi.Schema(
                                        type=openapi.TYPE_NUMBER
                                    ),
                                },
                            ),
                        ),
                    },
                ),
            )
        },
    )
    def post(
        self, request
    ):  # pylint: disable = too-many-locals, too-many-branches, too-many-statements
        self.check_permissions(request)
        query = request.data.get("query", "").strip()

        if not query:
            return Response(
                {"error": "Query is required"}, status=status.HTTP_400_BAD_REQUEST
            )

        # --- Normalization helpers ---
        def normalize(text: str) -> str:
            text = (text or "").lower().strip()
            # Replace non-alphanumeric with spaces, collapse whitespace
            text = re.sub(r"[^a-z0-9]+", " ", text)
            return re.sub(r"\s+", " ", text).strip()

        def compact(text: str) -> str:
            # Remove spaces and hyphens for robust numeric/phrase matching
            return re.sub(r"[\s\-]+", "", (text or "").lower())

        # --- Numeric speech normalization ---
        # Convert sequences like "two fifty", "two five zero", "two-fifty" -> "250"
        # Also handle simple constructs like "one hundred (and) twenty three" -> "123"
        SMALL_NUMS = {
            "zero": 0,
            "oh": 0,
            "one": 1,
            "two": 2,
            "three": 3,
            "four": 4,
            "five": 5,
            "six": 6,
            "seven": 7,
            "eight": 8,
            "nine": 9,
            "ten": 10,
            "eleven": 11,
            "twelve": 12,
            "thirteen": 13,
            "fourteen": 14,
            "fifteen": 15,
            "sixteen": 16,
            "seventeen": 17,
            "eighteen": 18,
            "nineteen": 19,
            "twenty": 20,
            "thirty": 30,
            "forty": 40,
            "fifty": 50,
            "sixty": 60,
            "seventy": 70,
            "eighty": 80,
            "ninety": 90,
        }

        def words_seq_to_number(tokens: list[str]) -> int | None:
            # If all tokens are single-digit words (zero..nine/oh), treat as concatenated digits
            single_digit_map = {
                k: v for k, v in SMALL_NUMS.items() if v in range(0, 10)
            }
            if tokens and all(t in single_digit_map for t in tokens):
                digits = "".join(str(single_digit_map[t]) for t in tokens)
                try:
                    return int(digits)
                except ValueError:
                    return None

            # Otherwise parse numbers up to 999 using hundreds/tens/units
            total = 0
            current = 0
            i = 0
            while i < len(tokens):
                t = tokens[i]
                if t == "and":
                    i += 1
                    continue
                if t in ("hundred",):
                    if current == 0:
                        current = 1
                    current *= 100
                    i += 1
                    continue
                val = SMALL_NUMS.get(t)
                if val is not None:
                    # handle tens + units like "twenty three"
                    if (
                        val >= 20
                        and i + 1 < len(tokens)
                        and SMALL_NUMS.get(tokens[i + 1], 100) < 10
                    ):
                        val = val + SMALL_NUMS.get(tokens[i + 1], 0)
                        i += 1
                    current += val
                    i += 1
                    continue
                # Unknown token -> not a pure number phrase
                return None
            total += current
            return total if total > 0 else None

        def normalize_numbers_in_text(text: str) -> str:
            # Tokenize on spaces and hyphens to preserve other chars minimally
            raw = re.sub(r"[\-]", " ", text.lower())
            parts = re.split(r"(\s+)", raw)  # keep separators
            words = [p for p in parts if p and not p.isspace()]

            # Build a list of tokens with indices referencing 'words'
            i = 0
            out_tokens: list[str] = []
            while i < len(words):
                # Try to consume a sequence of number words starting at i
                j = i
                seq: list[str] = []
                while j < len(words):
                    w = re.sub(r"[^a-z]", "", words[j])  # strip punctuation per word
                    if not w:
                        break
                    if w in SMALL_NUMS or w in ("hundred", "and"):
                        seq.append(w)
                        j += 1
                        continue
                    break
                num_val = words_seq_to_number(seq) if seq else None
                if num_val is not None and j > i:
                    out_tokens.append(str(num_val))
                    i = j
                else:
                    out_tokens.append(words[i])
                    i += 1

            # Rejoin while collapsing spaces
            candidate = " ".join(out_tokens)
            candidate = re.sub(r"\s+", " ", candidate).strip()
            return candidate

        # Apply numeric normalization to help match item numbers
        query_num_norm = normalize_numbers_in_text(query)

        norm_query = normalize(query_num_norm)
        compact_query = compact(query_num_norm)
        query_tokens = set(norm_query.split())

        # Get templates from current schema
        current_templates = list(NoteTemplate.objects.all())

        # If in tenant schema, also include global templates from public schema
        # Safely check schema_name (only available with django-tenants)
        current_schema = getattr(connection, "schema_name", None)
        public_schema = get_public_schema_name()

        if current_schema and current_schema != public_schema:
            try:
                with schema_context(public_schema):
                    global_templates = list(
                        NoteTemplate.objects.filter(is_global_template=True)
                    )

                # Combine templates from both schemas
                templates = current_templates + global_templates
            except Exception:  # pylint: disable = broad-exception-caught
                templates = current_templates
        else:
            templates = current_templates

        matching_templates = []

        for template in templates:
            match_score = 0

            # 1) Trigger keywords (JSONField) — strongest signal
            trigger_keywords = template.trigger_keywords or []
            for keyword in trigger_keywords:
                nk = normalize(keyword)
                ck = compact(keyword)
                if not nk and not ck:
                    continue

                # Exact and strong matches
                if norm_query == nk or compact_query == ck:
                    match_score += 100
                # Prefix/substring matches
                elif norm_query in nk or nk in norm_query:
                    match_score += 60
                elif compact_query in ck or ck in compact_query:
                    match_score += 60

                # Numeric token direct equality boost (e.g., item numbers)
                # If keyword looks numeric and appears in query tokens or compact string
                if ck.isdigit():
                    if ck in compact_query or ck in norm_query.replace(" ", ""):
                        match_score += 30

            # 2) Other trigger fields (medium signal)
            trigger_fields = [
                template.Template_Category,
                template.tooth_identifier_trigger,
                template.surface_trigger,
                template.finding_trigger,
                template.complication_trigger,
                template.gender_trigger,
                template.patient_age_trigger,
                # template.generic_terms,  # include generic terms
            ]

            for field_value in trigger_fields:
                if not field_value:
                    continue
                nf = normalize(str(field_value))
                cf = compact(str(field_value))
                if norm_query and norm_query in nf:
                    match_score += 20
                if compact_query and compact_query in cf:
                    match_score += 20

                # Token overlap bonus
                field_tokens = set(nf.split())
                token_overlap = len(query_tokens & field_tokens)
                if token_overlap:
                    match_score += min(5 * token_overlap, 20)

            # 3) Template name (weak-to-medium signal)
            name_norm = normalize(template.template_name)
            if norm_query in name_norm:
                match_score += 15
            # token overlap with name
            name_tokens = set(name_norm.split())
            overlap = len(query_tokens & name_tokens)
            if overlap:
                match_score += min(5 * overlap, 15)

            if match_score > 0:
                matching_templates.append(
                    {
                        "id": template.id,
                        "template_name": template.template_name,
                        "icon": template.icon or "",
                        "match_score": match_score,
                    }
                )

        # Sort by match score (highest first)
        matching_templates.sort(key=lambda x: x["match_score"], reverse=True)

        return Response(
            {"templates": matching_templates[:10]}, status=status.HTTP_200_OK
        )


class SpeechToTextView(APIView):
    parser_classes = (MultiPartParser, FormParser)

    def _get_cached_keywords(self):
        """
        Load STT keywords with caching for better performance.
        Cache keywords for 1 hour to avoid DB queries on every request.
        """

        cache_key = "active_stt_keywords"
        keywords = cache.get(cache_key)

        if keywords is None:
            keywords = []
            active_vocabularies = CustomVocabulary.objects.filter(is_active=True)
            if active_vocabularies:
                for vocab in active_vocabularies:
                    keywords.extend(list(vocab.terms.values_list("term", flat=True)))
                # Remove duplicates that might exist across lists
                keywords = list(set(keywords))

            # Cache for 1 hour (3600 seconds)
            cache.set(cache_key, keywords, 3600)

        return keywords

    @swagger_auto_schema(
        request_body=FileUploadSerializer,
        responses={
            status.HTTP_200_OK: openapi.Response(
                description="Success",
                schema=openapi.Schema(
                    type=openapi.TYPE_OBJECT,
                    properties={
                        "transcript": openapi.Schema(type=openapi.TYPE_STRING),
                    },
                ),
            ),
            status.HTTP_400_BAD_REQUEST: openapi.Response(
                description="Bad Request",
                schema=openapi.Schema(
                    type=openapi.TYPE_OBJECT,
                    properties={
                        "error": openapi.Schema(type=openapi.TYPE_STRING),
                    },
                ),
            ),
            status.HTTP_500_INTERNAL_SERVER_ERROR: openapi.Response(
                description="Internal Server Error",
                schema=openapi.Schema(
                    type=openapi.TYPE_OBJECT,
                    properties={
                        "error": openapi.Schema(type=openapi.TYPE_STRING),
                    },
                ),
            ),
        },
    )
    def post(self, request, *args, **kwargs):  # pylint: disable=too-many-locals
        if "audio_file" not in request.data:
            return Response(
                {"error": "Audio file not provided"}, status=status.HTTP_400_BAD_REQUEST
            )

        audio_file = request.data["audio_file"]

        if not settings.DEEPGRAM_API_KEY:
            return Response(
                {"error": "Deepgram API key not configured"},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )

        try:
            deepgram = DeepgramClient(settings.DEEPGRAM_API_KEY)

            source: PrerecordedSource = {
                "buffer": audio_file.read(),
            }

            # Load keywords with caching for better performance
            keywords = self._get_cached_keywords()

            options = PrerecordedOptions(
                model="nova-2",
                smart_format=True,
                keywords=keywords,
                numerals=True,
            )

            response = deepgram.listen.prerecorded.v("1").transcribe_file(
                source, options
            )

            transcript = ""
            if (
                response.results
                and response.results.channels
                and response.results.channels[0].alternatives
            ):
                transcript = response.results.channels[0].alternatives[0].transcript

            # Manual replacements for better control
            replacements = {
                r"new line[\s.]*": "\n",
                r"next line[\s.]*": "\n",
            }
            for old, new in replacements.items():
                transcript = re.sub(old, new, transcript, flags=re.IGNORECASE)

            # Replace a newline followed by a period with a newline followed by a hyphen.
            transcript = transcript.replace("\n. ", "\n- ")

            return Response({"transcript": transcript}, status=status.HTTP_200_OK)

        except Exception:  # pylint: disable=broad-exception-caught
            return Response(
                {"error": "Failed to process audio. Please check server logs."},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )


class GenerateNoteFromKeywordsView(APIView):
    """
    Handle keyword-based note generation operations.
    Provides both template parsing for UI and note generation from keyword selections.
    """

    permission_classes = [permissions.IsAuthenticated, HasVerifiedWorkplaceAccess]

    def _get_template_with_permissions(self, template_id, user):
        """
        Get template and check user permissions with cross-schema support.

        Args:
            template_id: ID of the template to retrieve
            user: User making the request

        Returns:
            NoteTemplate instance

        Raises:
            Http404: If template not found
            PermissionError: If user lacks permission
        """
        # Get template with cross-schema support for global templates

        template = None

        # First try to get template from current schema
        try:
            template = NoteTemplate.objects.get(id=template_id)
        except NoteTemplate.DoesNotExist:
            # If not found and we're in tenant schema, try public schema for global templates
            # Safely check schema_name (only available with django-tenants)
            current_schema = getattr(connection, "schema_name", None)
            public_schema = get_public_schema_name()

            if current_schema and current_schema != public_schema:
                try:
                    with schema_context(public_schema):
                        template = NoteTemplate.objects.get(
                            id=template_id, is_global_template=True
                        )
                except NoteTemplate.DoesNotExist:
                    pass

        if not template:

            raise Http404("No NoteTemplate matches the given query.")

        # Check permissions - user must have access to this template
        if (
            template.scope == "WORKPLACE"
            and template.workplace not in user.workplaces.all()
        ):
            raise PermissionError("You don't have permission to access this template")

        if template.scope == "USER" and template.owner != user:
            raise PermissionError("You don't have permission to access this template")

        return template

    # GET method removed - use ParseTemplateForKeywordsView instead
    # GET /api/notes/note-templates/{template_id}/parse-keywords/

    @swagger_auto_schema(
        request_body=openapi.Schema(
            type=openapi.TYPE_OBJECT,
            properties={
                "procedures": openapi.Schema(
                    type=openapi.TYPE_ARRAY,
                    items=openapi.Schema(
                        type=openapi.TYPE_OBJECT,
                        properties={
                            "template_id": openapi.Schema(type=openapi.TYPE_INTEGER),
                            "keyword_selections": openapi.Schema(
                                type=openapi.TYPE_OBJECT
                            ),
                            "text_inputs": openapi.Schema(type=openapi.TYPE_OBJECT),
                        },
                    ),
                )
            },
            required=["procedures"],
        ),
        responses={
            200: openapi.Response(
                "Note generated successfully",
                schema=openapi.Schema(
                    type=openapi.TYPE_OBJECT,
                    properties={
                        "treatment_note": openapi.Schema(type=openapi.TYPE_STRING),
                        "missed_data": openapi.Schema(
                            type=openapi.TYPE_ARRAY,
                            items=openapi.Schema(type=openapi.TYPE_STRING),
                        ),
                    },
                ),
            ),
            400: openapi.Response("Bad Request - No procedures provided"),
            403: openapi.Response("Forbidden - No permission to access template"),
            404: openapi.Response("Not Found - Template not found"),
            500: openapi.Response("Internal Server Error"),
        },
    )
    def post(
        self, request
    ):  # pylint: disable = too-many-locals, too-many-branches, too-many-statements
        """Generate treatment notes from keyword selections."""
        try:
            # Optional: dentist-specific layout preferences for keyword selection UI
            layout_prefs = request.data.get("layout_preferences")

            if layout_prefs and request.user and request.user.is_authenticated:
                try:
                    pref, _created = KeywordLayoutPreference.objects.get_or_create(
                        user=request.user
                    )
                    pref.columns = layout_prefs.get("columns", pref.columns)
                    pref.flow = layout_prefs.get("flow", pref.flow)
                    pref.layout_preset = layout_prefs.get(
                        "layout_preset", pref.layout_preset
                    )
                    pref.save()
                except Exception as e:  # pylint: disable=broad-exception-caught
                    logger.warning("Error saving preferences: %s", e, exc_info=True)

            procedures = request.data.get("procedures", [])
            if not procedures:
                return Response(
                    {"error": "No procedures provided"},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            all_notes = []
            all_dictated_notes = []
            all_missed_data = []
            all_tc_tasks = []

            for procedure_data in procedures:
                template_id = procedure_data.get("template_id")
                keyword_selections = procedure_data.get("keyword_selections", {})
                text_inputs = procedure_data.get("text_inputs", {})

                if not template_id:
                    continue

                # Get template and check permissions
                try:
                    template = self._get_template_with_permissions(
                        template_id, request.user
                    )

                    # Generate note using new keyword-based logic

                    template_config = load_template_config(template_id)
                    result = generate_note_from_keywords(
                        template.template_content,
                        keyword_selections,
                        text_inputs,
                        template_config,
                        debug=True,  # Enable debug to see what's happening
                    )

                    if result.get("treatment_note"):
                        all_notes.append(result["treatment_note"])
                    if result.get("dictated_note"):
                        all_dictated_notes.append(result["dictated_note"])
                    if result.get("missed_data"):
                        all_missed_data.extend(result["missed_data"])
                    if result.get("tc_tasks"):
                        all_tc_tasks.extend(result["tc_tasks"])

                except PermissionError as e:
                    return Response(
                        {"error": str(e)},
                        status=status.HTTP_403_FORBIDDEN,
                    )
                except NoteTemplate.DoesNotExist:
                    return Response(
                        {"error": f"Template {template_id} not found"},
                        status=status.HTTP_404_NOT_FOUND,
                    )

            # Combine all notes
            final_note = "\n\n".join(all_notes) if all_notes else ""

            # Consolidate TC Tasks
            if all_tc_tasks:
                # Deduplicate tasks while preserving order
                seen_tasks = set()
                unique_tasks = []
                for task in all_tc_tasks:
                    if task not in seen_tasks:
                        unique_tasks.append(task)
                        seen_tasks.add(task)

                if unique_tasks:
                    tc_section = "TREATMENT COORDINATOR TASKS\n" + "\n".join(
                        [f"- {task}" for task in unique_tasks]
                    )
                    if final_note:
                        final_note += "\n\n" + tc_section
                    else:
                        final_note = tc_section
            final_dictated_note = (
                "\n\n".join(all_dictated_notes) if all_dictated_notes else ""
            )

            return Response(
                {
                    "treatment_note": final_note,
                    "dictated_note": final_dictated_note,
                    "missed_data": all_missed_data,
                }
            )

        except Exception as e:  # pylint: disable=broad-exception-caught
            return Response(
                {"error": f"Failed to generate note: {str(e)}"},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )


class CustomVocabularyViewSet(
    viewsets.ModelViewSet
):  # pylint: disable=too-many-ancestors
    """
    API endpoint for managing custom vocabularies.
    """

    queryset = CustomVocabulary.objects.all().order_by("-is_active", "name")
    serializer_class = CustomVocabularySerializer

    def update(self, request, *args, **kwargs):
        response = super().update(request, *args, **kwargs)
        if response.status_code == status.HTTP_200_OK:
            return Response(
                {
                    "message": "Vocabulary updated successfully.",
                    "vocabulary": response.data,
                }
            )
        return response

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        self.perform_destroy(instance)
        return Response(
            {"message": "Vocabulary deleted successfully."},
            status=status.HTTP_200_OK,
        )

    @action(detail=True, methods=["post"], url_path="toggle-active")
    def toggle_active(self, request, pk=None):  # pylint: disable=unused-argument
        """
        Toggles the active status of a vocabulary.
        """
        vocabulary = self.get_object()
        vocabulary.is_active = not vocabulary.is_active
        if vocabulary.is_active:
            vocabulary.status = "ACTIVE"
        else:
            vocabulary.status = "INACTIVE"
        vocabulary.save()
        serializer = self.get_serializer(vocabulary)
        return Response(serializer.data, status=status.HTTP_200_OK)

    @swagger_auto_schema(
        request_body=ProductFileUploadSerializer,
        responses={
            200: openapi.Response(
                "Returns the updated vocabulary with a success message.",
                CustomVocabularySerializer,
            )
        },
    )
    @action(
        detail=True,
        methods=["post"],
        url_path="upload-terms",
        parser_classes=[MultiPartParser],
    )
    def upload_terms(
        self, request, pk=None
    ):  # pylint: disable=too-many-locals,too-many-branches,unused-argument
        """
        Upload a .txt or .csv file of terms to a vocabulary.
        """
        vocabulary = self.get_object()
        file_obj = request.FILES.get("file")

        if not file_obj:
            return Response(
                {"error": "No file provided."}, status=status.HTTP_400_BAD_REQUEST
            )

        filename = file_obj.name.lower()
        if not (filename.endswith(".txt") or filename.endswith(".csv")):
            return Response(
                {"error": "Invalid file type. Please upload a .txt or .csv file."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            decoded_file = file_obj.read().decode("utf-8")
            io_string = io.StringIO(decoded_file)
            terms_to_add = []

            if filename.endswith(".csv"):
                # Assuming the first column contains the terms
                reader = csv.reader(io_string)
                for row in reader:
                    if row:
                        term = row[0].strip()
                        if term:
                            terms_to_add.append(term)
            else:  # .txt file
                for line in io_string:
                    term = line.strip()
                    if term:
                        terms_to_add.append(term)

            if not terms_to_add:
                return Response(
                    {"error": "File is empty or contains no valid terms."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            added_count = 0
            for term_text in terms_to_add:
                _, created = VocabularyTerm.objects.get_or_create(
                    vocabulary=vocabulary, term=term_text
                )
                if created:
                    added_count += 1

            serializer = self.get_serializer(vocabulary)
            return Response(
                {
                    "message": f"{added_count} new terms added successfully.",
                    "vocabulary": serializer.data,
                },
                status=status.HTTP_200_OK,
            )

        except Exception as e:  # pylint: disable=broad-exception-caught
            return Response(
                {"error": f"Failed to process file: {str(e)}"},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )


class VocabularyTermViewSet(
    viewsets.ModelViewSet
):  # pylint: disable=too-many-ancestors
    """
    API endpoint for managing vocabulary terms.
    """

    queryset = VocabularyTerm.objects.all()
    serializer_class = VocabularyTermSerializer

    def update(self, request, *args, **kwargs):
        response = super().update(request, *args, **kwargs)
        if response.status_code == status.HTTP_200_OK:
            return Response(
                {"message": "Term updated successfully.", "term": response.data}
            )
        return response

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        self.perform_destroy(instance)
        return Response(
            {"message": "Term deleted successfully."},
            status=status.HTTP_200_OK,
        )


class TemplateValidationView(APIView):
    """API endpoint for validating template syntax. Super Admin only."""

    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        template_content = request.data.get("template_content", "")

        if not template_content:
            return Response(
                {
                    "valid": True,
                    "errors": [],
                    "summary": {
                        "valid": True,
                        "error_count": 0,
                        "errors_by_type": {},
                        "message": "No content to validate",
                    },
                },
                status=status.HTTP_200_OK,
            )

        try:
            is_valid, errors = validate_template_content(template_content)

            # Normalize errors (convert ValidationError objects to dicts)
            normalized_errors = []
            for err in errors:
                if isinstance(err, dict):
                    normalized_errors.append(err)
                elif hasattr(err, "message"):  # Django ValidationError
                    normalized_errors.append(
                        {
                            "line_number": getattr(err, "line_number", 0),
                            "line_content": getattr(err, "line_content", ""),
                            "error_message": str(err.message),
                            "error_type": getattr(
                                err, "error_type", "VALIDATION_ERROR"
                            ),
                        }
                    )
                else:
                    normalized_errors.append(
                        {
                            "line_number": 0,
                            "line_content": "",
                            "error_message": str(err),
                            "error_type": "VALIDATION_ERROR",
                        }
                    )

            # Get validation summary

            validator = TemplateValidator()
            validation_errors = validator.validate_template(template_content)
            summary = validator.get_validation_summary(validation_errors)

            return Response(
                {"valid": is_valid, "errors": normalized_errors, "summary": summary},
                status=status.HTTP_200_OK,
            )

        except Exception as e:  # pylint: disable=broad-exception-caught
            return Response(
                {
                    "valid": False,
                    "errors": [
                        {
                            "line_number": 0,
                            "line_content": "",
                            "error_message": f"Validation failed: {str(e)}",
                            "error_type": "VALIDATION_ERROR",
                        }
                    ],
                    "summary": {
                        "valid": False,
                        "error_count": 1,
                        "errors_by_type": {"VALIDATION_ERROR": 1},
                        "message": "Template validation failed",
                    },
                },
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )


class ParseTemplateForKeywordsView(APIView):
    """
    API endpoint to parse a template and extract sections, options, and keywords for UI rendering.
    Super Admin only - Tenant Admins have no access.
    """

    permission_classes = [permissions.IsAuthenticated, HasVerifiedWorkplaceAccess]

    def get(self, request, template_id):
        """Parse template content and return structured data for UI.

        Tenant Admins are allowed to use this endpoint when creating notes,
        as it does not modify templates. Stronger restrictions for actual
        template management (edit/delete/validate) remain in other views.
        """

        try:
            # Get template with cross-schema support for global templates
            template = None

            # First try to get template from current schema
            try:
                template = NoteTemplate.objects.get(id=template_id)
            except NoteTemplate.DoesNotExist:
                # If not found and we're in tenant schema, try public schema for global templates
                # Safely check schema_name (only available with django-tenants)
                current_schema = getattr(connection, "schema_name", None)
                public_schema = get_public_schema_name()

                if current_schema and current_schema != public_schema:
                    try:
                        with schema_context(public_schema):
                            template = NoteTemplate.objects.get(
                                id=template_id, is_global_template=True
                            )
                    except NoteTemplate.DoesNotExist:
                        pass

            if not template:
                return Response(
                    {
                        "error": "Failed to parse template: No NoteTemplate matches the given query."
                    },
                    status=status.HTTP_404_NOT_FOUND,
                )

            # Check if user has access to this template
            if (
                template.scope == "WORKPLACE"
                and template.workplace not in request.user.workplaces.all()
            ):
                return Response(
                    {"error": "You don't have permission to access this template"},
                    status=status.HTTP_403_FORBIDDEN,
                )

            # Get user's workplace for product preferences
            user_workplace = request.user.workplaces.first()

            # Parse template for UI with product preferences
            parsed_data = parse_template_for_ui(
                template.template_content, user_workplace, template_id
            )

            layout_prefs_data = None
            if request.user and request.user.is_authenticated:
                try:
                    pref = KeywordLayoutPreference.objects.filter(
                        user=request.user
                    ).first()
                except Exception:  # pylint: disable=broad-exception-caught
                    pref = None

                if pref:
                    layout_prefs_data = {
                        "columns": pref.columns,
                        "flow": pref.flow,
                        "layout_preset": pref.layout_preset,
                    }

            return Response(
                {"sections": parsed_data, "layout_preferences": layout_prefs_data},
                status=status.HTTP_200_OK,
            )

        except NoteTemplate.DoesNotExist:
            return Response(
                {"error": f"Template {template_id} not found"},
                status=status.HTTP_404_NOT_FOUND,
            )
        except Exception as e:  # pylint: disable=broad-exception-caught
            return Response(
                {"error": f"Failed to parse template: {str(e)}"},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )


class KeywordLayoutPreferenceView(APIView):
    """API endpoint to get/update per-user keyword layout preferences.

    This is used by the Keyword Selection modal / Template Wizard to
    persist the multi-column grid configuration (columns, flow,
    layout_preset) independently of template parsing or note
    generation.
    """

    permission_classes = [permissions.IsAuthenticated, HasVerifiedWorkplaceAccess]

    def get(self, request):
        """Return the current user's keyword layout preferences, if any."""

        layout_prefs_data = None
        try:
            pref = KeywordLayoutPreference.objects.filter(user=request.user).first()
        except Exception:  # pylint: disable=broad-exception-caught
            pref = None

        if pref:
            layout_prefs_data = {
                "columns": pref.columns,
                "flow": pref.flow,
                "layout_preset": pref.layout_preset,
            }

        return Response(
            {"layout_preferences": layout_prefs_data}, status=status.HTTP_200_OK
        )

    def put(self, request):
        """Create or update keyword layout preferences.

        Default behaviour: update the current user's preferences.
        For Tenant Admins / Super Admins, an optional ``user_id`` may be
        supplied to update another user's preferences within the same
        tenant schema.
        """

        data = request.data or {}
        columns = data.get("columns")
        flow = data.get("flow")
        layout_preset = data.get("layout_preset")
        target_user_id = data.get("user_id")

        try:
            UserModel = get_user_model()

            # By default, operate on the requesting user
            target_user = request.user

            # Allow privileged roles to target another user
            if target_user_id is not None:
                requester_role = getattr(request.user, "role", "")
                if request.user.is_superuser or requester_role in [
                    "Super Admin",
                    "Tenant Admin",
                ]:
                    try:
                        target_user = UserModel.objects.get(id=target_user_id)
                    except UserModel.DoesNotExist:
                        return Response(
                            {"error": "Target user not found."},
                            status=status.HTTP_404_NOT_FOUND,
                        )

            pref, _created = KeywordLayoutPreference.objects.get_or_create(
                user=target_user
            )

            if columns is not None:
                pref.columns = int(columns)
            if flow is not None:
                pref.flow = str(flow)
            if layout_preset is not None:
                pref.layout_preset = str(layout_preset)

            pref.save()

            return Response(
                {
                    "layout_preferences": {
                        "user_id": target_user.id,
                        "columns": pref.columns,
                        "flow": pref.flow,
                        "layout_preset": pref.layout_preset,
                    }
                },
                status=status.HTTP_200_OK,
            )
        except Exception as e:  # pylint: disable=broad-exception-caught
            return Response(
                {"error": f"Failed to update layout preferences: {str(e)}"},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )


class SendReceptionistEmailView(APIView):
    """API view to send emails to receptionist (workplace notification email)."""

    permission_classes = [permissions.IsAuthenticated]
    serializer_class = ReceptionistEmailSerializer

    @swagger_auto_schema(request_body=ReceptionistEmailSerializer)
    def post(
        self, request
    ):  # pylint: disable=too-many-locals, too-many-statements, too-many-branches
        serializer = self.serializer_class(
            data=request.data
        )  # pylint: disable=too-many-locals
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        validated_data = serializer.validated_data
        patient_id = validated_data["patient_id"]
        workplace_id = validated_data["workplace_id"]

        # Fetch patient and workplace
        try:
            patient = Patient.objects.get(id=patient_id, workplace_id=workplace_id)
            workplace = Workplace.objects.get(id=workplace_id)
        except (Patient.DoesNotExist, Workplace.DoesNotExist):
            return Response(
                {"error": "Patient or workplace not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        # Check if workplace has notification email
        if not workplace.notification_email:
            return Response(
                {"error": "Workplace notification email is not configured."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        dentist_name = request.user.get_full_name() or request.user.username
        treatment_note_content = validated_data.get("treatment_note", "")

        # Get email options from request
        email_clinical_note = validated_data.get("email_clinical_note", False)
        email_care_call_instructions = validated_data.get(
            "email_care_call_instructions", False
        )

        # Get keyword selection data from request
        keyword_selections_data = validated_data.get("keyword_selections", {})
        text_inputs_data = validated_data.get("text_inputs", {})

        # Fetch care call instructions
        care_call_instruction_ids = validated_data.get("care_call_instruction_ids", [])
        care_call_instructions = []
        if care_call_instruction_ids:
            instruction_qs = CareCallInstruction.objects.filter(
                id__in=care_call_instruction_ids
            )
            care_call_instructions = [inst.content for inst in instruction_qs]

        # Generate PDFs based on selected options
        pdf_attachments = []
        download_links = []

        # Get workplace assistant name (not user-specific)
        assistant_name = workplace.name  # Default fallback
        try:
            # Get the first assistant for this workplace
            assistant = workplace.assistants.first()
            if assistant:
                assistant_name = assistant.name
        except Exception:  # pylint: disable=broad-exception-caught
            pass  # Use default fallback

        # Format doctor's full name with salutation (used by all PDFs)
        doctor_full_name = request.user.get_full_name() or dentist_name or "Unknown"
        doctor_title = (
            request.user.preferred_salutation
            if request.user.preferred_salutation
            else "Dr."
        )
        # Ensure there's a space between title and name
        if doctor_title and not doctor_title.endswith(" "):
            doctor_signature = f"{doctor_title} {doctor_full_name}"
        else:
            doctor_signature = f"{doctor_title}{doctor_full_name}"

        # Generate Clinical Note & Post-Op Instructions PDF if requested
        if email_clinical_note:
            # Fetch post-op instructions (if any are configured for this workplace)
            post_op_instructions = []
            # You can add logic here to fetch default post-op instructions if needed

            # Include keyword data if available (same logic as patient PDF generation)
            transcript_note_data = ""
            if keyword_selections_data or text_inputs_data:
                transcript_note_data = json.dumps(
                    {
                        "keyword_selections": keyword_selections_data,
                        "text_inputs": text_inputs_data,
                    }
                )

            clinical_context = PdfContext(
                patient_name=patient.patient_name,
                patient_id_str=patient.patient_id,
                workplace_name=workplace.name,
                dentist_name=dentist_name,  # Actual dentist name
                treatment_note=treatment_note_content,
                post_op_instructions=post_op_instructions,
                dentist_salutation=doctor_signature,  # e.g., "Dr. Aashish Singh"
                workplace_nurse_name=assistant_name,  # Assistant name
                transcript_note=transcript_note_data,  # Include keyword data
            )

            clinical_pdf_buffer = _generate_pdf(clinical_context)
            clinical_pdf_base64 = base64.b64encode(
                clinical_pdf_buffer.getvalue()
            ).decode("utf-8")

            # Create temporary download token for clinical note PDF
            clinical_token = uuid.uuid4().hex

            # Store PDF temporarily for download (create a temporary history entry)
            clinical_temp_history = SentNoteHistory.objects.create(  # pylint: disable=unused-variable
                patient=patient,
                workplace=patient.workplace,
                sent_by=request.user,
                treatment_note=clinical_context.treatment_note,
                post_op_instructions=clinical_context.post_op_instructions,
                transcript_note=clinical_context.transcript_note,  # Use the same transcript_note with keyword data
                template_names=[],  # Empty for receptionist email
                pdf_token=clinical_token,
            )

            # Generate download URL for clinical note
            clinical_download_url = request.build_absolute_uri(
                reverse("download-note", kwargs={"token": clinical_token})
            )

            pdf_attachments.append(
                {
                    "filename": f"{patient.patient_name}_Clinical_Note.pdf",
                    "content": clinical_pdf_base64,
                    "content_type": "application/pdf",
                }
            )

            download_links.append(
                {
                    "name": "Clinical Note & Post-Operative Instructions",
                    "url": clinical_download_url,
                }
            )

        # Generate Care Call Instructions PDF if requested
        if email_care_call_instructions and care_call_instructions:
            # Create a treatment note with "CARE CALL INSTRUCTIONS" header
            care_call_treatment_note = "CARE CALL INSTRUCTIONS\n\n" + "\n".join(
                [f"• {instruction}" for instruction in care_call_instructions]
            )

            # Format doctor's full name with salutation (reuse from above)
            care_call_context = PdfContext(
                patient_name=patient.patient_name,
                patient_id_str=patient.patient_id,
                workplace_name=workplace.name,
                dentist_name=dentist_name,  # Actual dentist name
                treatment_note=care_call_treatment_note,  # Use formatted care call instructions with custom header
                post_op_instructions=[],  # Empty post-op instructions
                dentist_salutation=doctor_signature,  # e.g., "Dr. Aashish Singh"
                workplace_nurse_name=assistant_name,  # Assistant name
                transcript_note="",
            )

            care_call_pdf_buffer = _generate_pdf(care_call_context)
            care_call_pdf_base64 = base64.b64encode(
                care_call_pdf_buffer.getvalue()
            ).decode("utf-8")

            # Create temporary download token for care call PDF
            care_call_token = uuid.uuid4().hex

            # Store PDF temporarily for download (create a temporary history entry)
            care_call_temp_history = (  # pylint: disable=unused-variable
                SentNoteHistory.objects.create(
                    patient=patient,
                    workplace=patient.workplace,
                    sent_by=request.user,
                    treatment_note=care_call_context.treatment_note,
                    post_op_instructions=care_call_context.post_op_instructions,
                    transcript_note=json.dumps(
                        {"temp_download": True, "receptionist_care_call": True}
                    ),
                    template_names=[],  # Empty for receptionist email
                    pdf_token=care_call_token,
                )
            )

            # Generate download URL for care call instructions
            care_call_download_url = request.build_absolute_uri(
                reverse("download-note", kwargs={"token": care_call_token})
            )

            pdf_attachments.append(
                {
                    "filename": f"{patient.patient_name}_Care_Call_Instructions.pdf",
                    "content": care_call_pdf_base64,
                    "content_type": "application/pdf",
                }
            )

            download_links.append(
                {"name": "Care Call Instructions", "url": care_call_download_url}
            )

        # Send email to receptionist asynchronously to speed up response
        def send_receptionist_email_async():
            try:
                send_receptionist_notification_email(
                    to_email=workplace.notification_email,
                    workplace_name=workplace.name,
                    patient_name=patient.patient_name,
                    download_link=None,  # Legacy parameter, not used
                    pdf_attachments=pdf_attachments,  # Pass PDF attachments
                    email_clinical_note=email_clinical_note,
                    email_care_call_instructions=email_care_call_instructions,
                    download_links=download_links,  # Pass download links for buttons
                )
            except Exception:  # pylint: disable=broad-exception-caught
                # Clean up temporary entries if email failed
                try:
                    if "clinical_temp_history" in locals():
                        clinical_temp_history.delete()  # pylint: disable=possibly-used-before-assignment
                    if "care_call_temp_history" in locals():
                        care_call_temp_history.delete()  # pylint: disable=possibly-used-before-assignment
                except Exception as e:  # pylint: disable=broad-exception-caught
                    logger.warning(
                        "Error deleting care call history: %s", e, exc_info=True
                    )

        # Start email sending in background thread
        email_thread = Thread(target=send_receptionist_email_async)
        email_thread.daemon = True
        email_thread.start()

        # Return immediately (don't wait for email to send)
        return Response(
            {
                "message": "Receptionist notification processed successfully. Email is being sent in the background.",
                "email_status": "sending",
                "email_message": f"Email is being sent to {workplace.notification_email}",
            },
            status=status.HTTP_200_OK,
        )


class ArchivePdfView(APIView):
    """API view to archive documents as PDFs for internal records."""

    permission_classes = [permissions.IsAuthenticated]
    serializer_class = ArchivePdfSerializer

    @swagger_auto_schema(request_body=ArchivePdfSerializer)
    def post(self, request):  # pylint: disable=too-many-locals
        serializer = self.serializer_class(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        validated_data = serializer.validated_data
        patient_id = validated_data["patient_id"]
        workplace_id = validated_data["workplace_id"]

        # Fetch patient and workplace
        try:
            patient = Patient.objects.get(id=patient_id, workplace_id=workplace_id)
            workplace = Workplace.objects.get(id=workplace_id)
        except (Patient.DoesNotExist, Workplace.DoesNotExist):
            return Response(
                {"error": "Patient or workplace not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        treatment_note_content = validated_data.get("treatment_note", "")

        # Get template IDs and names for history
        template_ids = validated_data.get("template_ids", [])
        template_names = []
        if template_ids:
            templates = NoteTemplate.objects.filter(id__in=template_ids)
            template_names = [template.template_name for template in templates]

        # Fetch post-op instructions
        post_op_instruction_ids = validated_data.get("post_op_instruction_ids", [])
        post_op_instructions = []
        if post_op_instruction_ids:
            instruction_qs = PostOperativeInstruction.objects.filter(
                id__in=post_op_instruction_ids
            )
            for inst in instruction_qs:
                if (
                    inst.instruction_source
                    == PostOperativeInstruction.InstructionSource.SCRIPT
                ) and inst.content:
                    post_op_instructions.append(inst.content)

        # Extract keyword selections and text inputs for PDF generation
        keyword_selections_data = validated_data.get("keyword_selections", {})
        text_inputs_data = validated_data.get("text_inputs", {})

        # Store keyword data in JSON format for PDF generation
        transcript_note_data = json.dumps(
            {
                "keyword_selections": keyword_selections_data,
                "text_inputs": text_inputs_data,
            }
        )

        # Generate token for download link
        token = uuid.uuid4().hex

        # Generate download URL with token
        download_url = request.build_absolute_uri(
            reverse("download-note", kwargs={"token": token})
        )

        # Create history entry for archived PDF
        # This allows the PDF to be viewed from the history page
        note_history = SentNoteHistory.objects.create(
            patient=patient,
            workplace=workplace,
            sent_by=request.user,
            treatment_note=treatment_note_content,
            transcript_note=transcript_note_data,  # Store keyword data in JSON format
            post_op_instructions=post_op_instructions,
            template_names=template_names,
            pdf_token=token,
        )

        return Response(
            {
                "message": "Document archived as PDF successfully.",
                "archive_status": "success",
                "download_url": download_url,
                "note_id": note_history.id,
            },
            status=status.HTTP_200_OK,
        )
