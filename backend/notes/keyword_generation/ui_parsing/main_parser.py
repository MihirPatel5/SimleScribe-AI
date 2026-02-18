# pylint: disable=too-many-lines,too-many-statements,too-many-branches,too-many-locals,too-many-nested-blocks
"""
Main template parser for UI keyword selector.
Orchestrates parsing modules to convert template DSL into structured JSON.
"""

import logging
import re
from typing import Any, Dict, List

from ..constants import SECTION_NAME_PATTERN, SURFACES_PATTERN, TOOTH_SURFACES_TAG
from ..utils import safe_strip
from .conditional_parser import parse_conditional_blocks
from .option_extractor import extract_option_blocks
from .product_resolver import get_product_options_for_placeholder

# Import from submodules
from .tooth_chart_detector import is_tooth_chart_section
from .validators import validate_conditional_sections

logger = logging.getLogger(__name__)


def extract_select_one_attributes(tag_with_attrs: str) -> Dict[str, Any]:
    """
    Extract COLUMNS, FLOW, and label attributes from SELECT_ONE tag.

    Args:
        tag_with_attrs: The attribute string from [SELECT_ONE: ...] tag

    Returns:
        Dictionary with 'columns', 'flow', and 'label' keys
    """
    result = {"columns": None, "flow": None, "label": None}
    if not tag_with_attrs:
        return result

    # Extract COLUMNS attribute (COLUMNS="4" or COLUMNS='4')
    col_match = re.search(
        r'COLUMNS\s*=\s*["\'](\d+)["\']', tag_with_attrs, re.IGNORECASE
    )
    if col_match:
        result["columns"] = int(col_match.group(1))

    # Extract FLOW attribute (FLOW="TOP_TO_BOTTOM" or FLOW='LEFT_TO_RIGHT')
    flow_match = re.search(
        r'FLOW\s*=\s*["\']([^"\']+)["\']', tag_with_attrs, re.IGNORECASE
    )
    if flow_match:
        result["flow"] = flow_match.group(1).upper()

    remaining_attrs = tag_with_attrs
    if col_match:
        remaining_attrs = remaining_attrs.replace(col_match.group(0), "", 1)
    if flow_match:
        remaining_attrs = remaining_attrs.replace(flow_match.group(0), "", 1)

    label_match = re.search(r'["\']([^"\']+)["\']', safe_strip(remaining_attrs))
    if label_match:
        potential_label = safe_strip(label_match.group(1))
        if (
            potential_label
            and not potential_label.isdigit()
            and potential_label.upper() not in ("TOP_TO_BOTTOM", "LEFT_TO_RIGHT")
        ):
            result["label"] = potential_label

    return result


def extract_select_multiple_attributes(tag_with_attrs: str) -> Dict[str, Any]:
    """
    Extract COLUMNS, FLOW, and label attributes from SELECT_MULTIPLE tag.

    Args:
        tag_with_attrs: The attribute string from [SELECT_MULTIPLE: ...] tag

    Returns:
        Dictionary with 'columns', 'flow', and 'label' keys
    """
    result = {"columns": None, "flow": None, "label": None}
    if not tag_with_attrs:
        return result

    # Extract COLUMNS attribute (COLUMNS="4" or COLUMNS='4')
    col_match = re.search(
        r'COLUMNS\s*=\s*["\'](\d+)["\']', tag_with_attrs, re.IGNORECASE
    )
    if col_match:
        result["columns"] = int(col_match.group(1))

    # Extract FLOW attribute (FLOW="TOP_TO_BOTTOM" or FLOW='LEFT_TO_RIGHT')
    flow_match = re.search(
        r'FLOW\s*=\s*["\']([^"\']+)["\']', tag_with_attrs, re.IGNORECASE
    )
    if flow_match:
        result["flow"] = flow_match.group(1).upper()

    # Extract Label (quoted string not preceded by =, typically at the end)
    # First, remove COLUMNS and FLOW attributes to find the label
    # This avoids false matches from attribute values
    remaining_attrs = tag_with_attrs
    if col_match:
        remaining_attrs = remaining_attrs.replace(col_match.group(0), "", 1)
    if flow_match:
        remaining_attrs = remaining_attrs.replace(flow_match.group(0), "", 1)

    # Now look for quoted strings in the remaining attributes
    # These should be labels (not attribute values)
    label_match = re.search(r'["\']([^"\']+)["\']', safe_strip(remaining_attrs))
    if label_match:
        potential_label = safe_strip(label_match.group(1))
        # Verify it's not a number (which would be a COLUMNS value) or a flow value
        if (
            potential_label
            and not potential_label.isdigit()
            and potential_label.upper() not in ("TOP_TO_BOTTOM", "LEFT_TO_RIGHT")
        ):
            result["label"] = potential_label

    return result


