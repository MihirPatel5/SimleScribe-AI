# pylint: disable=too-many-ancestors
import re

from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import connection, models
from django.utils import timezone
from django_tenants.utils import get_public_schema_name, schema_context


class Workplace(models.Model):
    """Represents a dental practice or clinic."""

    name = models.CharField("Surgery Name", max_length=255, blank=True, null=True)
    notification_email = models.EmailField("Notification Email", blank=True, null=True)
    send_confirmation = models.BooleanField(
        "Send Confirmation Email",
        default=False,
        help_text="Send a confirmation email to the notification email address when workplace is created",
    )
    email_confirmed = models.BooleanField(
        "Email Confirmed",
        default=False,
        help_text="Whether the notification email address has been confirmed",
    )
    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        related_name="owned_workplaces",
        on_delete=models.CASCADE,
    )
    members = models.ManyToManyField(
        settings.AUTH_USER_MODEL, related_name="workplaces", blank=True
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(blank=True, null=True)

    class Meta:
        unique_together = [["owner", "name"]]

    def __str__(self):
        return str(self.name)


class Assistant(models.Model):
    """Represents a dental assistant associated with a workplace."""

    name = models.CharField("Assistant Name", max_length=255)
    workplace = models.ForeignKey(
        Workplace,
        related_name="assistants",
        on_delete=models.CASCADE,
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        unique_together = [["name", "workplace"]]
        ordering = ["name"]

    def __str__(self):
        return f"{self.name} ({self.workplace.name})"


class Patient(models.Model):  # pylint: disable=too-many-ancestors
    """Represents a patient associated with a workplace."""

    class Gender(models.TextChoices):
        MALE = "MALE", "Male"
        FEMALE = "FEMALE", "Female"
        OTHER = "OTHER", "Other"
        PREFER_NOT_TO_SAY = "PREFER_NOT_TO_SAY", "Prefer not to say"

    patient_id = models.CharField(max_length=100)
    patient_name = models.CharField(max_length=100)
    email = models.EmailField("Email", blank=True, null=True)
    date_of_birth = models.DateField(null=True, blank=True)
    year_of_birth = models.PositiveIntegerField(null=True, blank=True)
    gender = models.CharField(
        max_length=20,
        choices=Gender.choices,
        blank=True,
        null=True,
    )
    last_visit = models.DateField(auto_now_add=True)
    workplace = models.ForeignKey(
        Workplace, related_name="patients", on_delete=models.CASCADE
    )
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        related_name="created_patients",
        on_delete=models.CASCADE,
        null=True,
        blank=True,
    )
    updated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        related_name="updated_patients",
        on_delete=models.CASCADE,
        null=True,
        blank=True,
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        unique_together = ["patient_id", "workplace"]
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.patient_name} ({self.patient_id})"


class WorkplaceAccessLog(models.Model):
    """
    Tracks user verification for accessing a specific workplace.
    This is used for the workplace security challenge.
    """

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    workplace = models.ForeignKey(Workplace, on_delete=models.CASCADE)
    otp = models.CharField(max_length=6, blank=True, null=True)
    otp_created_at = models.DateTimeField(blank=True, null=True)
    last_verified_at = models.DateTimeField(blank=True, null=True)

    class Meta:
        unique_together = ["user", "workplace"]

    def __str__(self):
        return f"{self.user} access to {self.workplace}"

    def is_expired(self):
        """Check if the OTP has expired (e.g., valid for 10 minutes)."""
        if not self.otp_created_at:
            return True
        return self.otp_created_at < timezone.now() - timezone.timedelta(minutes=10)


class KeywordLayoutPreference(models.Model):
    """Per-user keyword layout preferences for the keyword selection UI.

    Stored in the shared (public) schema so both tenant and admin
    contexts can read/write the same layout settings for a given user.
    """

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="keyword_layout_preference",
    )
    columns = models.PositiveSmallIntegerField(default=3)
    flow = models.CharField(
        max_length=32,
        choices=[
            ("left_to_right", "Left to Right"),
            ("top_to_bottom", "Top to Bottom"),
        ],
        default="left_to_right",
    )
    layout_preset = models.CharField(max_length=64, default="preset_1")

    class Meta:
        db_table = "notes_keywordlayoutpreference"

    def __str__(self):
        return f"KeywordLayoutPreference(user={self.user_id})"


