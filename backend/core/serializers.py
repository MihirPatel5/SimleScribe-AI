import csv  # pylint: disable = too-many-lines
import datetime
import io
import logging
import re

from authentication.models import User
from django.db import connection
from django.urls import reverse
from django_tenants.utils import get_public_schema_name, schema_context
from rest_framework import serializers

from .models import (
    Assistant,
    CareCallInstruction,
    KeywordLayoutPreference,
    GenericTerm,
    Manufacturer,
    NoteTemplate,
    Patient,
    Placeholder,
    PostOperativeInstruction,
    Product,
    SentNoteHistory,
    Workplace,
    WorkplacePreference,
    WorkplaceTermMapping,
)

logger = logging.getLogger(__name__)

# --- Utility Functions ---


def process_patient_csv_file(  # pylint: disable = too-many-locals
    file, workplace, created_by
):  # pylint: disable = too-many-statements
    """
    Process a CSV file containing patient data and create Patient objects.
    Returns a dictionary with processing results.

    Expected CSV format:
    - patient_id (required): Unique identifier for the patient
    - patient_name (required): Full name of the patient
    - email (optional): Patient's email address
    - date_of_birth (recommended): Full date in DD/MM/YYYY format (e.g., 31/12/2001)
    - year_of_birth (optional): Year as integer (used only if date_of_birth not provided)
    - gender (optional): MALE, FEMALE, OTHER, or PREFER_NOT_TO_SAY

    Note: DD/MM/YYYY format is preferred for date_of_birth as it matches practice management software exports.
    """
    try:
        # Read file content
        file.seek(0)
        content = file.read().decode("utf-8-sig")  # Handle BOM
        csv_file = io.StringIO(content)
        reader = csv.DictReader(csv_file)

        results = {
            "total_rows": 0,
            "successful": 0,
            "failed": 0,
            "errors": [],
            "created_patients": [],
        }

        # Required canonical CSV headers (patient_name and patient_id are mandatory)
        # We will accept common human-friendly variants and normalise them.
        required_fields = ["patient_name", "patient_id"]

        # Validate headers
        if not reader.fieldnames:
            raise ValueError("CSV file is empty or has no headers.")

        # Build a mapping from raw header names to canonical internal field names
        # by normalising case and removing spaces/underscores.
        header_map: dict[str, str] = {}

        def normalise_header(name: str) -> str:
            # Lowercase and remove all non-alphanumeric characters
            return re.sub(r"[^a-z0-9]", "", name.lower())

        canonical_by_normalised = {
            # patient_id variants
            "patientid": "patient_id",
            # patient_name variants
            "patientname": "patient_name",
            # email variants
            "email": "email",
            # date_of_birth variants
            "dateofbirth": "date_of_birth",
            # year_of_birth variants
            "yearofbirth": "year_of_birth",
            # gender variants
            "gender": "gender",
        }

        for raw_name in reader.fieldnames:
            norm = normalise_header(raw_name or "")
            canonical = canonical_by_normalised.get(norm)
            if canonical:
                header_map[raw_name] = canonical

        # Check that all required canonical fields are present via the header map
        present_canonical = set(header_map.values())
        missing_required = [f for f in required_fields if f not in present_canonical]
        if missing_required:
            raise ValueError("Missing required columns: " + ", ".join(missing_required))

        logger.info(
            "[Patient CSV Import] Starting import for workplace %s (id=%s) in schema '%s'",
            getattr(workplace, "name", None),
            getattr(workplace, "id", None),
            getattr(connection, "schema_name", None),
        )

        for row_num, row in enumerate(reader, start=2):  # Start at 2 (header is row 1)
            results["total_rows"] += 1

            try:
                # Remap human-friendly headers to canonical internal field names
                normalised_row = {}
                for raw_key, value in row.items():
                    canonical_key = header_map.get(raw_key, raw_key)
                    normalised_row[canonical_key] = value

                # Clean and validate row data
                patient_data = clean_patient_row_data(normalised_row)

                # Check if patient already exists
                if Patient.objects.filter(
                    workplace=workplace, patient_id=patient_data["patient_id"]
                ).exists():
                    results["failed"] += 1
                    error_msg = f"Patient with ID '{patient_data['patient_id']}' already exists in this workplace."
                    results["errors"].append(
                        {
                            "row": row_num,
                            "patient_id": patient_data.get("patient_id", ""),
                            "patient_name": patient_data.get("patient_name", ""),
                            "errors": [error_msg],
                        }
                    )
                    logger.debug(
                        "[Patient CSV Import] Skipping existing patient at row %s: %s",
                        row_num,
                        error_msg,
                    )
                    continue

                # Create patient using PatientSerializer
                patient_serializer = PatientSerializer(data=patient_data)
                if patient_serializer.is_valid():
                    patient = patient_serializer.save(
                        workplace=workplace, created_by=created_by
                    )
                    results["successful"] += 1
                    results["created_patients"].append(
                        {
                            "id": patient.id,
                            "patient_id": patient.patient_id,
                            "patient_name": patient.patient_name,
                        }
                    )
                    logger.debug(
                        "[Patient CSV Import] Created patient from row %s: id=%s, patient_id=%s",
                        row_num,
                        patient.id,
                        patient.patient_id,
                    )
                else:
                    # Collect serializer validation errors
                    error_list = [
                        str(error)
                        for field_errors in patient_serializer.errors.values()
                        for error in field_errors
                    ]
                    results["failed"] += 1
                    results["errors"].append(
                        {
                            "row": row_num,
                            "patient_id": patient_data.get("patient_id", ""),
                            "patient_name": patient_data.get("patient_name", ""),
                            "errors": error_list,
                        }
                    )
                    logger.warning(
                        "[Patient CSV Import] Validation failed for row %s: %s",
                        row_num,
                        error_list,
                    )

            except Exception as e:  # pylint: disable = broad-exception-caught
                results["failed"] += 1
                results["errors"].append(
                    {
                        "row": row_num,
                        "patient_id": row.get("patient_id", ""),
                        "patient_name": row.get("patient_name", ""),
                        "errors": [str(e)],
                    }
                )
                logger.exception(
                    "[Patient CSV Import] Unexpected error processing row %s: %s",
                    row_num,
                    e,
                )

        logger.info(
            "[Patient CSV Import] Finished import for workplace %s (id=%s): total=%s, successful=%s, failed=%s",
            getattr(workplace, "name", None),
            getattr(workplace, "id", None),
            results["total_rows"],
            results["successful"],
            results["failed"],
        )

        return results

    except UnicodeDecodeError:
        logger.exception(
            "[Patient CSV Import] UnicodeDecodeError while reading CSV for workplace %s (id=%s)",
            getattr(workplace, "name", None),
            getattr(workplace, "id", None),
        )
        return {
            "total_rows": 0,
            "successful": 0,
            "failed": 1,
            "errors": [
                {
                    "row": 1,
                    "patient_id": "",
                    "patient_name": "",
                    "errors": [
                        "File encoding not supported. Please use UTF-8 encoding."
                    ],
                }
            ],
            "created_patients": [],
        }
    except Exception as e:  # pylint: disable = broad-exception-caught
        logger.exception(
            "[Patient CSV Import] Fatal error while processing CSV for workplace %s (id=%s): %s",
            getattr(workplace, "name", None),
            getattr(workplace, "id", None),
            e,
        )
        return {
            "total_rows": 0,
            "successful": 0,
            "failed": 1,
            "errors": [
                {"row": 1, "patient_id": "", "patient_name": "", "errors": [str(e)]}
            ],
            "created_patients": [],
        }


