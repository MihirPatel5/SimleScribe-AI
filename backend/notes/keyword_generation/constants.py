"""
Template DSL syntax patterns and constants for keyword-based note generation.
All regex patterns used for parsing template content.
"""

# Section-Level Conditional Patterns
SECTION_NAME_PATTERN = r'\[SECTION_NAME:\s*"([^"]+)"\](.*?)\[/SECTION_NAME\]'
INCLUDE_IF_ANY_PATTERN = r"\[INCLUDE_IF_ANY:\s*([^\]]+?)\](.*?)\[/INCLUDE_IF_ANY\]"
EXCLUDE_IF_ANY_PATTERN = r"\[EXCLUDE_IF_ANY:\s*([^\]]+)\](.*?)\[/EXCLUDE_IF_ANY\]"
EXCLUDE_IF_ALL_PATTERN = r"\[EXCLUDE_IF_ALL:\s*([^\]]+)\](.*?)\[/EXCLUDE_IF_ALL\]"
INCLUDE_IF_ALL_PATTERN = r"\[INCLUDE_IF_ALL:\s*([^\]]+)\](.*?)\[/INCLUDE_IF_ALL\]"
INCLUDE_IF_SECTION_PATTERN = (
    r'\[INCLUDE_IF_SECTION:\s*"([^"]+)"\](.*?)\[/INCLUDE_IF_SECTION\]'
)
INCLUDE_IF_OPTION_PATTERN = (
    r'\[INCLUDE_IF_OPTION:\s*"([^"]+)"\](.*?)\[/INCLUDE_IF_OPTION\]'
)
INCLUDE_IF_GROUP_PATTERN = (
    r'\[INCLUDE_IF_GROUP:\s*"([^"]+)"\](.*?)\[/INCLUDE_IF_GROUP\]'
)
EXCLUDE_IF_OPTION_PATTERN = (
    r'\[EXCLUDE_IF_OPTION:\s*"([^"]+)"\](.*?)\[/EXCLUDE_IF_OPTION\]'
)
INCLUDE_IF_CONDITION_PATTERN = r"\[INCLUDE_IF:\s*([^\]]+)\](.*?)\[/INCLUDE_IF\]"
EXCLUDE_IF_CONDITION_PATTERN = r"\[EXCLUDE_IF:\s*([^\]]+)\](.*?)\[/EXCLUDE_IF\]"

# Inline/Option-Level Conditional Patterns
SHOW_OPTIONS_IF_OPTION_PATTERN = (
    r'\[SHOW_OPTIONS_IF_OPTION:\s*"([^"]+)"\](.*?)\[/SHOW_OPTIONS_IF_OPTION\]'
)
SHOW_OPTIONS_IF_ANY_PATTERN = (
    r"\[SHOW_OPTIONS_IF_ANY:\s*([^\]]+)\](.*?)\[/SHOW_OPTIONS_IF_ANY\]"
)
SHOW_OPTIONS_IF_ALL_PATTERN = (
    r"\[SHOW_OPTIONS_IF_ALL:\s*([^\]]+)\](.*?)\[/SHOW_OPTIONS_IF_ALL\]"
)
HIDE_OPTIONS_IF_OPTION_PATTERN = (
    r'\[HIDE_OPTIONS_IF_OPTION:\s*"([^"]+)"\](.*?)\[/HIDE_OPTIONS_IF_OPTION\]'
)
HIDE_OPTIONS_IF_ANY_PATTERN = (
    r"\[HIDE_OPTIONS_IF_ANY:\s*([^\]]+)\](.*?)\[/HIDE_OPTIONS_IF_ANY\]"
)
HIDE_OPTIONS_IF_ALL_PATTERN = (
    r"\[HIDE_OPTIONS_IF_ALL:\s*([^\]]+)\](.*?)\[/HIDE_OPTIONS_IF_ALL\]"
)

# Option Block Patterns
SELECT_ONE_PATTERN = r"\[SELECT_ONE\](.*?)\[/SELECT_ONE\]"
SELECT_MULTIPLE_PATTERN = r"\[SELECT_MULTIPLE\](.*?)\[/SELECT_MULTIPLE\]"
OPTION_IF_PATTERN = (
    r"\[OPTION_IF:\s*((?:[^\[\]]*(?:\[[^\]]*\])*)*?)\](.*?)\[/OPTION_IF\]"
)

# Tag Patterns
OPTION_ID_PATTERN = r'\[OPTION_ID:\s*"([^"]+)"\]'
GROUP_ID_PATTERN = r'\[GROUP_ID:\s*"([^"]+)"\]'
DEFAULT_PATTERN = r"\[DEFAULT\]"
# New tag pattern for tooth surfaces, e.g.
# [SURFACES: ["occlusal", "buccal"]]
SURFACES_PATTERN = r"\[SURFACES:\s*\[(.*?)\]\]"

