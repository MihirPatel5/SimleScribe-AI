from django.contrib import admin

from .models import CustomVocabulary, VocabularyTerm


class VocabularyTermInline(admin.TabularInline):
    model = VocabularyTerm
    extra = 1  # Number of empty forms to display
    search_fields = ["term"]
    verbose_name = "Term"
    verbose_name_plural = "Terms"


@admin.register(CustomVocabulary)
class CustomVocabularyAdmin(admin.ModelAdmin):
    list_display = ("name", "status", "is_active", "term_count", "updated_at")
    list_filter = ("status", "is_active")
    search_fields = ("name", "description")
    inlines = [VocabularyTermInline]

    def term_count(self, obj):
        return obj.terms.count()

    term_count.short_description = "Term Count"


@admin.register(VocabularyTerm)
class VocabularyTermAdmin(admin.ModelAdmin):
    list_display = ("term", "vocabulary", "created_at")
    list_filter = ("vocabulary",)
    search_fields = ("term",)
