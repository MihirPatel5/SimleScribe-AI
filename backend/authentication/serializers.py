"""Serializers for the authentication app."""

import re

from django.contrib.sessions.models import Session
from django.db import connection
from django.utils import timezone
from django_tenants.utils import get_public_schema_name
from rest_framework import serializers
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer
from tenants.models import Tenant
from tenants.utils import validate_subdomain

from .models import User


class UserSerializer(serializers.ModelSerializer):
    """Serializer for the User model."""

    class Meta:
        """Meta class for UserSerializer."""

        # pylint: disable=too-few-public-methods
        model = User
        fields = (
            "id",
            "username",
            "email",
            "full_name",
            "preferred_salutation",
            "dentist_category",
            "home_address",
            "mobile_phone_number",
            "is_mobile_verified",
            "is_email_verified",
        )


class AdminUserSerializer(serializers.ModelSerializer):
    """
    Serializer for admin to manage users.
    """

    class Meta:
        model = User
        fields = (
            "id",
            "full_name",
            "email",
            "preferred_salutation",
            "role",
            "status",
            "mobile_phone_number",
            "is_superuser",
            "password",
        )
        read_only_fields = ("id", "is_superuser")
        extra_kwargs = {"password": {"write_only": True}}

    def get_fields(self, *args, **kwargs):
        fields = super().get_fields(*args, **kwargs)
        user = self.context["request"].user

        # Only super admins can edit the 'role' field.
        if not user.is_superuser:
            fields["role"].read_only = True

        return fields

    def create(self, validated_data):
        # Ensure only super admins can create other admins.
        user = self.context["request"].user
        if (
            "role" in validated_data
            and validated_data["role"] != "User"
            and not user.is_superuser
        ):
            raise serializers.ValidationError(
                {"role": "You do not have permission to create admin users."}
            )

        password = validated_data.pop("password", None)
        instance = self.Meta.model(**validated_data)

        # Default username to email so admin-created accounts can log in with email.
        if not instance.username:
            instance.username = instance.email

        # Make sure Super Admin role is also a Django superuser.
        if instance.role == "Super Admin":
            instance.is_superuser = True
            instance.is_staff = True

        if instance.status != "Active":
            instance.is_active = False
        if password:
            instance.set_password(password)
        instance.save()
        return instance

    def update(self, instance, validated_data):  # pylint: disable = too-many-locals
        """Update user and bump token_version on sensitive changes.

        Sensitive changes:
        - role (for non-superadmins we block changes)
        - email / username
        - password
        - status / is_active

        When any of these change we:
        - delete all Django Session rows for that user (session auth)
        - increment token_version so all existing JWTs are treated as revoked
        """

        request_user = self.context["request"].user

        # Prevent non-superadmins from escalating privileges
        if "role" in validated_data and not request_user.is_superuser:
            if instance.role != validated_data["role"]:
                raise serializers.ValidationError(
                    {"role": "You do not have permission to change user roles."}
                )

        # Track sensitive changes
        password = validated_data.pop("password", None)
        password_changed = bool(password)
        if password_changed:
            instance.set_password(password)

        status_changed = False
        if "status" in validated_data:
            new_is_active = validated_data["status"] == "Active"
            status_changed = instance.is_active != new_is_active
            instance.is_active = new_is_active

        old_email = instance.email
        old_role = instance.role

        if "email" in validated_data:
            instance.username = validated_data["email"]

        user_obj = super().update(instance, validated_data)

        email_changed = (
            "email" in validated_data and validated_data["email"] != old_email
        )
        role_changed = "role" in validated_data and validated_data["role"] != old_role
        should_invalidate = (
            email_changed or password_changed or status_changed or role_changed
        )

        if should_invalidate:
            # Invalidate Django sessions for this user
            now = timezone.now()
            for session in Session.objects.filter(expire_date__gt=now):
                data = session.get_decoded()
                if data.get("_auth_user_id") == str(user_obj.id):
                    session.delete()

            # Bump token_version to revoke all existing JWTs for this user
            user_obj.token_version = (user_obj.token_version or 0) + 1
            user_obj.save(update_fields=["token_version"])

        return user_obj


class AdminTokenObtainPairSerializer(TokenObtainPairSerializer):
    """Custom token obtain pair serializer to add admin claims."""

    @classmethod
    def get_token(cls, user):
        token = super().get_token(user)
        token["is_superuser"] = user.is_superuser
        token["role"] = user.role
        token["token_version"] = getattr(user, "token_version", 0)
        return token


