"""
Name and text formatting utilities for clinical notes.
Handles conversion between different naming conventions and formats.
"""

import re
from typing import Dict

from .utils import safe_strip


def format_section_name(section_name: str) -> str:
    """
    Format section name to be user-friendly for display.
    Converts camelCase or snake_case to UPPERCASE READABLE FORMAT.
    """
    # Convert camelCase or snake_case to readable format
    section_name = safe_strip(section_name)
    formatted = re.sub(r"([a-z])([A-Z])", r"\1 \2", section_name)
    formatted = formatted.replace("_", " ")
    return formatted.upper()


def format_option_name(  # pylint: disable=too-many-return-statements, too-many-branches
    option: str, text_inputs: Dict = None
) -> str:
    """
    Convert option IDs like 'cleaning_instruments_ultrasonic' to readable format.
    Handles both camelCase and snake_case naming conventions.
    """
    # Handle camelCase options first
    camel_case_mappings = {
        "AllTeeth": "All teeth",
        "UpperTeeth": "Upper teeth",
        "LowerTeeth": "Lower teeth",
        "MinimalBleeding": "Minimal bleeding",
        "ModerateBleeding": "Moderate bleeding",
        "ProfuseBleeding": "Profuse bleeding",
        "UltrasonicScaler": "Ultrasonic scaler",
        "HandScaler": "Hand scaler",
        "ExcellentCooperation": "Excellent cooperation",
        "GoodCooperation": "Good cooperation",
        "FairCooperation": "Fair cooperation",
    }

    if option in camel_case_mappings:
        return camel_case_mappings[option]

    # Remove common prefixes and suffixes
    cleaned = option.replace("_", " ").replace("-", " ")

    # Handle specific patterns for underscore-separated options
    if "ultrasonic" in cleaned.lower():
        return "Ultrasonic scaler"
    if "minimal" in cleaned.lower() and "bleeding" in cleaned.lower():
        return "Minimal bleeding"
    if "moderate" in cleaned.lower() and "bleeding" in cleaned.lower():
        return "Moderate bleeding"
    if "profuse" in cleaned.lower() and "bleeding" in cleaned.lower():
        return "Profuse bleeding"
    if "excellent" in cleaned.lower() and "cooperation" in cleaned.lower():
        return "Excellent cooperation"
    if "done" in cleaned.lower() or "completed" in cleaned.lower():
        return "Completed"
    if "prophylaxis" in cleaned.lower() and "done" in cleaned.lower():
        return "Completed"
    if "prophy" in cleaned.lower() and "paste" in cleaned.lower():
        # Check if we have the actual product name in text inputs
        if text_inputs and option in text_inputs:
            return text_inputs[option]
        return "Prophy paste product"
    if "declined" in cleaned.lower():
        return "Declined"
    if "all" in cleaned.lower() and "quadrant" in cleaned.lower():
        return "All quadrants"
    if "upper" in cleaned.lower() and "right" in cleaned.lower():
        return "Upper right quadrant"
    if "interproximal" in cleaned.lower():
        return "Interproximal sites"
    if "root" in cleaned.lower() and "planing" in cleaned.lower():
        return "Root planing"
    if "root" in cleaned.lower() and "canal" in cleaned.lower():
        return "Root canal treatment"

    # Capitalize first letter of each word
    return cleaned.title()


def generate_clean_section_header(option_id: str) -> str:
    """
    Generate clean section header from option ID using fully dynamic logic.
    Converts option IDs like 'TeethCleaned' to 'TEETH CLEANED'
    """
    # Clean up the option ID
    option_id = safe_strip(option_id)
    cleaned = option_id.replace("_", " ").replace("-", " ")

    # Split camelCase words by inserting space before uppercase letters
    spaced = re.sub(r"([a-z])([A-Z])", r"\1 \2", cleaned)

    # Convert to uppercase and clean up spacing
    header = safe_strip(" ".join(spaced.split()).upper())

    return header


