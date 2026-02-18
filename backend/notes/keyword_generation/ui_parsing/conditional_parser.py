"""
Conditional block parsing for UI display.
Extracts all conditional logic (INCLUDE_IF, EXCLUDE_IF, SHOW_IF, HIDE_IF) from templates.
"""

import re
from typing import Dict

from ..constants import OPTION_ID_PATTERN, OPTION_IF_PATTERN, SECTION_NAME_PATTERN
from ..utils import safe_strip


def parse_conditional_blocks(template_content: str) -> Dict:
    """
    Parse all conditional blocks from template content.

    Returns:
        Dictionary with all conditional mappings:
        - include_if_any_sections
        - exclude_if_any_sections
        - include_if_all_sections
        - exclude_if_all_sections
        - include_if_option_sections
        - exclude_if_option_sections
        - show_options_if_sections (option-level)
        - hide_options_if_sections (option-level)
        - show_options_if_any_sections (option-level)
        - hide_options_if_any_sections (option-level)
        - show_options_if_all_sections (option-level)
        - hide_options_if_all_sections (option-level)
    """
    result = {
        "include_if_any_sections": {},
        "exclude_if_any_sections": {},
        "include_if_all_sections": {},
        "exclude_if_all_sections": {},
        "include_if_option_sections": {},
        "exclude_if_option_sections": {},
        "show_options_if_sections": {},
        "hide_options_if_sections": {},
        "show_options_if_any_sections": {},
        "hide_options_if_any_sections": {},
        "show_options_if_all_sections": {},
        "hide_options_if_all_sections": {},
    }

    # Parse section-level conditionals
    _parse_section_conditionals(template_content, result)

    # Parse option-level conditionals
    _parse_option_conditionals(template_content, result)

    return result