class LoginSerializer(serializers.Serializer):
    """Serializer for user login, validating email and password."""

    email = serializers.EmailField()
    password = serializers.CharField(write_only=True)
    recaptcha_token = serializers.CharField(
        write_only=True, required=False, allow_null=True, allow_blank=True
    )


class PasswordResetRequestSerializer(serializers.Serializer):
    """Serializer for requesting a password reset email."""

    email = serializers.EmailField(required=True)


class PasswordResetConfirmSerializer(serializers.Serializer):
    """Serializer for setting a new password."""

    password = serializers.CharField(write_only=True, required=True)
    password_confirm = serializers.CharField(write_only=True, required=True)
    otp = serializers.CharField(write_only=True, required=True)

    def validate(self, attrs):
        """Check that the two password entries match."""
        if attrs["password"] != attrs["password_confirm"]:
            raise serializers.ValidationError(
                {"password": "Password fields didn't match."}
            )
        # Django's password validators can be run here for strength checks
        return attrs


class UserProfileSerializer(serializers.ModelSerializer):
    """Serializer for the user's profile, allowing updates to non-sensitive fields."""

    # Read-only tenant subscription fields, derived from the current schema's Tenant
    tenant_subscription_status = serializers.SerializerMethodField(read_only=True)
    tenant_subscription_plan = serializers.SerializerMethodField(read_only=True)
    tenant_subscription_renews_at = serializers.SerializerMethodField(read_only=True)
    tenant_trial_days_remaining = serializers.SerializerMethodField(read_only=True)

    class Meta:
        model = User
        fields = [
            "id",
            "username",
            "email",
            "mobile_phone_number",
            "full_name",
            "preferred_salutation",
            "dentist_category",
            "home_address",
            "role",
            "is_staff",
            "is_superuser",
            "subscription_active",
            # Tenant-level subscription metadata (read-only)
            "tenant_subscription_status",
            "tenant_subscription_plan",
            "tenant_subscription_renews_at",
            "tenant_trial_days_remaining",
        ]
        read_only_fields = [
            "id",
            "email",
            "role",
            "is_staff",
            "is_superuser",
            "subscription_active",
            "tenant_subscription_status",
            "tenant_subscription_plan",
            "tenant_subscription_renews_at",
            "tenant_trial_days_remaining",
        ]

    def validate_mobile_phone_number(self, value):
        """Ensure the mobile number is unique across users, excluding the current user.

        This allows users to change their own mobile number while preventing
        duplicates that would violate the model's unique constraint.
        """

        if not value:
            return value

        # Prefer the instance (for updates); fall back to the authenticated user
        current_user = (
            getattr(self, "instance", None) or self.context.get("request").user
        )

        if (
            User.objects.exclude(pk=current_user.pk)
            .filter(mobile_phone_number=value)
            .exists()
        ):
            raise serializers.ValidationError("This mobile number is already in use.")

        return value

    # --- Tenant subscription helpers --- #

    def _get_current_tenant(self):
        """Return the Tenant for the current schema, or None.

        The profile API is called from a specific tenant domain (schema). We
        look up the corresponding Tenant in the public schema using the
        current connection.schema_name. If we're on the public schema, we
        return None.
        """

        schema_name = getattr(connection, "schema_name", None)
        public_schema = get_public_schema_name()

        if not schema_name or schema_name == public_schema:
            return None

        try:
            return Tenant.objects.get(schema_name=schema_name)
        except Tenant.DoesNotExist:  # pragma: no cover - defensive
            return None

    def get_tenant_subscription_status(self, obj):  # pylint: disable=unused-argument
        tenant = self._get_current_tenant()
        return tenant.subscription_status if tenant else None

    def get_tenant_subscription_plan(self, obj):  # pylint: disable=unused-argument
        tenant = self._get_current_tenant()
        return tenant.subscription_plan or None if tenant else None

    def get_tenant_subscription_renews_at(self, obj):  # pylint: disable=unused-argument
        tenant = self._get_current_tenant()
        if tenant and tenant.current_period_end:
            # Return ISO 8601 string so the frontend can format it nicely.
            return tenant.current_period_end.isoformat()
        return None

    def get_tenant_trial_days_remaining(self, obj):  # pylint: disable=unused-argument
        """Return remaining trial days for the current tenant, if any.

        This delegates to Tenant.trial_days_remaining so the frontend can
        implement free-trial countdown behaviour without needing to know
        the underlying date math.
        """

        tenant = self._get_current_tenant()
        return tenant.trial_days_remaining if tenant else None


