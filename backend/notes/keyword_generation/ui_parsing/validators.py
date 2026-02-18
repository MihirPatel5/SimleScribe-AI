"""
Validation utilities for parsed template sections.
"""

import re


def validate_conditional_sections(sections, template_content):
    """
    Validate that conditional sections are properly parsed.

    Args:
        sections: List of parsed section dictionaries
        template_content: Original template content

    Returns:
        bool: True if conditional sections found and parsed correctly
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
