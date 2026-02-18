"""
Admin interface for tenant management
"""

from django.contrib import admin
from django_tenants.admin import TenantAdminMixin

from .models import Domain, Tenant, TenantInvitation, TenantUser, WebhookLog


@admin.register(Tenant)
class TenantAdmin(TenantAdminMixin, admin.ModelAdmin):
    """
    Admin interface for Tenant model
    """

    list_display = [
        "name",
        "schema_name",
        "subscription_status",
        "is_active",
        "created_at",
        "primary_domain_url",
    ]
    list_filter = [
        "subscription_status",
        "is_active",
        "subscription_plan",
        "created_at",
    ]
    search_fields = ["name", "schema_name", "wp_user_id"]
    readonly_fields = ["schema_name", "created_at", "updated_at"]

    fieldsets = (
        ("Basic Information", {"fields": ("name", "description", "schema_name")}),
        ("WordPress Integration", {"fields": ("wp_user_id", "wp_subscription_id")}),
        (
            "Subscription Details",
            {"fields": ("subscription_status", "subscription_plan", "is_active")},
        ),
        (
            "Timestamps",
            {"fields": ("created_at", "updated_at"), "classes": ("collapse",)},
        ),
    )

    def primary_domain_url(self, obj):
        """Display primary domain as clickable link"""
        domain = obj.primary_domain
        if domain:
            return f"https://{domain.domain}"
        return "No primary domain"

    primary_domain_url.short_description = "Primary Domain"


@admin.register(Domain)
class DomainAdmin(admin.ModelAdmin):
    """
    Admin interface for Domain model
    """

    list_display = ["domain", "tenant", "is_primary"]
    list_filter = ["is_primary"]
    search_fields = ["domain", "tenant__name"]


@admin.register(TenantUser)
class TenantUserAdmin(admin.ModelAdmin):
    """
    Admin interface for TenantUser model
    """

    list_display = [
        "user_email",
        "tenant_name",
        "role",
        "is_primary_admin",
        "is_active",
        "invited_at",
    ]
    list_filter = ["role", "is_primary_admin", "is_active", "invited_at"]
    search_fields = ["user__email", "user__full_name", "tenant__name"]

    def user_email(self, obj):
        return obj.user.email

    user_email.short_description = "User Email"

    def tenant_name(self, obj):
        return obj.tenant.name

    tenant_name.short_description = "Tenant"


@admin.register(TenantInvitation)
class TenantInvitationAdmin(admin.ModelAdmin):
    """
    Admin interface for TenantInvitation model
    """

    list_display = [
        "email",
        "tenant",
        "role",
        "invited_by",
        "is_accepted",
        "is_expired_status",
        "created_at",
    ]
    list_filter = ["role", "is_accepted", "created_at"]
    search_fields = ["email", "tenant__name", "invited_by__email"]
    readonly_fields = ["token", "created_at", "accepted_at"]

    def is_expired_status(self, obj):
        return obj.is_expired

    is_expired_status.boolean = True
    is_expired_status.short_description = "Expired"


@admin.register(WebhookLog)
class WebhookLogAdmin(admin.ModelAdmin):
    """
    Admin interface for WebhookLog model
    """

    list_display = [
        "webhook_type",
        "status",
        "tenant_created",
        "created_at",
        "processed_at",
        "has_error",
    ]
    list_filter = ["webhook_type", "status", "created_at"]
    search_fields = ["webhook_type", "tenant_created__name"]
    readonly_fields = ["created_at", "processed_at", "payload"]

    fieldsets = (
        ("Basic Information", {"fields": ("webhook_type", "status", "tenant_created")}),
        ("Timing", {"fields": ("created_at", "processed_at")}),
        ("Payload Data", {"fields": ("payload",), "classes": ("collapse",)}),
        ("Error Information", {"fields": ("error_message",), "classes": ("collapse",)}),
    )

    def has_error(self, obj):
        return bool(obj.error_message)

    has_error.boolean = True
    has_error.short_description = "Has Error"

    def get_readonly_fields(self, request, obj=None):
        # Make most fields readonly for existing objects
        if obj:
            return self.readonly_fields + ["webhook_type", "status"]
        return self.readonly_fields
