"""
Custom user model for the authentication app.
"""

from django.contrib.auth.models import AbstractUser
from django.db import models


class User(AbstractUser):  # pylint: disable = too-many-instance-attributes
    """
    Custom user model that extends the default AbstractUser.

    Adds fields for dentist-specific information and verification status.
    """

    DENTIST_CATEGORY_CHOICES = [
        ("General Dentist", "General Dentist"),
        ("Periodontist", "Periodontist"),
        ("Endodontist", "Endodontist"),
        ("Orthodontist", "Orthodontist"),
        ("Prosthodontist", "Prosthodontist"),
        ("Oral Surgeon", "Oral Surgeon"),
    ]

    full_name = models.CharField(max_length=255)
    preferred_salutation = models.CharField(max_length=10, blank=True, null=True)
    dentist_category = models.CharField(
        max_length=50,
        choices=DENTIST_CATEGORY_CHOICES,
        default="General Dentist",
    )
    home_address = models.TextField(blank=True, null=True)
    mobile_phone_number = models.CharField(max_length=15, unique=True, null=True)
    email = models.EmailField(unique=True)

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS = [
        "username",
        "mobile_phone_number",
        "full_name",
        "preferred_salutation",
    ]  # email and password are required by default

    is_mobile_verified = models.BooleanField(default=False)
    is_email_verified = models.BooleanField(default=False)
    mobile_verification_code = models.CharField(max_length=6, blank=True, null=True)
    email_verification_code = models.CharField(max_length=6, blank=True, null=True)
    mobile_otp_created_at = models.DateTimeField(blank=True, null=True)
    email_otp_created_at = models.DateTimeField(blank=True, null=True)

    # Fields for the password reset flow
    password_reset_otp = models.CharField(max_length=6, blank=True, null=True)
    password_reset_otp_created_at = models.DateTimeField(blank=True, null=True)

    ROLE_CHOICES = [
        ("User", "User"),
        ("Super Admin", "Super Admin"),
        ("Tenant Admin", "Tenant Admin"),
        ("Support Staff", "Support Staff"),
        ("Content Manager", "Content Manager"),
        ("Billing Manager", "Billing Manager"),
    ]
    role = models.CharField(max_length=30, choices=ROLE_CHOICES, default="User")

    STATUS_CHOICES = [("Active", "Active"), ("Inactive", "Inactive")]
    status = models.CharField(max_length=10, choices=STATUS_CHOICES, default="Active")

    # Subscription/PMPro integration fields
    subscription_active = models.BooleanField("Subscription Active", default=False)

    # Used for JWT revocation: whenever this value changes, all existing
    # tokens carrying the old version become invalid.
    token_version = models.IntegerField(
        "Token Version",
        default=0,
        help_text="Incremented when authentication-critical details change",
    )

    def save(self, *args, **kwargs):
        if self.is_superuser:
            self.role = "Super Admin"
            self.is_staff = True

        # Ensure status reflects is_active (source of truth)
        if self.is_active:
            self.status = "Active"
        else:
            self.status = "Inactive"
        super().save(*args, **kwargs)

    def get_full_name(self):
        """
        Return the full name for the user.
        """
        return self.full_name

    def is_dentist(self):
        """
        Check if user is a dentist based on dentist_category field.
        """
        return bool(self.dentist_category and self.dentist_category != "")

    def has_clinical_access(self):
        """
        Check if user has access to clinical features.
        True for dentists or tenant admins.
        """
        return self.is_dentist() or self.role == "Tenant Admin"

    # --- Role / permission helpers ---

    def is_practice_manager(self) -> bool:
        """Return True if this user is the clinic-level manager.

        In SmileScribe AI, the Practice Manager is represented by the
        "Tenant Admin" role. This user is responsible for managing
        dentists and subscription/billing settings.
        """

        return self.role == "Tenant Admin"

    def can_manage_dentists(self) -> bool:
        """Return True if the user may add/edit/delete dentist profiles.

        Only clinic managers should have this ability, not regular
        dentists. We use explicit roles rather than clinical identity
        so that being a dentist never automatically grants admin power.
        """

        return self.role in ["Tenant Admin", "Billing Manager"]

    def can_manage_billing(self) -> bool:
        """Return True if the user may trigger billing/subscription changes.

        This covers actions such as adding or removing dentist profiles
        when they affect the external PMPro subscription.
        """

        return self.role in ["Tenant Admin", "Billing Manager"]

    def is_clinical_user(self) -> bool:
        """Alias for clinical access checks.

        A clinical user is any account that can work on patient notes.
        Today this means dentists plus, optionally, tenant admins.
        """

        return self.has_clinical_access()

    def __str__(self) -> str:
        """Return the string representation of the user."""
        return str(self.email)