class RegisterSerializer(serializers.ModelSerializer):
    """Serializer for user registration."""

    password = serializers.CharField(
        write_only=True, required=True, style={"input_type": "password"}
    )
    role = serializers.ChoiceField(choices=User.ROLE_CHOICES, default="User")

    class Meta:
        """Meta class for RegisterSerializer."""

        # pylint: disable=too-few-public-methods
        model = User
        fields = (
            "username",
            "password",
            "email",
            "full_name",
            "preferred_salutation",
            "dentist_category",
            "home_address",
            "mobile_phone_number",
            "role",
        )

    def validate(self, attrs):
        """Check that mobile number is provided for non-admin users."""
        if attrs.get("role", "User") == "User" and not attrs.get("mobile_phone_number"):
            raise serializers.ValidationError(
                {
                    "mobile_phone_number": "Mobile phone number is required for user registration."
                }
            )
        return attrs

    def create(self, validated_data):
        """Create and return a new user."""
        user = User.objects.create(
            username=validated_data["username"],
            email=validated_data["email"],
            full_name=validated_data["full_name"],
            preferred_salutation=validated_data.get("preferred_salutation"),
            dentist_category=validated_data["dentist_category"],
            home_address=validated_data.get("home_address"),
            mobile_phone_number=validated_data.get("mobile_phone_number"),
            role=validated_data["role"],
            status="Inactive",  # Set status to Inactive
        )
        user.set_password(validated_data["password"])
        user.save()
        return user


class TenantSignupSerializer(serializers.Serializer):
    """Serializer for self-service tenant signup (user + tenant in one step).

    This is used by the Django-only registration flow to create:
    - a primary clinic owner (Tenant Admin user)
    - the Tenant organization (schema + metadata)
    - the subdomain mapping

    It does *not* perform creation itself; that is handled by the view
    inside a transaction. This serializer is responsible only for
    validating the incoming payload.
    """

    # User fields
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True, style={"input_type": "password"})
    full_name = serializers.CharField(max_length=255)
    preferred_salutation = serializers.CharField(
        max_length=10, allow_blank=True, required=False
    )
    dentist_category = serializers.ChoiceField(choices=User.DENTIST_CATEGORY_CHOICES)
    home_address = serializers.CharField(allow_blank=True, required=False)
    mobile_phone_number = serializers.CharField(max_length=15)

    # Tenant / clinic fields
    clinic_name = serializers.CharField(max_length=100)
    subdomain = serializers.CharField(max_length=50)
    ahpra_registration_number = serializers.CharField(max_length=50)
    country = serializers.CharField(max_length=100, required=False, allow_blank=True)

    def validate_password(self, value):
        if len(value) < 8:
            raise serializers.ValidationError(
                "Password must be at least 8 characters long."
            )
        if not any(char.isdigit() for char in value):
            raise serializers.ValidationError(
                "Password must contain at least one digit."
            )
        return value

    def validate_email(self, value):
        # We relying on the view's IntegrityError handling to catch duplicates
        # so we don't leak existence info here.
        return value

    def validate_mobile_phone_number(self, value):
        # Remove existence check to prevent enumeration
        return value

    def validate_subdomain(self, value):
        # Check format only, let view handle uniqueness to prevent enumeration

        subdomain = value.lower()
        if not re.match(r"^[a-z0-9-]+$", subdomain):
            raise serializers.ValidationError(
                "Subdomain must contain only lowercase letters, numbers, and hyphens"
            )
        if subdomain.startswith("-") or subdomain.endswith("-"):
            raise serializers.ValidationError(
                "Subdomain cannot start or end with a hyphen"
            )
        if len(subdomain) < 3 or len(subdomain) > 50:
            raise serializers.ValidationError(
                "Subdomain must be between 3 and 50 characters"
            )

        # Reserved words check (hardcoding some common ones or importing if possible, but keep it simple)
        reserved = [
            "www",
            "api",
            "admin",
            "mail",
            "ftp",
            "blog",
            "support",
            "help",
            "docs",
        ]
        if subdomain in reserved:
            raise serializers.ValidationError("This subdomain is reserved")

        return subdomain

    def validate_ahpra_registration_number(self, value):
        # Basic presence/length check; detailed format rules can be added later
        if not value:
            raise serializers.ValidationError("AHPRA registration number is required.")
        return value

    def validate(self, attrs):  # pylint: disable=arguments-differ
        """Cross-field validation.

        At this stage we mainly rely on field-level validators, but this hook
        is kept for future business rules (e.g. country-specific AHPRA rules).
        """
        # Ensure mobile is always present for clinic owners
        if not attrs.get("mobile_phone_number"):
            raise serializers.ValidationError(
                {"mobile_phone_number": "Mobile phone number is required for signup."}
            )
        return attrs
