"""
Option block processing for SELECT_ONE and OPTION_IF blocks.
Handles option selection, default fallback, and tooltip exclusion.
"""

import re
from typing import Dict

from .constants import (
    DEFAULT_PATTERN,
    OPTION_ID_PATTERN,
    OPTION_IF_PATTERN,
    SELECT_ONE_PATTERN,
)
from .name_formatters import extract_section_name_from_context, format_section_name
from .placeholder_manager import substitute_text_inputs
from .tooltip_handler import is_tooltip_only_option
from .utils import safe_strip
from .validators import is_empty_content


class OptionProcessor:
    """Processes SELECT_ONE and OPTION_IF blocks."""

    def __init__(self, template_content: str, template_config: Dict = None):
        """
        Initialize option processor.

        Args:
            template_content: Full template content for tooltip detection
            template_config: Optional template configuration
        """
        self.template_content = template_content
        self.template_config = template_config or {}
        self.selected_options = {}  # Track for dictated note

    def process_select_one_blocks(
        self,
        content: str,
        keyword_selections: Dict[str, bool],
        text_inputs: Dict[str, str],
    ) -> str:
        """
        Process SELECT_ONE blocks to select only one option based on keyword selections.
        """

        def process_select_one(  # pylint: disable=too-many-locals, too-many-branches
            match,
        ) -> str:
            block_content = match.group(1)

            # Find all OPTION_IF blocks within this SELECT_ONE
            option_matches = re.findall(
                OPTION_IF_PATTERN, block_content, flags=re.DOTALL
            )

            selected_option = None
            default_option = None

            for option_header, option_content in option_matches:
                # Check if this option is marked as default
                is_default = DEFAULT_PATTERN in option_header

                if is_default and default_option is None:
                    default_option = safe_strip(option_content)

                # Extract OPTION_ID if present
                option_id_match = re.search(OPTION_ID_PATTERN, option_header)
                if option_id_match:
                    option_id = option_id_match.group(1)
                    if keyword_selections.get(option_id, False):
                        # Check if this option is marked as tooltip-only
                        if is_tooltip_only_option(
                            option_id, self.template_content, self.template_config
                        ):
                            selected_option = ""
                            break
                        selected_option = safe_strip(option_content)
                        # Track selected option for dictated note
                        clean_content = re.sub(
                            r"\[/?[A-Z_]+[^\]]*\]", "", selected_option
                        )
                        clean_content = safe_strip(re.sub(r"\s+", " ", clean_content))
                        if clean_content:

                            section_name = extract_section_name_from_context(option_id)
                            final_section_name = section_name or option_id
                            self.selected_options[final_section_name] = clean_content
                        break

                # Extract keywords for matching
                clean_header = safe_strip(re.sub(r"\[[^\]]*\]", "", option_header))
                keywords = [
                    safe_strip(k).strip("\"'")
                    for k in clean_header.split(",")
                    if safe_strip(k)
                ]

                # Skip keyword matching for DEFAULT-only options
                if not keywords and is_default:
                    continue

                # Check if any keyword matches selected options
                for keyword in keywords:
                    if keyword and keyword_selections.get(keyword, False):
                        # Check if this option is marked as tooltip-only
                        if is_tooltip_only_option(
                            keyword, self.template_content, self.template_config
                        ):
                            selected_option = ""
                            break
                        selected_option = safe_strip(option_content)
                        # Track selected option
                        clean_content = re.sub(
                            r"\[/?[A-Z_]+[^\]]*\]", "", selected_option
                        )
                        clean_content = safe_strip(re.sub(r"\s+", " ", clean_content))
                        if clean_content:
                            section_name = format_section_name(keyword)
                            self.selected_options[section_name] = clean_content
                        break

                if selected_option:
                    break

            # Return selected option, or default if no selection
            result = selected_option or default_option or ""

            # Substitute any text inputs in the result
            if result:
                result = substitute_text_inputs(result, text_inputs)

            return result

        return re.sub(SELECT_ONE_PATTERN, process_select_one, content, flags=re.DOTALL)

    def process_option_if_blocks(
        self,
        content: str,
        keyword_selections: Dict[str, bool],
        text_inputs: Dict[str, str],
    ) -> str:
        """
        Process standalone OPTION_IF blocks (not within SELECT_ONE).
        """

        def process_option_if(  # pylint: disable=too-many-return-statements
            match,
        ) -> str:
            option_header = match.group(1)
            option_content = safe_strip(match.group(2))

            # Check if this option is marked as default
            is_default = DEFAULT_PATTERN in option_header

            # Extract OPTION_ID if present
            option_id_match = re.search(OPTION_ID_PATTERN, option_header)
            if option_id_match:
                option_id = option_id_match.group(1)
                if keyword_selections.get(option_id, False):
                    # Check if this option is marked as tooltip-only
                    if is_tooltip_only_option(
                        option_id, self.template_content, self.template_config
                    ):
                        return ""
                    return substitute_text_inputs(option_content, text_inputs)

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
                    # Check if this option is marked as tooltip-only
                    if is_tooltip_only_option(
                        keyword, self.template_content, self.template_config
                    ):
                        return ""
                    return substitute_text_inputs(option_content, text_inputs)

            # If no match but is default, include it
            if is_default:
                # Check if this default option is marked as tooltip-only
                if option_id_match and is_tooltip_only_option(
                    option_id_match.group(1),
                    self.template_content,
                    self.template_config,
                ):
                    return ""
                return substitute_text_inputs(option_content, text_inputs)

            return ""

        return re.sub(OPTION_IF_PATTERN, process_option_if, content, flags=re.DOTALL)

    def process_single_section(  # pylint: disable=too-many-locals, too-many-statements, too-many-branches
        self,
        section_content: str,
        keyword_selections: Dict[str, bool],
    ) -> str:
        """
        Process a single section ensuring it produces content through keyword matching or DEFAULT fallback.
        Handles both SELECT_ONE blocks and standalone OPTION_IF blocks.
        """
        if not safe_strip(section_content):
            return ""

        # Check if this section has SELECT_ONE blocks
        select_one_matches = re.findall(
            SELECT_ONE_PATTERN, section_content, flags=re.DOTALL
        )

        if select_one_matches:  # pylint: disable=too-many-nested-blocks
            # Process SELECT_ONE blocks within this section
            processed_content = section_content
            for select_one_match in select_one_matches:
                select_one_content = select_one_match

                # Find all OPTION_IF blocks within this SELECT_ONE
                option_matches = re.findall(
                    OPTION_IF_PATTERN, select_one_content, flags=re.DOTALL
                )

                default_option = None
                selected_options = []

                for option_header, option_content in option_matches:
                    is_default = bool(re.search(DEFAULT_PATTERN, option_header))

                    # Extract OPTION_ID first
                    option_id_match = re.search(OPTION_ID_PATTERN, option_header)
                    option_id = option_id_match.group(1) if option_id_match else None

                    # Store default content, but check for tooltip first
                    if is_default and default_option is None:
                        is_default_tooltip = (
                            is_tooltip_only_option(
                                option_id, self.template_content, self.template_config
                            )
                            if option_id
                            else False
                        )
                        if not is_default_tooltip:
                            default_option = safe_strip(option_content)

                    # Check if option is selected by OPTION_ID
                    if option_id and keyword_selections.get(option_id, False):
                        is_tooltip = is_tooltip_only_option(
                            option_id, self.template_content, self.template_config
                        )
                        if not is_tooltip:
                            selected_options.append(safe_strip(option_content))
                        continue

                    # Extract keywords for matching
                    clean_header = safe_strip(re.sub(r"\[[^\]]*\]", "", option_header))
                    keywords = [
                        safe_strip(k).strip("\"'")
                        for k in clean_header.split(",")
                        if safe_strip(k)
                    ]

                    # Skip keyword matching for DEFAULT-only options
                    if not keywords and is_default:
                        continue

                    # Check if any keyword matches selected options
                    for keyword in keywords:
                        if keyword and keyword_selections.get(keyword, False):
                            is_tooltip = is_tooltip_only_option(
                                keyword, self.template_content, self.template_config
                            )
                            if not is_tooltip:
                                selected_options.append(safe_strip(option_content))
                            break

                # Use selected options or default
                if selected_options:
                    selected_option = "\n".join(selected_options)
                    if safe_strip(selected_option) and not is_empty_content(
                        selected_option
                    ):
                        result_content = selected_option
                    else:
                        result_content = ""
                else:
                    # Check if any options were actually selected but filtered out as tooltip-only
                    any_tooltip_selected = False
                    for option_header, option_content in option_matches:
                        option_id_match = re.search(OPTION_ID_PATTERN, option_header)
                        option_id = (
                            option_id_match.group(1) if option_id_match else None
                        )

                        # Check if this option was selected
                        if option_id and keyword_selections.get(option_id, False):
                            # Check if it was tooltip-only
                            if is_tooltip_only_option(
                                option_id, self.template_content, self.template_config
                            ):
                                any_tooltip_selected = True
                                break

                        # Also check keyword-based selection
                        clean_header = safe_strip(
                            re.sub(r"\[[^\]]*\]", "", option_header)
                        )
                        keywords = [
                            safe_strip(k).strip("\"'")
                            for k in clean_header.split(",")
                            if safe_strip(k)
                        ]
                        for keyword in keywords:
                            if keyword and keyword_selections.get(keyword, False):
                                if is_tooltip_only_option(
                                    keyword, self.template_content, self.template_config
                                ):
                                    any_tooltip_selected = True
                                    break
                        if any_tooltip_selected:
                            break

                    # If tooltip-only options were selected, don't use default
                    if any_tooltip_selected:
                        result_content = ""
                    else:
                        result_content = default_option or ""

                # Replace the SELECT_ONE block with the result
                select_one_pattern = r"\[SELECT_ONE\].*?\[/SELECT_ONE\]"
                if result_content:
                    processed_content = re.sub(
                        select_one_pattern,
                        result_content,
                        processed_content,
                        flags=re.DOTALL,
                        count=1,
                    )
                else:
                    processed_content = re.sub(
                        select_one_pattern,
                        "",
                        processed_content,
                        flags=re.DOTALL,
                        count=1,
                    )

            return processed_content

        # Check if this section has standalone OPTION_IF blocks
        option_if_matches = re.findall(
            OPTION_IF_PATTERN, section_content, flags=re.DOTALL
        )

        if option_if_matches:
            # Extract plain content (not inside option blocks)
            plain_content = re.sub(
                r"\[OPTION_IF:.*?\[/OPTION_IF\]", "", section_content, flags=re.DOTALL
            )

            # Also remove SELECT_ONE blocks from plain content
            plain_content = re.sub(
                r"\[SELECT_ONE[^\]]*\].*?\[/SELECT_ONE\]",
                "",
                plain_content,
                flags=re.DOTALL,
            )

            # Clean up the plain content
            plain_content = "\n".join(
                [
                    safe_strip(line)
                    for line in plain_content.split("\n")
                    if safe_strip(line)
                ]
            )

            # Process options
            selected_content = []
            default_content = None

            for option_header, option_content in option_if_matches:
                is_default = bool(re.search(DEFAULT_PATTERN, option_header))

                # Extract OPTION_ID first
                option_id_match = re.search(OPTION_ID_PATTERN, option_header)
                option_id = option_id_match.group(1) if option_id_match else None

                # Store default content, check for tooltip
                if is_default and default_content is None:
                    is_default_tooltip = (
                        is_tooltip_only_option(
                            option_id, self.template_content, self.template_config
                        )
                        if option_id
                        else False
                    )
                    if not is_default_tooltip:
                        default_content = safe_strip(option_content)

                # Check if option is selected by OPTION_ID
                if option_id and keyword_selections.get(option_id, False):
                    is_tooltip = is_tooltip_only_option(
                        option_id, self.template_content, self.template_config
                    )
                    if is_tooltip:
                        continue
                    selected_content.append(safe_strip(option_content))
                    continue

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
                        is_tooltip = is_tooltip_only_option(
                            keyword, self.template_content, self.template_config
                        )
                        if is_tooltip:
                            break
                        selected_content.append(safe_strip(option_content))
                        break

            # Combine plain content with selected option content
            all_content = []
            if plain_content:
                all_content.append(plain_content)

            # Add selected content or default
            if selected_content:
                selected_text = "\n".join(selected_content)
                if safe_strip(selected_text) and not is_empty_content(selected_text):
                    all_content.append(selected_text)
            elif default_content:
                all_content.append(default_content)

            # Return combined content
            final_content = "\n".join(all_content)
            return final_content if safe_strip(final_content) else ""

        # For sections without OPTION_IF blocks, return the content as-is
        return section_content
