"""
Placeholder substitution and text input management.
Handles both bracket [placeholder] and brace {placeholder} formats.
"""

import re
from typing import Dict

from .matchers import keys_match
from .utils import safe_strip


def substitute_text_inputs(content: str, text_inputs: Dict[str, str]) -> str:
    """
    Substitute {placeholder} patterns with values from text_inputs.
    Handles placeholders with spaces, underscores, and alphanumeric characters.
    """
    if not content or not text_inputs:
        return content

    placeholders = re.findall(r"\{([a-zA-Z_][a-zA-Z0-9_ ]*)\}", content)

    for placeholder in placeholders:
        if placeholder in text_inputs and text_inputs[placeholder]:
            # Use safe_strip to normalise any value type (string, list, tuple, etc.)
            value = safe_strip(text_inputs[placeholder])
            content = content.replace(f"{{{placeholder}}}", value)
            continue

        for input_key, input_value in text_inputs.items():
            if input_value:
                # Normalise using safe_strip to handle tuples/lists/strings uniformly
                val = safe_strip(input_value)
                if val and keys_match(placeholder, input_key):
                    content = content.replace(f"{{{placeholder}}}", val)
                    break

    return content


def replace_placeholders(content: str, text_inputs: Dict[str, str]) -> str:
    """
    Replace placeholders like [prophy_paste_product] and {local_anaesthetic_volume}
    with user-provided text inputs.
    """

    def replace_bracket_placeholder(
        match,
    ):  # pylint: disable = too-many-return-statements
        placeholder_name = match.group(1)

        if placeholder_name in {"INFO_SHEET_EMAILED", "INFO_SHEET_HARDCOPY"}:
            return ""

        # Get user input for this placeholder
        user_input = text_inputs.get(placeholder_name, "")
        user_input = safe_strip(user_input)

        if user_input:
            return user_input

        for input_key, input_value in text_inputs.items():
            val = safe_strip(input_value)

            if val:
                if keys_match(placeholder_name, input_key):
                    return val

        # Check for product placeholder fallbacks
        if "_product" in placeholder_name.lower():
            if "prophy" in placeholder_name.lower():
                return "prophylaxis paste"
            if "anaesthetic" in placeholder_name.lower():
                return "local anaesthetic"
            return safe_strip(placeholder_name.replace("_", " ").replace("product", ""))
        return f"[missing: {placeholder_name}]"

    def replace_brace_placeholder(match):
        placeholder_name = match.group(1)
        # Get user input for this placeholder using fuzzy matching
        user_input = text_inputs.get(placeholder_name, "")
        user_input = safe_strip(user_input)

        if user_input:
            return user_input

        for input_key, input_value in text_inputs.items():
            val = safe_strip(input_value)

            if val:
                if keys_match(placeholder_name, input_key):
                    return val

        if "_product" in placeholder_name.lower():
            if "prophy" in placeholder_name.lower():
                return "prophylaxis paste"
            if "anaesthetic" in placeholder_name.lower():
                return "local anaesthetic"
            return safe_strip(placeholder_name.replace("_", " ").replace("product", ""))
        return f"[missing: {placeholder_name}]"

    content = re.sub(
        r"\[([a-zA-Z_][a-zA-Z0-9_ ]*)\]", replace_bracket_placeholder, content
    )
    content = re.sub(
        r"\{([a-zA-Z_][a-zA-Z0-9_ ]*)\}", replace_brace_placeholder, content
    )
    return content


def detect_missed_data(
    final_note: str,
    keyword_selections: Dict[str, bool],
    text_inputs: Dict[str, str],
) -> list:
    """
    Detect unresolved placeholders and missing required data.
    Handles placeholders with spaces, underscores, and alphanumeric characters.
    """
    missed_data = []

    if final_note:
        unresolved_placeholders = re.findall(
            r"\{([a-zA-Z_][a-zA-Z0-9_ ]*)\}", final_note
        )
        missed_data.extend(unresolved_placeholders)

        # Find [missing: placeholder] patterns (complete tags only)
        missing_patterns = re.findall(
            r"\[missing:\s*([a-zA-Z_][a-zA-Z0-9_ ]*)\]", final_note
        )
        missed_data.extend(missing_patterns)

        incomplete_missing = re.findall(
            r"\[missing:\s*([a-zA-Z_][a-zA-Z0-9_ ]*)\s*(?:\n|$)", final_note
        )
        missed_data.extend(incomplete_missing)

    for key, value in text_inputs.items():
        val = safe_strip(value)

        if not val:
            for option_key, is_selected in keyword_selections.items():
                if is_selected and key in option_key:
                    missed_data.append(key)
                    break

    if "[SELECT_ONE]" in final_note or "[/SELECT_ONE]" in final_note:
        missed_data.append("SELECT_ONE")

    if "[SELECT_MULTIPLE]" in final_note or "[/SELECT_MULTIPLE]" in final_note:
        missed_data.append("SELECT_MULTIPLE")

    return list(set(missed_data))  # Remove duplicates
