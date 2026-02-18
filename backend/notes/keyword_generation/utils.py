def safe_strip(value):
    """Safely strip whitespace from string, list, or tuple values.

    This helper normalizes different input types into a clean string:
    - None            -> ""
    - list / tuple    -> comma-separated string of stripped elements
    - other types     -> str(value).strip()
    """
    if value is None:
        return ""

    # Handle lists / tuples from multi-select or checkbox inputs
    if isinstance(value, (list, tuple)):
        return ", ".join(
            str(v).strip() for v in value if v is not None and str(v).strip()
        )

    return str(value).strip()