class Placeholder(models.Model):
    """Represents a placeholder that can be inserted into a note template."""

    class PlaceholderType(models.TextChoices):
        DICTATION = "DICTATION", "Dictation"
        PREFERENCE = "PREFERENCE", "Preference"

    name = models.CharField(
        "Placeholder Name",
        max_length=100,
        unique=True,
    )
    tag = models.CharField(
        "Generated Tag",
        max_length=100,
        unique=True,
        help_text="The unique tag for the placeholder, e.g., '{{patient_name}}'.",
    )
    type = models.CharField(
        "Placeholder Type",
        max_length=20,
        choices=PlaceholderType.choices,
        default=PlaceholderType.DICTATION,
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def save(self, *args, **kwargs):
        # Auto-generate tag from name, e.g., "Patient Name" → "{patient_name}"
        # Generate a clean tag: lowercase, replace spaces/hyphens with underscores
        clean_name = self.name.strip().lower()
        tag_body = re.sub(r"\s+", "_", clean_name)
        self.tag = f"{{{tag_body}}}"
        super().save(*args, **kwargs)

    def __str__(self):
        return self.name


class PostOperativeInstruction(models.Model):
    """Stores post-operative instructions that can be linked to a template."""

    class InstructionSource(models.TextChoices):
        SCRIPT = "SCRIPT", "Create from Script"
        PDF = "PDF", "Upload PDF"

    title = models.CharField("Title", max_length=255)
    procedure_type = models.JSONField("Procedure Types", default=list, blank=True)
    version = models.CharField(max_length=50, null=True, blank=True)
    instruction_source = models.CharField(
        "Instruction Source",
        max_length=20,
        choices=InstructionSource.choices,
        default=InstructionSource.SCRIPT,
    )
    content = models.TextField("Content", blank=True)
    pdf_file = models.FileField(
        "PDF File",
        upload_to="post_operative_instructions/",
        null=True,
        blank=True,
        help_text="PDF file for post-operative instructions",
    )
    workplace = models.ForeignKey(
        Workplace,
        on_delete=models.CASCADE,
        related_name="post_op_instructions",
        null=True,
        blank=True,
        help_text="If null, this instruction is global.",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return str(self.title)


class CareCallInstruction(models.Model):
    """Stores care call instructions that can be linked to a template."""

    title = models.CharField("Title", max_length=255)
    procedure_type = models.CharField(max_length=100, null=True, blank=True)
    version = models.CharField(max_length=50, null=True, blank=True)
    content = models.TextField("Content")
    workplace = models.ForeignKey(
        Workplace,
        on_delete=models.CASCADE,
        related_name="care_call_instructions",
        null=True,
        blank=True,
        help_text="If null, this instruction is global.",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return str(self.title)


class NoteTemplate(models.Model):  # pylint: disable=too-many-ancestors
    """
    Stores standard note templates that can be reused, based on the UI mockup.
    """

    class TemplateCategory(models.TextChoices):
        MANDATORY = "Mandatory Clinical Notes", "Mandatory Clinical Notes"
        DIAGNOSTIC = "Diagnostic Services", "Diagnostic Services"
        PREVENTIVE = "Preventive, Prophylactic...", "Preventive, Prophylactic..."
        PERIODONTICS = "Periodontics", "Periodontics"
        ORAL_SURGERY = "Oral Surgery", "Oral Surgery"
        ENDODONTICS = "Endodontics", "Endodontics"
        RESTORATIVE = "Restorative Services", "Restorative Services"
        PROSTHODONTICS = "Prosthodontics", "Prosthodontics"
        DENTURES_MAXILLOFACIAL = (
            "Dentures & Maxillofacial",
            "Dentures & Maxillofacial",
        )
        ORTHODONTICS = "Orthodontics", "Orthodontics"
        MISC = "Miscellaneous Services", "Miscellaneous Services"

    class TemplateScope(models.TextChoices):
        GLOBAL = "GLOBAL", "Global"  # Super Admin only - public schema
        TENANT = "TENANT", "Tenant"  # Tenant Admin managed - tenant schema
        WORKPLACE = "WORKPLACE", "Workplace"  # Workplace specific
        USER = "USER", "User"  # User specific

    template_name = models.CharField("Template Name", max_length=255)
    icon = models.CharField("Icon", max_length=50, blank=True, null=True)

    # Triggers for search and suggestion
    Template_Category = models.CharField(
        "Template Category",
        max_length=255,
        blank=True,
        choices=TemplateCategory.choices,
    )
    tooth_identifier_trigger = models.CharField(
        "Tooth Identifier Trigger", max_length=255, blank=True
    )
    surface_trigger = models.CharField("Surface Trigger", max_length=255, blank=True)
    finding_trigger = models.CharField("Finding Trigger", max_length=255, blank=True)
    complication_trigger = models.CharField(
        "Complication Trigger", max_length=255, blank=True
    )
    gender_trigger = models.CharField(
        "Gender Trigger", max_length=255, blank=True, null=True
    )
    patient_age_trigger = models.CharField(
        "Patient Age Trigger", max_length=255, blank=True, null=True
    )
    trigger_keywords = models.JSONField(
        "Trigger Keywords",
        default=list,
        blank=True,
        help_text="A list of keywords that can trigger this template.",
    )
    generic_terms = models.TextField(
        "Generic Terms",
        blank=True,
        help_text="Enter generic terms and phrases used in the dental note template.",
    )

    # UI and Content
    on_screen_prompt = models.TextField(
        "On-Screen Prompt",
        blank=True,
        help_text="This text will be displayed to the user as a prompt when this template is selected.",
    )
    template_content = models.TextField(
        "Template Content",
        help_text="Can contain simple text or the new conditional syntax like [SECTION] and [OPTION_IF].",
    )

    # NEW: Template hierarchy fields for multi-tenancy
    is_global_template = models.BooleanField(
        "Is Global Template",
        default=False,
        help_text="True if this is a global template managed by Super Admin",
    )
    # FIXED: Use IntegerField instead of ForeignKey for cross-schema reference
    parent_global_template_id = models.IntegerField(
        "Parent Global Template ID",
        null=True,
        blank=True,
        db_index=True,  # Added for performance
        help_text="ID of the global template this is based on (cross-schema reference)",
    )
    global_template_version = models.IntegerField(
        "Global Template Version",
        default=1,
        help_text="Version number for tracking global template updates",
    )
    global_last_updated_at = models.DateTimeField(
        "Global Template Last Updated",
        null=True,
        blank=True,
        help_text="When the global template was last updated (for sync decisions)",
    )

    # Metadata for template synchronization
    last_synced_at = models.DateTimeField(
        "Last Synced At",
        null=True,
        blank=True,
        help_text="When this template was last synced with global version",
    )
    sync_status = models.CharField(
        "Sync Status",
        max_length=20,
        choices=[
            ("synced", "Synced"),
            ("modified", "Modified"),
            ("outdated", "Outdated"),
            ("custom", "Custom"),
        ],
        default="synced",
        help_text="Synchronization status with global template",
    )

    # Scope and Ownership
    scope = models.CharField(
        "Template Scope",
        max_length=20,
        choices=TemplateScope.choices,
        default=TemplateScope.TENANT,  # Changed default for tenant system
        db_index=True,  # Added for performance on multi-tenant queries
    )
    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="owned_note_templates",
        null=True,
        blank=True,
        help_text="Owner of the template if scope is User.",
    )
    workplace = models.ForeignKey(
        Workplace,
        on_delete=models.CASCADE,
        related_name="note_templates",
        null=True,
        blank=True,
        help_text="Workplace for the template if scope is Workplace.",
    )

    # Relationships
    placeholders = models.ManyToManyField(
        Placeholder, blank=True, verbose_name="Placeholders"
    )
    linked_templates = models.ManyToManyField(
        "self", blank=True, symmetrical=False, verbose_name="Linked Templates"
    )
    linked_post_operative_instructions = models.ManyToManyField(
        PostOperativeInstruction,
        blank=True,
        verbose_name="Linked Post-Operative Instructions",
    )
    linked_care_call_instructions = models.ManyToManyField(
        CareCallInstruction, blank=True, verbose_name="Linked Care Call Instructions"
    )

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["template_name"]
        verbose_name = "Note Template"
        verbose_name_plural = "Note Templates"

    def __str__(self):
        return str(
            self.template_name
        )  # Explicitly cast to string to provide a unique string representation of the NoteTemplate instance

    def get_parent_global_template(self):
        """
        Safely get parent global template from public schema
        """
        if not self.parent_global_template_id:
            return None

        try:
            with schema_context(get_public_schema_name()):
                return NoteTemplate.objects.get(
                    id=self.parent_global_template_id, is_global_template=True
                )
        except NoteTemplate.DoesNotExist:
            return None
        except Exception:  # pylint: disable = broad-exception-caught
            return None

    def is_outdated(self):
        """
        Check if tenant template is outdated compared to global version
        """
        parent = self.get_parent_global_template()
        if not parent:
            return False

        return self.global_template_version < parent.global_template_version

    def can_sync_with_global(self):
        """
        Check if template can be synced with global version
        """
        return (
            not self.is_global_template
            and self.parent_global_template_id
            and self.sync_status in ["synced", "outdated"]
        )

    def clean(self):
        """
        Model validation to prevent logical errors
        """

        # Validate global template consistency
        if self.is_global_template:
            # Global templates must be in public schema and have GLOBAL scope
            if connection.schema_name != get_public_schema_name():
                raise ValidationError(
                    "Global templates can only exist in the public schema"
                )
            if self.scope != "GLOBAL":
                raise ValidationError("Global templates must have GLOBAL scope")
            if self.parent_global_template_id:
                raise ValidationError(
                    "Global templates cannot have a parent global template"
                )
        else:
            # Tenant templates validation
            if self.scope == "GLOBAL":
                raise ValidationError("Only global templates can have GLOBAL scope")
            if (
                connection.schema_name == get_public_schema_name()
                and self.scope != "GLOBAL"
            ):
                raise ValidationError(
                    "Non-global templates cannot exist in public schema"
                )

    def save(self, *args, **kwargs):
        """
        Override save to handle version management and validation
        """

        # Update global template timestamp on save
        if (
            self.is_global_template
            and connection.schema_name == get_public_schema_name()
        ):
            self.global_last_updated_at = timezone.now()

        # Validate before saving
        self.clean()

        # Handle sync status for tenant templates
        if (
            not self.is_global_template
            and hasattr(self, "_state")
            and not self._state.adding
        ):
            # If template content changed, mark as modified
            if self.pk:
                try:
                    old_instance = NoteTemplate.objects.get(pk=self.pk)
                    if (
                        old_instance.template_content != self.template_content
                        or old_instance.template_name != self.template_name
                    ):
                        if self.sync_status == "synced":
                            self.sync_status = "modified"
                except NoteTemplate.DoesNotExist:
                    pass

        super().save(*args, **kwargs)

    def sync_with_global(self):
        """
        Sync this tenant template with its global parent
        """
        if not self.can_sync_with_global():
            return False

        parent = self.get_parent_global_template()
        if not parent:
            return False

        # Update content from global template
        self.template_content = parent.template_content
        self.template_name = parent.template_name
        self.global_template_version = parent.global_template_version
        self.sync_status = "synced"
        self.last_synced_at = timezone.now()

        self.save()
        return True

    def get_formatted_prompt(self):
        """
        Auto-format the on_screen_prompt by adding line breaks after colons
        and before new topics to improve readability.
        """
        if not self.on_screen_prompt:
            return ""

        text = self.on_screen_prompt.strip()

        # Define common dental topic headers to look for
        topics = [
            "Clean Location",
            "Cleaning Instruments Used",
            "Bleeding location",
            "Bleeding",
            "Prophylaxis",
            "Tooth Sensitivity Experience",
            "Tooth Sensitivity Location",
            "Gum Charting",
            "Periodontal Referral",
            "Describe Bleeding",
            "Prophy Paste",
            "Fluoride Treatment",
        ]

        # Create a pattern that matches any of these topics followed by colon
        topic_pattern = "|".join([re.escape(topic) for topic in topics])

        # Split the text at topic boundaries
        parts = re.split(f"({topic_pattern}):", text)

        if len(parts) > 1:
            formatted_parts = []
            i = 0
            while i < len(parts):
                if i == 0 and parts[i].strip():
                    # First part might be content before any topic
                    formatted_parts.append(parts[i].strip())
                if i + 1 < len(parts) and parts[i].strip() in topics:
                    # This is a topic header
                    topic = parts[i].strip()
                    content = parts[i + 1].strip() if i + 1 < len(parts) else ""
                    formatted_parts.append(f"{topic}:")
                    if content:
                        formatted_parts.append(content)
                    i += 1  # Skip the content part as we've processed it
                i += 1

            return "\n".join(formatted_parts)

        # Fallback: simple regex approach for unknown topic patterns
        formatted = text

        # Add line breaks before capitalized words followed by colon (except at start)
        formatted = re.sub(r"(?<!^)\s*([A-Z][a-zA-Z\s]+):", r"\n\1:", formatted)

        formatted = re.sub(r"(^|\n)([A-Z][^\n:]{2,}?):\s*", r"\1\2:\n", formatted)

        # Preserve previous behavior: add line breaks after colons when followed by quotes
        formatted = re.sub(r':\s*"', r':\n"', formatted)

        # If there are no explicit headers, break long lines into separate items by sentence.
        # Insert a newline after ., ?, or ! when followed by whitespace and a capital letter
        # so sequences like "Question one? Question two?" become separate lines.
        formatted = re.sub(r"([\.?\!])\s+(?=[A-Z])", r"\1\n", formatted)

        # Clean up multiple line breaks
        formatted = re.sub(r"\n\n+", r"\n", formatted)

        return formatted.strip()


class GenericTerm(models.Model):
    """
    Represents a product category, like 'Composite Resin' or 'Liner'.
    This corresponds to the 'Category' field in your import UI.
    """

    name = models.CharField("Category Name", max_length=255, unique=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["name"]
        verbose_name = "Product Category"
        verbose_name_plural = "Product Categories"

    def __str__(self):
        return str(self.name)


class Manufacturer(models.Model):
    """
    Represents a product manufacturer, e.g., '3M' or 'GC Corporation'.
    """

    name = models.CharField(max_length=255, unique=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return str(self.name)


class PlaceholderTermMapping(models.Model):
    """
    Maps template placeholders to generic terms.
    Example: [prophy_paste_product] -> GenericTerm("Prophy Paste")
    """

    placeholder_name = models.CharField(
        "Placeholder Name",
        max_length=255,
        unique=True,
        help_text="e.g., 'prophy_paste_product', 'fluoride_varnish_product'",
    )
    generic_term = models.ForeignKey(
        GenericTerm, on_delete=models.CASCADE, related_name="placeholder_mappings"
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["placeholder_name"]
        verbose_name = "Placeholder Term Mapping"
        verbose_name_plural = "Placeholder Term Mappings"

    def __str__(self):
        return f"[{self.placeholder_name}] -> {self.generic_term.name}"


class WorkplaceTermMapping(models.Model):
    """
    Maps a placeholder name directly to a specific product for a given workplace.
    """

    workplace = models.ForeignKey(
        Workplace, on_delete=models.CASCADE, related_name="term_mappings"
    )
    placeholder_name = models.CharField(
        "Placeholder Name",
        max_length=255,
        help_text="e.g., 'prophy_paste_product', 'local_anesthetic_product'",
    )
    term = models.ForeignKey(
        GenericTerm, on_delete=models.CASCADE, related_name="workplace_mappings"
    )
    product = models.ForeignKey(
        "Product", on_delete=models.CASCADE, related_name="workplace_mappings"
    )
    is_default = models.BooleanField(
        default=False,
        help_text="Default product for this placeholder at this workplace",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["workplace", "placeholder_name", "-is_default"]
        verbose_name = "Workplace Term Mapping"
        verbose_name_plural = "Workplace Term Mappings"

    def __str__(self):
        return (
            f"{self.workplace.name}: [{self.placeholder_name}] -> {self.product.name}"
        )


class Product(models.Model):
    """
    Represents a specific product that can be imported.
    """

    name = models.CharField("Product Name", max_length=255)
    category = models.ManyToManyField(GenericTerm, related_name="products")
    manufacturer = models.ForeignKey(
        Manufacturer, on_delete=models.CASCADE, related_name="products"
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        unique_together = ("name", "manufacturer")
        ordering = ["name"]
        verbose_name = "Product"
        verbose_name_plural = "Products"

    def __str__(self):
        return str(self.name)


class SentNoteHistory(models.Model):
    """Stores a record of a clinical note PDF sent to a patient."""

    patient = models.ForeignKey(
        Patient, on_delete=models.CASCADE, related_name="note_history"
    )
    workplace = models.ForeignKey(
        Workplace, on_delete=models.CASCADE, related_name="sent_notes"
    )
    sent_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        related_name="sent_notes",
    )
    treatment_note = models.TextField(blank=True)
    transcript_note = models.TextField(
        blank=True
    )  # To store the revised STT transcription
    post_op_instructions = models.JSONField(default=list)
    template_names = models.JSONField(default=list)  # Store template names used
    pdf_token = models.TextField()
    pdf_file = models.FileField(
        upload_to="sent_notes/",
        null=True,
        blank=True,
        help_text="Stored PDF of the note as sent to the patient",
    )
    sent_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-sent_at"]

    def __str__(self):
        return f"Note for {self.patient.patient_name} on {self.sent_at.strftime('%Y-%m-%d')}"


class WorkplacePreference(models.Model):
    """Stores preferences for a workplace."""

    class ToothNumbering(models.TextChoices):
        UNIVERSAL = "UNS", "Universal Numbering System (1-32)"
        FDI = "FDI", "FDI World Dental Federation Notation"
        PALMER = "PALMER", "Palmer Notation System"

    workplace = models.OneToOneField(Workplace, on_delete=models.CASCADE)
    tooth_numbering_system = models.CharField(
        max_length=50,
        choices=ToothNumbering.choices,
        default=ToothNumbering.UNIVERSAL,
    )
    email_post_op_instructions = models.BooleanField(default=True)
    email_dental_note = models.BooleanField(default=False)
    dental_assistants = models.JSONField(default=list, blank=True)

    def __str__(self):
        return f"Preferences for {self.workplace.name}"


class ManagerAuthorizationLog(models.Model):
    """Tracks OTP-based manager authorization for sensitive actions.

    Used for flows like add/edit/delete dentist profiles where a
    Tenant Admin or Billing Manager must confirm via SMS code.
    """

    class Action(models.TextChoices):
        ADD_DENTIST = "ADD_DENTIST", "Add Dentist"
        EDIT_DENTIST = "EDIT_DENTIST", "Edit Dentist"
        DELETE_DENTIST = "DELETE_DENTIST", "Delete Dentist"

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="manager_authorizations",
    )
    workplace = models.ForeignKey(
        Workplace,
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="manager_authorizations",
    )
    action = models.CharField(
        max_length=32,
        choices=Action.choices,
        default=Action.ADD_DENTIST,
    )
    target_dentist = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="authorized_dentist_actions",
    )
    otp = models.CharField(max_length=6)
    otp_created_at = models.DateTimeField(blank=True, null=True)
    verified_at = models.DateTimeField(blank=True, null=True)

    class Meta:
        ordering = ["-otp_created_at"]

    def __str__(self):
        return f"Manager authorization {self.id} by {self.user}"

    def is_expired(self):
        """Check if the OTP has expired (e.g., valid for 10 minutes)."""
        if not self.otp_created_at:
            return True
        return self.otp_created_at < timezone.now() - timezone.timedelta(minutes=10)