def clean_patient_row_data(row):  # pylint: disable = too-many-branches
    """
    Clean and validate patient data from a CSV row.
    Handles all the data cleaning and validation logic for CSV import.
    """
    cleaned_data = {}

    # Required fields
    patient_name = row.get("patient_name", "").strip()
    if not patient_name:
        raise ValueError("Patient name is required")
    cleaned_data["patient_name"] = patient_name

    patient_id = row.get("patient_id", "").strip()
    if not patient_id:
        raise ValueError("Patient ID is required")
    cleaned_data["patient_id"] = patient_id

    # Optional fields
    email = row.get("email", "").strip()
    if email:
        # Basic email validation
        if "@" not in email or "." not in email.split("@")[1]:
            raise ValueError(f"Invalid email format: {email}")
        cleaned_data["email"] = email

    # Date of birth handling
    date_of_birth = row.get("date_of_birth", "").strip()
    year_of_birth = row.get("year_of_birth", "").strip()

    if date_of_birth:
        try:
            # Try different date formats, prioritizing DD/MM/YYYY
            for date_format in ["%d/%m/%Y", "%Y-%m-%d", "%m/%d/%Y", "%Y/%m/%d"]:
                try:
                    parsed_date = datetime.datetime.strptime(
                        date_of_birth, date_format
                    ).date()
                    cleaned_data["date_of_birth"] = parsed_date
                    # Also set year_of_birth if not provided
                    if not year_of_birth:
                        cleaned_data["year_of_birth"] = parsed_date.year
                    break
                except ValueError:
                    continue
            else:
                raise ValueError(
                    f"Invalid date format: {date_of_birth}. Use DD/MM/YYYY (recommended), YYYY-MM-DD, MM/DD/YYYY, or YYYY/MM/DD"
                )
        except Exception as e:
            raise ValueError(  # pylint: disable = raise-missing-from
                f"Error parsing date of birth: {str(e)}"
            )  # pylint: disable = raise-missing-from

    if year_of_birth and not date_of_birth:
        try:
            year = int(year_of_birth)
            if year < 1900 or year > datetime.date.today().year:
                raise ValueError(f"Invalid year of birth: {year}")
            cleaned_data["year_of_birth"] = year
        except ValueError:
            raise ValueError(  # pylint: disable = raise-missing-from
                f"Invalid year of birth: {year_of_birth}"
            )

    # Gender validation with enhanced mapping
    gender = row.get("gender", "").strip().upper()
    if gender:
        valid_genders = [choice[0] for choice in Patient.Gender.choices]
        if gender not in valid_genders:
            # Try to map common variations
            gender_mapping = {
                "M": "MALE",
                "F": "FEMALE",
                "O": "OTHER",
                "PREFER NOT TO SAY": "PREFER_NOT_TO_SAY",
                "UNKNOWN": "PREFER_NOT_TO_SAY",
            }
            gender = gender_mapping.get(gender, gender)

            if gender not in valid_genders:
                raise ValueError(
                    f"Invalid gender: {row.get('gender')}. Valid options: Male, Female, Other, Prefer not to say"
                )

        cleaned_data["gender"] = gender

    return cleaned_data


