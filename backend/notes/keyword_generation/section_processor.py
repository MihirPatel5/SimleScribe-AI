"""
Section structure processing and management.
Handles SECTION_NAME blocks, section headings, and content organization.
"""

import re
from typing import Dict

from .constants import SECTION_NAME_PATTERN
from .tooltip_handler import is_tooltip_only_section
from .utils import safe_strip
from .validators import check_section_has_selected_options


class SectionProcessor:
    """Processes section structure and content."""

    def __init__(self, template_content: str, option_processor):
        """
        Initialize section processor.

        Args:
            template_content: Full template content for tooltip detection
            option_processor: OptionProcessor instance for processing section options
        """
        self.template_content = template_content
        self.option_processor = option_processor

    def process_section_structure(  # pylint: disable=too-many-locals, too-many-branches, too-many-statements
        self, content: str, keyword_selections: Dict[str, bool]
    ) -> str:
        """
        Process SECTION_NAME and SECTION blocks.
        Ensures every section gets processed with proper keyword matching and DEFAULT fallback.
        """
        # Find all SECTION_NAME blocks and process them in order
        section_matches = re.findall(SECTION_NAME_PATTERN, content, flags=re.DOTALL)
        processed_sections = []

        for section_name, section_content in section_matches:
            section_name = safe_strip(section_name).strip('"')

            # Check if this section is marked as tooltip-only
            is_section_tooltip = is_tooltip_only_section(
                section_name, self.template_content
            )

            # Process nested SECTION blocks first
            section_content = re.sub(
                r"\[SECTION\](.*?)\[/SECTION\]",
                lambda m: safe_strip(m.group(1)),
                section_content,
                flags=re.DOTALL,
            )

            # Remove [TOOLTIP_ONLY] tags early
            section_content = re.sub(
                r"\[TOOLTIP_ONLY\]", "", section_content, flags=re.IGNORECASE
            )

            # Check for SECTION_MANDATORY blocks
            is_mandatory = bool(
                re.search(r"\[SECTION_MANDATORY\]", section_content, flags=re.DOTALL)
            )

            # Process SECTION_MANDATORY blocks
            section_content = re.sub(
                r"\[SECTION_MANDATORY\](.*?)\[/SECTION_MANDATORY\]",
                lambda m: safe_strip(m.group(1)),
                section_content,
                flags=re.DOTALL,
            )

            # Extract section heading (first line that's all caps, may include emojis/special chars)
            lines = section_content.split("\n")
            section_heading = ""
            content_lines = []
            inside_option_block = False

            for line in lines:
                line_stripped = safe_strip(line)
                if not line_stripped:
                    continue

                # Check if this is a section heading
                # More flexible: allow uppercase text with emojis, special characters
                # Must be mostly uppercase, not start with [ or -, and be reasonably short
                if not section_heading:
                    # Check if line is mostly uppercase (at least 50% uppercase letters)
                    uppercase_chars = sum(1 for c in line_stripped if c.isupper())
                    total_alpha = sum(1 for c in line_stripped if c.isalpha())
                    is_mostly_uppercase = (
                        total_alpha > 0 and (uppercase_chars / total_alpha) >= 0.5
                    )

                    # Must not start with DSL tags or bullets
                    is_not_tag = (
                        not line_stripped.startswith("[")
                        and not line_stripped.startswith("-")
                        and not line_stripped.startswith("•")
                        and not line_stripped.startswith("*")
                    )

                    # Should be reasonably short (likely a heading, not content)
                    is_reasonable_length = len(line_stripped.split()) <= 15

                    # Should contain at least some letters (not just symbols)
                    has_letters = any(c.isalpha() for c in line_stripped)

                    if (
                        is_mostly_uppercase
                        and is_not_tag
                        and is_reasonable_length
                        and has_letters
                    ):
                        section_heading = line_stripped
                        continue

                # Track if we're entering/exiting option blocks
                if (
                    line_stripped.startswith("[OPTION_IF")
                    or line_stripped.startswith("[SELECT_ONE")
                    or "[SHOW_OPTIONS_IF" in line_stripped
                    or "[HIDE_OPTIONS_IF" in line_stripped
                ):
                    inside_option_block = True
                elif (
                    line_stripped.startswith("[/OPTION_IF")
                    or line_stripped.startswith("[/SELECT_ONE")
                    or "[/SHOW_OPTIONS_IF" in line_stripped
                    or "[/HIDE_OPTIONS_IF" in line_stripped
                ):
                    inside_option_block = False
                    content_lines.append(line_stripped)
                    continue

                # For tooltip-only sections: exclude initial content but keep option structures
                if is_section_tooltip:
                    if line_stripped == "[TOOLTIP_ONLY]":
                        continue

                    # Exclude plain text lines
                    is_plain_text = (
                        line_stripped.startswith("-")
                        or line_stripped.startswith("•")
                        or line_stripped.startswith("*")
                        or (
                            not line_stripped.startswith("[")
                            and not inside_option_block
                        )
                    )

                    if (
                        "[" in line_stripped and "]" in line_stripped
                    ) or inside_option_block:
                        if not (is_plain_text and not inside_option_block):
                            content_lines.append(line_stripped)
                else:
                    # Normal section - include all content
                    if line_stripped == "[TOOLTIP_ONLY]":
                        continue
                    content_lines.append(line_stripped)

            # Rebuild section content without the heading
            section_body = "\n".join(content_lines)

            # If no heading was found, try to derive one from section name
            if not section_heading:
                # Convert section name to a readable heading
                # e.g., "treatment-declined-provider" -> "TREATMENT DECLINED PROVIDER"
                section_heading = safe_strip(
                    section_name.replace("-", " ").replace("_", " ").upper()
                )

            # Check for [MANDATORY] tag in heading
            if not is_mandatory and section_heading:
                is_mandatory = "[MANDATORY]" in section_heading

            # Process this section's content
            processed_body = self.option_processor.process_single_section(
                section_body, keyword_selections
            )

            # Check if any options within this section are actually selected
            has_selected_options = check_section_has_selected_options(
                section_body, keyword_selections, self.template_content
            )

            # Check if section has any option blocks at all
            has_option_blocks = bool(
                re.search(r"\[OPTION_IF:", section_body)
                or re.search(r"\[SELECT_ONE\]", section_body)
            )

            # Decide whether to include this section in final output
            # Include if:
            # 1. Section has processed content (options were selected/processed)
            # 2. Section is mandatory (even if no options selected)
            # 3. Section has no option blocks (plain text sections)
            if is_section_tooltip:
                should_include = bool(safe_strip(processed_body))
            else:
                # Include if there's processed content AND (has selected options OR no option blocks OR is mandatory)
                should_include = bool(safe_strip(processed_body)) and (
                    has_selected_options or not has_option_blocks or is_mandatory
                )

            if should_include:
                # Always add section heading if it exists and we have content
                if section_heading:
                    final_section = f"{section_heading}\n{processed_body}"
                    processed_sections.append(final_section)
                else:
                    # If no heading found, still include the content
                    processed_sections.append(processed_body)
            elif is_mandatory and not has_option_blocks:
                if section_heading:
                    display_heading = safe_strip(
                        section_heading.replace("[MANDATORY]", "")
                    )
                    processed_sections.append(
                        f"{display_heading}\nAssessment completed and documented."
                    )

        # Remove the original SECTION_NAME blocks to prevent duplication
        result = content
        for section_name, _ in section_matches:
            section_name = safe_strip(section_name).strip('"')
            pattern = (
                rf'\[SECTION_NAME:\s*"{re.escape(section_name)}"\].*?\[/SECTION_NAME\]'
            )
            result = re.sub(pattern, "", result, flags=re.DOTALL)

        # Clean up empty lines
        result = re.sub(r"\n\s*\n\s*\n", "\n\n", result)
        result = safe_strip(result)

        # Add processed sections at the beginning
        if processed_sections:
            processed_content = "\n\n".join(processed_sections)
            if safe_strip(result):
                result = processed_content + "\n\n" + result
            else:
                result = processed_content

        return result
