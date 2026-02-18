"""
Content formatting, cleanup, and artifact removal.
Ensures clinical notes are properly formatted and clean.
"""

import re
from typing import Dict

from .constants import TEMPLATE_ARTIFACTS
from .name_formatters import format_section_name
from .utils import safe_strip


def remove_prompts(content: str) -> str:
    """
    Remove [PROMPT: ...] tags and [TOOLTIP_ONLY] metadata tags from template content.
    """
    # Remove PROMPT tags
    content = re.sub(r"\s*\[PROMPT:[^\]]+\]\s*", "", content, flags=re.DOTALL)
    # Remove TOOLTIP_ONLY tags (metadata only, should never appear in clinical notes)
    content = re.sub(r"\s*\[TOOLTIP_ONLY\]\s*", "", content, flags=re.IGNORECASE)
    return content


def cleanup_template_artifacts(content: str) -> str:
    """
    Remove remaining template syntax artifacts.
    """
    if not content:
        return content

    # Remove various template artifacts
    for artifact in TEMPLATE_ARTIFACTS:
        content = re.sub(artifact, "", content, flags=re.IGNORECASE)

    # Remove stray brackets
    content = re.sub(r"\s*\]\s*(?=\n)", "", content)
    content = re.sub(r"\s*\]$", "", content, flags=re.MULTILINE)

    # Remove lines that are just artifacts
    lines = content.split("\n")
    cleaned_lines = []
    for line in lines:
        stripped = safe_strip(line)
        if not stripped or not re.match(r"^\[[A-Z_]", stripped):
            cleaned_lines.append(line)

    return "\n".join(cleaned_lines)


def format_final_note(content: str) -> str:
    """
    Format the final note with proper spacing and structure.
    Preserve section headers and maintain proper clinical note formatting.
    """
    if not content or not safe_strip(content):
        return ""

    # Remove excessive whitespace but preserve structure
    content = re.sub(r"\n\s*\n\s*\n+", "\n\n", content)
    content = re.sub(r"[ \t]+", " ", content)  # Only collapse spaces/tabs, not newlines
    content = safe_strip(content)

    # Ensure proper bullet formatting
    content = re.sub(r"\n\s*-\s*", "\n- ", content)

    # Ensure proper sentence spacing
    content = re.sub(r"\.(\w)", r". \1", content)

    # Handle incomplete sentences
    if content.endswith("- ") or content.endswith("Generalised"):
        lines = content.split("\n")
        if lines and (
            safe_strip(lines[-1]) == "-" or safe_strip(lines[-1]) == "Generalised"
        ):
            lines = lines[:-1]
        content = "\n".join(lines)

    # Add spacing between sections
    lines = content.split("\n")
    formatted_lines = []

    for i, line in enumerate(lines):
        line = safe_strip(line)
        if not line:
            formatted_lines.append("")
            continue

        # Detect section headers (all caps, short, no leading punctuation)
        is_section_header = (
            line
            and not line.startswith("-")
            and not line.startswith("•")
            and len(line.split()) <= 6
            and any(c.isupper() for c in line)
            and not line.endswith(".")
            and not line.startswith("The ")
            and not line.startswith("Based on")
        )

        # Add spacing before section headers
        if (
            is_section_header
            and i > 0
            and formatted_lines
            and formatted_lines[-1] != ""
        ):
            formatted_lines.append("")

        formatted_lines.append(line)

    # Return properly formatted content with preserved headers
    return safe_strip("\n".join(formatted_lines))


def generate_section_headers(selected_options: Dict[str, str]) -> str:
    """
    Generate section headers showing selected keyword values.
    Creates output like: "CLEANING INSTRUMENTS: Ultrasonic scaler"

    Args:
        selected_options: Dictionary mapping section names to selected content

    Returns:
        Formatted string of section headers
    """

    if not selected_options:
        return ""

    headers = []

    # Use tracked selected options
    for section_name, selected_content in selected_options.items():
        # Format section name to be user-friendly
        formatted_section = format_section_name(section_name)

        # Create the header entry with proper formatting
        header_entry = f"{formatted_section}: {selected_content}"
        headers.append(header_entry)

    return "\n".join(headers)
