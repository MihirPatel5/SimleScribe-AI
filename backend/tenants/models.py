"""Multi-tenant models for schema-based tenancy"""

from django.conf import settings
from django.db import models
from django.utils import timezone
from django_tenants.models import DomainMixin, TenantMixin

DEFAULT_TRIAL_DAYS = getattr(settings, "DEFAULT_TRIAL_DAYS")


class Tenant(TenantMixin):
    """
    Represents an organization/tenant with its own schema.
    Each tenant gets a separate PostgreSQL schema for complete data isolation.
    """

    name = models.CharField("Organization Name", max_length=100)
    description = models.TextField("Description", blank=True)

    # Tenant status and subscription management
    is_active = models.BooleanField("Is Active", default=True)
    subscription_status = models.CharField(
        "Subscription Status",
        max_length=50,
        default="trial",
        choices=[
            ("active", "Active"),
            ("inactive", "Inactive"),
            ("cancelled", "Cancelled"),
            ("suspended", "Suspended"),
            ("trial", "Trial"),
        ],
    )
    subscription_plan = models.CharField("Subscription Plan", max_length=50, blank=True)

    # Payment / billing integration fields (Stripe, PMPro, etc.)
    payment_provider = models.CharField(
        "Payment Provider",
        max_length=50,
        blank=True,
        help_text="e.g. stripe, pmpro, paypal",
    )
    payment_customer_id = models.CharField(
        "Payment Customer ID",
        max_length=100,
        blank=True,
        null=True,
        help_text="Customer identifier from the payment provider",
    )
    billing_email = models.EmailField(
        "Billing Email",
        blank=True,
        null=True,
        help_text="Email address used for billing and receipts",
    )
    current_period_start = models.DateTimeField(
        "Current Period Start",
        null=True,
        blank=True,
        help_text="Start of the current billing period from the provider",
    )
    current_period_end = models.DateTimeField(
        "Current Period End",
        null=True,
        blank=True,
        help_text="End of the current billing period from the provider",
    )
    cancel_at_period_end = models.BooleanField(
        "Cancel At Period End",
        default=False,
        help_text="Set when a subscription is scheduled to cancel at period end",
    )
    last_payment_status = models.CharField(
        "Last Payment Status",
        max_length=50,
        blank=True,
        help_text="Status string from the last payment event (e.g. succeeded, failed)",
    )

    # Organization details
    ahpra_registration_number = models.CharField(
        "AHPRA Registration Number",
        max_length=50,
        blank=True,
        null=True,
        help_text="Australian Health Practitioner Regulation Agency registration number",
    )

    # Trial management
    trial_start_date = models.DateTimeField(
        "Trial Start Date",
        null=True,
        blank=True,
        help_text="When the free trial period started for this tenant",
    )
    trial_duration_days = models.PositiveIntegerField(
        "Trial Duration (days)",
        default=DEFAULT_TRIAL_DAYS,
        help_text="Length of the free trial in days",
    )

    # Tenant metadata
    created_at = models.DateTimeField("Created At", auto_now_add=True)
    updated_at = models.DateTimeField("Updated At", auto_now=True)

    # Auto-create schema when tenant is saved
    auto_create_schema = True

    class Meta:
        verbose_name = "Tenant Organization"
        verbose_name_plural = "Tenant Organizations"
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.name} ({self.schema_name})"

    @property
    def primary_domain(self):
        """Get the primary domain for this tenant"""
        return self.domains.filter(is_primary=True).first()

    @property
    def trial_end(self):
        """Calculated end datetime for the trial period, if configured."""
        if not self.trial_start_date or not self.trial_duration_days:
            return None
        return self.trial_start_date + timezone.timedelta(days=self.trial_duration_days)

    @property
    def trial_days_remaining(self):
        """Return remaining trial days (can be negative if expired)."""
        if not self.trial_duration_days:
            return None

        # Use trial_end property which is already calculated
        end = self.trial_end
        if not end:
            return None

        # Calculate precise difference using timezone.now()
        # access .days for backward compatibility, but logic should use timestamps
        diff = end - timezone.now()

        # If the trial has ended (or is exactly now), return 0 or negative
        if diff.total_seconds() <= 0:
            return 0

        # If valid but less than 24 hours (0 days), return 1 so frontend sees it as Active.
        if diff.days == 0:
            return 1

        return diff.days

    @property
    def is_trial_active(self):
        """True if tenant is in trial status and trial has not yet expired."""
        if self.subscription_status != "trial":
            return False

        end = self.trial_end
        if not end:
            return False

        # Precise time comparison (supports minutes/seconds)
        return timezone.now() < end

    @property
    def is_trial_expired(self):
        """True if tenant is in trial status and the trial period has ended."""
        if self.subscription_status != "trial":
            return False

        end = self.trial_end
        if not end:
            return False

        # Precise time comparison
        return timezone.now() >= end

    @property
    def has_active_subscription(self):
        """True if tenant has an active paid subscription (non-trial)."""
        return self.subscription_status == "active"

    def get_admin_users(self):
        """Get all tenant admin users for this tenant"""
        return TenantUser.objects.filter(
            tenant=self, role="tenant_admin"
        ).select_related("user")


