"""
Product resolution for template placeholders.
Retrieves product options based on workplace preferences and generic terms.
"""

from typing import Any, Dict, List

from ..utils import safe_strip


def get_product_options_for_placeholder(  # pylint: disable=too-many-locals, too-many-branches
    placeholder_name: str, workplace, template_id=None
) -> List[Dict[str, Any]]:
    """
    Get product options for a given placeholder using direct term mapping.

    Resolution flow:
    1. Match placeholder with template's generic_terms
    2. Lookup in GenericTerm database
    3. Get products from WorkplaceTermMapping

    Args:
        placeholder_name: Name of the placeholder (e.g., "prophy_paste_product")
        workplace: User's workplace object
        template_id: Optional template ID for generic term mapping

    Returns:
        List of product dictionaries with name, manufacturer, is_default, etc.
    """
    if not workplace:
        return []

    try:  # pylint: disable=too-many-nested-blocks
        from core.models import (  # pylint: disable=import-outside-toplevel
            NoteTemplate,
            WorkplaceTermMapping,
        )

        product_options = []
        matching_term_name = None

        # Method 1: Find matching term from template generic_terms
        if template_id:
            try:
                template = NoteTemplate.objects.get(id=template_id)
                if template.generic_terms:
                    # Parse generic terms from template
                    generic_term_names = []
                    for term in (
                        safe_strip(template.generic_terms).replace("\n", ",").split(",")
                    ):
                        term = safe_strip(term)
                        if term:
                            generic_term_names.append(term)

                    # Find matching term for current placeholder
                    for term_name in generic_term_names:
                        # Exact match
                        if term_name.lower() == placeholder_name.lower():
                            matching_term_name = term_name
                            break
                        # Match without _product suffix
                        term_base = term_name.lower().replace("_product", "")
                        placeholder_base = placeholder_name.lower().replace(
                            "_product", ""
                        )
                        if term_base == placeholder_base:
                            matching_term_name = term_name
                            break

            except NoteTemplate.DoesNotExist:
                pass

        # Method 2: If no matching term found, check if generic term exists in database
        if not matching_term_name:
            from core.models import (  # pylint: disable=import-outside-toplevel
                GenericTerm,
            )

            try:
                GenericTerm.objects.get(name__iexact=placeholder_name)
                matching_term_name = placeholder_name
            except GenericTerm.DoesNotExist:
                return []  # Return empty list if no generic term exists

        # Method 3: Get products using the term mapping logic
        if matching_term_name:
            # Get term mappings for this workplace and term name (case-insensitive)
            term_mappings = (
                WorkplaceTermMapping.objects.filter(
                    workplace=workplace, term__name__iexact=matching_term_name
                )
                .select_related("term", "product", "product__manufacturer")
                .order_by("-is_default", "product__name")
            )

            for mapping in term_mappings:
                if mapping.product:
                    product_options.append(
                        {
                            "name": mapping.product.name,
                            "manufacturer": getattr(
                                mapping.product.manufacturer, "name", "Unknown"
                            ),
                            "is_default": mapping.is_default,
                            "mapping_id": mapping.id,
                            "generic_term": mapping.term.name,
                            "description": getattr(mapping.product, "description", ""),
                            "placeholder_name": matching_term_name,
                        }
                    )
        return product_options

    except Exception:  # pylint: disable=broad-exception-caught
        return []
