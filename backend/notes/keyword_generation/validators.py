"""
Content validation utilities for template processing.
"""

import re
from typing import Dict

from .constants import (
    EMPTY_CONTENT_PATTERNS,
    OPTION_ID_PATTERN,
    OPTION_IF_PATTERN,
    SELECT_ONE_PATTERN,
    TOOTH_CHART_KEYWORDS,
    TOOTH_ID_PATTERNS,
)
from .tooltip_handler import is_tooltip_only_option
from .utils import safe_strip


def is_empty_content(content: str) -> bool:
    """
    Check if content is essentially empty or placeholder text.
    Returns True if content should be considered as having no meaningful content.
    """
    if not content or not safe_strip(content):
        return True

    # Remove common placeholder patterns
    cleaned_content = safe_strip(content).lower()

    # Check for exact matches or very close matches
    for pattern in EMPTY_CONTENT_PATTERNS:
        if cleaned_content in {pattern, f"- {pattern}"}:
            return True

    # Check for very generic short content
    if len(cleaned_content) < 5:
        return True

    # Check for content that's just punctuation or whitespace
    if re.match(r"^[\s\-\.\,\;\:\!\?]*$", cleaned_content):
        return True

    return False


def check_section_has_selected_options(  # pylint: disable=too-many-branches, too-many-locals
    section_content: str,
    keyword_selections: Dict[str, bool],
    template_content: str = "",
) -> bool:
    """
    Check if any options within a section are actually selected and not tooltip-only.
    Returns True only if at least one option within the section is selected and not tooltip-only.
    """
    if not safe_strip(section_content):
        return False

    # Check SELECT_ONE blocks
    select_one_matches = re.findall(
        SELECT_ONE_PATTERN, section_content, flags=re.DOTALL
    )

    for select_one_match in select_one_matches:
        # Find all OPTION_IF blocks within this SELECT_ONE
        option_matches = re.findall(
            OPTION_IF_PATTERN, select_one_match, flags=re.DOTALL
        )

        for option_header, _ in option_matches:
            # Extract OPTION_ID if present
            option_id_match = re.search(OPTION_ID_PATTERN, option_header)
            if option_id_match:
                option_id = option_id_match.group(1)
                if keyword_selections.get(option_id, False):
                    # Check if this option is tooltip-only
                    if template_content and is_tooltip_only_option(
                        option_id, template_content
                    ):
                        continue  # Skip tooltip-only options
                    return True

            # Extract keywords for matching
            clean_header = safe_strip(re.sub(r"\[[^\]]*\]", "", option_header))
            keywords = [
                safe_strip(k).strip("\"'")
                for k in clean_header.split(",")
                if safe_strip(k)
            ]

            # Check if any keyword matches selected options
            for keyword in keywords:
                if keyword and keyword_selections.get(keyword, False):
                    # Check if this option is tooltip-only
                    if template_content and is_tooltip_only_option(
                        keyword, template_content
                    ):
                        continue  # Skip tooltip-only options
                    return True

    # Check standalone OPTION_IF blocks (not within SELECT_ONE)
    standalone_option_matches = re.findall(
        OPTION_IF_PATTERN, section_content, flags=re.DOTALL
    )

    for option_header, _ in standalone_option_matches:
        # Skip if this option is within a SELECT_ONE block
        if "[SELECT_ONE]" in section_content and "[OPTION_IF:" in section_content:
            # Find the position of this option relative to SELECT_ONE blocks
            option_pos = section_content.find(option_header)
            select_one_start = section_content.rfind("[SELECT_ONE]", 0, option_pos)
            select_one_end = section_content.find("[/SELECT_ONE]", option_pos)

            if (
                select_one_start != -1
                and select_one_end != -1
                and select_one_start < option_pos < select_one_end
            ):
                continue  # Skip this option as it's within a SELECT_ONE block

        # Extract OPTION_ID if present
        option_id_match = re.search(OPTION_ID_PATTERN, option_header)
        if option_id_match:
            option_id = option_id_match.group(1)
            if keyword_selections.get(option_id, False):
                # Check if this option is tooltip-only
                if template_content and is_tooltip_only_option(
                    option_id, template_content
                ):
                    continue  # Skip tooltip-only options
                return True

        # Extract keywords for matching
        clean_header = safe_strip(re.sub(r"\[[^\]]*\]", "", option_header))
        keywords = [
            safe_strip(k).strip("\"'") for k in clean_header.split(",") if safe_strip(k)
        ]

        # Check if any keyword matches selected options
        for keyword in keywords:
            if keyword and keyword_selections.get(keyword, False):
                # Check if this option is tooltip-only
                if template_content and is_tooltip_only_option(
                    keyword, template_content
                ):
                    continue  # Skip tooltip-only options
                return True

    return False


def validate_conditional_sections(sections, template_content):
    """
    Validate that conditional sections are properly parsed.
    Returns True if any conditional sections were found.
    """
    conditional_count = sum(1 for s in sections if s.get("is_conditional"))

    # Count INCLUDE_IF_ANY blocks that actually contain SECTION_NAME blocks
    include_pattern = r"\[INCLUDE_IF_ANY:\s*([^\]]+)\](.*?)\[/INCLUDE_IF_ANY\]"
    section_pattern = r"\[SECTION_NAME:\s*([^\]]+)\](.*?)\[/SECTION_NAME\]"

    blocks_with_sections = 0
    for match in re.finditer(include_pattern, template_content, re.DOTALL):
        block_content = match.group(2)
        if re.search(section_pattern, block_content, re.DOTALL):
            blocks_with_sections += 1

    return conditional_count > 0


def is_tooth_chart_section(section_content: str, section_name: str) -> bool:
    """
    Detect if a section is a tooth chart section based on content patterns.
    Only returns True for sections that are actual tooth selection charts.
    """

    # First, check for explicit tooth chart section names
    section_name_lower = section_name.lower()
    if any(keyword in section_name_lower for keyword in TOOTH_CHART_KEYWORDS):
        return True

    # Check if section content contains actual tooth number patterns
    option_if_matches = re.findall(r"\[OPTION_IF:\s*([^\]]+)\]", section_content)

    if len(option_if_matches) >= 8:  # Tooth chart sections have many tooth options
        tooth_count = 0
        for option_header in option_if_matches:
            # Check for explicit tooth number patterns in option headers
            if re.search(r"Tooth\s*#?\s*\d+", option_header, re.IGNORECASE):
                tooth_count += 1

        # If more than 70% of options contain tooth patterns, it's likely a tooth chart
        if tooth_count >= len(option_if_matches) * 0.7:
            return True

    # Check for tooth ID patterns in OPTION_ID tags
    tooth_id_count = 0
    for pattern in TOOTH_ID_PATTERNS:
        # Look for tooth IDs that are standalone
        matches = re.findall(pattern, section_content)
        for match in matches:
            # Check if this is a standalone tooth ID
            if re.search(rf'\[OPTION_ID:\s*"{match}"\]', section_content):
                tooth_id_count += 1

    # If there are many standalone tooth ID patterns, it's likely a tooth chart
    if tooth_id_count >= 8:
        return True

    return False
