"""
Tooth chart section detection.
Identifies sections that are tooth selection charts vs regular option sections.
"""

import re


def is_tooth_chart_section(section_content: str, section_name: str) -> bool:
    """
    Detect if a section is a tooth chart section based on content patterns.
    Only returns True for sections that are actual tooth selection charts.

    Args:
        section_content: The content of the section
        section_name: The name/key of the section

    Returns:
        True if this is a tooth chart section, False otherwise
    """
    # First, check for explicit tooth chart section names (created by Template Wizard)
    tooth_chart_keywords = [
        "dental-chart",
        "tooth-chart",
        "multi-select-dental",
        "single-select-dental",
        "teeth-chart",
        "dental_chart",
        "tooth_chart",
    ]

    section_name_lower = section_name.lower()
    if any(keyword in section_name_lower for keyword in tooth_chart_keywords):
        return True

    # Check if section content contains actual tooth number patterns in OPTION_IF blocks
    # Look for patterns like "Tooth #18", "Tooth #17", etc. in option headers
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

    # Check for tooth ID patterns in OPTION_ID tags (more specific)
    # Only look for standalone tooth IDs, not tooth-related condition IDs
    tooth_id_patterns = [
        r"UR[1-8A-E]",  # "UR8", "UR7", "URA", etc.
        r"UL[1-8A-E]",  # "UL8", "UL7", "ULA", etc.
        r"LL[1-8A-E]",  # "LL8", "LL7", "LLA", etc.
        r"LR[1-8A-E]",  # "LR8", "LR7", "LRA", etc.
    ]

    # Count only standalone tooth IDs (not tooth-related condition IDs)
    tooth_id_count = 0
    for pattern in tooth_id_patterns:
        # Look for tooth IDs that are standalone (not part of longer condition names)
        matches = re.findall(pattern, section_content)
        for match in matches:
            # Check if this is a standalone tooth ID by looking at the context
            # It should be in an OPTION_ID tag and not part of a longer condition name
            if re.search(rf'\[OPTION_ID:\s*"{match}"\]', section_content):
                tooth_id_count += 1

    # If there are many standalone tooth ID patterns, it's likely a tooth chart
    if tooth_id_count >= 8:
        return True

    return False
