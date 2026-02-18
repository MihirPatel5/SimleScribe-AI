from rest_framework import serializers

from .models import CustomVocabulary, VocabularyTerm


class VocabularyTermSerializer(serializers.ModelSerializer):
    vocabulary = serializers.PrimaryKeyRelatedField(
        queryset=CustomVocabulary.objects.all()
    )

    class Meta:
        model = VocabularyTerm
        fields = ["id", "term", "vocabulary"]


class CustomVocabularySerializer(serializers.ModelSerializer):
    terms = VocabularyTermSerializer(many=True, read_only=True)
    term_count = serializers.IntegerField(source="terms.count", read_only=True)

    class Meta:
        model = CustomVocabulary
        fields = [
            "id",
            "name",
            "description",
            "status",
            "is_active",
            "term_count",
            "terms",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["status", "term_count", "terms", "created_at", "updated_at"]