class Subscription(models.Model):
    """Canonical subscription record for a tenant (billing source of truth)."""

    STATUS_CHOICES = [
        ("trialing", "Trialing"),
        ("active", "Active"),
        ("past_due", "Past Due"),
        ("unpaid", "Unpaid"),
        ("canceled", "Canceled"),
        ("incomplete", "Incomplete"),
        ("incomplete_expired", "Incomplete Expired"),
    ]

    tenant = models.OneToOneField(
        Tenant, on_delete=models.CASCADE, related_name="subscription"
    )
    provider = models.CharField(
        max_length=30,
        help_text="e.g. stripe, pmpro",
    )
    provider_subscription_id = models.CharField(
        max_length=100,
        unique=True,
        help_text="Subscription ID from the payment provider",
    )
    plan_code = models.CharField(
        max_length=50,
        help_text="Internal or payment-provider plan code",
    )

    status = models.CharField(max_length=30, choices=STATUS_CHOICES)

    current_period_start = models.DateTimeField()
    current_period_end = models.DateTimeField()
    cancel_at_period_end = models.BooleanField(default=False)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"{self.tenant} – {self.status}"


class Invoice(models.Model):
    """Billing invoice record for a tenant subscription."""

    STATUS_CHOICES = [
        ("paid", "Paid"),
        ("open", "Open"),
        ("uncollectible", "Uncollectible"),
        ("void", "Void"),
        ("draft", "Draft"),
    ]

    tenant = models.ForeignKey(
        Tenant, on_delete=models.CASCADE, related_name="invoices"
    )
    subscription = models.ForeignKey(
        Subscription,
        on_delete=models.CASCADE,
        related_name="invoices",
    )

    provider_invoice_id = models.CharField(
        max_length=100,
        unique=True,
        help_text="Invoice ID from the payment provider",
    )
    amount = models.IntegerField(
        help_text="Amount in the smallest currency unit (for example cents)",
    )
    currency = models.CharField(max_length=10)

    status = models.CharField(max_length=20, choices=STATUS_CHOICES)
    billing_period_start = models.DateTimeField()
    billing_period_end = models.DateTimeField()
    invoice_pdf_url = models.URLField(blank=True, null=True)

    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.provider_invoice_id} – {self.status}"


class Domain(DomainMixin):
    """
    Domain routing for tenants.
    Maps subdomains to tenant schemas.
    """

    pass  # pylint: disable=unnecessary-pass


