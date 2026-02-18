"""
Conditional block processing for template logic.
Handles INCLUDE_IF, EXCLUDE_IF, SHOW_IF, HIDE_IF blocks with various conditions.
"""

import re
from typing import Dict

from .constants import (
    EXCLUDE_IF_ALL_PATTERN,
    EXCLUDE_IF_ANY_PATTERN,
    EXCLUDE_IF_CONDITION_PATTERN,
    EXCLUDE_IF_OPTION_PATTERN,
    HIDE_OPTIONS_IF_ALL_PATTERN,
    HIDE_OPTIONS_IF_ANY_PATTERN,
    HIDE_OPTIONS_IF_OPTION_PATTERN,
    INCLUDE_IF_ALL_PATTERN,
    INCLUDE_IF_ANY_PATTERN,
    INCLUDE_IF_CONDITION_PATTERN,
    INCLUDE_IF_GROUP_PATTERN,
    INCLUDE_IF_OPTION_PATTERN,
    INCLUDE_IF_SECTION_PATTERN,
    OPTION_ID_PATTERN,
    SHOW_OPTIONS_IF_ALL_PATTERN,
    SHOW_OPTIONS_IF_ANY_PATTERN,
    SHOW_OPTIONS_IF_OPTION_PATTERN,
)
from .utils import safe_strip


