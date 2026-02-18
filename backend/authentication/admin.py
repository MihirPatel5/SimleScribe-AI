from django.contrib import admin

from .models import User


@admin.register(User)
class UserAdmin(admin.ModelAdmin):
    list_display = [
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
        "is_active",
        "is_staff",
        "is_superuser",
    ]
    search_fields = ["username", "email", "full_name", "mobile_phone_number"]
    list_filter = [
        "is_active",
        "is_staff",
        "is_superuser",
        "dentist_category",
        "is_mobile_verified",
        "is_email_verified",
    ]
