"""
UI Template Parsing Module
Converts template DSL into structured JSON for frontend keyword selector.

Main exports:
- parse_template_for_ui: Main function to parse templates for UI display
"""

from .main_parser import parse_template_for_ui

__all__ = ["parse_template_for_ui"]