def extract_section_name_from_context(option_id: str) -> str:
    """
    Extract section name from option ID context.
    Maps common option ID patterns to section names.
    """
    # Map option IDs to section names
    context_mappings = {
        "teeth": "TEETH CLEANED",
        "scal": "SCALING INSTRUMENTS USED",
        "prophy": "PROPHYLAXIS DONE",
        "sensit": "TOOTH SENSITIVITY",
        "bleed": "GINGIVAL BLEEDING",
        "recession": "GUM RECESSION",
        "chart": "GUM CHARTING",
        "referral": "PERIODONTAL REFERRAL",
    }

    option_lower = option_id.lower()
    for key, section_name in context_mappings.items():
        if key in option_lower:
            return section_name

    return format_section_name(option_id)


def extract_category_from_option(option: str) -> str:
    """
    Extract category key from option name using dynamic logic.
    Analyzes the option name to determine its semantic category.
    """
    option_lower = option.lower()

    # Extract the most significant word from the option name
    words = re.split(r"[_\-\s]+", option_lower)
    words = [w for w in words if len(w) > 2]  # Filter out short words

    if not words:
        return option_lower

    # Find the most descriptive word (usually the longest or most specific)
    primary_word = max(words, key=len)

    # Use the primary word as the category, but clean it up
    category = normalize_category_name(primary_word)

    return category


def normalize_category_name(word: str) -> str:
    """
    Normalize a word to be used as a category name using dynamic logic.
    Handles common variations and abbreviations intelligently.
    """
    word = safe_strip(word).lower()

    # Remove common suffixes to get root word
    suffixes_to_remove = ["ing", "ed", "er", "est", "ly", "s"]
    root_word = word
    for suffix in suffixes_to_remove:
        if word.endswith(suffix) and len(word) > len(suffix) + 2:
            root_word = word[: -len(suffix)]
            break

    # Handle compound words by splitting on common separators
    parts = []
    for separator in ["_", "-", " "]:
        if separator in root_word:
            parts = root_word.split(separator)
            break

    if not parts:
        parts = [root_word]

    # Find the most significant part
    significant_part = max(parts, key=lambda x: len(x) if len(x) > 2 else 0)

    # Handle common dental terminology patterns dynamically
    terminology_mappings = {
        "root_canal": ["canal", "endo"],
        "prophylaxis": ["prophy", "clean"],
        "periodontal": ["perio", "gum"],
        "anesthesia": ["anaesth", "anesth", "numb"],
        "teeth": ["quadrant", "teeth", "tooth"],
        "cleaning": ["sonic", "scal", "curette"],
        "bleeding": ["bleed", "hemorrhage"],
        "restoration": ["restor", "fill"],
        "extraction": ["extract", "remov"],
    }

    for category, patterns in terminology_mappings.items():
        if any(pattern in significant_part for pattern in patterns):
            return category

    # Return the most significant part as the normalized category
    return significant_part if len(significant_part) > 2 else word


def generate_category_header(category_key: str) -> str:
    """
    Generate readable header from category key using dynamic logic.
    Converts category names to appropriate uppercase headers.
    """
    # Clean up the category key and convert to readable format
    cleaned = category_key.replace("_", " ").replace("-", " ")

    # Split into words and process each
    words = cleaned.split()
    processed_words = []

    for word in words:
        # Handle special dental terminology
        if word.lower() in ["canal", "root", "treatment", "gingival", "periodontal"]:
            processed_words.append(word.upper())
        elif len(word) > 3:  # Longer words get full uppercase
            processed_words.append(word.upper())
        else:  # Short words might be abbreviations
            processed_words.append(word.upper())

    header = " ".join(processed_words)

    # Add contextual suffixes for clarity
    if any(
        term in category_key.lower() for term in ["treatment", "procedure", "therapy"]
    ):
        if not header.endswith("TREATMENT") and not header.endswith("PROCEDURE"):
            header += " TREATMENT"
    elif any(
        term in category_key.lower() for term in ["instrument", "tool", "equipment"]
    ):
        if not header.endswith("INSTRUMENTS") and not header.endswith("EQUIPMENT"):
            header += " USED"

    return header