class ConditionalProcessor:
    """Processes all types of conditional blocks in templates."""

    def __init__(self, text_inputs: Dict[str, str] = None):
        """
        Initialize conditional processor.

        Args:
            text_inputs: Dictionary of text input values for placeholder conditions
        """
        self.text_inputs = text_inputs or {}

    def process_conditional_blocks(  # pylint: disable=too-many-locals, too-many-statements
        self, content: str, keyword_selections: Dict[str, bool]
    ) -> str:
        """
        Process all conditional blocks: INCLUDE_IF, EXCLUDE_IF, SHOW_IF, HIDE_IF.
        """

        # Process INCLUDE_IF_ANY blocks
        def process_include_block(match) -> str:
            conditions_str = match.group(1)
            block_content = match.group(2)

            # Extract conditions
            quoted_conditions = re.findall(r'"([^"]+)"', conditions_str)
            unquoted_conditions = [
                safe_strip(c)
                for c in conditions_str.split(",")
                if safe_strip(c) and '"' not in c
            ]
            all_conditions = quoted_conditions + unquoted_conditions

            # Check if any positive conditions are met
            positive_conditions_met = []
            for condition in all_conditions:
                condition = safe_strip(condition)
                if keyword_selections.get(condition, False):
                    positive_conditions_met.append(condition)

            # Check for None blocking conditions (condition-specific only)
            # Only block if there's a condition-specific None variant, not a generic "None"
            none_blocking_conditions = []
            for condition in all_conditions:
                condition = safe_strip(condition)
                # Only check for condition-specific None variants
                # NOT the generic "None" which could come from anywhere
                none_variants = [
                    f"{condition}_None",
                    f"None_{condition}",
                    condition if "none" in condition.lower() else None,
                ]
                none_variants = [v for v in none_variants if v is not None]

                for none_variant in none_variants:
                    if keyword_selections.get(none_variant, False):
                        none_blocking_conditions.append(condition)
                        break

            # If any blocking "None" condition is found, exclude this block
            if none_blocking_conditions:
                return ""

            # If positive conditions are met, include the block
            if positive_conditions_met:
                return block_content

            # Override check: include if any OPTION_ID within block is selected
            option_ids = re.findall(OPTION_ID_PATTERN, block_content)
            for option_id in option_ids:
                if keyword_selections.get(option_id, False):
                    return block_content

            return ""

        # Process EXCLUDE_IF_ANY blocks
        def process_exclude_block(match) -> str:
            conditions_str = match.group(1)
            block_content = match.group(2)

            quoted_conditions = re.findall(r'"([^"]+)"', conditions_str)
            unquoted_conditions = [
                safe_strip(c)
                for c in conditions_str.split(",")
                if safe_strip(c) and '"' not in c
            ]
            all_conditions = quoted_conditions + unquoted_conditions

            # Exclude if any condition is met
            for condition in all_conditions:
                condition = safe_strip(condition)
                if keyword_selections.get(condition, False):
                    return ""

            return block_content

        # Process EXCLUDE_IF_ALL blocks
        def process_exclude_all_block(match) -> str:
            conditions_str = match.group(1)
            block_content = match.group(2)

            quoted_conditions = re.findall(r'"([^"]+)"', conditions_str)
            unquoted_conditions = [
                safe_strip(c)
                for c in conditions_str.split(",")
                if safe_strip(c) and '"' not in c
            ]
            all_conditions = quoted_conditions + unquoted_conditions

            # Check if ALL conditions are met
            all_conditions_met = True
            for condition in all_conditions:
                condition_met = False
                for selected_key in keyword_selections:
                    if keyword_selections[selected_key] and (
                        selected_key == condition
                        or condition in selected_key
                        or selected_key in condition
                    ):
                        condition_met = True
                        break

                if not condition_met:
                    all_conditions_met = False
                    break

            # Exclude if ALL conditions are met
            if all_conditions_met:
                return ""

            return block_content

        # Process INCLUDE_IF_ALL blocks
        def process_include_all_block(match) -> str:
            conditions_str = match.group(1)
            block_content = match.group(2)

            quoted_conditions = re.findall(r'"([^"]+)"', conditions_str)
            unquoted_conditions = re.findall(
                r"\b([A-Za-z_][A-Za-z0-9_]*)\b", re.sub(r'"[^"]*"', "", conditions_str)
            )
            all_conditions = quoted_conditions + unquoted_conditions

            # Check ALL conditions must be true
            for condition in all_conditions:
                condition = safe_strip(condition)
                if not condition:
                    continue

                found = False
                for key, is_selected in keyword_selections.items():
                    if is_selected and (condition in key or key == condition):
                        found = True
                        break

                if not found:
                    return ""

            return block_content

        # Process INCLUDE_IF_SECTION blocks
        def process_include_section_block(match) -> str:
            section_id = match.group(1)
            block_content = match.group(2)

            section_included = keyword_selections.get(f"section_{section_id}", False)
            if section_included:
                return block_content
            return ""

        # Process INCLUDE_IF_OPTION blocks
        def process_include_option_block(match) -> str:
            option_id = match.group(1)
            block_content = match.group(2)

            option_selected = keyword_selections.get(option_id, False)
            if option_selected:
                return block_content
            return ""

        # Process INCLUDE_IF_GROUP blocks
        def process_include_group_block(match) -> str:
            group_id = match.group(1)
            block_content = match.group(2)

            group_found = False
            for key, is_selected in keyword_selections.items():
                if is_selected and f"group_{group_id}" in key:
                    group_found = True
                    break

            if group_found:
                return block_content
            return ""

        # Process EXCLUDE_IF_OPTION blocks
        def process_exclude_option_block(match) -> str:
            option_id = match.group(1)
            block_content = match.group(2)

            option_selected = keyword_selections.get(option_id, False)
            if option_selected:
                return ""
            return block_content

        # Process inline SHOW_OPTIONS_IF blocks
        def process_show_options_if_option(match) -> str:
            option_id = match.group(1)
            block_content = match.group(2)

            option_selected = keyword_selections.get(option_id, False)
            if option_selected:
                return block_content
            return ""

        def process_show_options_if_any(match) -> str:
            conditions_str = match.group(1)
            block_content = match.group(2)

            quoted_conditions = re.findall(r'"([^"]+)"', conditions_str)
            unquoted_conditions = re.findall(
                r"\b([A-Za-z_][A-Za-z0-9_]*)\b", re.sub(r'"[^"]*"', "", conditions_str)
            )
            all_conditions = quoted_conditions + unquoted_conditions

            for condition in all_conditions:
                for selected_key in keyword_selections:
                    if keyword_selections[selected_key] and (
                        selected_key == condition
                        or condition in selected_key
                        or selected_key in condition
                    ):
                        return block_content
            return ""

        def process_show_options_if_all(match) -> str:
            conditions_str = match.group(1)
            block_content = match.group(2)

            quoted_conditions = re.findall(r'"([^"]+)"', conditions_str)
            unquoted_conditions = re.findall(
                r"\b([A-Za-z_][A-Za-z0-9_]*)\b", re.sub(r'"[^"]*"', "", conditions_str)
            )
            all_conditions = quoted_conditions + unquoted_conditions

            for condition in all_conditions:
                condition_met = False
                for selected_key in keyword_selections:
                    if keyword_selections[selected_key] and (
                        selected_key == condition
                        or condition in selected_key
                        or selected_key in condition
                    ):
                        condition_met = True
                        break

                if not condition_met:
                    return ""

            return block_content

        # Process inline HIDE_OPTIONS_IF blocks
        def process_hide_options_if_option(match) -> str:
            option_id = match.group(1)
            block_content = match.group(2)

            option_selected = keyword_selections.get(option_id, False)
            if option_selected:
                return ""
            return block_content

        def process_hide_options_if_any(match) -> str:
            conditions_str = match.group(1)
            block_content = match.group(2)

            quoted_conditions = re.findall(r'"([^"]+)"', conditions_str)
            unquoted_conditions = re.findall(
                r"\b([A-Za-z_][A-Za-z0-9_]*)\b", re.sub(r'"[^"]*"', "", conditions_str)
            )
            all_conditions = quoted_conditions + unquoted_conditions

            for condition in all_conditions:
                for selected_key in keyword_selections:
                    if keyword_selections[selected_key] and (
                        selected_key == condition
                        or condition in selected_key
                        or selected_key in condition
                    ):
                        return ""
            return block_content

        def process_hide_options_if_all(match) -> str:
            conditions_str = match.group(1)
            block_content = match.group(2)

            quoted_conditions = re.findall(r'"([^"]+)"', conditions_str)
            unquoted_conditions = re.findall(
                r"\b([A-Za-z_][A-Za-z0-9_]*)\b", re.sub(r'"[^"]*"', "", conditions_str)
            )
            all_conditions = quoted_conditions + unquoted_conditions

            all_conditions_met = True
            for condition in all_conditions:
                condition_met = False
                for selected_key in keyword_selections:
                    if keyword_selections[selected_key] and (
                        selected_key == condition
                        or condition in selected_key
                        or selected_key in condition
                    ):
                        condition_met = True
                        break

                if not condition_met:
                    all_conditions_met = False
                    break

            if all_conditions_met:
                return ""

            return block_content

        max_iterations = 10
        iteration = 0

        while iteration < max_iterations:
            iteration += 1
            previous_content = content

            # Process each type of conditional block
            content = re.sub(
                INCLUDE_IF_ANY_PATTERN, process_include_block, content, flags=re.DOTALL
            )
            content = re.sub(
                EXCLUDE_IF_ANY_PATTERN, process_exclude_block, content, flags=re.DOTALL
            )
            content = re.sub(
                EXCLUDE_IF_ALL_PATTERN,
                process_exclude_all_block,
                content,
                flags=re.DOTALL,
            )
            content = re.sub(
                INCLUDE_IF_ALL_PATTERN,
                process_include_all_block,
                content,
                flags=re.DOTALL,
            )

            if content == previous_content:
                break

        content = re.sub(
            INCLUDE_IF_SECTION_PATTERN,
            process_include_section_block,
            content,
            flags=re.DOTALL,
        )
        content = re.sub(
            INCLUDE_IF_OPTION_PATTERN,
            process_include_option_block,
            content,
            flags=re.DOTALL,
        )
        content = re.sub(
            INCLUDE_IF_GROUP_PATTERN,
            process_include_group_block,
            content,
            flags=re.DOTALL,
        )
        content = re.sub(
            EXCLUDE_IF_OPTION_PATTERN,
            process_exclude_option_block,
            content,
            flags=re.DOTALL,
        )

        # Process inline/option-level conditional blocks
        content = re.sub(
            SHOW_OPTIONS_IF_OPTION_PATTERN,
            process_show_options_if_option,
            content,
            flags=re.DOTALL,
        )
        content = re.sub(
            SHOW_OPTIONS_IF_ANY_PATTERN,
            process_show_options_if_any,
            content,
            flags=re.DOTALL,
        )
        content = re.sub(
            SHOW_OPTIONS_IF_ALL_PATTERN,
            process_show_options_if_all,
            content,
            flags=re.DOTALL,
        )
        content = re.sub(
            HIDE_OPTIONS_IF_OPTION_PATTERN,
            process_hide_options_if_option,
            content,
            flags=re.DOTALL,
        )
        content = re.sub(
            HIDE_OPTIONS_IF_ANY_PATTERN,
            process_hide_options_if_any,
            content,
            flags=re.DOTALL,
        )
        content = re.sub(
            HIDE_OPTIONS_IF_ALL_PATTERN,
            process_hide_options_if_all,
            content,
            flags=re.DOTALL,
        )

        # Process conditional placeholder logic
        content = self.process_conditional_placeholders(content)

        # Clean up any leftover conditional block closing tags
        # These can remain after nested blocks are processed and cause issues
        content = re.sub(r"\[/INCLUDE_IF_ANY\]\s*", "", content)
        content = re.sub(r"\[/EXCLUDE_IF_ANY\]\s*", "", content)
        content = re.sub(r"\[/INCLUDE_IF_ALL\]\s*", "", content)
        content = re.sub(r"\[/EXCLUDE_IF_ALL\]\s*", "", content)
        content = re.sub(r"\[/INCLUDE_IF_SECTION\]\s*", "", content)
        content = re.sub(r"\[/INCLUDE_IF_OPTION\]\s*", "", content)
        content = re.sub(r"\[/EXCLUDE_IF_OPTION\]\s*", "", content)

        return content

    def process_conditional_placeholders(self, content: str) -> str:
        """
        Process INCLUDE_IF and EXCLUDE_IF blocks with placeholder conditions.
        Supports operators: ==, !=, >, <, >=, <=
        Supports AND/OR logic with parentheses.
        """

        def evaluate_condition(  # pylint: disable=too-many-return-statements, too-many-branches
            condition_str: str,
        ) -> bool:
            """Evaluate a single condition like '{patient_age} > 65'"""
            condition_pattern = r"\{([^}]+)\}\s*([><=!]+)\s*(.+)"
            match = re.match(condition_pattern, safe_strip(condition_str))

            if not match:
                return False

            placeholder_name = match.group(1)
            operator = match.group(2)
            expected_value = safe_strip(match.group(3)).strip("\"'")

            # Get actual value from text inputs
            actual_value = self.text_inputs.get(placeholder_name, "")

            # Handle potential non-string inputs
            if isinstance(actual_value, (list, tuple)):
                # Keep taking first element to avoid breaking numeric comparisons
                actual_value = safe_strip(actual_value[0]) if actual_value else ""
            else:
                actual_value = safe_strip(actual_value)

            if not actual_value:
                return False

            # Try numeric comparison first
            try:
                actual_num = float(actual_value)
                expected_num = float(expected_value)

                if operator == "==":
                    return actual_num == expected_num
                if operator == "!=":
                    return actual_num != expected_num
                if operator == ">":
                    return actual_num > expected_num
                if operator == "<":
                    return actual_num < expected_num
                if operator == ">=":
                    return actual_num >= expected_num
                if operator == "<=":
                    return actual_num <= expected_num

            except ValueError:
                # Fall back to string comparison
                if operator == "==":
                    return actual_value == expected_value
                if operator == "!=":
                    return actual_value != expected_value
                return False

            return False

        def evaluate_complex_condition(condition_str: str) -> bool:
            """Evaluate complex conditions with AND/OR logic"""
            condition_str = safe_strip(condition_str)

            # Handle OR logic first (lower precedence)
            if " OR " in condition_str:
                or_parts = condition_str.split(" OR ")
                return any(
                    evaluate_complex_condition(safe_strip(part)) for part in or_parts
                )

            # Handle AND logic
            if " AND " in condition_str:
                and_parts = condition_str.split(" AND ")
                return all(
                    evaluate_complex_condition(safe_strip(part)) for part in and_parts
                )

            # Handle parentheses
            if condition_str.startswith("(") and condition_str.endswith(")"):
                return evaluate_complex_condition(condition_str[1:-1])

            # Single condition
            return evaluate_condition(condition_str)

        # Process INCLUDE_IF blocks
        def process_include_if_block(match) -> str:
            condition_str = match.group(1)
            block_content = match.group(2)

            if evaluate_complex_condition(condition_str):
                return block_content
            return ""

        # Process EXCLUDE_IF blocks
        def process_exclude_if_block(match) -> str:
            condition_str = match.group(1)
            block_content = match.group(2)

            if evaluate_complex_condition(condition_str):
                return ""
            return block_content

        # Apply conditional placeholder processing
        content = re.sub(
            INCLUDE_IF_CONDITION_PATTERN,
            process_include_if_block,
            content,
            flags=re.DOTALL,
        )
        content = re.sub(
            EXCLUDE_IF_CONDITION_PATTERN,
            process_exclude_if_block,
            content,
            flags=re.DOTALL,
        )

        return content