def _parse_section_conditionals(
    template_content: str, result: Dict
):  # pylint: disable = too-many-statements, too-many-branches, too-many-locals
    """Parse section-level conditional blocks."""

    # INCLUDE_IF_ANY blocks
    include_any_pattern = r"\[INCLUDE_IF_ANY:\s*([^\]]+?)\](.*?)\[/INCLUDE_IF_ANY\]"
    for match in re.finditer(include_any_pattern, template_content, re.DOTALL):
        conditions = _extract_conditions(match.group(1))
        sections = _extract_sections(match.group(2))
        for section_name in sections:
            result["include_if_any_sections"][section_name] = conditions

    # EXCLUDE_IF_ANY blocks
    exclude_any_pattern = r"\[EXCLUDE_IF_ANY:\s*([^\]]+)\](.*?)\[/EXCLUDE_IF_ANY\]"
    for match in re.finditer(exclude_any_pattern, template_content, re.DOTALL):
        conditions = _extract_conditions(match.group(1))
        sections = _extract_sections(match.group(2))
        for section_name in sections:
            result["exclude_if_any_sections"][section_name] = conditions

    # INCLUDE_IF_ALL blocks - Support multiple sequential tags per section (OR logic between AND groups)
    # Pattern 1: Multiple sequential opening tags with single closing tag
    # Example: [INCLUDE_IF_ALL: "A"] [INCLUDE_IF_ALL: "B"] [SECTION_NAME: "x"] ... [/SECTION_NAME] [/INCLUDE_IF_ALL]
    multiple_all_pattern = (
        r"((?:\[INCLUDE_IF_ALL:\s*[^\]]+\]\s*)+)\[SECTION_NAME:\s*\"([^\"]+)\"\]"
    )

    for match in re.finditer(multiple_all_pattern, template_content, re.DOTALL):
        opening_tags_str = match.group(1)
        section_name = match.group(2)

        # Extract all opening tags
        tag_pattern = r"\[INCLUDE_IF_ALL:\s*([^\]]+)\]"
        for tag_match in re.finditer(tag_pattern, opening_tags_str):
            conditions = _extract_conditions(tag_match.group(1))

            # Initialize as empty list if not exists
            if section_name not in result["include_if_all_sections"]:
                result["include_if_all_sections"][section_name] = []

            existing = result["include_if_all_sections"][section_name]

            # Normalize to list of lists format
            if not isinstance(existing, list):
                result["include_if_all_sections"][section_name] = (
                    [[existing]] if existing else []
                )
                existing = result["include_if_all_sections"][section_name]
            elif len(existing) > 0 and not isinstance(existing[0], list):
                result["include_if_all_sections"][section_name] = [existing]
                existing = result["include_if_all_sections"][section_name]

            # Add new group (avoid duplicates)
            if conditions and conditions not in existing:
                existing.append(conditions)

    # Pattern 2: Traditional single wrapper (backward compatibility)
    include_all_pattern = r"\[INCLUDE_IF_ALL:\s*([^\]]+)\](.*?)\[/INCLUDE_IF_ALL\]"

    # First pass: collect all INCLUDE_IF_ALL blocks and their conditions
    all_include_all_blocks = []
    for match in re.finditer(include_all_pattern, template_content, re.DOTALL):
        conditions = _extract_conditions(match.group(1))
        block_content = match.group(2)
        sections = _extract_sections(block_content)
        all_include_all_blocks.append(
            {"conditions": conditions, "sections": sections, "content": block_content}
        )

    # Second pass: group conditions by section (multiple tags = multiple groups)
    for block in all_include_all_blocks:
        conditions = block["conditions"]
        sections = block["sections"]
        for section_name in sections:
            # Skip if already processed by Pattern 1
            if section_name in result["include_if_all_sections"]:
                continue

            # Initialize as empty list if not exists
            if section_name not in result["include_if_all_sections"]:
                result["include_if_all_sections"][section_name] = []

            existing = result["include_if_all_sections"][section_name]

            # Normalize to list of lists format
            if not isinstance(existing, list):
                result["include_if_all_sections"][section_name] = (
                    [[existing]] if existing else []
                )
                existing = result["include_if_all_sections"][section_name]
            elif len(existing) > 0 and not isinstance(existing[0], list):
                result["include_if_all_sections"][section_name] = [existing]
                existing = result["include_if_all_sections"][section_name]

            # Add new group (avoid duplicates)
            if conditions and conditions not in existing:
                existing.append(conditions)

    # EXCLUDE_IF_ALL blocks
    exclude_all_pattern = r"\[EXCLUDE_IF_ALL:\s*([^\]]+)\](.*?)\[/EXCLUDE_IF_ALL\]"
    for match in re.finditer(exclude_all_pattern, template_content, re.DOTALL):
        conditions = _extract_conditions(match.group(1))
        sections = _extract_sections(match.group(2))
        for section_name in sections:
            result["exclude_if_all_sections"][section_name] = conditions

    # INCLUDE_IF_OPTION blocks
    include_option_pattern = (
        r"\[INCLUDE_IF_OPTION:\s*([^\]]+)\](.*?)\[/INCLUDE_IF_OPTION\]"
    )
    for match in re.finditer(include_option_pattern, template_content, re.DOTALL):
        conditions = _extract_conditions(match.group(1))
        sections = _extract_sections(match.group(2))
        for section_name in sections:
            result["include_if_option_sections"][section_name] = conditions

    # EXCLUDE_IF_OPTION blocks
    exclude_option_pattern = (
        r"\[EXCLUDE_IF_OPTION:\s*([^\]]+)\](.*?)\[/EXCLUDE_IF_OPTION\]"
    )
    for match in re.finditer(exclude_option_pattern, template_content, re.DOTALL):
        conditions = _extract_conditions(match.group(1))
        sections = _extract_sections(match.group(2))
        for section_name in sections:
            result["exclude_if_option_sections"][section_name] = conditions


