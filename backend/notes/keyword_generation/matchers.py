"""
Keyword and semantic matching logic for template processing.
"""

import re
from typing import Dict

from .constants import DENTAL_TERMINOLOGY_MAPPINGS, SEMANTIC_KEYWORD_GROUPS
from .utils import safe_strip


def camel_to_snake(name: str) -> str:
    """Convert CamelCase to snake_case"""
    s1 = re.sub("(.)([A-Z][a-z]+)", r"\1_\2", name)
    return re.sub("([a-z0-9])([A-Z])", r"\1_\2", s1).lower()


def snake_to_camel(name: str) -> str:
    """Convert snake_case to CamelCase"""
    components = name.split("_")
    return "".join(word.capitalize() for word in components)


def keys_match(  # pylint: disable=too-many-return-statements
    placeholder: str, input_key: str
) -> bool:  # pylint: disable=too-many-return-statements
    """
    Check if placeholder and input key are similar enough to match.
    Handles case-insensitivity, underscores, and dental terminology.
    """
    # Normalize both keys
    p_norm = safe_strip(placeholder).lower().replace("_", "").replace("-", "")
    k_norm = safe_strip(input_key).lower().replace("_", "").replace("-", "")

    # Direct match
    if p_norm == k_norm:
        return True

    # Check if one contains the other
    if p_norm in k_norm or k_norm in p_norm:
        return True

    # Check dental terminology mappings
    for key, alternatives in DENTAL_TERMINOLOGY_MAPPINGS.items():
        if key in p_norm and any(alt in k_norm for alt in alternatives):
            return True
        if key in k_norm and any(alt in p_norm for alt in alternatives):
            return True

    # CamelCase to snake_case conversion matching
    camel_to_snake_p = camel_to_snake(placeholder)
    snake_to_camel_k = snake_to_camel(input_key)

    if camel_to_snake_p.lower() == input_key.lower():
        return True
    if snake_to_camel_k.lower() == placeholder.lower():
        return True

    return False


def semantic_keyword_match(
    template_keyword: str, keyword_selections: Dict[str, bool]
) -> bool:
    """
    Match keywords semantically for dental procedures.
    Uses predefined semantic groups for common dental terms.
    """
    template_lower = template_keyword.lower()

    # Check if any semantically related keywords are selected
    for semantic_key, related_keys in SEMANTIC_KEYWORD_GROUPS.items():
        if semantic_key in template_lower:
            return any(keyword_selections.get(key, False) for key in related_keys)

    return False


def find_matching_option(
    option_keywords: str,
    option_content: str,
    option_id: str,
    keyword_selections: Dict[str, bool],
) -> str:
    """
    Enhanced option matching logic with priority-based matching.

    Priority:
    1. Direct OPTION_ID match
    2. Fuzzy OPTION_ID match
    3. Keyword matching with semantic logic
    """
    # Priority 1: Direct OPTION_ID match
    if option_id and keyword_selections.get(option_id, False):
        return safe_strip(option_content)

    # Priority 2: Fuzzy OPTION_ID match (handle case differences)
    if option_id:
        for key, selected in keyword_selections.items():
            if selected and keys_match(option_id, key):
                return safe_strip(option_content)

    # Priority 3: Keyword matching with enhanced logic
    clean_header = safe_strip(re.sub(r"\[[^\]]*\]", "", safe_strip(option_keywords)))
    keywords = [
        safe_strip(k).strip("\"'") for k in clean_header.split(",") if safe_strip(k)
    ]

    for keyword in keywords:
        if not keyword:
            continue

        # Direct match
        if keyword_selections.get(keyword, False):
            return safe_strip(option_content)

        # Fuzzy match
        for key, selected in keyword_selections.items():
            if selected and keys_match(keyword, key):
                return safe_strip(option_content)

        # Semantic match for compound keywords
        if semantic_keyword_match(keyword, keyword_selections):
            return safe_strip(option_content)

    return None
