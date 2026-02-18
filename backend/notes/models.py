from django.db import models


class CustomVocabulary(models.Model):
    STATUS_CHOICES = [
        ("ACTIVE", "Active & Synchronized"),
        ("PROCESSING", "Processing Update"),
        ("INACTIVE", "Inactive"),
    ]

    name = models.CharField(max_length=100, unique=True)
    description = models.TextField(blank=True, null=True)
    is_active = models.BooleanField(
        default=False, help_text="Set to true to use this vocabulary for STT."
    )
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default="INACTIVE")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return self.name

    class Meta:
        verbose_name = "Custom Vocabulary"
        verbose_name_plural = "Custom Vocabularies"


class VocabularyTerm(models.Model):
    vocabulary = models.ForeignKey(
        CustomVocabulary, related_name="terms", on_delete=models.CASCADE
    )
    term = models.CharField(max_length=100)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.term

    class Meta:
        unique_together = ("vocabulary", "term")
        ordering = ["term"]
        verbose_name = "Vocabulary Term"
        verbose_name_plural = "Vocabulary Terms"
