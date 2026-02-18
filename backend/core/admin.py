# Register your models here.
from django.contrib import admin

from .models import (
    Assistant,
    GenericTerm,
    Manufacturer,
    NoteTemplate,
    Patient,
    Product,
    Workplace,
    WorkplaceAccessLog,
)
from .utils import get_current_schema_context, schema_aware_filter


@admin.register(Workplace)
class WorkplaceAdmin(admin.ModelAdmin):
    list_display = [
        "id",
        "name",
        "owner",
        "get_members",
    ]

    def get_members(self, obj):
        return ", ".join([user.email for user in obj.members.all()])

    get_members.short_description = "Members"


@admin.register(Assistant)
class AssistantAdmin(admin.ModelAdmin):
    list_display = [
        "id",
        "name",
        "workplace",
        "created_at",
    ]
    list_filter = ["workplace", "created_at"]
    search_fields = ["name", "workplace__name"]


@admin.register(Patient)
class PatientAdmin(admin.ModelAdmin):
    list_display = [
        "id",
        "patient_name",
        "date_of_birth",
        "workplace",
    ]


@admin.register(WorkplaceAccessLog)
class WorkplaceAccessLogAdmin(admin.ModelAdmin):
    list_display = [
        "id",
        "user",
        "workplace",
        "otp",
        "otp_created_at",
        "last_verified_at",
    ]


@admin.register(NoteTemplate)
class NoteTemplateAdmin(admin.ModelAdmin):
    list_display = [
        "template_name",
        "scope",
        "owner",
        "workplace",
        "is_global_template",
        "schema_context",
    ]
    list_filter = ["scope", "is_global_template", "owner", "workplace"]
    search_fields = ["template_name", "template_content"]

    def get_queryset(self, request):
        """Schema-aware queryset filtering"""
        qs = super().get_queryset(request)
        return schema_aware_filter(qs, request.user)

    def schema_context(self, obj):  # pylint: disable = unused-argument
        """Display current schema context"""
        context = get_current_schema_context()
        return f"{'Public' if context['is_public'] else 'Tenant'} Schema"

    schema_context.short_description = "Schema"

    def save_model(self, request, obj, form, change):
        """Auto-set scope based on schema context"""
        context = get_current_schema_context()

        if context["is_public"]:
            # Public schema - global templates only
            obj.scope = "GLOBAL"
            obj.is_global_template = True
        else:
            # Tenant schema - tenant templates
            if not change:  # New object
                obj.scope = "TENANT"
                obj.is_global_template = False

        super().save_model(request, obj, form, change)

    def get_readonly_fields(self, request, obj=None):
        """Make certain fields readonly based on context"""
        readonly_fields = list(super().get_readonly_fields(request, obj))

        context = get_current_schema_context()
        if context["is_public"]:
            readonly_fields.extend(["parent_global_template_id"])
        else:
            readonly_fields.extend(["is_global_template"])

        return readonly_fields


@admin.register(GenericTerm)
class GenericTermAdmin(admin.ModelAdmin):
    list_display = ["name", "created_at"]
    search_fields = ["name"]


@admin.register(Manufacturer)
class ManufacturerAdmin(admin.ModelAdmin):
    list_display = ["name", "created_at"]
    search_fields = ["name"]


@admin.register(Product)
class ProductAdmin(admin.ModelAdmin):
    list_display = ["name", "display_categories", "manufacturer"]
    list_filter = ["category", "manufacturer"]
    search_fields = ["name"]

    def display_categories(self, obj):
        """
        Create a string for the categories. This is required for ManyToMany fields.
        """
        return ", ".join([category.name for category in obj.categories.all()])

    display_categories.short_description = "Categories"