# --- Standard Model Serializers ---


class WorkplacePreferenceSerializer(serializers.ModelSerializer):
    """Serializer for the WorkplacePreference model."""

    # Add a dynamic map of defaults per generic term: { term_name: product_id }
    default_products = serializers.DictField(
        child=serializers.IntegerField(min_value=1), required=False
    )

    class Meta:
        model = WorkplacePreference
        fields = [
            "id",
            "workplace",
            "tooth_numbering_system",
            "email_post_op_instructions",
            "email_dental_note",
            "dental_assistants",
            "default_products",
        ]
        read_only_fields = ["id", "workplace"]

    def to_representation(self, instance):
        """Include computed default_products from WorkplaceTermMapping.is_default."""
        data = super().to_representation(instance)
        workplace = instance.workplace
        # Build map of term -> product_id where mapping is marked default
        defaults = {}
        mappings = WorkplaceTermMapping.objects.filter(
            workplace=workplace, is_default=True
        ).select_related("term", "product")
        for m in mappings:
            # If multiple defaults exist by mistake, last one will win.
            defaults[m.term.name] = m.product.id
        data["default_products"] = defaults
        return data

    def update(self, instance, validated_data):
        """Support patching default_products to set defaults per term.

        For each (term_name, product_id) pair:
          - Verify that a mapping exists for this workplace, term, and product.
          - Set that mapping's is_default=True and reset others for same term to False.
        """
        default_products = validated_data.pop("default_products", None)
        # Update standard fields first
        instance = super().update(instance, validated_data)

        if default_products is not None:
            workplace = instance.workplace
            for term_name, product_id in default_products.items():
                term = GenericTerm.objects.filter(name__iexact=term_name).first()

                if not term:
                    placeholder_mapping = (
                        WorkplaceTermMapping.objects.filter(
                            workplace=workplace,
                            placeholder_name__iexact=term_name,
                        )
                        .select_related("term")
                        .first()
                    )
                    if placeholder_mapping:
                        term = placeholder_mapping.term

                if not term:
                    raise serializers.ValidationError(
                        {"default_products": f"Unknown term '{term_name}'."}
                    )
                # Reset defaults for this term, then set the specified one
                WorkplaceTermMapping.objects.filter(
                    workplace=workplace, term=term, is_default=True
                ).update(is_default=False)

                WorkplaceTermMapping.objects.filter(
                    workplace=workplace,
                    term=term,
                    product_id=product_id,
                ).update(is_default=True)

        return instance


class KeywordLayoutPreferenceSerializer(serializers.ModelSerializer):
    """Serializer for the KeywordLayoutPreference model."""

    class Meta:
        model = KeywordLayoutPreference
        fields = ["id", "columns", "flow", "layout_preset"]
        read_only_fields = ["id"]


class AssistantSerializer(serializers.ModelSerializer):
    """Serializer for the Assistant model."""

    class Meta:
        model = Assistant
        fields = ["id", "name", "workplace", "created_at", "updated_at"]
        read_only_fields = ["id", "workplace", "created_at", "updated_at"]


class WorkplaceSerializer(serializers.ModelSerializer):
    """Serializer for the Workplace model."""

    owner = serializers.PrimaryKeyRelatedField(read_only=True)
    assistants = AssistantSerializer(many=True, read_only=True)
    patient_database = serializers.FileField(write_only=True, required=False)
    assistant_names = serializers.ListField(
        child=serializers.CharField(max_length=255),
        write_only=True,
        required=False,
        help_text="List of assistant names to create with the workplace",
    )

    class Meta:
        model = Workplace
        fields = [
            "id",
            "name",
            "notification_email",
            "send_confirmation",
            "owner",
            "members",
            "assistants",
            "assistant_names",
            "patient_database",
        ]
        read_only_fields = ["owner", "members", "assistants"]

    def validate_name(self, value):
        """
        Check that the workplace name is unique for the user.
        """
        owner = self.context["request"].user
        queryset = Workplace.objects.filter(owner=owner, name__iexact=value)
        if self.instance:
            queryset = queryset.exclude(pk=self.instance.pk)
        if queryset.exists():
            raise serializers.ValidationError(
                "The workplace name you entered already exists. Please choose a different name."
            )
        return value

    def create(self, validated_data):
        """Create workplace, associated assistants, and process patient database."""
        assistant_names = validated_data.pop("assistant_names", [])
        patient_database_file = validated_data.pop("patient_database", None)

        workplace = super().create(validated_data)

        # Create assistants
        for assistant_name in assistant_names:
            if assistant_name.strip():
                Assistant.objects.create(
                    name=assistant_name.strip(), workplace=workplace
                )

        # Process patient database if file is provided
        if patient_database_file:
            try:
                results = process_patient_csv_file(
                    patient_database_file,
                    workplace,
                    created_by=self.context["request"].user,
                )
                logger.info(
                    "[Workplace Create] Patient CSV processed for workplace %s (id=%s): total=%s, successful=%s, failed=%s",
                    workplace.name,
                    workplace.id,
                    results.get("total_rows"),
                    results.get("successful"),
                    results.get("failed"),
                )
                if results.get("failed"):
                    logger.warning(
                        "[Workplace Create] Some patients failed to be created for workplace %s (id=%s). Example errors: %s",
                        workplace.name,
                        workplace.id,
                        results.get("errors")[:3],
                    )
            except Exception as e:  # pylint: disable = broad-exception-caught
                logger.error(
                    "Error processing patient database for workplace %s: %s",
                    workplace.name,
                    e,
                )

        return workplace

    def update(self, instance, validated_data):
        """Update workplace and handle assistant updates and patient database if provided."""
        assistant_names = validated_data.pop("assistant_names", None)
        patient_database_file = validated_data.pop("patient_database", None)
        workplace = super().update(instance, validated_data)

        # If assistant names are provided, replace existing assistants
        if assistant_names is not None:
            # Delete existing assistants
            instance.assistants.all().delete()

            # Create new assistants
            for assistant_name in assistant_names:
                if assistant_name.strip():  # Only create if name is not empty
                    Assistant.objects.create(
                        name=assistant_name.strip(), workplace=workplace
                    )

        # Process patient database if file is provided
        if patient_database_file:
            try:
                process_patient_csv_file(
                    patient_database_file,
                    workplace,
                    created_by=self.context["request"].user,
                )
            except Exception as e:
                raise serializers.ValidationError(
                    {"patient_database": f"Error processing file: {str(e)}"}
                )

        return workplace


