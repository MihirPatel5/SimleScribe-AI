"""
Main orchestration class for clinical note generation.
Small coordinator that delegates to specialized modules.
"""

import re
from typing import Any, Dict, List, Optional, Tuple

# Import specialized processors
from .conditional_processor import ConditionalProcessor
from .formatters import (
    cleanup_template_artifacts,
    format_final_note,
    generate_section_headers,
    remove_prompts,
)
from .option_processor import OptionProcessor
from .placeholder_manager import detect_missed_data, replace_placeholders
from .section_processor import SectionProcessor
from .utils import safe_strip


class KeywordNoteGenerator:
    """
    Main orchestration class for generating clinical notes.
    Delegates to specialized modules for each processing step.
    """

    def __init__(self, template_config: Optional[Dict[str, Any]] = None):
        """
        Initialize the keyword note generator.

        Args:
            template_config: Optional template configuration for customization
        """
        self.template_config = template_config or {}
        self.keyword_selections = {}
        self.text_inputs = {}
        self.template_content = ""
        self.selected_options = {}

    def generate_note(  # pylint: disable = too-many-locals, too-many-nested-blocks, too-many-statements, too-many-branches
        self,
        template_content: str,
        keyword_selections: Dict[str, bool],
        text_inputs: Dict[str, str],
    ) -> Dict[str, Any]:
        """
        Generate a clinical note from keyword selections.

        10-Step Processing Pipeline:
        1. Remove prompts/tooltips
        2. Process conditional blocks
        3. Process section structure
        4. Process SELECT_ONE blocks
        5. Process SELECT_MULTIPLE blocks
        6. Process OPTION_IF blocks
        7. Replace placeholders
        8. Cleanup artifacts
        9. Format final note
        10. Generate section headers
        11. Detect missed data

        Returns:
            Dictionary with 'treatment_note', 'dictated_note', 'missed_data'
        """
        # Store for use by processors
        self.keyword_selections = keyword_selections
        self.text_inputs = text_inputs
        self.template_content = template_content
        self.selected_options = {}

        try:  # pylint: disable = too-many-nested-blocks
            # Step 1: Remove display-only prompts
            processed_content = remove_prompts(template_content)

            # Step 2: Process conditional blocks
            conditional_proc = ConditionalProcessor(text_inputs)
            processed_content = conditional_proc.process_conditional_blocks(
                processed_content, keyword_selections
            )

            # Step 3-5: Process sections and options
            option_proc = OptionProcessor(template_content, self.template_config)
            section_proc = SectionProcessor(template_content, option_proc)

            processed_content = section_proc.process_section_structure(
                processed_content, keyword_selections
            )

            # Track selected options for dictated note
            self.selected_options = option_proc.selected_options

            # Step 4-5: Process remaining SELECT_ONE, SELECT_MULTIPLE, and OPTION_IF blocks
            processed_content = option_proc.process_select_one_blocks(
                processed_content, keyword_selections, text_inputs
            )
            processed_content = self._process_select_multiple_blocks(
                processed_content, keyword_selections, text_inputs
            )
            processed_content = option_proc.process_option_if_blocks(
                processed_content, keyword_selections, text_inputs
            )

            # Step 6: Replace placeholders
            processed_content = replace_placeholders(processed_content, text_inputs)

            # Step 6.5: Inject tooth surfaces using [TOOTH_SURFACES] tag
            # This is done AFTER placeholder replacement to avoid conflicts
            tooth_surfaces_text = ""
            if text_inputs:
                # 1) Direct key match
                raw = text_inputs.get("tooth_surfaces", "")
                if raw:
                    tooth_surfaces_text = safe_strip(raw)
                else:
                    # 2) Fuzzy search for any key containing "tooth_surfaces"
                    for name, value in text_inputs.items():
                        if not value:
                            continue
                        name_lc = str(name).lower()
                        if "tooth_surfaces" in name_lc or "tooth_surface" in name_lc:
                            tooth_surfaces_text = safe_strip(value)
                            break

            if tooth_surfaces_text:
                # Method 1: Replace [TOOTH_SURFACES] DSL tag
                if "[TOOTH_SURFACES]" in processed_content:
                    processed_content = processed_content.replace(
                        "[TOOTH_SURFACES]", tooth_surfaces_text
                    )
                    injected_via_tag = True
                else:
                    injected_via_tag = False

                # Method 2: Fallback to section header detection if tag not found
                if (
                    not injected_via_tag
                    and tooth_surfaces_text not in processed_content
                ):
                    lines = processed_content.split("\n") if processed_content else []
                    new_lines = []
                    injected = False

                    # List of section headers where tooth surfaces might appear
                    target_headers = [
                        "SURFACES RESTORED",
                        "TOOTH FILLING",
                        "FILLED TOOTH",
                        "RESTORATION",
                        "RESTORATIONS",
                        "FILLED TEETH",
                        "TEETH FILLED",
                    ]

                    for _idx, line in enumerate(lines):
                        new_lines.append(line)
                        if not injected:
                            line_upper = safe_strip(line).upper()
                            # Check if current line EXACTLY matches or STARTS WITH any target header
                            if any(
                                line_upper == header
                                or line_upper.startswith(header + " ")
                                for header in target_headers
                            ):
                                # Insert tooth surfaces right after the header
                                for extra in tooth_surfaces_text.split("\n"):
                                    if safe_strip(extra):
                                        new_lines.append(extra)
                                injected = True

                    if injected:
                        processed_content = "\n".join(new_lines)
                    else:
                        # Fallback: append at the end as a separate block
                        if processed_content:
                            processed_content = (
                                f"{processed_content}\n\n{tooth_surfaces_text}"
                            )
                        else:
                            processed_content = tooth_surfaces_text

            # Step 7: Cleanup artifacts
            processed_content = cleanup_template_artifacts(processed_content)

            # Step 8: Format final note
            final_note = format_final_note(processed_content)

            # Step 8.5: Extract Treatment Coordinator Tasks (Consolidation Feature)
            # Remove inline TC tasks and collect them for consolidated rendering at the end
            final_note, tc_tasks = self._extract_tc_tasks(final_note)

            # Step 9: Generate dictated note headers
            section_headers = generate_section_headers(self.selected_options)

            if tooth_surfaces_text and tooth_surfaces_text not in section_headers:
                if section_headers:
                    section_headers = f"{section_headers}\n\n{tooth_surfaces_text}"
                else:
                    section_headers = tooth_surfaces_text

            # Step 10: Detect missed data
            missed_data = detect_missed_data(
                final_note, keyword_selections, text_inputs
            )

            return {
                "treatment_note": final_note,
                "dictated_note": section_headers,
                "tc_tasks": tc_tasks,
                "missed_data": missed_data,
            }

        except Exception as e:  # pylint: disable=broad-exception-caught
            return {
                "treatment_note": f"Error generating note from keywords: {str(e)}",
                "missed_data": ["generation_error"],
                "error": str(e),
            }

    def _process_select_multiple_blocks(
        self,
        content: str,
        keyword_selections: Dict[str, bool],
        text_inputs: Dict[str, str],
    ) -> str:
        """
        Process SELECT_MULTIPLE blocks by removing the tags and processing selected options.

        SELECT_MULTIPLE blocks allow multiple options to be selected and all selected
        options' content should be included in the final note.
        """
        if not content:
            return content

        # Pattern to match [SELECT_MULTIPLE] ... [/SELECT_MULTIPLE] blocks
        pattern = r"\[SELECT_MULTIPLE(?::\s*[^\]]+)?\](.*?)\[/SELECT_MULTIPLE\]"

        def process_block(match):
            block_content = match.group(1)
            if not block_content:
                return ""

            # Process OPTION_IF blocks within the SELECT_MULTIPLE block
            # Pattern to match [OPTION_IF: option_id] ... [/OPTION_IF]
            option_pattern = r"\[OPTION_IF:\s*([^\]]+)\](.*?)\[/OPTION_IF\]"

            selected_contents = []
            for option_match in re.finditer(option_pattern, block_content, re.DOTALL):
                option_id = safe_strip(option_match.group(1))
                option_content = option_match.group(2)

                # Check if this option is selected
                if keyword_selections.get(option_id):
                    # Replace placeholders in the option content
                    from .placeholder_manager import replace_placeholders

                    processed_option = replace_placeholders(option_content, text_inputs)
                    processed_option = safe_strip(processed_option)
                    if processed_option:
                        selected_contents.append(processed_option)

            # Join all selected options with appropriate spacing
            if selected_contents:
                return "\n".join(selected_contents)
            return ""

        # Process all SELECT_MULTIPLE blocks
        processed = re.sub(pattern, process_block, content, flags=re.DOTALL)
        return processed

    def _extract_tc_tasks(  # pylint: disable = too-many-locals
        self, content: str
    ) -> Tuple[str, List[str]]:
        """
        Extract Treatment Coordinator tasks from the note content.
        Returns cleaned content (without TC section) and list of tasks.
        Robustly handles header variations and typos.
        """
        tasks = []
        if not content:
            return content, tasks

        header_pattern = r"(?:(?:\*\*|__)?TREATE?MENT\s+CO(?:O)?RDINAT(?:OR|ION|ING)?\s+TASKS?(?:\*\*|__)?\:?)"

        # 1. Find all start positions of TC headers
        matches = list(re.finditer(header_pattern, content, flags=re.IGNORECASE))
        if not matches:
            return content, tasks

        # We will reconstruct content by keeping parts NOT in TC sections
        # To do this safely with multiple sections, we'll mark ranges to remove
        ranges_to_remove = []

        for match in matches:
            start_pos = match.start()
            end_pos = match.end()

            # Analyze text AFTER the header to find the end of this section
            remainder = content[end_pos:]
            lines = remainder.split("\n")

            section_length = 0

            # Iterate lines effectively
            for i, line in enumerate(lines):
                # Skip the immediate empty line after header if present
                if i == 0 and not safe_strip(line):
                    section_length += len(line) + 1  # +1 for newline
                    continue

                clean_line = safe_strip(line)

                # Check for Start of NEXT SECTION
                # Heuristic: Uppercase line, not bulleted, distinct from current flow
                clean_no_md = clean_line.replace("*", "").replace("_", "")
                is_bullet = clean_line.startswith(("-", "•", "*"))

                # If line is mostly uppercase and not a bullet, likely a header
                if (
                    clean_no_md
                    and clean_no_md.isupper()
                    and len(clean_no_md) < 60
                    and not is_bullet
                    # And not just "TREATMENT COORDINATOR TASKS" again (handled by outer loop)
                    and "COORDINAT" not in clean_no_md
                ):
                    break  # End of this section

                # If it looks like a task, extract it
                # Logic update: Capture ALL lines in this section as tasks, except headers
                clean_no_bullet = safe_strip(re.sub(r"^[-•*]\s*", "", clean_line))
                if clean_no_bullet:
                    tasks.append(clean_no_bullet)

                # Add line length to removal range
                section_length += len(line) + 1  # +1 for newline

            # Mark this block (Header + Body) for removal
            ranges_to_remove.append((start_pos, end_pos + section_length))

        # Reconstruct content removing marked ranges
        # Sort ranges by start_pos to handle correctly
        ranges_to_remove.sort()

        new_content_parts = []
        curr_idx = 0

        for start, end in ranges_to_remove:
            # Append text before this section
            new_content_parts.append(content[curr_idx:start])
            curr_idx = end

        # Append remaining text
        new_content_parts.append(content[curr_idx:])

        cleaned_content = "".join(new_content_parts)

        # Clean up excessive newlines created by removal
        cleaned_content = safe_strip(re.sub(r"\n{3,}", "\n\n", cleaned_content))

        return cleaned_content, tasks


def generate_note_from_keywords(
    template_content: str,
    keyword_selections: Dict[str, bool],
    text_inputs: Dict[str, str],
    template_config: Optional[Dict[str, Any]] = None,
    debug: bool = False,
) -> Dict[str, Any]:
    """
    Convenience function for generating notes from keywords.

    Args:
        template_content: Template DSL content
        keyword_selections: Selected options {option_id: True/False}
        text_inputs: Text input values {placeholder: value}
        template_config: Optional configuration
        debug: Enable debug mode

    Returns:
        Dictionary with treatment_note, dictated_note, missed_data
    """
    config = template_config or {}
    if debug:
        config["debug"] = True

    generator = KeywordNoteGenerator(config)
    return generator.generate_note(template_content, keyword_selections, text_inputs)
