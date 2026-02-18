"""
Tooltip detection and handling for sections and options.
Supports AHPRA compliance by excluding instructional text from clinical notes.
"""

import re
from typing import Any, Dict, Optional


def is_tooltip_only_section(section_name: str, template_content: str) -> bool:
    """
    Check if a section is marked as tooltip-only.

    Args:
        section_name: The section name/ID to check
        template_content: The full template content

    Returns:
        bool: True if section's initial content should be excluded from clinical note
    """
    if not template_content:
        return False

    # Look for TOOLTIP_ONLY markers at section level
    section_pattern = (
        rf'\[SECTION_NAME:\s*"{re.escape(section_name)}"\](.*?)\[/SECTION_NAME\]'
    )
    section_match = re.search(
        section_pattern, template_content, re.IGNORECASE | re.DOTALL
    )

    if section_match:
        section_content = section_match.group(1)

        # CRITICAL: Check if [TOOLTIP_ONLY] appears at SECTION LEVEL only
        # It should be right after [SECTION] or [SECTION_MANDATORY] tags
        # NOT inside option blocks or elsewhere

        # Pattern 1: [SECTION] [TOOLTIP_ONLY]
        if re.search(r"\[SECTION\]\s*\[TOOLTIP_ONLY\]", section_content, re.IGNORECASE):
            return True

        # Pattern 2: [SECTION_MANDATORY] [TOOLTIP_ONLY]
        if re.search(
            r"\[SECTION_MANDATORY\]\s*\[TOOLTIP_ONLY\]", section_content, re.IGNORECASE
        ):
            return True

    return False


def is_tooltip_only_option(
    option_identifier: str,
    template_content: str,
    template_config: Optional[Dict[str, Any]] = None,
) -> bool:
    """
    Check if an option is marked as tooltip-only.

    Args:
        option_identifier: The option ID or keyword to check
        template_content: The full template content
        template_config: Optional template configuration

    Returns:
        bool: True if option body should be excluded from clinical note
    """
    # First check template config if provided
    if template_config:
        options_config = template_config.get("options", {})

        # Check by option ID first
        if option_identifier in options_config:
            option_data = options_config[option_identifier]
            if isinstance(option_data, dict):
                return option_data.get("isTooltipOnly", False)

        # Check by keyword in all options
        for option_data in options_config.items():
            if isinstance(option_data, dict):
                keywords = option_data.get("keywords", [])
                if option_identifier in keywords:
                    return option_data.get("isTooltipOnly", False)

    # Primary check: Look for [TOOLTIP_ONLY] tag in DSL content directly
    if template_content:
        # Split by [OPTION_IF: and check each block
        option_if_blocks = re.split(r"\[OPTION_IF:", template_content)

        for block in option_if_blocks[1:]:  # Skip first split (before any OPTION_IF)
            # Extract the full header line (everything up to the first newline or end of content)
            # The header line contains: "keyword", [OPTION_ID: "id"], [DEFAULT], [TOOLTIP_ONLY], etc.
            # It ends with ']' followed by newline or the content starts
            lines = block.split("\n")
            header = lines[0] if lines else block

            # If the header doesn't end with ], it might be incomplete, so take more
            if not header.endswith("]"):
                # Look for the complete header pattern that ends with ]
                header_match = re.search(r"^([^\n]*\])", block)
                if header_match:
                    header = header_match.group(1)
                else:
                    continue

            # Check if this header contains both the identifier and [TOOLTIP_ONLY]
            # Check by OPTION_ID
            has_option_id = re.search(
                rf'\[OPTION_ID:\s*["\']?{re.escape(option_identifier)}["\']?\s*\]',
                header,
                re.IGNORECASE,
            )

            # Check by keyword (first parameter)
            has_keyword = re.search(
                rf'^[^\]]*["\']?{re.escape(option_identifier)}["\']?',
                header,
                re.IGNORECASE,
            )

            # Check if header has [TOOLTIP_ONLY]
            has_tooltip = "[TOOLTIP_ONLY]" in header

            if (has_option_id or has_keyword) and has_tooltip:
                return True

    return False