class PatientSerializer(serializers.ModelSerializer):
    """Serializer for the Patient model."""

    age = serializers.SerializerMethodField()

    class Meta:
        model = Patient
        fields = [
            "id",
            "patient_id",
            "patient_name",
            "email",
            "date_of_birth",
            "year_of_birth",
            "gender",
            "age",
            "last_visit",
            "workplace",
        ]
        read_only_fields = ["id", "workplace", "age"]

    def get_age(self, obj):
        if obj.date_of_birth:
            # Calculate precise age using full date of birth
            today = datetime.date.today()
            age = today.year - obj.date_of_birth.year
            # Adjust if birthday hasn't occurred this year
            if today < obj.date_of_birth.replace(year=today.year):
                age -= 1
            return age
        if obj.year_of_birth:
            # Fallback to year-based calculation
            return datetime.date.today().year - obj.year_of_birth
        return None

    def validate(self, attrs):
        """Validate that patient_id is unique within the workplace."""
        patient_id = attrs.get("patient_id")
        workplace = self.context.get("workplace")

        if patient_id and workplace:
            # Check if another patient in the same workplace has this patient_id
            existing_patient = (
                Patient.objects.filter(patient_id=patient_id, workplace=workplace)
                .exclude(pk=self.instance.pk if self.instance else None)
                .first()
            )

            if existing_patient:
                raise serializers.ValidationError(
                    {
                        "patient_id": f'A patient with ID "{patient_id}" already exists in this workplace.'
                    }
                )

        return attrs


class PatientCSVUploadSerializer(serializers.Serializer):
    """Simplified serializer for CSV file upload validation only."""

    file = serializers.FileField()

    def validate_file(self, value):
        """Validate the uploaded CSV file."""
        if not value.name.endswith(".csv"):
            raise serializers.ValidationError("File must be a CSV file.")

        if value.size > 5 * 1024 * 1024:  # 5MB limit
            raise serializers.ValidationError("File size cannot exceed 5MB.")

        return value


class PlaceholderSerializer(serializers.ModelSerializer):
    """Serializer for the Placeholder model."""

    class Meta:
        model = Placeholder
        fields = "__all__"


class PostOperativeInstructionSerializer(serializers.ModelSerializer):
    """Serializer for the PostOperativeInstruction model."""

    workplace = serializers.PrimaryKeyRelatedField(
        queryset=Workplace.objects.all(), required=False, allow_null=True
    )
    pdf_file = serializers.FileField(required=False, allow_null=True)
    pdf_url = serializers.SerializerMethodField(read_only=True)

    class Meta:
        model = PostOperativeInstruction
        fields = "__all__"

    def validate(self, data):  # pylint: disable=arguments-renamed
        """
        Validate that the correct fields are provided based on instruction_source.
        """
        instruction_source = data.get(
            "instruction_source", PostOperativeInstruction.InstructionSource.SCRIPT
        )

        if instruction_source == PostOperativeInstruction.InstructionSource.SCRIPT:
            # For script-based instructions, content is required
            if not data.get("content"):
                raise serializers.ValidationError(
                    {
                        "content": "Content is required when instruction source is 'Create from Script'."
                    }
                )
        elif instruction_source == PostOperativeInstruction.InstructionSource.PDF:
            # For PDF-based instructions, pdf_file is required (on create) or already exists (on update)
            instance = self.instance
            if not instance:  # Creating new instruction
                if not data.get("pdf_file"):
                    raise serializers.ValidationError(
                        {
                            "pdf_file": "PDF file is required when instruction source is 'Upload PDF'."
                        }
                    )
            # On update, pdf_file is optional (allows keeping existing file)

        return data

    def create(self, validated_data):  # pylint: disable = useless-parent-delegation
        """Create a new PostOperativeInstruction.

        SCRIPT-based instructions rely on the `content` field.
        PDF-based instructions rely on the uploaded `pdf_file` only and we no
        longer attempt to extract or store their text into `content`, to keep
        script text separate from PDF behavior.
        """
        return super().create(validated_data)

    def update(
        self, instance, validated_data
    ):  # pylint: disable = useless-parent-delegation
        """Update PostOperativeInstruction.

        For PDF-based instructions, do not overwrite `content` based on the
        uploaded PDF; keep any existing script content separate.
        """
        return super().update(instance, validated_data)

    def get_pdf_url(self, obj):
        """Return a secure, domain-based URL for accessing the PDF via proxy.

        This avoids exposing the underlying Google Cloud Storage URL directly
        to the frontend or end users.
        """
        if not obj.pdf_file:
            return None

        request = self.context.get("request")
        if not request:
            return None

        path = reverse("post-op-instruction-pdf", kwargs={"pk": obj.id})
        return request.build_absolute_uri(path)


