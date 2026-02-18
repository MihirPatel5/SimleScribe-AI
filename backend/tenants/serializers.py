"""
Serializers for tenant management
"""

import re

from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.core.validators import validate_email
from rest_framework import serializers

from .models import Domain, Tenant, TenantInvitation, TenantUser, WebhookLog

User = get_user_model()


class TenantSerializer(serializers.ModelSerializer):
    """
    Serializer for Tenant model
    """

    primary_domain = serializers.CharField(
        source="primary_domain.domain", read_only=True
    )

    class Meta:
        model = Tenant
        fields = [
            "id",
            "name",
            "description",
            "schema_name",
            "is_active",
            "subscription_status",
            "subscription_plan",
            "ahpra_registration_number",
            "primary_domain",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "schema_name", "created_at", "updated_at"]


class DomainSerializer(serializers.ModelSerializer):
    """
    Serializer for Domain model
    """

    class Meta:
        model = Domain
        fields = ["id", "domain", "is_primary", "tenant"]
        read_only_fields = ["id"]


class TenantUserSerializer(serializers.ModelSerializer):
    """
    Serializer for TenantUser model
    """

    user_email = serializers.CharField(source="user.email", read_only=True)
    user_name = serializers.CharField(source="user.full_name", read_only=True)
    tenant_name = serializers.CharField(source="tenant.name", read_only=True)

    class Meta:
        model = TenantUser
        fields = [
            "id",
            "user",
            "tenant",
            "role",
            "is_primary_admin",
            "can_manage_users",
            "can_manage_settings",
            "can_view_billing",
            "user_email",
            "user_name",
            "tenant_name",
            "invited_at",
            "joined_at",
            "is_active",
        ]
        read_only_fields = [
            "id",
            "user_email",
            "user_name",
            "tenant_name",
            "invited_at",
            "joined_at",
        ]


class TenantInvitationSerializer(serializers.ModelSerializer):
    """
    Serializer for TenantInvitation model
    """

    invited_by_name = serializers.CharField(
        source="invited_by.full_name", read_only=True
    )
    tenant_name = serializers.CharField(source="tenant.name", read_only=True)
    is_expired = serializers.BooleanField(read_only=True)

    class Meta:
        model = TenantInvitation
        fields = [
            "id",
            "tenant",
            "email",
            "role",
            "invited_by",
            "token",
            "is_accepted",
            "expires_at",
            "invited_by_name",
            "tenant_name",
            "is_expired",
            "created_at",
            "accepted_at",
        ]
        read_only_fields = [
            "id",
            "token",
            "invited_by_name",
            "tenant_name",
            "is_expired",
            "created_at",
            "accepted_at",
        ]


class WebhookLogSerializer(serializers.ModelSerializer):
    """
    Serializer for WebhookLog model
    """

    tenant_name = serializers.CharField(source="tenant_created.name", read_only=True)

    class Meta:
        model = WebhookLog
        fields = [
            "id",
            "webhook_type",
            "payload",
            "status",
            "error_message",
            "tenant_created",
            "tenant_name",
            "created_at",
            "processed_at",
        ]
        read_only_fields = ["id", "tenant_name", "created_at"]


class WordPressWebhookSerializer(serializers.Serializer):
    """
    Serializer for WordPress webhook payload validation
    """

    event = serializers.CharField(max_length=100)

    # User data from WordPress
    user = serializers.DictField(child=serializers.CharField())

    # Subscription data
    subscription = serializers.DictField(child=serializers.CharField())

    organization = serializers.DictField(
        child=serializers.CharField(allow_blank=True, required=False)
    )

    def validate_event(self, value):
        """
        Validate that we support this webhook event
        """
        supported_events = [
            "subscription_created",
            "subscription_updated",
            "subscription_cancelled",
            "subscription_renewed",
            "payment_success",
            "payment_failed",
        ]

        if value not in supported_events:
            raise serializers.ValidationError(f"Unsupported event type: {value}")

        return value

    def validate_user(self, value):
        """Validate user data structure from WordPress.

        Required: email, full_name, wp_user_id, password_encrypted
        Optional: phone
        """
        required_fields = ["email", "full_name", "wp_user_id", "password_encrypted"]

        for field in required_fields:
            if field not in value:
                raise serializers.ValidationError(f"Missing required field: {field}")

        # Validate email format
        email = value.get("email")
        if email:

            try:
                validate_email(email)
            except ValidationError:  # pylint: disable = raise-missing-from
                raise serializers.ValidationError(  # pylint: disable = raise-missing-from
                    "Invalid email format"
                )

        # password_encrypted must be a non-empty string
        enc = value.get("password_encrypted")
        if not isinstance(enc, str) or not enc.strip():
            raise serializers.ValidationError(
                "password_encrypted is required and cannot be blank"
            )

        return value

    def validate_organization(self, value):
        """
        Validate organization data structure
        """
        required_fields = ["name"]

        for field in required_fields:
            # Require organization name and ensure it's not empty so we can
            # generate a subdomain when needed.
            if field not in value or not str(value.get(field, "")).strip():
                raise serializers.ValidationError(f"Missing required field: {field}")

        # Normalize and validate subdomain format.
        # WordPress may send a full host or URL (e.g. 'clinic.localhost:5173' or
        # 'https://clinic.localhost/path'). We derive a clean subdomain slug
        # that matches the allowed pattern used elsewhere.
        raw_subdomain = str(value.get("subdomain", "")).strip()

        if raw_subdomain:
            subdomain = raw_subdomain.lower()

            # Strip protocol if present
            if "://" in subdomain:
                subdomain = subdomain.split("://", 1)[1]

            # Strip path part if present
            if "/" in subdomain:
                subdomain = subdomain.split("/", 1)[0]

            # Strip port if present
            if ":" in subdomain:
                subdomain = subdomain.split(":", 1)[0]

            # If a full host is provided, keep only the first label as subdomain
            if "." in subdomain:
                subdomain = subdomain.split(".", 1)[0]
        else:
            # Auto-generate subdomain from organization name when not provided.
            name_source = str(value.get("name", "")).strip().lower()
            subdomain = name_source

        # Replace any remaining invalid characters with hyphens
        subdomain = re.sub(r"[^a-z0-9-]", "-", subdomain)
        # Collapse multiple hyphens
        subdomain = re.sub(r"-+", "-", subdomain)

        # Trim leading/trailing hyphens
        subdomain = subdomain.strip("-")

        if not subdomain or not re.match(r"^[a-z0-9-]+$", subdomain):
            raise serializers.ValidationError(
                "Subdomain must contain only lowercase letters, numbers, and hyphens"
            )

        # Store the normalized subdomain back so downstream code uses it
        value["subdomain"] = subdomain

        # ahpra_registration_number is optional, no validation needed

        return value


class TenantCreationResponseSerializer(serializers.Serializer):
    """
    Serializer for tenant creation response
    """

    status = serializers.CharField()
    tenant_id = serializers.IntegerField()
    schema_name = serializers.CharField()
    domain = serializers.CharField()
    admin_user_id = serializers.IntegerField()
    login_url = serializers.URLField()
    message = serializers.CharField()
