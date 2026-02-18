import re
from typing import Dict, List, Optional

from core.models import GenericTerm, NoteTemplate, WorkplaceTermMapping


class TemplateService:
    def __init__(self, workplace: "Workplace"):
        self.workplace = workplace
        self._cache = {}

    def generate_note(self, transcript: str) -> Optional[Dict]:
        """
        Generate a note based on the transcript by:
        1. Finding the best matching template
        2. Extracting relevant terms
        3. Substituting terms with specific products
        4. Generating final content
        """
        try:
            # Find matching template
            template = self._find_matching_template(transcript)
            if not template:
                return None

            # Extract terms from transcript
            terms = self._extract_terms(transcript)

            # Get product mappings
            product_mappings = self._get_product_mappings(terms)

            # Generate final content
            final_content = self._substitute_terms(
                content=template.content, product_mappings=product_mappings
            )

            return {
                "template_name": template.name,
                "content": final_content,
                "terms_used": terms,
                "products_used": list(product_mappings.values()),
            }

        except (ValueError, KeyError) as e:
            return {"error": str(e), "transcript": transcript}

    def _find_matching_template(self, transcript: str) -> Optional[NoteTemplate]:
        """Find the best matching template based on keyword matching"""
        if "templates" not in self._cache:
            self._cache["templates"] = list(NoteTemplate.objects.all())

        max_score = 0
        best_template = None

        for template in self._cache["templates"]:
            score = self._calculate_template_score(template, transcript)
            if score > max_score:
                max_score = score
                best_template = template

        return best_template

    def _calculate_template_score(self, template: NoteTemplate, transcript: str) -> int:
        """Calculate how well a template matches the transcript"""
        score = 0
        transcript_lower = transcript.lower()

        # Check for exact keyword matches
        for keyword in template.keywords:
            if keyword.lower() in transcript_lower:
                score += 1

        # Check for partial matches (e.g., variations of terms)
        for term in self._get_terms_from_template(template):
            if term.lower() in transcript_lower:
                score += 0.5  # Partial match score

        return int(score)

    def _get_terms_from_template(self, template: NoteTemplate) -> List[str]:
        """Extract all terms from template content and keywords"""
        terms = set()

        # Add keywords
        terms.update(template.keywords)

        # Extract terms from content (terms are wrapped in {{}})
        term_pattern = r"\{\{([^\}]+)\}\}"
        matches = re.finditer(term_pattern, template.content)
        for match in matches:
            terms.add(match.group(1))

        return list(terms)

    def _extract_terms(self, transcript: str) -> List[str]:
        """Extract relevant terms from the transcript"""
        terms = []
        transcript_lower = transcript.lower()

        # Get all terms from all templates
        if "all_terms" not in self._cache:
            self._cache["all_terms"] = list(
                GenericTerm.objects.values_list("name", flat=True)
            )

        for term in self._cache["all_terms"]:
            if term.lower() in transcript_lower:
                terms.append(term)

        return terms

    def _get_product_mappings(self, terms: List[str]) -> Dict[str, str]:
        """Get product mappings for the given terms"""
        mappings = {}

        # Get all mappings for this workplace
        if f"mappings_{self.workplace.id}" not in self._cache:
            self._cache[f"mappings_{self.workplace.id}"] = list(
                WorkplaceTermMapping.objects.filter(
                    workplace=self.workplace
                ).select_related("term", "product")
            )

        for mapping in self._cache[f"mappings_{self.workplace.id}"]:
            if mapping.term.name in terms:
                mappings[mapping.term.name] = mapping.product.name

        return mappings

    def _substitute_terms(self, content: str, product_mappings: Dict[str, str]) -> str:
        """Substitute generic terms with specific products in the template content"""
        # First replace all placeholders with actual terms
        term_pattern = r"\{\{([^\}]+)\}\}"
        content = re.sub(
            term_pattern,
            lambda m: product_mappings.get(m.group(1), m.group(0)),
            content,
        )

        # Replace any remaining placeholders with empty strings
        content = re.sub(term_pattern, "", content)

        return content

    def get_available_templates(self) -> List[Dict]:
        """Get all available templates with their keywords"""
        return [
            {
                "id": template.template_id,
                "name": template.name,
                "keywords": template.keywords,
                "required_fields": template.required_fields,
            }
            for template in NoteTemplate.objects.all()
        ]