class CareCallInstructionSerializer(serializers.ModelSerializer):
    """Serializer for the CareCallInstruction model."""

    workplace = serializers.PrimaryKeyRelatedField(
        queryset=Workplace.objects.all(), required=False, allow_null=True
    )

    class Meta:
        model = CareCallInstruction
        fields = "__all__"


class NoteTemplateNameSerializer(serializers.ModelSerializer):
    """A simplified serializer for note templates that only includes the name."""

    class Meta:
        model = NoteTemplate
        fields = ["id", "template_name"]


class NoteTemplateSerializer(serializers.ModelSerializer):
    """Serializer for the NoteTemplate model."""

    owner = serializers.PrimaryKeyRelatedField(read_only=True)
    Template_Category = serializers.CharField(allow_blank=True, required=False)
    workplace = serializers.PrimaryKeyRelatedField(
        queryset=Workplace.objects.all(), required=False, allow_null=True
    )
    placeholders = serializers.PrimaryKeyRelatedField(
        queryset=Placeholder.objects.all(), many=True, required=False
    )
    linked_post_operative_instructions = serializers.PrimaryKeyRelatedField(
        queryset=PostOperativeInstruction.objects.all(), many=True, required=False
    )
    linked_care_call_instructions = serializers.PrimaryKeyRelatedField(
        queryset=CareCallInstruction.objects.all(), many=True, required=False
    )
    linked_templates = serializers.PrimaryKeyRelatedField(
        queryset=NoteTemplate.objects.all(), many=True, required=False
    )

    scope = serializers.ChoiceField(choices=NoteTemplate.TemplateScope.choices)
    formatted_prompt = serializers.SerializerMethodField()
    # Allow empty/optional template content
    template_content = serializers.CharField(allow_blank=True, required=False)

    class Meta:
        model = NoteTemplate
        fields = [
            "id",
            "template_name",
            "icon",
            "Template_Category",
            "tooth_identifier_trigger",
            "surface_trigger",
            "finding_trigger",
            "complication_trigger",
            "gender_trigger",
            "patient_age_trigger",
            "trigger_keywords",
            "generic_terms",
            "on_screen_prompt",
            "formatted_prompt",
            "template_content",
            "scope",
            "owner",
            "workplace",
            "placeholders",
            "linked_templates",
            "linked_post_operative_instructions",
            "linked_care_call_instructions",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ("owner", "created_at", "updated_at")

    def get_formatted_prompt(self, obj):
        """Return the auto-formatted version of the on_screen_prompt."""
        return obj.get_formatted_prompt()

    def validate_template_name(self, value: str) -> str:
        """Ensure template_name is unique (case-insensitive).

        We enforce a global uniqueness constraint at the API layer to prevent
        duplicates such as "Test" and "test". When updating, we exclude the
        current instance from the lookup.
        """
        qs = NoteTemplate.objects.filter(template_name__iexact=value.strip())
        if self.instance is not None:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError(
                "A template with this name already exists."
            )
        return value

    def validate(self, attrs):
        """
        Check that a workplace is provided if the scope is 'WORKPLACE'.
        """
        if attrs.get("scope") == NoteTemplate.TemplateScope.WORKPLACE and not attrs.get(
            "workplace"
        ):
            raise serializers.ValidationError(
                {"workplace": "This field is required for workplace-scoped templates."}
            )
        return attrs

    def to_representation(self, instance):
        """
        Serialize related fields with a nested representation for readability.
        """
        representation = super().to_representation(instance)
        if isinstance(instance, NoteTemplate):
            representation["placeholders"] = PlaceholderSerializer(
                instance.placeholders.all(), many=True
            ).data
            representation["linked_templates"] = NoteTemplateNameSerializer(
                instance.linked_templates.all(), many=True
            ).data
            representation["linked_post_operative_instructions"] = (
                PostOperativeInstructionSerializer(
                    instance.linked_post_operative_instructions.all(),
                    many=True,
                    context=self.context,
                ).data
            )
            representation["linked_care_call_instructions"] = (
                CareCallInstructionSerializer(
                    instance.linked_care_call_instructions.all(), many=True
                ).data
            )
        return representation

    def create(self, validated_data):
        """Create a new note template and handle M2M relationships."""
        linked_templates_data = validated_data.pop("linked_templates", [])
        linked_post_op_data = validated_data.pop(
            "linked_post_operative_instructions", []
        )
        linked_care_call_data = validated_data.pop("linked_care_call_instructions", [])
        placeholders_data = validated_data.pop("placeholders", [])

        template = NoteTemplate.objects.create(**validated_data)

        if linked_templates_data:
            template.linked_templates.set(linked_templates_data)
        if linked_post_op_data:
            template.linked_post_operative_instructions.set(linked_post_op_data)
        if linked_care_call_data:
            template.linked_care_call_instructions.set(linked_care_call_data)
        if placeholders_data:
            template.placeholders.set(placeholders_data)

        self._populate_generic_terms_from_content(template)

        return template

    def update(self, instance, validated_data):
        """Update an existing note template and handle M2M relationships."""
        linked_templates_data = validated_data.pop("linked_templates", None)
        linked_post_op_data = validated_data.pop(
            "linked_post_operative_instructions", None
        )
        linked_care_call_data = validated_data.pop(
            "linked_care_call_instructions", None
        )
        placeholders_data = validated_data.pop("placeholders", None)

        instance = super().update(instance, validated_data)

        if linked_templates_data is not None:
            instance.linked_templates.set(linked_templates_data)
        if linked_post_op_data is not None:
            instance.linked_post_operative_instructions.set(linked_post_op_data)
        if linked_care_call_data is not None:
            instance.linked_care_call_instructions.set(linked_care_call_data)
        if placeholders_data is not None:
            instance.placeholders.set(placeholders_data)

        self._populate_generic_terms_from_content(instance)

        return instance

    def _populate_generic_terms_from_content(self, instance):

        content = getattr(instance, "template_content", "") or ""
        pattern = re.compile(r"\b([A-Za-z0-9_]+_product)\b")
        term_names = sorted(set(pattern.findall(content)))

        if not term_names:
            instance.generic_terms = ""
            instance.save(update_fields=["generic_terms"])
            return

        # Each term on a new line
        instance.generic_terms = "\n".join(term_names)
        instance.save(update_fields=["generic_terms"])


class GenericTermSerializer(serializers.ModelSerializer):
    """Serializer for the GenericTerm model (Product Categories)."""

    class Meta:
        model = GenericTerm
        fields = ["id", "name"]


class ManufacturerSerializer(serializers.ModelSerializer):
    """Serializer for the Manufacturer model."""

    class Meta:
        model = Manufacturer
        fields = ["id", "name"]


class ProductSerializer(serializers.ModelSerializer):
    """Serializer for the Product model."""

    category = serializers.ListField(child=serializers.CharField(), write_only=True)
    manufacturer = serializers.CharField()
    category_details = GenericTermSerializer(
        source="categories", many=True, read_only=True
    )

    class Meta:
        model = Product
        fields = (
            "id",
            "name",
            "manufacturer",
            "category",  # For writing
            "category_details",  # For reading
        )

    def validate(self, attrs):
        """Check that the product doesn't already exist with the same manufacturer."""
        name = attrs.get("name")
        manufacturer = attrs.get("manufacturer")

        if self.instance:
            if (
                Product.objects.filter(
                    name__iexact=name, manufacturer__name__iexact=manufacturer
                )
                .exclude(pk=self.instance.pk)
                .exists()
            ):
                raise serializers.ValidationError(
                    "This product already exists with the given manufacturer."
                )
        elif Product.objects.filter(
            name__iexact=name, manufacturer__name__iexact=manufacturer
        ).exists():
            raise serializers.ValidationError(
                "This product already exists with the given manufacturer."
            )

        return attrs

    def create(self, validated_data):
        """Create a product, its manufacturer, and its categories."""
        category_data = validated_data.pop("category")
        manufacturer_name = validated_data.pop("manufacturer")

        manufacturer, _ = Manufacturer.objects.get_or_create(
            name__iexact=manufacturer_name, defaults={"name": manufacturer_name}
        )

        product = Product.objects.create(manufacturer=manufacturer, **validated_data)

        category_objects = []
        for name in category_data:
            cat, _ = GenericTerm.objects.get_or_create(
                name__iexact=name, defaults={"name": name}
            )
            category_objects.append(cat)

        product.category.set(category_objects)

        return product

    def update(self, instance, validated_data):
        """Update product, including categories and manufacturer."""
        category_names = validated_data.pop("category", None)
        manufacturer_name = validated_data.pop("manufacturer", None)

        if manufacturer_name:
            manufacturer, _ = Manufacturer.objects.get_or_create(
                name__iexact=manufacturer_name, defaults={"name": manufacturer_name}
            )
            instance.manufacturer = manufacturer

        if category_names is not None:
            category_objects = []
            for name in category_names:
                category, _ = GenericTerm.objects.get_or_create(
                    name__iexact=name, defaults={"name": name}
                )
                category_objects.append(category)
            instance.category.set(category_objects)

        return super().update(instance, validated_data)

    def to_representation(self, instance):
        """Represent product with category and manufacturer names."""
        representation = super().to_representation(instance)
        representation["manufacturer"] = (
            instance.manufacturer.name if instance.manufacturer else None
        )
        representation["category"] = [cat.name for cat in instance.category.all()]
        return representation


class WorkplaceTermMappingSerializer(serializers.ModelSerializer):
    """Serializer for the WorkplaceTermMapping model."""

    term_name = serializers.CharField(write_only=True, required=True)
    product = serializers.IntegerField(write_only=True)
    product_name = serializers.CharField(source="product.name", read_only=True)
    product_id = serializers.IntegerField(source="product.id", read_only=True)
    term = GenericTermSerializer(read_only=True)

    class Meta:
        model = WorkplaceTermMapping
        fields = [
            "id",
            "term_name",
            "product_id",
            "product_name",
            "workplace",
            "product",
            "term",
            "is_default",
        ]
        extra_kwargs = {
            "workplace": {"required": False, "write_only": True},
            "product": {"write_only": True},
        }

    def create(self, validated_data):  # pylint: disable = too-many-locals

        term_name = validated_data.pop("term_name")
        workplace = validated_data.get("workplace")

        # ID of the product as selected from the global (public) catalogue
        product_id = validated_data.pop("product")

        current_schema = getattr(connection, "schema_name", None)
        public_schema = get_public_schema_name()

        # Resolve the source product from the public schema (global catalogue)
        with schema_context(public_schema):
            try:
                source_product = (
                    Product.objects.select_related("manufacturer")
                    .prefetch_related("category")
                    .get(pk=product_id)
                )
            except Product.DoesNotExist as exc:  # pylint: disable=raise-missing-from
                raise serializers.ValidationError(
                    {"product": "Selected product does not exist in global catalogue."}
                ) from exc

        # If we're already in public schema, just use the source product directly.
        if current_schema == public_schema:
            product = source_product
        else:
            # In a tenant schema: ensure a local clone of the global product exists.
            with schema_context(current_schema):
                # Manufacturer by name
                manufacturer, _ = Manufacturer.objects.get_or_create(
                    name__iexact=source_product.manufacturer.name,
                    defaults={"name": source_product.manufacturer.name},
                )

                # Product by name + manufacturer (logical identity)
                product, _ = Product.objects.get_or_create(
                    name__iexact=source_product.name,
                    manufacturer=manufacturer,
                    defaults={"name": source_product.name},
                )

                # Sync categories (many-to-many) by name
                category_objects = []
                for cat in source_product.category.all():
                    local_cat, _ = GenericTerm.objects.get_or_create(
                        name__iexact=cat.name, defaults={"name": cat.name}
                    )
                    category_objects.append(local_cat)
                if category_objects:
                    product.category.set(category_objects)

        term, _ = GenericTerm.objects.get_or_create(
            name__iexact=term_name, defaults={"name": term_name}
        )
        if WorkplaceTermMapping.objects.filter(
            workplace=workplace, term=term, product=product
        ).exists():
            raise serializers.ValidationError(
                {
                    "detail": f"This mapping for '{term.name}' with this product already exists."
                }
            )

        # Generate placeholder_name from term name
        placeholder_name = self._generate_placeholder_name(term.name)

        mapping = WorkplaceTermMapping.objects.create(
            workplace=workplace,
            term=term,
            product=product,
            placeholder_name=placeholder_name,
        )
        # If there is no default for this (workplace, term), make this the default automatically
        has_default = WorkplaceTermMapping.objects.filter(
            workplace=workplace, term=term, is_default=True
        ).exists()
        if not has_default:
            mapping.is_default = True
            mapping.save(update_fields=["is_default"])
        return mapping

    def _generate_placeholder_name(self, term_name):
        """
        Generate placeholder name from generic term name.
        Maps common dental terms to their template placeholder equivalents.
        """
        # Define mapping from generic terms to placeholder names
        term_to_placeholder = {
            "caries treatment": "prophy_paste_product",
            "endodontic therapy": "prophy_paste_product",
            "scale and clean": "prophy_paste_product",
            "prophylaxis": "prophy_paste_product",
            "prophy paste": "prophy_paste_product",
            "local anesthetic": "local_anesthetic_product",
            "anaesthetic": "anaesthetic_product",
            "anesthetic": "anaesthetic_product",
            "composite resin": "composite_product",
            "dental material": "dental_material_product",
            "fluoride": "fluoride_product",
            "desensitizing agent": "desensitizing_product",
        }

        # Check for exact match first
        term_lower = term_name.lower().strip()
        if term_lower in term_to_placeholder:
            return term_to_placeholder[term_lower]

        # Check for partial matches
        for term_key, placeholder in term_to_placeholder.items():
            if term_key in term_lower or term_lower in term_key:
                return placeholder

        # Default fallback: convert term name to placeholder format
        # e.g., "Caries Treatment" -> "caries_treatment_product"
        placeholder = term_name.lower().replace(" ", "_").replace("-", "_")
        # Remove special characters
        placeholder = "".join(c for c in placeholder if c.isalnum() or c == "_")
        # Add _product suffix if not already present
        if not placeholder.endswith("_product"):
            placeholder += "_product"

        return placeholder


# --- Specialized & Non-Model Serializers ---


class WorkplaceAccessVerificationSerializer(serializers.Serializer):
    """Serializer for verifying the OTP for workplace access."""

    otp = serializers.CharField(required=True, max_length=6, min_length=6)


# --- Bulk Product Import Serializers ---


class FileUploadSerializer(serializers.Serializer):
    """Serializer for validating the uploaded product file."""

    audio_file = serializers.FileField()


class ProductFileUploadSerializer(serializers.Serializer):

    file = serializers.FileField()


class ProductImportMappingSerializer(serializers.Serializer):
    """Serializer for validating column mappings for the product import."""

    file_id = serializers.CharField(
        help_text="The identifier for the uploaded CSV file."
    )
    mappings = serializers.DictField(
        child=serializers.CharField(),
        help_text="Maps DB fields to CSV headers. e.g., {'name': 'Item Description'}",
    )


class PdfGenerationSerializer(serializers.Serializer):
    """Serializer for validating the PDF generation request."""

    workplace_id = serializers.IntegerField(required=True)
    patient_id = serializers.IntegerField(required=False, allow_null=True)
    manual_patient_name = serializers.CharField(
        required=False, allow_blank=True, allow_null=True
    )
    manual_patient_id = serializers.CharField(
        required=False, allow_blank=True, allow_null=True
    )
    email = serializers.EmailField(required=False)
    patient_year_of_birth = serializers.CharField(
        required=False, allow_blank=True, allow_null=True
    )
    treatment_note = serializers.CharField(required=False, allow_blank=True)
    send_clinical_note = serializers.BooleanField(required=False, default=False)
    send_post_op = serializers.BooleanField(required=False, default=False)
    post_op_instruction_ids = serializers.ListField(
        child=serializers.IntegerField(), required=False
    )
    template_ids = serializers.ListField(
        child=serializers.IntegerField(), required=False
    )
    keywords = serializers.JSONField(required=False, default=list)
    keyword_selections = serializers.JSONField(required=False, default=dict)
    text_inputs = serializers.JSONField(required=False, default=dict)


class ReceptionistEmailSerializer(serializers.Serializer):
    """Serializer for validating the receptionist email request."""

    workplace_id = serializers.IntegerField(required=True)
    patient_id = serializers.IntegerField(required=True)
    treatment_note = serializers.CharField(required=False, allow_blank=True)
    care_call_instruction_ids = serializers.ListField(
        child=serializers.IntegerField(), required=False
    )
    email_clinical_note = serializers.BooleanField(default=False)
    email_care_call_instructions = serializers.BooleanField(default=False)
    # Add keyword selection fields for including in receptionist PDFs
    keyword_selections = serializers.JSONField(required=False, default=dict)
    text_inputs = serializers.JSONField(required=False, default=dict)


class ArchivePdfSerializer(serializers.Serializer):
    """Serializer for validating the archive PDF request."""

    workplace_id = serializers.IntegerField(required=True)
    patient_id = serializers.IntegerField(required=True)
    treatment_note = serializers.CharField(required=False, allow_blank=True)
    template_ids = serializers.ListField(
        child=serializers.IntegerField(), required=False
    )
    post_op_instruction_ids = serializers.ListField(
        child=serializers.IntegerField(), required=False
    )
    care_call_instruction_ids = serializers.ListField(
        child=serializers.IntegerField(), required=False
    )
    keyword_selections = serializers.JSONField(required=False, default=dict)
    text_inputs = serializers.JSONField(required=False, default=dict)


class SentNoteHistorySerializer(serializers.ModelSerializer):
    """Serializer for the SentNoteHistory model."""

    sent_by_username = serializers.CharField(source="sent_by.username", read_only=True)
    download_url = serializers.SerializerMethodField()

    class Meta:
        model = SentNoteHistory
        fields = (
            "id",
            "patient",
            "sent_by_username",
            "treatment_note",
            "post_op_instructions",
            "template_names",
            "sent_at",
            "download_url",
        )

    def get_download_url(self, obj):
        request = self.context.get("request")
        if request and obj.pdf_token:
            return request.build_absolute_uri(
                reverse("download-note", kwargs={"token": obj.pdf_token})
            )
        return None


class InfoSheetSerializer(serializers.ModelSerializer):
    keywords = serializers.SerializerMethodField()
    pdf_storage_url = serializers.SerializerMethodField()
    preview_url = serializers.SerializerMethodField()

    class Meta:
        model = PostOperativeInstruction
        fields = ("id", "title", "keywords", "pdf_storage_url", "preview_url")

    def get_keywords(self, obj):
        # Example: use procedure_type JSON field as keywords if you don't have a dedicated field
        if isinstance(obj.procedure_type, list):
            return obj.procedure_type
        if isinstance(obj.procedure_type, str) and obj.procedure_type.strip():
            return [obj.procedure_type]
        return []

    def get_pdf_storage_url(self, obj):
        request = self.context.get("request")
        if obj.pdf_file and hasattr(obj.pdf_file, "url"):
            return (
                request.build_absolute_uri(obj.pdf_file.url)
                if request
                else obj.pdf_file.url
            )
        return None

    def get_preview_url(self, obj):
        request = self.context.get("request")
        if obj.pk and obj.pdf_file and hasattr(obj.pdf_file, "url"):
            # Use our custom view for PDF preview
            return (
                request.build_absolute_uri(f"/api/info-sheets/pdf/{obj.pk}/")
                if request
                else None
            )
        return None


class DentistSerializer(serializers.ModelSerializer):
    """Serializer for dentist profiles backed by the User model."""

    class Meta:
        model = User
        fields = [
            "id",
            "full_name",
            "email",
            "preferred_salutation",
            "dentist_category",
            "mobile_phone_number",
        ]
        read_only_fields = ["id"]