def parse_template_for_ui(  # pylint: disable = too-many-locals, too-many-branches, too-many-statements
    template_content: str,
    workplace=None,
    template_id=None,
) -> List[
    Dict[str, Any]
]:  # pylint: disable = too-many-locals, too-many-branches, too-many-statements
    """
    Parse template content and extract sections for keyword selection UI.
    Returns structured data with sections, options, and conditional logic.

    Args:
        template_content: Template content to parse
        workplace: User's workplace for product preferences
        template_id: Template ID for generic term-based product mapping

    Returns:
        List of section dictionaries for UI display
    """
    sections = []

    # Use the modular conditional parser instead of inline parsing
    conditionals = parse_conditional_blocks(template_content)

    # Extract all conditional mappings
    include_if_any_sections = conditionals["include_if_any_sections"]
    exclude_if_any_sections = conditionals["exclude_if_any_sections"]
    include_if_all_sections = conditionals["include_if_all_sections"]
    exclude_if_all_sections = conditionals["exclude_if_all_sections"]
    include_if_option_sections = conditionals["include_if_option_sections"]
    exclude_if_option_sections = conditionals["exclude_if_option_sections"]
    show_options_if_sections = conditionals["show_options_if_sections"]
    hide_options_if_sections = conditionals["hide_options_if_sections"]
    show_options_if_any_sections = conditionals["show_options_if_any_sections"]
    hide_options_if_any_sections = conditionals["hide_options_if_any_sections"]
    show_options_if_all_sections = conditionals["show_options_if_all_sections"]
    hide_options_if_all_sections = conditionals["hide_options_if_all_sections"]

    # Find all SECTION_NAME blocks
    section_matches = re.findall(SECTION_NAME_PATTERN, template_content, re.DOTALL)

    for section_name, section_content in section_matches:
        # The section_content already contains the inner content between [SECTION_NAME] tags
        inner_content = safe_strip(section_content)

        # Extract section heading (first line in caps or derive from section name)
        lines = inner_content.split("\n")
        heading = ""

        for line in lines:
            line = safe_strip(line)
            if line and line.isupper() and not line.startswith("["):
                heading = line
                break

        # If no heading found, derive from section name
        if not heading:
            heading = section_name.replace("&", " & ").replace("_", " ").upper()

        # Extract plain section content (for tooltip display)
        # Remove all option blocks and DSL tags to get just the section's initial content.
        # NOTE: Use tempered-dot patterns instead of `.*?` with DOTALL to reduce
        # catastrophic backtracking risk on malformed or very large templates.

        # Matches: [OPTION_IF: ...] ... [/OPTION_IF]
        option_if_block_pattern = (
            r"\[OPTION_IF:[^\]]*\]"  # opening tag with attributes (no closing bracket inside)
            r"(?:(?!\[/OPTION_IF\]).)*"  # any chars that do NOT start the closing tag
            r"\[/OPTION_IF\]"  # closing tag
        )
        plain_content = re.sub(
            option_if_block_pattern, "", inner_content, flags=re.DOTALL
        )

        # Matches: [SELECT_ONE ...] ... [/SELECT_ONE]
        select_one_block_pattern = (
            r"\[SELECT_ONE[^\]]*\]"  # opening tag with optional attributes
            r"(?:(?!\[/SELECT_ONE\]).)*"  # body without the closing tag prefix
            r"\[/SELECT_ONE\]"  # closing tag
        )
        plain_content = re.sub(
            select_one_block_pattern,
            "",
            plain_content,
            flags=re.DOTALL,
        )

        # Matches: [SELECT_MULTIPLE ...] ... [/SELECT_MULTIPLE]
        select_multiple_block_pattern = (
            r"\[SELECT_MULTIPLE[^\]]*\]"  # opening tag with optional attributes
            r"(?:(?!\[/SELECT_MULTIPLE\]).)*"  # body without the closing tag prefix
            r"\[/SELECT_MULTIPLE\]"  # closing tag
        )
        plain_content = re.sub(
            select_multiple_block_pattern,
            "",
            plain_content,
            flags=re.DOTALL,
        )
        plain_content = re.sub(
            r"\[TOOLTIP_ONLY\]", "", plain_content, flags=re.IGNORECASE
        )
        plain_content = re.sub(r"\[SECTION\]", "", plain_content, flags=re.IGNORECASE)
        plain_content = re.sub(r"\[/SECTION\]", "", plain_content, flags=re.IGNORECASE)

        # Filter out lines that are DSL tags, empty, or are the section heading (in CAPS)
        plain_content_lines = []
        for line in plain_content.split("\n"):
            line_stripped = safe_strip(line)
            # Skip empty lines, DSL tags, or the heading itself
            if (
                line_stripped
                and not line_stripped.startswith("[")
                and not (line_stripped.isupper() and line_stripped == heading)
            ):
                plain_content_lines.append(line_stripped)

        plain_content = safe_strip("\n".join(plain_content_lines))

        # Detect if this section is marked as mandatory via [SECTION_MANDATORY]
        is_mandatory_section = bool(
            re.search(r"\[SECTION_MANDATORY\]", inner_content, re.IGNORECASE)
        )

        # Look for SELECT_ONE blocks (find ALL, not just the first one)
        # Updated to handle [SELECT_ONE], [SELECT_ONE: "label"], and [SELECT_ONE: COLUMNS="4", FLOW="TOP_TO_BOTTOM"] formats
        # Pattern captures the full attribute string (everything after SELECT_ONE:)
        # Use tempered-dot to avoid unbounded ".*?" with DOTALL
        select_one_pattern = (
            r"\[SELECT_ONE(?::\s*([^\]]+))?\]"  # group 1: attrs (optional)
            r"((?:(?!\[/SELECT_ONE\]).)*)"  # group 2: body until closing tag
            r"\[/SELECT_ONE\]"
        )
        select_one_matches = re.findall(select_one_pattern, inner_content, re.DOTALL)
        select_one_match = re.search(
            select_one_pattern, inner_content, re.DOTALL
        )  # Keep for backward compatibility
        has_select_one = select_one_match is not None

        select_multiple_pattern = (
            r"\[SELECT_MULTIPLE(?::\s*([^\]]+))?\]"  # group 1: attrs (optional)
            r"((?:(?!\[/SELECT_MULTIPLE\]).)*)"  # group 2: body until closing tag
            r"\[/SELECT_MULTIPLE\]"
        )
        select_multiple_matches = re.findall(
            select_multiple_pattern, inner_content, re.DOTALL
        )
        select_multiple_match = re.search(
            select_multiple_pattern, inner_content, re.DOTALL
        )  # Keep for backward compatibility
        has_select_multiple = (  # pylint: disable = unused-variable
            select_multiple_match is not None
        )  # pylint: disable = unused-variable

        # Check if this section has conditional logic
        conditional_logic = {}
        is_conditional = False

        # Check for INCLUDE_IF_ANY conditions FIRST (more specific)
        if section_name in include_if_any_sections:
            is_conditional = True
            conditions = include_if_any_sections[section_name]
            if conditions:
                # Enhanced conditional logic for parent-child relationships
                conditional_logic = {
                    "show_if_any": conditions,
                    "condition_type": "INCLUDE_IF_ANY",
                    "hide_if_parent_none": True,  # New flag
                }

        # Check for INCLUDE_IF_ALL conditions
        elif section_name in include_if_all_sections:
            is_conditional = True
            conditions_data = include_if_all_sections[section_name]

            # Handle both old format (single list) and new format (list of lists/groups)
            if isinstance(conditions_data, list) and len(conditions_data) > 0:
                if isinstance(conditions_data[0], list):
                    # New format: multiple AND groups (OR logic between groups)
                    conditional_logic = {
                        "show_if_all_groups": conditions_data,
                        "condition_type": "INCLUDE_IF_ALL",
                    }
                else:
                    # Old format: single AND group (backward compatibility)
                    conditional_logic = {
                        "show_if_all": conditions_data,
                        "condition_type": "INCLUDE_IF_ALL",
                    }
            elif conditions_data:
                # Fallback for non-list format (shouldn't happen, but handle gracefully)
                conditional_logic = {
                    "show_if_all": (
                        [conditions_data]
                        if not isinstance(conditions_data, list)
                        else conditions_data
                    ),
                    "condition_type": "INCLUDE_IF_ALL",
                }

        # Check for INCLUDE_IF_OPTION conditions (less specific, fallback)
        elif section_name in include_if_option_sections:
            is_conditional = True
            conditions = include_if_option_sections[section_name]
            conditional_logic["show_if_any"] = conditions
            conditional_logic["condition_type"] = "INCLUDE_IF_OPTION"

        # Check for EXCLUDE_IF_ANY conditions
        elif section_name in exclude_if_any_sections:
            is_conditional = True
            conditions = exclude_if_any_sections[section_name]
            if conditions:
                conditional_logic = {
                    "hide_if_any": conditions,
                    "condition_type": "EXCLUDE_IF_ANY",
                }

        # Check for EXCLUDE_IF_ALL conditions
        elif section_name in exclude_if_all_sections:
            is_conditional = True
            conditions = exclude_if_all_sections[section_name]
            if conditions:
                conditional_logic = {
                    "hide_if_all": conditions,
                    "condition_type": "EXCLUDE_IF_ALL",
                }

        # Check for EXCLUDE_IF_OPTION conditions
        elif section_name in exclude_if_option_sections:
            is_conditional = True
            conditions = exclude_if_option_sections[section_name]
            conditional_logic = {
                "hide_if_any": conditions,
                "condition_type": "EXCLUDE_IF_OPTION",
            }

        # Detect if this is a tooth chart section using helper module
        is_tooth_chart = is_tooth_chart_section(inner_content, section_name)

        # Determine if this is a single-select tooth chart (teeth wrapped in SELECT_ONE)
        is_single_select_tooth_chart = is_tooth_chart and has_select_one

        # Check if this section is marked as tooltip-only
        is_tooltip_only = bool(
            re.search(r"\[TOOLTIP_ONLY\]", inner_content, re.IGNORECASE)
        )

        # Check if this section contains the [TOOTH_SURFACES] tag
        # This tag indicates that tooth number and surface data will be injected during note generation
        has_tooth_surfaces_tag = bool(
            re.search(TOOTH_SURFACES_TAG, inner_content, re.IGNORECASE)
        )

        # Extract SELECT_ONE layout attributes (columns, flow) from first SELECT_ONE block
        # These apply to the entire section if there's only one SELECT_ONE group
        select_one_columns = None
        select_one_flow = None
        select_one_groups = {}

        if select_one_matches:
            # Process all SELECT_ONE blocks to extract their attributes
            for group_index, (attrs_str, _) in enumerate(select_one_matches):
                if attrs_str:
                    attrs = extract_select_one_attributes(safe_strip(attrs_str))
                    if attrs["columns"] is not None or attrs["flow"] is not None:
                        select_one_groups[str(group_index)] = {
                            "columns": attrs["columns"],
                            "flow": attrs["flow"],
                            "label": attrs["label"],
                        }
                        # For backward compatibility, store first group's attributes at section level
                        if group_index == 0:
                            select_one_columns = attrs["columns"]
                            select_one_flow = attrs["flow"]

        # Extract SELECT_MULTIPLE layout attributes (columns, flow) from first SELECT_MULTIPLE block
        # These apply to the entire section if there's only one SELECT_MULTIPLE group
        select_multiple_columns = None
        select_multiple_flow = None
        select_multiple_groups = {}

        if select_multiple_matches:
            # Process all SELECT_MULTIPLE blocks to extract their attributes
            for group_index, (attrs_str, _) in enumerate(select_multiple_matches):
                if attrs_str:
                    attrs = extract_select_multiple_attributes(safe_strip(attrs_str))
                    if attrs["columns"] is not None or attrs["flow"] is not None:
                        select_multiple_groups[str(group_index)] = {
                            "columns": attrs["columns"],
                            "flow": attrs["flow"],
                            "label": attrs["label"],
                        }
                        # For backward compatibility, store first group's attributes at section level
                        if group_index == 0:
                            select_multiple_columns = attrs["columns"]
                            select_multiple_flow = attrs["flow"]

        section_data = {
            "section_key": section_name,
            "section_name": section_name,
            "heading": heading,
            "content": plain_content,  # Plain section content for tooltip display
            "type": "select_one" if has_select_one else "multi_select",
            # New: explicitly expose single-select tooth chart flag for frontend UI logic
            "is_single_select_tooth_chart": is_single_select_tooth_chart,
            "input_type": "radio" if has_select_one else "checkbox",
            "options": [],
            "conditional_logic": conditional_logic,
            "is_conditional": is_conditional,
            "is_mandatory": is_mandatory_section,
            "requires_input": False,
            "has_multiple_select_one_groups": (
                len(select_one_matches) > 1 if select_one_matches else False
            ),
            "is_tooth_chart": is_tooth_chart,
            "isTooltipOnly": is_tooltip_only,
            "has_tooth_surfaces_tag": has_tooth_surfaces_tag,  # Flag for [TOOTH_SURFACES] marker
            # New: Multi-column layout settings (from SELECT_ONE or SELECT_MULTIPLE)
            "columns": select_one_columns or select_multiple_columns,
            "flow": select_one_flow or select_multiple_flow,
            "select_one_groups": select_one_groups if select_one_groups else None,
            "select_multiple_groups": (
                select_multiple_groups if select_multiple_groups else None
            ),
        }

        option_matches = []

        if not is_tooth_chart:  # pylint: disable = too-many-nested-blocks
            if select_one_matches or select_multiple_matches:
                select_one_positions = []
                # Updated pattern to capture full attribute string (including COLUMNS, FLOW, label)
                select_one_full_pattern = (
                    r"\[SELECT_ONE(?::\s*([^\]]+))?\]"  # attrs (optional)
                    r"((?:(?!\[/SELECT_ONE\]).)*)"  # body up to closing tag
                    r"\[/SELECT_ONE\]"
                )
                for match in re.finditer(
                    select_one_full_pattern, inner_content, re.DOTALL
                ):
                    pos = match.start()
                    attrs_str = safe_strip(match.group(1)) if match.group(1) else ""
                    content = match.group(2)  # The content inside SELECT_ONE

                    # Extract attributes (columns, flow, label)
                    attrs = (
                        extract_select_one_attributes(attrs_str) if attrs_str else {}
                    )
                    select_one_positions.append(
                        (
                            pos,
                            content,
                            attrs.get("label"),
                            attrs.get("columns"),
                            attrs.get("flow"),
                        )
                    )

                # Extract SELECT_MULTIPLE blocks with their positions
                select_multiple_positions = []
                select_multiple_full_pattern = (
                    r"\[SELECT_MULTIPLE(?::\s*([^\]]+))?\]"  # attrs (optional)
                    r"((?:(?!\[/SELECT_MULTIPLE\]).)*)"  # body up to closing tag
                    r"\[/SELECT_MULTIPLE\]"
                )
                for match in re.finditer(
                    select_multiple_full_pattern, inner_content, re.DOTALL
                ):
                    pos = match.start()
                    attrs_str = safe_strip(match.group(1)) if match.group(1) else ""
                    content = match.group(2)  # The content inside SELECT_MULTIPLE

                    # Extract attributes (columns, flow, label)
                    attrs = (
                        extract_select_multiple_attributes(attrs_str)
                        if attrs_str
                        else {}
                    )
                    select_multiple_positions.append(
                        (
                            pos,
                            content,
                            attrs.get("label"),
                            attrs.get("columns"),
                            attrs.get("flow"),
                        )
                    )

                # Extract standalone OPTION_IF blocks with their positions
                # Use the same robust extraction function that handles nested brackets
                all_option_blocks = extract_option_blocks(inner_content)
                standalone_blocks = []

                # For each extracted block, find its position in the original content
                for block_tuple in all_option_blocks:
                    if isinstance(block_tuple, tuple):
                        header_text, body_text = block_tuple
                        # Reconstruct the block pattern to find position
                        block_pattern = f"[OPTION_IF:{re.escape(header_text)}]{re.escape(body_text)}[/OPTION_IF]"  # pylint: disable = unused-variable
                        # Search for the block in inner_content
                        search_pattern = (
                            r"\[OPTION_IF:" + re.escape(header_text) + r"\]"
                            r"(?:(?!\[/OPTION_IF\]).)*"
                            r"\[/OPTION_IF\]"
                        )
                        for match in re.finditer(
                            search_pattern, inner_content, re.DOTALL
                        ):
                            match_pos = match.start()
                            # Check if this match is inside any SELECT_ONE or SELECT_MULTIPLE block
                            is_inside_block = False
                            # Check SELECT_ONE blocks
                            for (
                                select_pos,
                                select_content,
                                select_label,
                                _,
                                _,
                            ) in select_one_positions:
                                # Calculate the end position of the SELECT_ONE block
                                label_part = (
                                    f': "{select_label}"' if select_label else ""
                                )
                                select_end = select_pos + len(
                                    f"[SELECT_ONE{label_part}]{select_content}[/SELECT_ONE]"
                                )
                                if select_pos <= match_pos < select_end:
                                    is_inside_block = True
                                    break

                            # Check SELECT_MULTIPLE blocks
                            if not is_inside_block:
                                for (
                                    select_pos,
                                    select_content,
                                    select_label,
                                    _,
                                    _,
                                ) in select_multiple_positions:
                                    # Calculate the end position of the SELECT_MULTIPLE block
                                    label_part = (
                                        f': "{select_label}"' if select_label else ""
                                    )
                                    select_end = select_pos + len(
                                        f"[SELECT_MULTIPLE{label_part}]{select_content}[/SELECT_MULTIPLE]"
                                    )
                                    if select_pos <= match_pos < select_end:
                                        is_inside_block = True
                                        break

                            if not is_inside_block:
                                standalone_blocks.append((match_pos, match.group(0)))
                                break  # Only take first match to avoid duplicates

                # Combine all blocks with their positions
                all_blocks = []

                # Add SELECT_ONE blocks
                for group_index, (
                    pos,
                    select_content,
                    select_label,
                    select_columns,
                    select_flow,
                ) in enumerate(select_one_positions):
                    all_blocks.append(
                        (
                            "select_one",
                            pos,
                            group_index,
                            select_content,
                            select_label,
                            select_columns,
                            select_flow,
                        )
                    )

                # Add SELECT_MULTIPLE blocks
                for group_index, (
                    pos,
                    select_content,
                    select_label,
                    select_columns,
                    select_flow,
                ) in enumerate(select_multiple_positions):
                    all_blocks.append(
                        (
                            "select_multiple",
                            pos,
                            group_index,
                            select_content,
                            select_label,
                            select_columns,
                            select_flow,
                        )
                    )

                # Add standalone blocks
                for pos, block_content in standalone_blocks:
                    all_blocks.append(("standalone", pos, None, block_content))

                # Sort by position to preserve document order
                all_blocks.sort(key=lambda x: x[1])

                # Now process blocks in order
                for block_data in all_blocks:
                    if len(block_data) >= 5:  # SELECT_ONE or SELECT_MULTIPLE block
                        if len(block_data) == 7:  # Block with columns and flow
                            (
                                block_type,
                                pos,
                                group_index,
                                content,
                                select_label,
                                select_columns,
                                select_flow,
                            ) = block_data
                        else:  # Block with just label (backward compatibility)
                            block_type, pos, group_index, content, select_label = (
                                block_data
                            )
                            select_columns = None
                            select_flow = None
                    else:  # Standalone block
                        block_type, pos, group_index, content = block_data
                        select_label = None
                        select_columns = None
                        select_flow = None
                    if block_type == "select_one":
                        # Process SELECT_ONE block
                        group_options = extract_option_blocks(content)
                        for option in group_options:
                            if isinstance(option, tuple):
                                header_text, body_text = option
                                option_dict = {
                                    "header_text": header_text,
                                    "body_text": body_text,
                                    "select_one_group": group_index,
                                    "select_one_label": select_label,
                                    "select_one_columns": select_columns,
                                    "select_one_flow": select_flow,
                                }
                                option_matches.append(option_dict)
                            else:
                                option["select_one_group"] = group_index
                                option["select_one_label"] = select_label
                                option["select_one_columns"] = select_columns
                                option["select_one_flow"] = select_flow
                                option_matches.append(option)
                    elif block_type == "select_multiple":
                        # Process SELECT_MULTIPLE block
                        group_options = extract_option_blocks(content)
                        for option in group_options:
                            if isinstance(option, tuple):
                                header_text, body_text = option
                                option_dict = {
                                    "header_text": header_text,
                                    "body_text": body_text,
                                    "select_multiple_group": group_index,
                                    "select_multiple_label": select_label,
                                    "select_multiple_columns": select_columns,
                                    "select_multiple_flow": select_flow,
                                }
                                option_matches.append(option_dict)
                            else:
                                option["select_multiple_group"] = group_index
                                option["select_multiple_label"] = select_label
                                option["select_multiple_columns"] = select_columns
                                option["select_multiple_flow"] = select_flow
                                option_matches.append(option)
                    else:
                        # Process standalone OPTION_IF block
                        standalone_options = extract_option_blocks(content)
                        for option in standalone_options:
                            if isinstance(option, tuple):
                                header_text, body_text = option
                                option_dict = {
                                    "header_text": header_text,
                                    "body_text": body_text,
                                    "select_one_group": None,
                                }
                                option_matches.append(option_dict)
                            else:
                                option["select_one_group"] = None
                                option_matches.append(option)
            else:
                # No SELECT_ONE blocks, use the entire inner content
                content_to_parse = inner_content
                option_matches = extract_option_blocks(content_to_parse)
        else:
            # Special handling for tooth chart sections
            # Parse all tooth options from the content
            if select_one_matches:
                # Single-select tooth chart: teeth are inside SELECT_ONE
                # select_one_matches is a list of tuples: (attrs_str, content)
                for attrs_str, select_content in select_one_matches:
                    tooth_options = extract_option_blocks(select_content)
                    # Extract attributes for tooth chart SELECT_ONE (if any)
                    attrs = (
                        extract_select_one_attributes(safe_strip(attrs_str))
                        if attrs_str
                        else {}
                    )
                    for option in tooth_options:
                        if isinstance(option, tuple):
                            header_text, body_text = option
                            option_dict = {
                                "header_text": header_text,
                                "body_text": body_text,
                                "select_one_group": 0,  # All teeth in same radio group
                                "select_one_columns": attrs.get("columns"),
                                "select_one_flow": attrs.get("flow"),
                            }
                            option_matches.append(option_dict)
                        else:
                            option["select_one_group"] = 0
                            option["select_one_columns"] = attrs.get("columns")
                            option["select_one_flow"] = attrs.get("flow")
                            option_matches.append(option)
            else:
                # Multi-select tooth chart: teeth are standalone options
                option_matches = extract_option_blocks(inner_content)

        # If no OPTION_IF blocks found, check for SECTION_MANDATORY or other patterns
        if not option_matches and not is_tooth_chart:
            # Check for SECTION_MANDATORY blocks
            # Use tempered pattern to avoid unbounded .*? with DOTALL
            mandatory_pattern = (
                r"\[SECTION_MANDATORY\]"  # opening tag
                r"((?:(?!\[/SECTION_MANDATORY\]).)*)"  # body until closing tag
                r"\[/SECTION_MANDATORY\]"  # closing tag
            )
            mandatory_match = re.search(mandatory_pattern, inner_content, re.DOTALL)
            if mandatory_match:
                # Create a single mandatory option
                option_matches = [("MANDATORY", safe_strip(mandatory_match.group(1)))]

            # Check for INCLUDE_IF_OPTION blocks
            elif "[INCLUDE_IF_OPTION:" in inner_content:
                # Avoid .*? by using [\s\S]*? with a terminating lookahead
                include_pattern = (
                    r'\[INCLUDE_IF_OPTION:\s*"([^\"]+)"\]'  # opening tag + option id
                    r"([\s\S]*?)(?=\[|$)"  # body until next tag or end of section
                )
                include_match = re.search(include_pattern, inner_content, re.DOTALL)
                if include_match:
                    option_id = include_match.group(1)
                    content = safe_strip(include_match.group(2))
                    option_matches = [(f'[OPTION_ID: "{option_id}"]', content)]

            # If still no matches, create a simple text option (even for conditional sections)
            # This allows conditional informational sections to appear in UI
            elif safe_strip(inner_content):
                # Remove section heading and create a basic option
                content_lines = inner_content.split("\n")
                content_without_heading = "\n".join(
                    [
                        line
                        for line in content_lines
                        if not (
                            safe_strip(line).isupper()
                            and not safe_strip(line).startswith("[")
                        )
                    ]
                )
                if safe_strip(content_without_heading):
                    option_matches = [("DEFAULT", safe_strip(content_without_heading))]

        if option_matches:  # pylint: disable = too-many-nested-blocks
            for option_data in option_matches:
                # Handle different option formats
                if isinstance(option_data, dict):
                    # New format: dictionary with group info
                    header_text = option_data.get("header_text", "")
                    body_text = option_data.get("body_text", "")
                    # CRITICAL: Default to None for standalone options (checkboxes)
                    select_one_group = option_data.get("select_one_group", None)
                    select_one_label = option_data.get("select_one_label", None)
                    select_one_columns = option_data.get("select_one_columns", None)
                    select_one_flow = option_data.get("select_one_flow", None)
                    select_multiple_group = option_data.get(
                        "select_multiple_group", None
                    )
                    select_multiple_label = option_data.get(
                        "select_multiple_label", None
                    )
                    select_multiple_columns = option_data.get(
                        "select_multiple_columns", None
                    )
                    select_multiple_flow = option_data.get("select_multiple_flow", None)
                else:
                    # Legacy format: tuple (header_text, body_text)
                    header_text, body_text = option_data
                    # CRITICAL: Legacy options are standalone (checkboxes), not radio
                    select_one_group = None
                    select_one_label = None
                    select_one_columns = None
                    select_one_flow = None
                    select_multiple_group = None
                    select_multiple_label = None
                    select_multiple_columns = None
                    select_multiple_flow = None

                # Handle different option types
                is_default = False
                is_mandatory = header_text == "MANDATORY"
                # Ensure variables are initialized for all code paths
                group_label = None

                # New: extract SURFACES tag (if present) from OPTION_IF header
                surfaces = []
                surfaces_match = re.search(SURFACES_PATTERN, header_text)
                if surfaces_match:
                    raw = surfaces_match.group(1)  # e.g. '"occlusal", "buccal"'
                    surfaces = [
                        safe_strip(s).strip('"').strip("'")
                        for s in raw.split(",")
                        if safe_strip(s)
                    ]

                if is_mandatory:
                    # Mandatory sections are always included
                    keyword_list = ["mandatory"]
                    is_default = True
                    option_id = None
                    prompt_text = None  # No prompt for mandatory sections
                else:
                    # Parse keywords and check for DEFAULT
                    header_has_default = bool(
                        re.search(r"\[DEFAULT\]", header_text, flags=re.IGNORECASE)
                    )
                    body_has_default = bool(
                        re.search(r"\[DEFAULT\]", body_text, flags=re.IGNORECASE)
                    )
                    is_default = (
                        header_has_default
                        or body_has_default
                        or header_text == "DEFAULT"
                    )

                    # Extract OPTION_ID but don't include it in UI keywords
                    option_id_pattern = r'\[OPTION_ID:\s*"([^"]+)"\]'
                    option_id_match = re.search(option_id_pattern, header_text)
                    option_id = option_id_match.group(1) if option_id_match else None

                    # Extract PROMPT text for UI display (support both quoted and unquoted)
                    prompt_pattern = r'\[PROMPT:\s*"([^"]+)"\]'  # Quoted version
                    prompt_pattern_unquoted = (
                        r"\[PROMPT:\s*([^\]]+)\]"  # Unquoted version
                    )

                    prompt_match = re.search(prompt_pattern, header_text)
                    if not prompt_match:
                        prompt_match = re.search(prompt_pattern_unquoted, header_text)

                    prompt_text = (
                        safe_strip(prompt_match.group(1)) if prompt_match else None
                    )

                    # Extract GROUP_LABEL for OPTIONS_IF blocks
                    group_label_pattern = r'GROUP_LABEL:\s*"([^"]+)"'
                    group_label_match = re.search(group_label_pattern, header_text)
                    group_label = (
                        safe_strip(group_label_match.group(1))
                        if group_label_match
                        else None
                    )

                    # Extract isTooltipOnly flag
                    is_tooltip_only = bool(
                        re.search(r"\[TOOLTIP_ONLY\]", header_text, flags=re.IGNORECASE)
                        or re.search(
                            r"isTooltipOnly:\s*true", header_text, flags=re.IGNORECASE
                        )
                    )

                    # Extract actual user-facing keywords (exclude OPTION_ID, DEFAULT, PROMPT, SURFACES tags, and group attributes)
                    keywords = safe_strip(
                        re.sub(r"\[DEFAULT\]", "", header_text, flags=re.IGNORECASE)
                    )
                    keywords = safe_strip(
                        re.sub(r'\[OPTION_ID:\s*"[^"]+"\]', "", keywords)
                    )
                    # Remove PROMPT tags (both quoted and unquoted versions)
                    keywords = safe_strip(
                        re.sub(r'\[PROMPT:\s*"[^"]+"\]', "", keywords)
                    )
                    keywords = safe_strip(re.sub(r"\[PROMPT:\s*[^\]]+\]", "", keywords))
                    # Remove SURFACES tag so surface names are not treated as keywords
                    keywords = safe_strip(re.sub(SURFACES_PATTERN, "", keywords))
                    # Remove GROUP_LABEL tags
                    keywords = safe_strip(
                        re.sub(r'GROUP_LABEL:\s*"[^"]*"', "", keywords)
                    )
                    # Remove group attributes like group="quadrants"
                    keywords = safe_strip(re.sub(r'group\s*=\s*"[^"]*"', "", keywords))
                    # Remove TOOLTIP_ONLY tags
                    keywords = safe_strip(
                        re.sub(r"\[TOOLTIP_ONLY\]", "", keywords, flags=re.IGNORECASE)
                    )
                    keywords = safe_strip(
                        re.sub(
                            r"isTooltipOnly:\s*true", "", keywords, flags=re.IGNORECASE
                        )
                    )
                    # Clean up any remaining commas and whitespace
                    keywords = re.sub(r",\s*,", ",", keywords)  # Remove double commas
                    keywords = re.sub(
                        r"^,\s*|,\s*$", "", keywords
                    )  # Remove leading/trailing commas
                    keywords = safe_strip(keywords)

                    keyword_list = []
                    if keywords and keywords != "DEFAULT":
                        # Parse quoted keywords only
                        quoted_pattern = r'"([^"]+)"'
                        keyword_list = re.findall(quoted_pattern, keywords)

                        # If no quoted keywords found, split by comma and clean
                        if not keyword_list and keywords:
                            keyword_list = [
                                safe_strip(k).strip("\"'")
                                for k in keywords.split(",")
                                if safe_strip(k)
                                and not safe_strip(k).startswith("group")
                                and not safe_strip(k).startswith(
                                    "["
                                )  # Exclude any remaining tag fragments
                                and safe_strip(k) != ""
                            ]

                # Determine if this option is an info sheet trigger based on special tags
                info_sheet_mode = None
                if "[INFO_SHEET_EMAILED]" in body_text:
                    info_sheet_mode = "emailed"
                elif "[INFO_SHEET_HARDCOPY]" in body_text:
                    info_sheet_mode = "hardcopy"

                # Clean option content used for tooltips / note preview
                clean_content = safe_strip(body_text)
                clean_content = re.sub(
                    r"\[DEFAULT\]", "", clean_content, flags=re.IGNORECASE
                )
                # Remove info sheet tags from rendered content so they never appear in notes
                clean_content = re.sub(
                    r"\[INFO_SHEET_EMAILED\]", "", clean_content, flags=re.IGNORECASE
                )
                clean_content = re.sub(
                    r"\[INFO_SHEET_HARDCOPY\]", "", clean_content, flags=re.IGNORECASE
                )
                clean_content = re.sub(r"^-\s*", "", clean_content, flags=re.MULTILINE)

                # Check if this option requires text input (contains placeholders)
                # Support both [placeholder] and {placeholder} formats
                bracket_placeholders = re.findall(
                    r"\[([a-zA-Z_][a-zA-Z0-9_]*)\]", clean_content
                )
                brace_placeholders = re.findall(
                    r"\{([a-zA-Z_][a-zA-Z0-9_]*)\}", clean_content
                )
                all_placeholders = bracket_placeholders + brace_placeholders

                requires_input = len(all_placeholders) > 0
                input_placeholder = None
                product_options = []
                show_not_available_message = False
                not_available_message = ""
                is_bracket_placeholder = False

                if requires_input and all_placeholders:
                    # Use the first placeholder found
                    placeholder_name = all_placeholders[0]

                    # Determine if this is a bracket placeholder (product) or brace placeholder (text)
                    is_bracket_placeholder = placeholder_name in bracket_placeholders

                    # Check if this is a product placeholder (bracket syntax or legacy _product suffix)
                    if is_bracket_placeholder or "_product" in placeholder_name.lower():
                        product_options = get_product_options_for_placeholder(
                            placeholder_name, workplace, template_id
                        )

                        # Filter products by placeholder name match (case-insensitive)
                        filtered_products = []
                        filtered_products = []
                        for product in product_options:
                            product_placeholder = product.get(
                                "placeholder_name", ""
                            ).lower()
                            current_placeholder = placeholder_name.lower()

                            # Direct match
                            if product_placeholder == current_placeholder:
                                filtered_products.append(product)
                            # Match without _product suffix
                            elif (
                                product_placeholder.replace("_product", "")
                                == current_placeholder.replace("_product", "")
                                and product_placeholder
                                and current_placeholder
                            ):
                                filtered_products.append(product)

                        product_options = filtered_products

                        # Initialize variables for product availability messages
                        show_not_available_message = False
                        not_available_message = ""

                        # Check if template has generic terms but no products mapped
                        if template_id and len(product_options) == 0:
                            try:
                                from core.models import (  # pylint: disable=import-outside-toplevel
                                    NoteTemplate,
                                )

                                template = NoteTemplate.objects.get(id=template_id)
                                if template.generic_terms and safe_strip(
                                    template.generic_terms
                                ):
                                    show_not_available_message = True
                                    not_available_message = "Product preferences not available, please specify"
                            except Exception as e:  # pylint: disable=broad-except
                                logger.warning(
                                    "Error parsing UI data: %s", e, exc_info=True
                                )

                        # For product placeholders, we don't need text input - only product selection
                        requires_input = not bool(product_options)
                        input_placeholder = (
                            None
                            if product_options
                            else f"Enter {placeholder_name.replace('_', ' ')}"
                        )
                    else:
                        # Initialize variables for non-product placeholders (brace placeholders)
                        show_not_available_message = False
                        not_available_message = ""
                        # For non-product placeholders (text input), create user-friendly placeholder text
                        input_placeholder = (
                            f"Enter {placeholder_name.replace('_', ' ')}"
                        )
                        # Ensure text placeholders always require input
                        requires_input = True

                # Create display text for keywords
                if is_mandatory:
                    display_text = "Required Information"
                elif not keyword_list:
                    # Use OPTION_ID as fallback display text if no keywords (even for defaults)
                    if option_id:
                        display_text = option_id
                    elif is_default:
                        display_text = "Default Option"
                    else:
                        display_text = "Option"
                else:
                    display_text = ", ".join(keyword_list)

                # Check for inline conditional logic
                inline_conditional_logic = {}
                is_inline_conditional = False

                # Check if this option has SHOW_OPTIONS_IF_OPTION conditions (single condition)
                if option_id and option_id in show_options_if_sections:
                    is_inline_conditional = True
                    inline_conditional_logic["show_if_any"] = show_options_if_sections[
                        option_id
                    ]  # Treat single as "any"

                # Check if this option has SHOW_OPTIONS_IF_ANY conditions
                if option_id and option_id in show_options_if_any_sections:
                    is_inline_conditional = True
                    inline_conditional_logic["show_if_any"] = (
                        show_options_if_any_sections[option_id]
                    )

                # Check if this option has SHOW_OPTIONS_IF_ALL conditions
                if option_id and option_id in show_options_if_all_sections:
                    is_inline_conditional = True
                    conditions_data = show_options_if_all_sections[option_id]
                    # Handle both old format (single list) and new format (list of lists/groups)
                    if isinstance(conditions_data, list) and len(conditions_data) > 0:
                        if isinstance(conditions_data[0], list):
                            # New format: multiple AND groups (OR logic between groups)
                            inline_conditional_logic["show_if_all_groups"] = (
                                conditions_data
                            )
                        else:
                            # Old format: single AND group (backward compatibility)
                            inline_conditional_logic["show_if_all"] = conditions_data
                    elif conditions_data:
                        # Fallback for non-list format
                        inline_conditional_logic["show_if_all"] = (
                            [conditions_data]
                            if not isinstance(conditions_data, list)
                            else conditions_data
                        )

                # Check if this option has HIDE_OPTIONS_IF conditions (single condition)
                if option_id and option_id in hide_options_if_sections:
                    is_inline_conditional = True
                    inline_conditional_logic["hide_if_any"] = hide_options_if_sections[
                        option_id
                    ]  # Treat single as "any"

                # Check if this option has HIDE_OPTIONS_IF_ANY conditions
                if option_id and option_id in hide_options_if_any_sections:
                    is_inline_conditional = True
                    inline_conditional_logic["hide_if_any"] = (
                        hide_options_if_any_sections[option_id]
                    )

                # Check if this option has HIDE_OPTIONS_IF_ALL conditions
                if option_id and option_id in hide_options_if_all_sections:
                    is_inline_conditional = True
                    conditions_data = hide_options_if_all_sections[option_id]
                    # Handle both old format (single list) and new format (list of lists/groups)
                    if isinstance(conditions_data, list) and len(conditions_data) > 0:
                        if isinstance(conditions_data[0], list):
                            # New format: multiple AND groups (OR logic between groups)
                            inline_conditional_logic["hide_if_all_groups"] = (
                                conditions_data
                            )
                        else:
                            # Old format: single AND group (backward compatibility)
                            inline_conditional_logic["hide_if_all"] = conditions_data
                    elif conditions_data:
                        # Fallback for non-list format
                        inline_conditional_logic["hide_if_all"] = (
                            [conditions_data]
                            if not isinstance(conditions_data, list)
                            else conditions_data
                        )

                option_data = {
                    "option_key": (
                        option_id
                        if option_id
                        else f"{section_name}_{len(section_data['options'])}"
                    ),
                    "keywords": keyword_list,
                    "display_text": display_text,
                    "content": clean_content,
                    "is_default": is_default,
                    "option_id": option_id,
                    "requires_input": requires_input,
                    "input_placeholder": input_placeholder,
                    "product_options": product_options,
                    "placeholder_name": (
                        all_placeholders[0] if all_placeholders else None
                    ),
                    "placeholder_type": (
                        "product"
                        if (all_placeholders and is_bracket_placeholder)
                        else ("text" if all_placeholders else None)
                    ),
                    "show_not_available_message": show_not_available_message,
                    "not_available_message": not_available_message,
                    "prompt_text": prompt_text,
                    "group_label": group_label,
                    "select_one_label": select_one_label,
                    "conditional_logic": inline_conditional_logic,
                    "is_conditional": is_inline_conditional,
                    "select_one_group": select_one_group,
                    "select_one_columns": select_one_columns,
                    "select_one_flow": select_one_flow,
                    "select_multiple_group": select_multiple_group,
                    "select_multiple_label": select_multiple_label,
                    "select_multiple_columns": select_multiple_columns,
                    "select_multiple_flow": select_multiple_flow,
                    "isTooltipOnly": is_tooltip_only,
                    "info_sheet_mode": info_sheet_mode,
                    # New: surface metadata parsed from [SURFACES: [..]] tag
                    "is_surface": bool(surfaces),
                    "template_surfaces": surfaces if surfaces else None,
                }

                # Only add option if it has meaningful display content
                if display_text and display_text not in ["OPTION_ID", ""]:
                    section_data["options"].append(option_data)

        # Derive section-level flags that depend on parsed options
        has_surface_options = any(
            isinstance(opt, dict) and opt.get("is_surface")
            for opt in section_data["options"]
        )
        section_data["is_surface_tooth_chart"] = bool(
            section_data.get("is_tooth_chart") and has_surface_options
        )

        # Only add section to UI if it has options to display
        # Skip conditional sections without options (auto-include sections)
        if section_data["options"] or not is_conditional:
            sections.append(section_data)

    # Validate conditional sections parsing using helper module
    validate_conditional_sections(sections, template_content)

    return sections
