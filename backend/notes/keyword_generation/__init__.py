"""
Keyword-based note generation package.
Modular architecture with focused modules for better maintainability.

Main exports:
- generate_note_from_keywords: Generate clinical notes from keyword selections
- parse_template_for_ui: Parse templates for UI keyword selector
- KeywordNoteGenerator: Main generator class
"""

# Import from core modules
from .core import KeywordNoteGenerator, generate_note_from_keywords
from .ui_parsing import parse_template_for_ui

# Export main API
__all__ = [
    "generate_note_from_keywords",
    "parse_template_for_ui",
    "KeywordNoteGenerator",
]
