"""
Option block extraction utilities.
Handles robust parsing of OPTION_IF blocks with nested brackets.
"""


def extract_option_blocks(text: str):
    """
    Extract all OPTION_IF blocks from text, handling nested brackets correctly.

    Args:
        text: Text content to parse for option blocks

    Returns:
        List of tuples: (header_text, body_text) for each option block
    """
    results = []
    i = 0
    while i < len(text):
        start = text.find("[OPTION_IF:", i)
        if start == -1:
            break
        # Move past '[OPTION_IF:'
        header_start = start + len("[OPTION_IF:")
        # Scan header until matching closing ']' accounting for nested [ ... ]
        depth = 1
        j = header_start
        while j < len(text) and depth > 0:
            ch = text[j]
            if ch == "[":
                depth += 1
            elif ch == "]":
                depth -= 1
            j += 1
        if depth != 0:
            # Unbalanced, stop
            break
        header_end = j  # position right after the closing bracket
        header_text = text[header_start : header_end - 1]  # exclude the final ']'

        # Now find the body up to the matching closing tag
        close_tag = "[/OPTION_IF]"
        body_start = header_end
        body_end = text.find(close_tag, body_start)
        if body_end == -1:
            # Malformed, stop
            break
        body_text = text[body_start:body_end]

        results.append((header_text, body_text))
        # Advance index just after the closing tag
        i = body_end + len(close_tag)
    return results