def _parse_option_conditionals(
    template_content: str, result: Dict
):  # pylint: disable = too-many-statements, too-many-branches, too-many-locals
    """Parse option-level conditional blocks."""

    # SHOW_OPTIONS_IF_OPTION blocks (single condition)
    show_option_pattern = (
        r"\[SHOW_OPTIONS_IF_OPTION:\s*\"([^\"]+)\"\](.*?)\[/SHOW_OPTIONS_IF_OPTION\]"
    )
    for match in re.finditer(show_option_pattern, template_content, re.DOTALL):
        condition = safe_strip(match.group(1))
        option_ids = _extract_option_ids(match.group(2))
        for option_id in option_ids:
            result["show_options_if_sections"][option_id] = [condition]

    # SHOW_OPTIONS_IF_ANY blocks
    show_any_pattern = (
        r"\[SHOW_OPTIONS_IF_ANY:\s*([^\]]+)\](.*?)\[/SHOW_OPTIONS_IF_ANY\]"
    )
    for match in re.finditer(show_any_pattern, template_content, re.DOTALL):
        conditions = _extract_conditions(match.group(1))
        option_ids = _extract_option_ids(match.group(2))
        for option_id in option_ids:
            result["show_options_if_any_sections"][option_id] = conditions

    # SHOW_OPTIONS_IF_ALL blocks - Support multiple sequential tags per option (OR logic between AND groups)
    # Pattern 1: Multiple sequential opening tags with single closing tag
    # Example: [SHOW_OPTIONS_IF_ALL: "A"] [SHOW_OPTIONS_IF_ALL: "B"] [OPTION_IF: ...] ... [/OPTION_IF] [/SHOW_OPTIONS_IF_ALL]
    multiple_show_all_pattern = (
        r"((?:\[SHOW_OPTIONS_IF_ALL:\s*[^\]]+\]\s*)+)(.*?)\[/SHOW_OPTIONS_IF_ALL\]"
    )
    for match in re.finditer(multiple_show_all_pattern, template_content, re.DOTALL):
        opening_tags_str = match.group(1)
        block_content = match.group(2)
        option_ids = _extract_option_ids(block_content)

        # Extract all opening tags
        tag_pattern = r"\[SHOW_OPTIONS_IF_ALL:\s*([^\]]+)\]"
        all_conditions = []
        for tag_match in re.finditer(tag_pattern, opening_tags_str):
            conditions = _extract_conditions(tag_match.group(1))
            if conditions:
                all_conditions.append(conditions)

        # Store multiple AND groups (OR logic between groups)
        if len(all_conditions) > 1:
            for option_id in option_ids:
                if option_id not in result["show_options_if_all_sections"]:
                    result["show_options_if_all_sections"][option_id] = []
                existing = result["show_options_if_all_sections"][option_id]
                # Normalize to list of lists format
                if not isinstance(existing, list):
                    result["show_options_if_all_sections"][option_id] = (
                        [[existing]] if existing else []
                    )
                    existing = result["show_options_if_all_sections"][option_id]
                elif len(existing) > 0 and not isinstance(existing[0], list):
                    result["show_options_if_all_sections"][option_id] = [existing]
                    existing = result["show_options_if_all_sections"][option_id]
                # Add new groups (avoid duplicates)
                for conditions in all_conditions:
                    if conditions not in existing:
                        existing.append(conditions)
        elif len(all_conditions) == 1:
            # Single AND group
            for option_id in option_ids:
                result["show_options_if_all_sections"][option_id] = all_conditions[0]

    # Pattern 2: Traditional single wrapper (backward compatibility)
    show_all_pattern = (
        r"\[SHOW_OPTIONS_IF_ALL:\s*([^\]]+)\](.*?)\[/SHOW_OPTIONS_IF_ALL\]"
    )
    for match in re.finditer(show_all_pattern, template_content, re.DOTALL):
        # Skip if already processed by Pattern 1
        opening_tags_str = match.group(0)
        if re.search(
            r"\[SHOW_OPTIONS_IF_ALL:\s*[^\]]+\]\s*\[SHOW_OPTIONS_IF_ALL:",
            opening_tags_str,
        ):
            continue  # Already handled by Pattern 1

        conditions = _extract_conditions(match.group(1))
        option_ids = _extract_option_ids(match.group(2))
        for option_id in option_ids:
            # Only set if not already set by Pattern 1
            if option_id not in result["show_options_if_all_sections"]:
                result["show_options_if_all_sections"][option_id] = conditions

    # HIDE_OPTIONS_IF_OPTION blocks (single condition)
    hide_option_pattern = (
        r"\[HIDE_OPTIONS_IF_OPTION:\s*\"([^\"]+)\"\](.*?)\[/HIDE_OPTIONS_IF_OPTION\]"
    )
    for match in re.finditer(hide_option_pattern, template_content, re.DOTALL):
        condition = safe_strip(match.group(1))
        option_ids = _extract_option_ids(match.group(2))
        for option_id in option_ids:
            result["hide_options_if_sections"][option_id] = [condition]

    # HIDE_OPTIONS_IF_ANY blocks
    hide_any_pattern = (
        r"\[HIDE_OPTIONS_IF_ANY:\s*([^\]]+)\](.*?)\[/HIDE_OPTIONS_IF_ANY\]"
    )
    for match in re.finditer(hide_any_pattern, template_content, re.DOTALL):
        conditions = _extract_conditions(match.group(1))
        option_ids = _extract_option_ids(match.group(2))
        for option_id in option_ids:
            result["hide_options_if_any_sections"][option_id] = conditions

    # HIDE_OPTIONS_IF_ALL blocks - Support multiple sequential tags per option (OR logic between AND groups)
    # Pattern 1: Multiple sequential opening tags with single closing tag
    multiple_hide_all_pattern = (
        r"((?:\[HIDE_OPTIONS_IF_ALL:\s*[^\]]+\]\s*)+)(.*?)\[/HIDE_OPTIONS_IF_ALL\]"
    )
    for match in re.finditer(multiple_hide_all_pattern, template_content, re.DOTALL):
        opening_tags_str = match.group(1)
        block_content = match.group(2)
        option_ids = _extract_option_ids(block_content)

        # Extract all opening tags
        tag_pattern = r"\[HIDE_OPTIONS_IF_ALL:\s*([^\]]+)\]"
        all_conditions = []
        for tag_match in re.finditer(tag_pattern, opening_tags_str):
            conditions = _extract_conditions(tag_match.group(1))
            if conditions:
                all_conditions.append(conditions)

        # Store multiple AND groups (OR logic between groups)
        if len(all_conditions) > 1:
            for option_id in option_ids:
                if option_id not in result["hide_options_if_all_sections"]:
                    result["hide_options_if_all_sections"][option_id] = []
                existing = result["hide_options_if_all_sections"][option_id]
                # Normalize to list of lists format
                if not isinstance(existing, list):
                    result["hide_options_if_all_sections"][option_id] = (
                        [[existing]] if existing else []
                    )
                    existing = result["hide_options_if_all_sections"][option_id]
                elif len(existing) > 0 and not isinstance(existing[0], list):
                    result["hide_options_if_all_sections"][option_id] = [existing]
                    existing = result["hide_options_if_all_sections"][option_id]
                # Add new groups (avoid duplicates)
                for conditions in all_conditions:
                    if conditions not in existing:
                        existing.append(conditions)
        elif len(all_conditions) == 1:
            # Single AND group
            for option_id in option_ids:
                result["hide_options_if_all_sections"][option_id] = all_conditions[0]

    # Pattern 2: Traditional single wrapper (backward compatibility)
    hide_all_pattern = (
        r"\[HIDE_OPTIONS_IF_ALL:\s*([^\]]+)\](.*?)\[/HIDE_OPTIONS_IF_ALL\]"
    )
    for match in re.finditer(hide_all_pattern, template_content, re.DOTALL):
        # Skip if already processed by Pattern 1
        opening_tags_str = match.group(0)
        if re.search(
            r"\[HIDE_OPTIONS_IF_ALL:\s*[^\]]+\]\s*\[HIDE_OPTIONS_IF_ALL:",
            opening_tags_str,
        ):
            continue  # Already handled by Pattern 1

        conditions = _extract_conditions(match.group(1))
        option_ids = _extract_option_ids(match.group(2))
        for option_id in option_ids:
            # Only set if not already set by Pattern 1
            if option_id not in result["hide_options_if_all_sections"]:
                result["hide_options_if_all_sections"][option_id] = conditions


def _extract_conditions(conditions_str: str):
    """Extract conditions from a condition string."""
    quoted_conditions = re.findall(r'"([^"]+)"', conditions_str)
    unquoted_conditions = re.findall(
        r"\b([A-Za-z_][A-Za-z0-9_]*)\b", re.sub(r'"[^"]*"', "", conditions_str)
    )
    return quoted_conditions + unquoted_conditions


def _extract_sections(block_content: str):
    """Extract section names from block content."""
    section_matches = re.findall(SECTION_NAME_PATTERN, block_content, re.DOTALL)
    return [
        match[0] if isinstance(match, tuple) else match for match in section_matches
    ]


def _extract_option_ids(block_content: str):
    """Extract option IDs from block content."""
    option_ids = []
    option_matches = re.findall(OPTION_IF_PATTERN, block_content, re.DOTALL)
    for option_match in option_matches:
        option_keywords = option_match[0]
        option_id_match = re.search(OPTION_ID_PATTERN, option_keywords)
        if option_id_match:
            option_ids.append(option_id_match.group(1))
        else:
            # If no OPTION_ID, use keywords as identifier
            keywords = safe_strip(option_keywords).replace('"', "")
            if keywords:
                option_ids.append(keywords)
    return option_ids