# Tooth Surfaces Injection Tag
# This tag marks where tooth number and surface information should be inserted in the note
TOOTH_SURFACES_TAG = r"\[TOOTH_SURFACES\]"

# Tooth Chart Patterns
TOOTH_CHART_KEYWORDS = [
    "dental-chart",
    "tooth-chart",
    "multi-select-dental",
    "single-select-dental",
    "teeth-chart",
    "dental_chart",
    "tooth_chart",
]

TOOTH_ID_PATTERNS = [
    r"UR[1-8A-E]",  # Upper Right
    r"UL[1-8A-E]",  # Upper Left
    r"LL[1-8A-E]",  # Lower Left
    r"LR[1-8A-E]",  # Lower Right
]

# Dental Terminology Mappings (for fuzzy matching)
DENTAL_TERMINOLOGY_MAPPINGS = {
    "anaesthetic": ["anesthetic", "local", "injection"],
    "volume": ["amount", "ml", "quantity"],
    "paste": ["product", "material", "brand"],
    "tooth": ["teeth", "number"],
    "bleeding": ["bleed", "hemorrhage", "minimal", "moderate", "profuse"],
    "cooperation": ["patient", "excellent", "good", "fair"],
    "instruments": ["ultrasonic", "hand", "scaler", "cleaning"],
    "prophylaxis": ["prophy", "done", "completed", "polish"],
    "sensitivity": ["sensitive", "teeth", "minimal", "unbearable"],
}

# Semantic Keyword Groups
SEMANTIC_KEYWORD_GROUPS = {
    "ultrasonic": [
        "cleaning_instruments_ultrasonic",
        "ultrasonic_scaler",
        "UltrasonicScaler",
    ],
    "minimal": ["bleeding_minimal", "MinimalBleeding", "minimal_bleeding"],
    "excellent": [
        "patient_cooperation_excellent",
        "ExcellentCooperation",
        "excellent_cooperation",
    ],
    "prophylaxis": ["prophylaxis_done", "prophy_done", "ProphylaxisDone"],
    "done": ["prophylaxis_done", "prophy_done", "completed", "ProphylaxisDone"],
}

# Empty Content Patterns (for validation)
EMPTY_CONTENT_PATTERNS = [
    "option content here",
    "please enter",
    "enter value",
    "content here",
    "placeholder",
    "to be filled",
    "tbd",
    "todo",
    "text here",
    "description here",
    "content",
    "option content",
]

# Template Artifacts to Remove
TEMPLATE_ARTIFACTS = [
    r"\[DEFAULT\]",
    r"\[OPTION_ID:[^\]]*\]",
    r"\[GROUP_ID:[^\]]*\]",
    r"\[SURFACES:[^\]]*\]",
    r"\[TOOTH_SURFACES\]",  # Remove tooth surfaces marker after injection
    r"\[TOOLTIP_ONLY\]",
    r"\[INFO_SHEET_EMAILED\]",
    r"\[INFO_SHEET_HARDCOPY\]",
    r"\[/[A-Z_]+\]",
    r"\[SECTION_NAME[^\]]*\]",
    r"\[/SECTION_NAME\]",
    r"\[SELECT_ONE\]",
    r"\[/SELECT_ONE\]",
    r"\[SELECT_MULTIPLE\]",
    r"\[/SELECT_MULTIPLE\]",
    r"\[SECTION\]",
    r"\[/SECTION\]",
    r"\[SECTION_MANDATORY\]",
    r"\[/SECTION_MANDATORY\]",
    r"\[INCLUDE_IF_ANY:[^\]]*\]",
    r"\[/INCLUDE_IF_ANY\]",
    r"\[EXCLUDE_IF_ANY:[^\]]*\]",
    r"\[/EXCLUDE_IF_ANY\]",
    r"\[INCLUDE_IF_ALL:[^\]]*\]",
    r"\[/INCLUDE_IF_ALL\]",
    r"\[INCLUDE_IF_SECTION:[^\]]*\]",
    r"\[/INCLUDE_IF_SECTION\]",
    r"\[INCLUDE_IF_OPTION:[^\]]*\]",
    r"\[/INCLUDE_IF_OPTION\]",
    r"\[INCLUDE_IF_GROUP:[^\]]*\]",
    r"\[/INCLUDE_IF_GROUP\]",
    r"\[EXCLUDE_IF_OPTION:[^\]]*\]",
    r"\[/EXCLUDE_IF_OPTION\]",
    r"\[INCLUDE_IF:[^\]]*\]",
    r"\[/INCLUDE_IF\]",
    r"\[EXCLUDE_IF:[^\]]*\]",
    r"\[/EXCLUDE_IF\]",
]