class TenantUser(models.Model):
    """
    Links users to tenants with specific roles.
    This allows users to belong to multiple tenants with different roles.
    """

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="tenant_memberships",
    )
    tenant = models.ForeignKey(
        Tenant, on_delete=models.CASCADE, related_name="user_memberships"
    )

    ROLE_CHOICES = [
        ("tenant_admin", "Tenant Admin"),
        ("user", "User"),
    ]

    role = models.CharField("Role", max_length=50, choices=ROLE_CHOICES)
    is_primary_admin = models.BooleanField("Is Primary Admin", default=False)

    # Permissions
    can_manage_users = models.BooleanField("Can Manage Users", default=False)
    can_manage_settings = models.BooleanField("Can Manage Settings", default=False)
    can_view_billing = models.BooleanField("Can View Billing", default=False)

    # Metadata
    invited_at = models.DateTimeField("Invited At", auto_now_add=True)
    joined_at = models.DateTimeField("Joined At", null=True, blank=True)
    is_active = models.BooleanField("Is Active", default=True)

    class Meta:
        unique_together = ["user", "tenant"]
        verbose_name = "Tenant User"
        verbose_name_plural = "Tenant Users"
        ordering = ["-invited_at"]

    def __str__(self):
        return f"{self.user.email} - {self.tenant.name} ({self.role})"

    def save(self, *args, **kwargs):
        # Set permissions based on role
        if self.role == "tenant_admin":
            self.can_manage_users = True
            self.can_manage_settings = True
            self.can_view_billing = True
        else:
            # Regular users - permissions based on whether they're dentists
            if hasattr(self.user, "is_dentist") and self.user.is_dentist():
                self.can_manage_settings = True
                self.can_view_billing = False
            else:
                self.can_manage_users = False
                self.can_manage_settings = False
                self.can_view_billing = False

        super().save(*args, **kwargs)


class TenantInvitation(models.Model):
    """
    Manages invitations for users to join tenants
    """

    tenant = models.ForeignKey(
        Tenant, on_delete=models.CASCADE, related_name="invitations"
    )
    email = models.EmailField("Email Address")
    role = models.CharField("Role", max_length=50, choices=TenantUser.ROLE_CHOICES)

    invited_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="sent_invitations",
    )

    # Invitation management
    token = models.CharField("Invitation Token", max_length=100, unique=True)
    is_accepted = models.BooleanField("Is Accepted", default=False)
    expires_at = models.DateTimeField("Expires At")

    created_at = models.DateTimeField("Created At", auto_now_add=True)
    accepted_at = models.DateTimeField("Accepted At", null=True, blank=True)

    class Meta:
        unique_together = ["tenant", "email"]
        verbose_name = "Tenant Invitation"
        verbose_name_plural = "Tenant Invitations"

    def __str__(self):
        return f"Invitation for {self.email} to {self.tenant.name}"

    @property
    def is_expired(self):
        return timezone.now() > self.expires_at


class WebhookLog(models.Model):
    """
    Logs all webhook requests for debugging and monitoring
    """

    webhook_type = models.CharField("Webhook Type", max_length=50)
    payload = models.JSONField("Payload")

    # Processing status
    status = models.CharField(
        "Status",
        max_length=20,
        choices=[
            ("received", "Received"),
            ("processing", "Processing"),
            ("completed", "Completed"),
            ("failed", "Failed"),
        ],
        default="received",
    )

    error_message = models.TextField("Error Message", blank=True)
    tenant_created = models.ForeignKey(
        Tenant, on_delete=models.SET_NULL, null=True, blank=True
    )

    created_at = models.DateTimeField("Created At", auto_now_add=True)
    processed_at = models.DateTimeField("Processed At", null=True, blank=True)

    class Meta:
        verbose_name = "Webhook Log"
        verbose_name_plural = "Webhook Logs"
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.webhook_type} - {self.status} ({self.created_at})"


class StripeEventLog(models.Model):
    """Idempotent log of Stripe webhook events processed in the public schema.

    Used to ensure we do not process the same Stripe event more than once and to
    aid debugging of billing-related issues.
    """

    EVENT_STATUS_CHOICES = [
        ("received", "Received"),
        ("processing", "Processing"),
        ("processed", "Processed"),
        ("failed", "Failed"),
    ]

    event_id = models.CharField("Stripe Event ID", max_length=255, unique=True)
    event_type = models.CharField("Event Type", max_length=100)
    payload = models.JSONField("Payload")

    status = models.CharField(
        "Status",
        max_length=20,
        choices=EVENT_STATUS_CHOICES,
        default="received",
    )
    error_message = models.TextField("Error Message", blank=True)

    created_at = models.DateTimeField("Created At", auto_now_add=True)
    processed_at = models.DateTimeField("Processed At", null=True, blank=True)

    class Meta:
        verbose_name = "Stripe Event Log"
        verbose_name_plural = "Stripe Event Logs"
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(fields=["event_id"], name="unique_stripe_event_id")
        ]

    def __str__(self):
        return f"{self.event_type} - {self.event_id} ({self.status})"
