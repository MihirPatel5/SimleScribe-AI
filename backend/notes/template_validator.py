"""
Template syntax validation module for SmileScribeAI.
Provides line-by-line validation of template syntax with detailed error reporting.
"""

import re
from dataclasses import dataclass
from typing import Dict, List, Optional, Tuple


@dataclass
class ValidationError:
    """Represents a template validation error."""

    line_number: int
    line_content: str
    error_message: str
    error_type: str
    column: Optional[int] = None


class TemplateValidator:
    """Validates template syntax line by line."""

    def __init__(self):
        # Template syntax patterns
        self.patterns = {
            "section_name_start": r'^\[SECTION_NAME:\s*"([^"]+)"\]$',
            "section_name_end": r"^\[/SECTION_NAME\]$",
            "section_start": r"^\[SECTION\]$",
            "section_end": r"^\[/SECTION\]$",
            "option_if_start": r"^\[OPTION_IF:\s*(.+?)\]$",
            "option_if_end": r"^\[/OPTION_IF\]$",
            "select_one_start": r"^\[SELECT_ONE\]$",
            "select_one_end": r"^\[/SELECT_ONE\]$",
            "include_if_any": r"^\[INCLUDE_IF_ANY:\s*(.+?)\]$",
            "include_if_any_end": r"^\[/INCLUDE_IF_ANY\]$",
            "exclude_if_any": r"^\[EXCLUDE_IF_ANY:\s*(.+?)\]$",
            "exclude_if_any_end": r"^\[/EXCLUDE_IF_ANY\]$",
            "option_id": r'\[OPTION_ID:\s*"([^"]+)"\]',
            "group_id": r'\[GROUP_ID:\s*"([^"]+)"\]',
            "default": r"\[DEFAULT\]",
            "prompt": r"^\[PROMPT:\s*(.+?)\]$",
            "mandatory": r"^\[MANDATORY\]$",
            "mandatory_end": r"^\[/MANDATORY\]$",
        }

        # Stack to track nested blocks
        self.block_stack = []

    def validate_template(self, template_content: str) -> List[ValidationError]:
        """
        Validate entire template content and return list of errors.

        Args:
            template_content: The template content to validate

        Returns:
            List of ValidationError objects
        """
        if not template_content:
            return []

        lines = template_content.split("\n")
        errors = []
        self.block_stack = []

        for line_num, line in enumerate(lines, 1):
            # Track block nesting first to maintain context
            self._track_block_nesting(line, line_num)

            # Then validate the line with proper context
            line_errors = self._validate_line(line, line_num)
            errors.extend(line_errors)

        # Check for unclosed blocks
        if self.block_stack:
            for block in self.block_stack:
                errors.append(
                    ValidationError(
                        line_number=block["line_number"],
                        line_content=block["content"],
                        error_message=f"Unclosed block: {block['type']}",
                        error_type="UNCLOSED_BLOCK",
                    )
                )

        return errors

    def _validate_line(self, line: str, line_number: int) -> List[ValidationError]:
        """Validate a single line of template content."""
        errors = []

        # Skip empty lines and comments
        if not line.strip() or line.strip().startswith("#"):
            return errors

        # Check for smart quotes first - if found, only show smart quote errors
        smart_quote_errors = self._validate_smart_quotes(line, line_number)
        if smart_quote_errors:
            return smart_quote_errors

        # Check for template syntax elements
        errors.extend(self._validate_quotes(line, line_number))
        errors.extend(self._validate_brackets(line, line_number))
        errors.extend(self._validate_option_if(line, line_number))
        errors.extend(self._validate_section_name(line, line_number))
        errors.extend(self._validate_structural_issues(line, line_number))

        return errors

    def _is_template_syntax(self, line: str) -> bool:
        """Check if line contains template syntax."""
        return "[" in line and "]" in line

    def _validate_template_syntax(
        self, line: str, line_number: int
    ) -> List[ValidationError]:
        """Validate template syntax elements in a line."""
        errors = []

        # Check for quote matching in template elements
        errors.extend(self._validate_quotes(line, line_number))

        # Check for bracket matching
        errors.extend(self._validate_brackets(line, line_number))

        # Check specific template patterns
        errors.extend(self._validate_template_patterns(line, line_number))

        return errors

    def _validate_quotes(self, line: str, line_number: int) -> List[ValidationError]:
        """Validate quote matching in template syntax."""
        errors = []

        # Skip OPTION_IF lines as they have their own validation
        if "OPTION_IF:" in line:
            return errors

        # Find all template blocks in the line
        template_blocks = re.findall(r"\[([^\]]+)\]", line)

        for block in template_blocks:
            # Count quotes in each block
            quote_count = block.count('"')

            # Check for unmatched quotes
            if quote_count % 2 != 0:
                errors.append(
                    ValidationError(
                        line_number=line_number,
                        line_content=line,
                        error_message="Unmatched quotes in template syntax",
                        error_type="QUOTE_MISMATCH",
                    )
                )

            # Check for proper quote pairing around values
            if ":" in block and quote_count > 0:
                # Extract the part after the colon
                parts = block.split(":", 1)
                if len(parts) > 1:
                    value_part = parts[1].strip()
                    if not self._validate_quote_pairing(value_part):
                        errors.append(
                            ValidationError(
                                line_number=line_number,
                                line_content=line,
                                error_message="Invalid quote pairing in template values",
                                error_type="INVALID_QUOTE_PAIRING",
                            )
                        )

        return errors

    def _validate_quote_pairing(self, text: str) -> bool:
        """Validate that quotes are properly paired in template values."""
        text = text.strip()

        # If it contains quotes, validate the pattern
        if '"' in text:
            # Pattern should allow: quoted strings, bracketed elements, in any order
            # Examples: "value1", "value2", [DEFAULT], [OPTION_ID: "id"]
            pattern = r'^(?:"[^"]*"|\[[^\]]+\])(?:\s*,\s*(?:"[^"]*"|\[[^\]]+\]))*$'
            return bool(re.match(pattern, text))

        return True

    def _validate_brackets(self, line: str, line_number: int) -> List[ValidationError]:
        """Validate bracket matching in template syntax."""
        errors = []

        # Count opening and closing brackets
        open_brackets = line.count("[")
        close_brackets = line.count("]")

        # Basic bracket count validation
        if open_brackets != close_brackets:
            errors.append(
                ValidationError(
                    line_number=line_number,
                    line_content=line,
                    error_message="Mismatched brackets in template syntax",
                    error_type="BRACKET_MISMATCH",
                )
            )

        # Check for nested brackets (not allowed in most cases)
        bracket_depth = 0
        for char in line:
            if char == "[":
                bracket_depth += 1
                if bracket_depth > 1:
                    # Check if this is a valid nested case (like OPTION_ID inside OPTION_IF)
                    if not self._is_valid_nested_bracket(line):
                        errors.append(
                            ValidationError(
                                line_number=line_number,
                                line_content=line,
                                error_message="Invalid nested brackets in template syntax",
                                error_type="INVALID_NESTING",
                            )
                        )
                        break
            elif char == "]":
                bracket_depth -= 1

        return errors

    def _is_valid_nested_bracket(self, line: str) -> bool:
        """Check if nested brackets are valid (e.g., OPTION_ID inside OPTION_IF)."""
        # Valid nested patterns
        valid_nested = [
            r"\[OPTION_IF:.*\[OPTION_ID:.*\].*\]",
            r"\[OPTION_IF:.*\[GROUP_ID:.*\].*\]",
            r"\[OPTION_IF:.*\[DEFAULT\].*\]",
        ]

        for pattern in valid_nested:
            if re.search(pattern, line):
                return True

        return False

    def _validate_template_patterns(
        self, line: str, line_number: int
    ) -> List[ValidationError]:
        """Validate specific template patterns."""
        errors = []

        # Check OPTION_IF syntax
        if "OPTION_IF:" in line:
            errors.extend(self._validate_option_if(line, line_number))

        # Check SECTION_NAME syntax
        if "SECTION_NAME:" in line:
            errors.extend(self._validate_section_name(line, line_number))

        # Check PROMPT syntax
        if "PROMPT:" in line:
            errors.extend(self._validate_prompt(line, line_number))

        # Check for invalid combinations
        errors.extend(self._validate_invalid_combinations(line, line_number))

        return errors

    def _validate_option_if(  # pylint: disable = too-many-branches
        self, line: str, line_number: int
    ) -> List[ValidationError]:  # pylint: disable = too-many-branches
        """Validate OPTION_IF syntax."""
        errors = []

        # Look for OPTION_IF and extract content properly handling nested brackets
        start_pos = line.find("[OPTION_IF:")
        if start_pos != -1:
            # Find the content between OPTION_IF: and the closing ]
            content_start = start_pos + len("[OPTION_IF:")
            bracket_count = 1
            pos = content_start

            while pos < len(line) and bracket_count > 0:
                if line[pos] == "[":
                    bracket_count += 1
                elif line[pos] == "]":
                    bracket_count -= 1
                pos += 1

            if bracket_count == 0:
                content = line[content_start : pos - 1].strip()

                # Create a mock match object for consistent handling
                class MockMatch:
                    def __init__(self, content):
                        self._content = content

                    def group(self, n):
                        return self._content if n == 1 else None

                match = MockMatch(content)
            else:
                match = None
        else:
            match = None

        if match:
            content = match.group(1)

            # Check if content has proper structure
            if not content.strip():
                errors.append(
                    ValidationError(
                        line_number=line_number,
                        line_content=line,
                        error_message="OPTION_IF cannot be empty",
                        error_type="EMPTY_OPTION_IF",
                    )
                )
                return errors

            # Check for quote mismatch first - highest priority
            quote_count = content.count('"')
            if quote_count % 2 != 0:
                errors.append(
                    ValidationError(
                        line_number=line_number,
                        line_content=line,
                        error_message="Unmatched quotes in template syntax",
                        error_type="QUOTE_MISMATCH",
                    )
                )
                return errors  # Stop here, don't check other validations

            # Check for smart quotes - if found, skip other validations
            has_smart_quotes = (
                "\u201c" in content
                or "\u201d" in content
                or "\u2018" in content
                or "\u2019" in content
            )

            if has_smart_quotes:
                return errors  # Smart quotes are handled by _validate_smart_quotes

            # Check if OPTION_IF only contains DEFAULT tag without option names
            if self._is_only_default_tag(content):
                errors.append(
                    ValidationError(
                        line_number=line_number,
                        line_content=line,
                        error_message='OPTION_IF with only [DEFAULT] tag must include option names. Example: [OPTION_IF: "option-name", [DEFAULT]]',
                        error_type="DEFAULT_ONLY_OPTION_IF",
                    )
                )
                return errors  # Stop validation here as this is a critical error

            # Only validate keywords if no quote issues
            if '"' in content:
                # Should have proper comma-separated quoted keywords
                if not self._validate_option_if_keywords(content):
                    errors.append(
                        ValidationError(
                            line_number=line_number,
                            line_content=line,
                            error_message="Invalid keyword format in OPTION_IF",
                            error_type="INVALID_OPTION_IF_KEYWORDS",
                        )
                    )
            # Also validate the overall structure
            elif not self._validate_quote_pairing(content):
                errors.append(
                    ValidationError(
                        line_number=line_number,
                        line_content=line,
                        error_message="Invalid quote pairing in template values",
                        error_type="INVALID_QUOTE_PAIRING",
                    )
                )

        return errors

    def _is_only_default_tag(self, content: str) -> bool:
        """
        Check if OPTION_IF content only contains [DEFAULT] tag and/or [OPTION_ID] tags without any option names.

        Args:
            content: The content inside OPTION_IF brackets

        Returns:
            True if only DEFAULT/OPTION_ID tags are present without option names, False otherwise
        """
        # Remove whitespace for analysis
        content_clean = content.strip()

        # Check if content is exactly [DEFAULT] or contains only [DEFAULT] with whitespace/commas
        if content_clean == "[DEFAULT]":
            return True

        # Check for patterns like ", [DEFAULT]" or "[DEFAULT]," (only commas and DEFAULT)
        # Remove all whitespace and commas, then check if only [DEFAULT] remains
        content_no_whitespace = re.sub(r"[\s,]+", "", content_clean)
        if content_no_whitespace == "[DEFAULT]":
            return True

        # Check if content only contains [DEFAULT] and [OPTION_ID:...] tags without option names
        # Remove [DEFAULT] and [OPTION_ID:...] patterns, then check if anything meaningful remains
        content_without_tags = content_clean
        content_without_tags = re.sub(r"\[DEFAULT\]", "", content_without_tags)
        content_without_tags = re.sub(
            r'\[OPTION_ID:\s*"[^"]*"\]', "", content_without_tags
        )

        # Remove whitespace and commas
        remaining = re.sub(r"[\s,]+", "", content_without_tags)

        # If nothing meaningful remains, it means only DEFAULT and/or OPTION_ID were present
        return len(remaining) == 0

    def _validate_option_if_keywords(self, content: str) -> bool:
        """Validate keywords in OPTION_IF content."""
        # Check for smart quotes (curly quotes)
        if (
            "\u201c" in content
            or "\u201d" in content
            or "\u2018" in content
            or "\u2019" in content
        ):
            return False

        # Check for improper keyword grouping (commas within quotes)
        # Keywords should be individually quoted: "keyword1", "keyword2"
        # Not grouped: "keyword1, keyword2"
        quoted_parts = re.findall(r'"([^"]*)"', content)

        for part in quoted_parts:
            if "," in part:
                # This indicates improper grouping like "has HIV, AIDS"
                return False

        return True

    def _validate_smart_quotes(
        self, line: str, line_number: int
    ) -> List[ValidationError]:
        """Validate for smart quotes (curly quotes) which should be straight quotes."""
        errors = []

        # Check for curly quotes only (not regular punctuation)
        smart_quotes = [
            "\u201c",
            "\u201d",
            "\u2018",
            "\u2019",
        ]  # Left/right double quotes, left/right single quotes
        for quote in smart_quotes:
            if quote in line:
                errors.append(
                    ValidationError(
                        line_number=line_number,
                        line_content=line,
                        error_message=f"Smart quote '{quote}' found. Use straight quotes \" instead.",
                        error_type="SMART_QUOTE_ERROR",
                    )
                )

        return errors

    def _validate_structural_issues(
        self, line: str, line_number: int
    ) -> List[ValidationError]:
        """Validate structural issues like double brackets, unlabeled sections."""
        errors = []

        # Check for improper double closing brackets (but allow valid nesting like [OPTION_ID: "id"]])
        # Only flag if it's clearly an error pattern, not valid nesting
        if "]]" in line:
            # Check if this is valid nesting (like [OPTION_IF: ..., [OPTION_ID: "..."]])
            # Count opening and closing brackets to see if it's balanced
            open_count = line.count("[")
            close_count = line.count("]")

            # If brackets are unbalanced or there are obvious syntax errors, flag it
            if open_count != close_count or line.endswith("]]]"):
                errors.append(
                    ValidationError(
                        line_number=line_number,
                        line_content=line,
                        error_message="Double closing bracket ']]' found. Check bracket nesting.",
                        error_type="DOUBLE_BRACKET_ERROR",
                    )
                )

        # Check for unlabeled [SECTION] (should be within [SECTION_NAME] block)
        if line.strip() == "[SECTION]":
            # Check if we're currently inside a SECTION_NAME block
            in_section_name = False
            for block in self.block_stack:
                if block["type"] == "SECTION_NAME":
                    in_section_name = True
                    break

            if not in_section_name:
                errors.append(
                    ValidationError(
                        line_number=line_number,
                        line_content=line,
                        error_message='Unlabeled [SECTION] found. Should be preceded by [SECTION_NAME: "label"].',
                        error_type="UNLABELED_SECTION_ERROR",
                    )
                )

        return errors

    def _validate_section_name(
        self, line: str, line_number: int
    ) -> List[ValidationError]:
        """Validate SECTION_NAME syntax."""
        errors = []

        if line.strip().startswith("[SECTION_NAME:"):
            pattern = r'^\[SECTION_NAME:\s*"([^"]+)"\]$'
            if not re.match(pattern, line.strip()):
                errors.append(
                    ValidationError(
                        line_number=line_number,
                        line_content=line,
                        error_message='Invalid SECTION_NAME syntax. Format: [SECTION_NAME: "name"]',
                        error_type="INVALID_SECTION_NAME",
                    )
                )

        return errors

    def _validate_prompt(self, line: str, line_number: int) -> List[ValidationError]:
        """Validate PROMPT syntax."""
        errors = []

        if line.strip().startswith("[PROMPT:"):
            pattern = r"^\[PROMPT:\s*(.+?)\]$"
            match = re.match(pattern, line.strip())
            if not match:
                errors.append(
                    ValidationError(
                        line_number=line_number,
                        line_content=line,
                        error_message="Invalid PROMPT syntax",
                        error_type="INVALID_PROMPT",
                    )
                )
            else:
                content = match.group(1)
                if not self._validate_quote_pairing(content):
                    errors.append(
                        ValidationError(
                            line_number=line_number,
                            line_content=line,
                            error_message="Invalid quote structure in PROMPT",
                            error_type="INVALID_PROMPT_QUOTES",
                        )
                    )

        return errors

    def _validate_invalid_combinations(
        self, line: str, line_number: int
    ) -> List[ValidationError]:
        """Check for invalid template element combinations."""
        errors = []

        # Check for DEFAULT outside of valid contexts
        if "[DEFAULT]" in line and not any(
            x in line for x in ["OPTION_IF:", "SELECT_ONE"]
        ):
            # Check if DEFAULT is in a valid block context
            if not self._is_in_valid_default_context():
                errors.append(
                    ValidationError(
                        line_number=line_number,
                        line_content=line,
                        error_message="DEFAULT can only be used within OPTION_IF or SELECT_ONE blocks",
                        error_type="INVALID_DEFAULT_CONTEXT",
                    )
                )

        return errors

    def _is_in_valid_default_context(self) -> bool:
        """Check if we're currently in a valid context for DEFAULT."""
        for block in self.block_stack:
            if block["type"] in ["SELECT_ONE", "OPTION_IF"]:
                return True
        return False

    def _track_block_nesting(
        self, line: str, line_number: int
    ):  # pylint: disable=too-many-branches
        """Track opening and closing of template blocks."""
        stripped = line.strip()

        # Opening blocks
        if stripped.startswith("[SECTION_NAME:"):
            self.block_stack.append(
                {"type": "SECTION_NAME", "line_number": line_number, "content": line}
            )
        elif stripped == "[SECTION]":
            self.block_stack.append(
                {"type": "SECTION", "line_number": line_number, "content": line}
            )
        elif stripped.startswith("[OPTION_IF:"):
            self.block_stack.append(
                {"type": "OPTION_IF", "line_number": line_number, "content": line}
            )
        elif stripped == "[SELECT_ONE]":
            self.block_stack.append(
                {"type": "SELECT_ONE", "line_number": line_number, "content": line}
            )
        elif stripped.startswith("[INCLUDE_IF_ANY:"):
            self.block_stack.append(
                {"type": "INCLUDE_IF_ANY", "line_number": line_number, "content": line}
            )
        elif stripped.startswith("[EXCLUDE_IF_ANY:"):
            self.block_stack.append(
                {"type": "EXCLUDE_IF_ANY", "line_number": line_number, "content": line}
            )
        elif stripped == "[MANDATORY]":
            self.block_stack.append(
                {"type": "MANDATORY", "line_number": line_number, "content": line}
            )

        # Closing blocks
        elif stripped == "[/SECTION_NAME]":
            self._close_block("SECTION_NAME", line_number)
        elif stripped == "[/SECTION]":
            self._close_block("SECTION", line_number)
        elif stripped == "[/OPTION_IF]":
            self._close_block("OPTION_IF", line_number)
        elif stripped == "[/SELECT_ONE]":
            self._close_block("SELECT_ONE", line_number)
        elif stripped == "[/INCLUDE_IF_ANY]":
            self._close_block("INCLUDE_IF_ANY", line_number)
        elif stripped == "[/EXCLUDE_IF_ANY]":
            self._close_block("EXCLUDE_IF_ANY", line_number)
        elif stripped == "[/MANDATORY]":
            self._close_block("MANDATORY", line_number)

    def _close_block(
        self, block_type: str, line_number: int
    ):  # pylint: disable=unused-argument
        """Close a template block and validate proper nesting."""
        if not self.block_stack:
            return

        # Find the most recent matching block
        for i in range(len(self.block_stack) - 1, -1, -1):
            if self.block_stack[i]["type"] == block_type:
                self.block_stack.pop(i)
                return

    def get_validation_summary(self, errors: List[ValidationError]) -> Dict:
        """Get a summary of validation results."""
        if not errors:
            return {
                "valid": True,
                "error_count": 0,
                "errors_by_type": {},
                "message": "Template syntax is valid",
            }

        errors_by_type = {}
        for error in errors:
            if error.error_type not in errors_by_type:
                errors_by_type[error.error_type] = 0
            errors_by_type[error.error_type] += 1

        return {
            "valid": False,
            "error_count": len(errors),
            "errors_by_type": errors_by_type,
            "message": f"Found {len(errors)} syntax error(s)",
        }


def validate_template_content(template_content: str) -> Tuple[bool, List[Dict]]:
    """
    Validate template content and return results in API-friendly format.

    Args:
        template_content: The template content to validate

    Returns:
        Tuple of (is_valid, list_of_error_dicts)
    """
    validator = TemplateValidator()
    errors = validator.validate_template(template_content)

    error_dicts = []
    for error in errors:
        error_dicts.append(
            {
                "line_number": error.line_number,
                "line_content": error.line_content,
                "error_message": error.error_message,
                "error_type": error.error_type,
                "column": error.column,
            }
        )

    return len(errors) == 0, error_dicts
