import json
import logging
from pathlib import Path

import regex
import spacy
from notes.keyword_generation.utils import safe_strip
from spacy.matcher import Matcher

logger = logging.getLogger(__name__)

# Regex timeout in seconds to prevent ReDoS attacks
REGEX_TIMEOUT = 2.0
MAX_REGEX_INPUT_LENGTH = 10_000

SECTION_NAME_PATTERN = r'\[SECTION_NAME:\s*"([^"]+)"\](.*?)\[/SECTION_NAME\]'
INCLUDE_IF_SECTION_PATTERN = (
    r'\[INCLUDE_IF_SECTION:\s*"([^"]+)"\](.*?)\[/INCLUDE_IF_SECTION\]'
)
OPTION_ID_PATTERN = r'\[OPTION_ID:\s*"([^"]+)"\]'
GROUP_ID_PATTERN = r'\[GROUP_ID:\s*"([^"]+)"\]'
EXCLUDE_IF_OPTION_PATTERN = (
    r'\[EXCLUDE_IF_OPTION:\s*"([^"]+)"\](.*?)\[/EXCLUDE_IF_OPTION\]'
)
INCLUDE_IF_OPTION_PATTERN = (
    r'\[INCLUDE_IF_OPTION:\s*"([^"]+)"\](.*?)\[/INCLUDE_IF_OPTION\]'
)
INCLUDE_IF_GROUP_PATTERN = (
    r'\[INCLUDE_IF_GROUP:\s*"([^"]+)"\](.*?)\[/INCLUDE_IF_GROUP\]'
)
MANDATORY_PATTERN = r"\[MANDATORY\]"

# Max safe template size
MAX_TEMPLATE_LENGTH = 100_000


def _check_template_size(content: str):
    """Raise ValueError if template content is unreasonably large."""
    if content and len(content) > MAX_TEMPLATE_LENGTH:
        raise ValueError("Template too large to process safely.")


def _safe_regex_search(pattern: str, text: str, flags=0, timeout=REGEX_TIMEOUT):
    """Safely execute regex search with timeout protection."""
    try:
        if not text or len(text) > MAX_REGEX_INPUT_LENGTH:
            return None
        return regex.search(pattern, text, flags=flags, timeout=timeout)
    except (regex.error, TimeoutError, RecursionError, OverflowError):
        return None


def _safe_regex_findall(pattern: str, text: str, flags=0, timeout=REGEX_TIMEOUT):
    """Safely execute regex findall with timeout protection."""
    try:
        if not text or len(text) > MAX_REGEX_INPUT_LENGTH:
            return []
        return regex.findall(pattern, text, flags=flags, timeout=timeout)
    except (regex.error, TimeoutError, RecursionError, OverflowError):
        return []


def _safe_regex_sub(pattern: str, repl, text: str, flags=0, timeout=REGEX_TIMEOUT):
    """Safely execute regex substitution with timeout protection."""
    try:
        if not text:
            return text
        # Use template size check for substitutions as they can be on larger blocks
        if len(text) > MAX_TEMPLATE_LENGTH:
            # For smaller texts, we stick to the safety limit
            if len(text) > MAX_REGEX_INPUT_LENGTH:
                _check_template_size(text)
        return regex.sub(pattern, repl, text, flags=flags, timeout=timeout)
    except (regex.error, TimeoutError, RecursionError, OverflowError, ValueError):
        return text


def _safe_regex_finditer(pattern: str, text: str, flags=0, timeout=REGEX_TIMEOUT):
    """Safely execute regex finditer with timeout protection."""
    try:
        if not text or len(text) > MAX_REGEX_INPUT_LENGTH:
            return iter([])
        return regex.finditer(pattern, text, flags=flags, timeout=timeout)
    except (regex.error, TimeoutError, RecursionError, OverflowError):
        return iter([])


# Load the spaCy model and initialize the Matcher once
try:
    nlp = spacy.load("en_core_web_sm")
except OSError:

    import subprocess  # nosec B404  # Required for spaCy model download

    subprocess.run(
        ["python", "-m", "spacy", "download", "en_core_web_sm"], check=True
    )  # nosec B603 B607  # Trusted command for model download
    nlp = spacy.load("en_core_web_sm")

matcher = Matcher(nlp.vocab)


def _check_nlp_semantic_match(keyword, text):
    """Check NLP-based semantic and lemma matching."""
    try:
        # Safety checks for input length to prevent processing very long texts
        if len(keyword) > 500 or len(text) > 2000:
            return False

        k_clean = _safe_regex_sub(r"[-_]", " ", keyword)

        if not k_clean.strip() or not text.strip():
            return False

        keyword_doc = nlp(k_clean)
        text_doc = nlp(text)

        try:
            kw_lemmas = [
                t.lemma_ for t in keyword_doc if not t.is_stop and not t.is_punct
            ]
            text_lemmas = {t.lemma_ for t in text_doc if not t.is_punct}

            # Make 'tooth' optional when combined with 'sensitivity' in keyword
            if "sensitivity" in kw_lemmas and "tooth" in kw_lemmas:
                kw_lemmas = [l for l in kw_lemmas if l != "tooth"]

            if kw_lemmas:
                matched = sum(1 for l in kw_lemmas if l in text_lemmas)
                if matched / max(1, len(kw_lemmas)) >= 0.8:
                    return True
        except (AttributeError, ValueError):
            pass

        try:
            if any(t.lemma_ in ("quadrant", "quadrants") for t in keyword_doc):
                word_to_num = {"one": "1", "two": "2", "three": "3", "four": "4"}
                kw_nums = [
                    word_to_num.get(m, m)
                    for m in _safe_regex_findall(
                        r"\b(\d+|one|two|three|four)\b", k_clean
                    )
                ]
                text_nums = [
                    word_to_num.get(m, m)
                    for m in _safe_regex_findall(r"\b(\d+|one|two|three|four)\b", text)
                ]
                if set(kw_nums) & set(text_nums):
                    return True
        except (AttributeError, ValueError, regex.error):
            pass

    except (AttributeError, ValueError, OSError, RecursionError, OverflowError):
        # If NLP fails for any reason, fall back to regex logic below
        pass
    return False


def _substitute_placeholders(text: str, stt_text: str) -> str:
    """
    Substitute placeholders in text with values extracted from STT text.
    """
    if not text or ("[" not in text and "{" not in text):
        return text

    # Extract placeholder values from STT text
    placeholder_values = _extract_placeholder_values_from_stt(stt_text)

    # Substitute each placeholder with its extracted value
    result = text
    for placeholder, value in placeholder_values.items():
        # Support both [placeholder] and {placeholder} formats
        bracket_pattern = "[" + placeholder + "]"
        brace_pattern = "{" + placeholder + "}"

        if bracket_pattern in result:
            result = result.replace(bracket_pattern, value)
        elif brace_pattern in result:
            result = result.replace(brace_pattern, value)

    return result


def _extract_placeholder_values_from_stt(  # pylint: disable = too-many-branches
    stt_text: str,
) -> dict:  # pylint: disable = too-many-branches
    """
    Enhanced dynamic placeholder extraction from STT text.
    Supports all common dental procedure placeholders with flexible matching.
    """
    values: dict[str, str] = {}
    if not stt_text:
        return values

    try:
        t = stt_text.lower().strip()

        volume_patterns = [
            r"(?:with|using|administered)\s+([0-9]+\.?[0-9]*)\s*(?:ml|mL|milliliters?)",
            r"([0-9]+\.?[0-9]*)\s*(?:ml|mL|milliliters?)\s+of",
            r"volume\s+(?:of\s+)?([0-9]+\.?[0-9]*)\s*(?:ml|mL)",
            r"([0-9]+\.?[0-9]*)\s*(?:ml|mL)\s+(?:septanest|lidocaine|articaine|xylocaine)",
        ]

        for pattern in volume_patterns:
            m = _safe_regex_search(pattern, t)
            if m:
                volume = m.group(1).strip()
                values["anaesthetic_volume"] = volume
                break

        patterns = [
            r"(?:using|with)\s+([a-z][a-z0-9\-\s]{1,40})\s+prophy\s+paste",
            r"prophy\s+paste\s+([a-z][a-z0-9\-\s]{1,40})",
            r"([a-z][a-z0-9\-\s]{1,40})\s+prophy\s+paste",
            r"polishing\s+(?:using|with)\s+([a-z][a-z0-9\-\s]{1,40})",
        ]

        for pattern in patterns:
            m = _safe_regex_search(pattern, t)
            if m:
                brand = m.group(1).strip(" .,;:")
                # Stop at common trailing phrases
                brand = _safe_regex_sub(
                    r"\s+(?:for|to|with|and|on)\b.*", "", brand
                ).strip()
                brand_norm = " ".join(w.capitalize() for w in brand.split())
                if brand_norm and len(brand_norm) > 2:
                    values["prophy_paste_product"] = brand_norm
                    break

        m = _safe_regex_search(
            r"(?:mainly|especially|particularly)\s+in\s+the\s+([a-z\-\s]+?)(?:[\.,;]|$)",
            t,
        )
        if m:
            loc = m.group(1).strip()
            if loc:
                values.setdefault("sensitive_teeth_description", f"the {loc}")

        # Fallback: direct known phrases when sensitivity mentioned
        if "sensitivity" in t or "sensitive" in t:
            if "upper molars" in t and "sensitive_teeth_description" not in values:
                values["sensitive_teeth_description"] = "the upper molars"
            elif "lower molars" in t and "sensitive_teeth_description" not in values:
                values["sensitive_teeth_description"] = "the lower molars"
            elif "upper left" in t and "sensitive_teeth_description" not in values:
                values["sensitive_teeth_description"] = "the upper left teeth"
            elif "upper right" in t and "sensitive_teeth_description" not in values:
                values["sensitive_teeth_description"] = "the upper right teeth"
            elif "lower left" in t and "sensitive_teeth_description" not in values:
                values["sensitive_teeth_description"] = "the lower left teeth"
            elif "lower right" in t and "sensitive_teeth_description" not in values:
                values["sensitive_teeth_description"] = "the lower right teeth"

    except (regex.error, RecursionError, OverflowError):
        # Fail safe: return whatever we extracted so far
        return values

    return values


def load_template_config(template_id=None, config_path=None):
    """
    Load template configuration from JSON file.

    Args:
        template_id: ID of the template to load
        config_path: Direct path to config file (overrides template_id)

    Returns:
        dict: Template configuration or None if not found
    """
    try:
        if config_path:
            config_file = Path(config_path)
        elif template_id:
            # Look for template config in standard locations
            base_dir = Path(__file__).parent
            config_file = base_dir / f"templates/{template_id}_config.json"
            if not config_file.exists():
                config_file = base_dir / f"template_configs/{template_id}.json"
        else:
            return None

        if config_file.exists():
            with open(config_file, "r", encoding="utf-8") as f:
                return json.load(f)
    except (json.JSONDecodeError, FileNotFoundError, OSError):
        pass

    return None


def _score_keyword(  # pylint: disable = too-many-locals, too-many-statements
    kw, text, template_config=None
):  # pylint: disable = too-many-branches, unused-argument
    """Score how well a keyword matches against text using multiple strategies."""

    kw_str = safe_strip(kw)
    text_str = safe_strip(text)

    if not kw:
        return 0
    kw_norm = _safe_regex_sub(r"[_-]+", " ", kw_str.lower().strip())
    text_norm = _safe_regex_sub(r"[_-]+", " ", text_str.lower().strip())

    # Negation handling
    keyword_negated = any(neg in kw_norm for neg in ["no", "not", "never", "without"])

    # For text negation, only flag if negation words appear near the keyword concept
    text_negated = False
    if not keyword_negated:  # Only check text negation for non-negated keywords
        # Look for negation words within 10 words of any keyword component
        kw_words = [w for w in kw_norm.split() if len(w) > 2]
        for kw_word in kw_words:
            # Find positions of keyword components in text

            kw_word_esc = regex.escape(kw_word)
            for match in _safe_regex_finditer(r"\b" + kw_word_esc + r"\b", text_norm):
                start_pos = max(0, match.start() - 50)  # Look 50 chars before
                end_pos = min(len(text_norm), match.end() + 50)  # Look 50 chars after
                context = text_norm[start_pos:end_pos]
                if any(neg in context for neg in ["no", "not", "never", "without"]):
                    # Check if negation is actually applying to this keyword
                    neg_pattern = (
                        r"\b(?:no|not|never|without)\s+(?:\w+\s+){0,3}" + kw_word_esc
                    )
                    if _safe_regex_search(neg_pattern, context):
                        text_negated = True
                        break
            if text_negated:
                break
    else:
        # For negated keywords, check if text contains similar negation
        text_negated = any(
            neg in text_norm for neg in ["no", "not", "never", "without"]
        )

    # If negation context doesn't match, heavily penalize the score
    if keyword_negated != text_negated:
        # For bleeding-related keywords, be extra strict about negation matching
        if any(word in kw_norm for word in ["bleeding", "blood", "bleed"]):
            return 0  # Complete mismatch for bleeding when negation doesn't align

        # Extract core concepts (remove negation words)
        kw_core = _safe_regex_sub(r"\b(?:no|not|never|without)\s+", "", kw_norm).strip()
        text_core = _safe_regex_sub(
            r"\b(?:no|not|never|without)\s+", "", text_norm
        ).strip()

        # Only penalize if there's a direct contradiction (same core concept with opposite negation)
        if kw_core and text_core:
            kw_words = set(word for word in kw_core.split() if len(word) > 2)
            text_words = set(word for word in text_core.split() if len(word) > 2)
            # Only return 0 if there's significant overlap in core concepts
            if len(kw_words.intersection(text_words)) >= max(1, len(kw_words) * 0.7):
                return 0  # Prevent mismatch only for direct contradictions

    score = 0
    matched = False

    # Exact normalized phrase present
    if kw_norm and kw_norm in text_norm:
        score += 100
        matched = True

    # Enhanced keyword matching for specific phrases
    if "new patient" in kw_norm and (
        "new patient" in text_norm or "first time" in text_norm
    ):
        score += 95
        matched = True

    if "anticoagulant" in kw_norm:
        if (
            "not on any anticoagulant" in text_norm
            or "not taking anticoagulant" in text_norm
        ):
            score += 95
            matched = True

    if "radiation therapy" in kw_norm and "radiation therapy" in text_norm:
        score += 95
        matched = True

    if "chemotherapy" in kw_norm and "chemotherapy" in text_norm:
        score += 95
        matched = True

    if (
        "hand and ultrasonic" in kw_norm or "both scalers" in kw_norm
    ) and "hand and ultrasonic" in text_norm:
        score += 120
        matched = True
    elif (
        "hand and ultrasonic scalers" in kw_norm
        and "hand and ultrasonic scalers" in text_norm
    ):
        score += 125
        matched = True
    elif "both scalers" in kw_norm and (
        "hand and ultrasonic" in text_norm or "both" in text_norm
    ):
        score += 110
        matched = True

    # Dynamic regex match
    try:
        dyn = _keyword_to_regex(kw_norm)
        if _safe_regex_search(dyn, text_norm, flags=regex.IGNORECASE):
            score += 60
            matched = True
    except (regex.error, TimeoutError, RecursionError, OverflowError):
        pass

    # Specialized medical patterns
    med = _get_medical_patterns()
    for v in [kw_norm, kw_norm.replace(" ", "-"), kw_norm.replace(" ", "_")]:
        if v in med and _safe_regex_search(med[v], text_norm, flags=regex.IGNORECASE):
            score += 90
            matched = True
            break

    # Generate patterns dynamically based on the keyword itself
    if _dynamic_medical_match(kw_norm, text_norm):
        score += 85
        matched = True

    # Fallback boolean match
    if keyword_in_text(kw_norm, text_norm):
        score += 30
        matched = True

    # Prefer more specific (more tokens)
    if matched:
        score += min(15, 3 * max(0, len(kw_norm.split()) - 1))

    # Penalize overly generic keywords
    if " all " in f" {kw_norm} ":
        score -= 25
    return score


def _dynamic_medical_match(keyword, text):
    """
    Dynamic medical condition matching with negation awareness
    """
    if not keyword or not text:
        return False

    keyword_lower = safe_strip(keyword).lower()
    text_lower = safe_strip(text).lower()

    # Check negation context first
    keyword_negated = any(
        neg in keyword_lower for neg in ["no", "not", "never", "without"]
    )
    text_negated = any(neg in text_lower for neg in ["no", "not", "never", "without"])

    # Extract core concepts (remove negation and stop words)
    stop_words = {
        "the",
        "and",
        "or",
        "of",
        "to",
        "in",
        "on",
        "at",
        "a",
        "an",
        "is",
        "are",
        "was",
        "were",
        "no",
        "not",
        "never",
        "without",
    }
    keyword_words = [
        word
        for word in keyword_lower.split()
        if word not in stop_words and len(word) > 1
    ]

    if not keyword_words:
        return False

    # For negation matching, both keyword and text must have same negation context
    if keyword_negated and text_negated:
        # Both negated - check if core concepts match
        core_matches = sum(1 for word in keyword_words if word in text_lower)
        return core_matches >= len(keyword_words) * 0.7
    if not keyword_negated and not text_negated:
        # Neither negated - check if core concepts match
        core_matches = sum(1 for word in keyword_words if word in text_lower)
        return core_matches >= len(keyword_words) * 0.6
    # Negation mismatch - don't match
    return False


def _get_medical_patterns(template_config=None):
    """
    Enhanced medical patterns with dynamic dental procedure matching.
    """
    if template_config and "medical_patterns" in template_config:
        return template_config["medical_patterns"]

    patterns = {
        "all-teeth": r"\b(?:all\s+(?:four\s+)?quadrants?|all\s+teeth|four\s+quadrants?)\b",
        "all-quadrants": r"\b(?:all\s+(?:four\s+)?quadrants?|all\s+teeth|four\s+quadrants?)\b",
        "all-four-quadrants": r"\b(?:all\s+(?:four\s+)?quadrants?|all\s+teeth|four\s+quadrants?)\b",
        "lower-teeth": r"\b(?:lower\s+teeth|mandibular\s+teeth|bottom\s+teeth)\b",
        "upper-teeth": r"\b(?:upper\s+teeth|maxillary\s+teeth|top\s+teeth)\b",
        "left-side-teeth": r"\b(?:left\s+side\s+teeth|left\s+teeth)\b",
        "right-side-teeth": r"\b(?:right\s+side\s+teeth|right\s+teeth)\b",
        "hand-scalers": r"\b(?:hand\s+(?:scalers?|instruments?)|manual\s+scalers?)\b",
        "ultrasonic-scaler": r"\b(?:ultrasonic\s+scalers?|sonic\s+scalers?)\b",
        "hand-and-ultrasonic-scalers": r"\b(?:hand\s+and\s+ultrasonic|ultrasonic\s+and\s+hand|both\s+hand\s+and\s+ultrasonic)\b",
        "light-gingival-bleeding": r"\b(?:light\s+bleeding|minimal\s+bleeding|slight\s+bleeding)\b",
        "moderate-gingival-bleeding": r"\b(?:moderate\s+bleeding|medium\s+bleeding)\b",
        "profuse-gingival-bleeding": r"\b(?:profuse\s+bleeding|heavy\s+bleeding|significant\s+bleeding)\b",
        "no-gingival-bleeding": r"\b(?:no\s+(?:significant\s+)?bleeding|minimal\s+bleeding)\b",
        "left-mandibular-block": r"\b(?:left\s+mandibular\s+block|left\s+inferior\s+(?:alveolar\s+)?nerve\s+block)\b",
        "right-mandibular-block": r"\b(?:right\s+mandibular\s+block|right\s+inferior\s+(?:alveolar\s+)?nerve\s+block)\b",
        "mandibular-block": r"\b(?:mandibular\s+block|inferior\s+(?:alveolar\s+)?nerve\s+block)\b",
        "buccal-infiltration": r"\b(?:buccal\s+infiltration|cheek\s+side\s+injection)\b",
        "lingual-infiltration": r"\b(?:lingual\s+infiltration|tongue\s+side\s+injection)\b",
        "no-anticoagulants": r"\b(?:no\s+(?:blood\s+thinners?|anticoagulants?)|not\s+(?:on|taking)\s+(?:blood\s+thinners?|anticoagulants?))\b",
        "taking-anticoagulants": r"\b(?:(?:on|taking)\s+(?:blood\s+thinners?|anticoagulants?)|has\s+(?:blood\s+thinners?|anticoagulants?))\b",
        "no-allergies": r"\b(?:no\s+(?:known\s+)?allergies|no\s+allergic\s+reactions?)\b",
        "latex-allergy": r"\b(?:latex\s+allerg(?:y|ic)|allergic\s+to\s+latex)\b",
        "no-systemic-diseases": r"\b(?:no\s+(?:significant\s+)?(?:systemic\s+)?(?:diseases?|conditions?)|no\s+medical\s+(?:conditions?|problems?))\b",
        "not-immunosuppressed": r"\b(?:not\s+immunosuppressed|normal\s+immune\s+system)\b",
        "no-infectious-diseases": r"\b(?:no\s+infectious\s+diseases?|no\s+communicable\s+diseases?)\b",
    }

    return patterns


def _keyword_to_regex(keyword):
    """Convert keyword to dynamic regex pattern."""
    num_map = {
        "one": "1",
        "two": "2",
        "three": "3",
        "four": "4",
        "five": "5",
        "six": "6",
        "seven": "7",
        "eight": "8",
        "nine": "9",
        "ten": "10",
    }
    tokens = [t for t in _safe_regex_findall(r"[^\s\-]+", keyword) if t]
    parts = []
    for token in tokens:
        if (
            token == "and"
        ):  # nosec B105  # False positive - string comparison, not password
            parts.append(r"(?:and|&|,)")
        elif token in num_map:
            parts.append(
                r"(?:" + regex.escape(num_map[token]) + "|" + regex.escape(token) + r")"
            )
        elif token in num_map.values():
            word = next((w for w, d in num_map.items() if d == token), None)
            if word:
                parts.append(
                    r"(?:" + regex.escape(token) + "|" + regex.escape(word) + r")"
                )
            else:
                parts.append(regex.escape(token))
        elif token in ("quadrant", "quadrants"):
            parts.append(r"quadrants?")
        else:
            parts.append(regex.escape(token))
    inner = r"\s+".join(parts)
    return r"(?:^|[^a-z])" + inner + r"(?:[^a-z]|$)"


def _ordered_gap_regex(keyword, max_gap_words=2):
    """Core note generation and template processing utilities."""
    tokens = [t for t in _safe_regex_findall(r"[^\s\-]+", keyword) if t]

    def expand_token(tok):
        if tok == "and":
            return r"(?:and|&|,)"
        num_map = {
            "one": "1",
            "two": "2",
            "three": "3",
            "four": "4",
            "five": "5",
            "six": "6",
            "seven": "7",
            "eight": "8",
            "nine": "9",
            "ten": "10",
        }
        if tok in num_map:
            return r"(?:" + regex.escape(num_map[tok]) + "|" + regex.escape(tok) + r")"
        if tok in num_map.values():
            word = next((w for w, d in num_map.items() if d == tok), None)
            if word:
                return r"(?:" + regex.escape(tok) + "|" + regex.escape(word) + r")"
        if tok in ("quadrant", "quadrants"):
            return r"quadrants?"
        if tok == "tooth":
            return r"(?:tooth\s+)?"
        return regex.escape(tok)

    expanded = [expand_token(t) for t in tokens]
    # If nothing usable could be extracted, avoid building a pattern
    if not expanded:
        return ""
    gap = r"(?:\b\w+\b\W+){0," + str(max_gap_words) + "}"
    seq = expanded[0]
    for nxt in expanded[1:]:
        seq += gap + nxt
    return r"\b" + seq + r"\b"


def keyword_in_text(  # pylint: disable=too-many-return-statements
    keyword, text, template_config=None
):  # pylint: disable=too-many-branches, too-many-locals, too-many-statements
    """
    Enhanced flexible phrase matcher for OPTION_IF with medical terminology support.
    Matches if all words in keyword appear in order in text, allowing up to 2 extra words between them.
    E.g. 'pulp visible' matches 'pulp was visible', 'latex allergy' matches 'has latex allergy'.
    """
    # Safety check for empty inputs
    if not keyword or not text:
        return False

    # Preserve original for specialized pattern lookups
    original_keyword = keyword

    # Basic normalization
    keyword = safe_strip(keyword).lower()
    text = safe_strip(text).lower()

    # Safety check after normalization
    if not keyword or not text:
        return False

    # Normalize underscores and hyphens to spaces to better match STT phrasing
    keyword = _safe_regex_sub(r"[_-]+", " ", keyword)
    text_norm = _safe_regex_sub(r"[_-]+", " ", text)

    # First try exact substring match
    if keyword in text_norm:
        return True

    # Regex fallback with error handling
    try:
        pattern = _keyword_to_regex(keyword)
        if pattern and _safe_regex_search(pattern, text_norm, flags=regex.IGNORECASE):
            return True
    except (regex.error, RecursionError, OverflowError):
        pass

    # NLP-based semantic and lemma matching with timeout protection
    try:
        if _check_nlp_semantic_match(keyword, text):
            return True
    except (AttributeError, ValueError, OSError, RecursionError):
        pass

    # Check medical variations with regex matching using multiple key variants
    try:
        medical_patterns = _get_medical_patterns(template_config)
        variants = [
            original_keyword,
            keyword,
            keyword.replace(" ", "-"),
            keyword.replace(" ", "_"),
        ]
        for v in variants:
            v_norm = safe_strip(v).lower()
            if v_norm in medical_patterns:
                if _safe_regex_search(
                    medical_patterns[v_norm], text_norm, flags=regex.IGNORECASE
                ):
                    return True
    except (regex.error, RecursionError, OverflowError):
        pass

    # Ordered match allowing up to 2 extra words between keyword tokens
    try:
        ordered_pattern = _ordered_gap_regex(keyword)
        if ordered_pattern and _safe_regex_search(
            ordered_pattern, text, flags=regex.IGNORECASE
        ):
            return True
    except (regex.error, RecursionError, OverflowError):
        pass

    # Special handling for compound dental procedures
    if "-" in keyword:
        try:
            # Try without hyphens
            no_hyphen_keyword = keyword.replace("-", " ")
            if no_hyphen_keyword in text:
                return True

            # For teeth location keywords, require EXACT phrase matching to prevent cross-contamination
            if _safe_regex_search(r"^(?:all-)?(?:upper|lower)-teeth$", keyword):
                # Only match if the exact phrase appears
                return False  # Already checked exact matches above

            # Check if all individual words from the compound phrase exist in text
            compound_words = keyword.replace("-", " ").split()
            if compound_words:  # Safety check
                words_found = 0
                for word in compound_words:
                    if word in text:
                        words_found += 1

                # If most words are found, consider it a match (flexible for voice input)
                if (
                    words_found >= len(compound_words) * 0.7
                ):  # At least 70% of words found
                    return True
        except (regex.error, RecursionError):
            pass

    # Split keyword into words for flexible matching
    words = keyword.split()
    if len(words) == 1:
        # Single word - already checked exact match above
        return False

    # For multi-word phrases, use simple string operations
    # Check if all words appear in the text (in any order)
    try:
        text_words = text_norm.split()
        keyword_words = words

        matches_found = 0
        for keyword_word in keyword_words:
            for text_word in text_words:
                # Remove punctuation and compare
                clean_text_word = text_word.strip('.,!?;:"()[]{}').lower()
                if keyword_word.lower() == clean_text_word:
                    matches_found += 1
                    break

        # If most keyword words are found, consider it a match
        if matches_found >= len(keyword_words) * 0.8:  # At least 80% of words found
            return True
    except (RecursionError, OverflowError):
        pass

    return False


def resolve_select_one_blocks(
    content, stt_text, template_config=None
):  # pylint: disable = too-many-locals, too-many-branches, too-many-statements
    """
    Enhanced SELECT_ONE block resolver with dynamic scoring and multi-template support.
    Uses comprehensive keyword matching and contextual scoring for accurate option selection.
    This function dynamically detects sections and their default/specific line patterns.
    Also processes SELECT_ONE blocks to select only one option.
    """
    if not content or not stt_text:
        return content or ""

    _check_template_size(content)
    try:
        # FIRST: Process SELECT_ONE blocks and fix consent sections
        # Use regex library with timeout to prevent ReDoS
        pattern = regex.compile(
            r"\[SELECT_ONE\]((?:[^\[]|\[(?!/SELECT_ONE\]))*?)\[/SELECT_ONE\]",
            regex.DOTALL,
        )
        # Robust OPTION_IF header pattern supporting nested tags like [DEFAULT] and [OPTION_ID: "..."]
        # This allows ']' inside the header when it's part of an inner tag
        option_if_pattern = regex.compile(
            r"\[OPTION_IF:\s*((?:[^\[\]]*(?:\[[^\]]*\])*)*?)\]((?:[^\[]|\[(?!/OPTION_IF\]))*?)\[/OPTION_IF\]",
            regex.DOTALL,
        )

        def replacer(match):  # pylint: disable = too-many-statements
            block = match.group(1)
            options = option_if_pattern.findall(block)

            best_text = None
            best_score = -1
            default_text = None
            STRONG_MATCH_THRESHOLD = 50  # Higher threshold for more accurate matches

            for keyword_string, opt_text in options:
                is_default = "[DEFAULT]" in keyword_string
                if is_default and default_text is None:
                    default_text = opt_text.strip()

                # Clean and split keywords
                clean_keyword = (
                    keyword_string.replace("[DEFAULT]", "")
                    .replace("[OPTION_ID:", "")
                    .replace("]", "")
                    .strip()
                )
                clean_keyword = _safe_regex_sub(r"\s+", " ", clean_keyword)
                keywords = [
                    k.strip().strip('"').strip("'")
                    for k in clean_keyword.split(",")
                    if k.strip()
                ]

                # Compute score across all listed keywords for this option (take max)
                option_score = 0
                for kw in keywords or [""]:
                    option_score = max(
                        option_score, _score_keyword(kw, stt_text, template_config)
                    )

                # Prefer non-default only if it beats current best and will pass strong threshold
                if option_score > best_score and not is_default:
                    best_score = option_score
                    best_text = opt_text.strip()

            # If we found a specific best match and it meets threshold, return it
            if best_text and best_score >= STRONG_MATCH_THRESHOLD:
                # Clean up DEFAULT tags and substitute placeholders
                cleaned_text = _safe_regex_sub(r"\[DEFAULT\]", "", best_text).strip()
                return _substitute_placeholders(cleaned_text, stt_text)

            # Otherwise, use default if present
            if default_text:
                # Clean up DEFAULT tags and substitute placeholders
                cleaned_text = _safe_regex_sub(r"\[DEFAULT\]", "", default_text).strip()
                return _substitute_placeholders(cleaned_text, stt_text)

            # If no option is selected and no default exists, it's missed data.
            return ""

        # Use regex.sub with timeout to prevent ReDoS
        return regex.sub(pattern, replacer, content, timeout=REGEX_TIMEOUT)

    except (RecursionError, OverflowError, AttributeError):
        # If SELECT_ONE processing fails, continue with original content
        pass

    # Process consent sections based on template configuration
    if template_config and "consent_processing" in template_config:
        consent_config = template_config["consent_processing"]

        # Process treatment consent
        if "treatment_consent" in consent_config:
            treatment_config = consent_config["treatment_consent"]
            section_header = treatment_config.get("section_header", "TREATMENT CONSENT")
            if section_header in content:
                content = _process_consent_section(content, stt_text, treatment_config)

        # Process financial consent
        if "financial_consent" in consent_config:
            financial_config = consent_config["financial_consent"]
            section_header = financial_config.get("section_header", "FINANCIAL CONSENT")
            if section_header in content:
                content = _process_consent_section(content, stt_text, financial_config)
    else:
        # Fallback to hardcoded logic for backward compatibility
        content = _process_consent_sections_fallback(content, stt_text)
    # Split content into sections manually for better control
    lines = content.split("\n")
    sections = []
    current_section = None
    current_content = []

    for line in lines:
        # Check if this line is a section header (ALL CAPS with spaces/ampersands/hyphens)
        if _safe_regex_search(r"^[A-Z][A-Z\s&\-]+$", line.strip()):
            # Save previous section if exists
            if current_section:
                sections.append((current_section, "\n".join(current_content)))
            # Start new section
            current_section = line.strip()
            current_content = []
        elif line.strip():  # Remove the current_section check to capture all content
            # Add content to current section (including content before first section)
            if current_section:
                current_content.append(line)
            else:
                # Handle content that appears before any section header
                if not current_section:
                    # Look for the first section header in the remaining lines
                    continue

    # Add the last section
    if current_section:
        sections.append((current_section, "\n".join(current_content)))

    sections_to_update = []

    for (  # pylint: disable = too-many-nested-blocks
        section_title,
        section_content,
    ) in sections:  # pylint: disable = too-many-nested-blocks
        # Find all lines in this section
        lines = [line.strip() for line in section_content.split("\n") if line.strip()]

        # Identify potential default and specific lines
        default_lines = []
        specific_lines = []

        for line in lines:
            if line.startswith("- "):
                # Check if this looks like a default (negative statements)
                is_default_pattern = any(
                    phrase in line.lower()
                    for phrase in [
                        "no known",
                        "does not have",
                        "not taking",
                        "not immunosuppressed",
                        "no history",
                        "no significant",
                        "not have any",
                        "does not have any",
                    ]
                )

                if is_default_pattern:
                    default_lines.append(line)
                else:
                    specific_lines.append(line)

        # Check for default suppression in two cases:
        # 1. When we have both defaults and specifics (original logic)
        # 2. When we have only defaults but STT contradicts them
        if default_lines and specific_lines:
            # Extract keywords from specific lines to check against STT
            specific_keywords = []
            for line in specific_lines:
                # Extract key medical terms from the line - use broader pattern
                line_lower = line.lower()
                # Look for any significant medical keywords in the line
                medical_terms = _safe_regex_findall(
                    r"\b(?:latex|nickel|diabetes|diabetic|hepatitis|hiv|aids|tuberculosis|haemophilia|von willebrand|immunosuppressed|allergy|allergic|disease|condition|radiation|therapy|chemotherapy)\b",
                    line_lower,
                )

                # Also extract any word that appears after "has" or "disease of" patterns
                context_terms = _safe_regex_findall(
                    r"(?:has|disease of|allergy to|sensitivity to)\s+(?:the\s+)?(?:systemic\s+)?(?:disease\s+)?(?:of\s+)?(\w+)",
                    line_lower,
                )

                specific_keywords.extend(medical_terms)
                specific_keywords.extend(context_terms)

            # Check if any specific keywords match the STT text
            # But first check for negative context to avoid false positives
            has_specific_match = False
            has_negative_context = False

            for keyword in specific_keywords:
                # Check for negative context before matching
                if keyword == "immunosuppressed":
                    if _safe_regex_search(
                        r"\b(?:not\s+immunosuppressed|is\s+not\s+immunosuppressed)",
                        stt_text.lower(),
                        flags=regex.IGNORECASE,
                    ):
                        has_negative_context = True
                        has_specific_match = True  # Negative context counts as a specific match for cleanup
                        break

                if keyword_in_text(keyword, stt_text):
                    has_specific_match = True
                    break

            # Fallback: also check if the STT contains any words from the specific lines directly
            if not has_specific_match:
                for line in specific_lines:
                    # Extract all words from specific lines and check if they appear in STT
                    line_words = _safe_regex_findall(
                        r"\b[a-zA-Z]{4,}\b", line.lower()
                    )  # Words 4+ chars
                    medical_words = [
                        w
                        for w in line_words
                        if w
                        in [
                            "diabetes",
                            "diabetic",
                            "hepatitis",
                            "latex",
                            "allergy",
                            "allergic",
                            "disease",
                            "tuberculosis",
                            "haemophilia",
                        ]
                    ]
                    if any(keyword_in_text(word, stt_text) for word in medical_words):
                        has_specific_match = True
                        break

            # Additional check: even if no specific match, check if defaults are contradicted by STT
            if not has_specific_match:
                contradicted_defaults = []
                for default_line in default_lines:
                    line_lower = default_line.lower()
                    # Check for specific contradictions
                    if "no history of radiation therapy" in line_lower and any(
                        term in stt_text.lower()
                        for term in ["radiation therapy", "has radiation"]
                    ):
                        contradicted_defaults.append(default_line)
                        has_specific_match = (
                            True  # Treat contradiction as a specific match
                        )
                    elif "no history of chemotherapy" in line_lower and any(
                        term in stt_text.lower()
                        for term in ["chemotherapy", "has chemotherapy"]
                    ):
                        contradicted_defaults.append(default_line)
                        has_specific_match = True

                # Remove contradicted defaults from the default_lines list for cleanup
                if contradicted_defaults:
                    # Update default_lines to exclude contradicted ones so they get removed
                    default_lines = [
                        line
                        for line in default_lines
                        if line not in contradicted_defaults
                    ]

            if has_specific_match:
                # If we have negative context, remove SPECIFIC lines and keep DEFAULT lines
                if has_negative_context:
                    sections_to_update.append((section_title, "\n".join(default_lines)))
                else:
                    sections_to_update.append(
                        (section_title, "\n".join(specific_lines))
                    )
            else:
                sections_to_update.append((section_title, "\n".join(lines)))

    # Update content with processed sections
    updated_content = []
    for section_title, section_content in sections_to_update:
        updated_content.append(section_title)
        updated_content.append(section_content)

    return "\n".join(updated_content)


def _process_consent_section(
    content, stt_text, consent_config
):  # pylint: disable = too-many-locals, too-many-branches
    """Process consent section based on template configuration."""
    section_header = consent_config.get("section_header", "")
    allowed_entities = consent_config.get("allowed_entities", ["patient"])
    consent_keywords = consent_config.get("consent_keywords", ["consent from the"])
    stt_filters = consent_config.get("stt_filters", {})

    if section_header not in content:
        return content

    filtered_lines = []
    for line in content.split("\n"):  # pylint: disable = too-many-nested-blocks
        should_include_line = True

        # Check if this is a consent line
        is_consent_line = any(keyword in line.lower() for keyword in consent_keywords)

        if is_consent_line:
            # Check if line contains allowed entities
            contains_allowed_entity = any(
                entity in line.lower() for entity in allowed_entities
            )
            # Check if line contains disallowed entities
            contains_disallowed_entity = any(
                entity in line.lower()
                for entity in ["parent", "guardian", "carer", "trustee"]
                if entity not in allowed_entities
            )

            if not contains_allowed_entity or contains_disallowed_entity:
                should_include_line = False

            # Apply STT-based filters
            if should_include_line and stt_filters:
                for filter_type, filter_config in stt_filters.items():
                    if filter_type == "verbal_only":
                        if filter_config.get("enabled", False):
                            required_keywords = filter_config.get(
                                "required_keywords", ["verbal"]
                            )
                            line_keywords = filter_config.get(
                                "line_keywords", ["verbal"]
                            )

                            has_line_keyword = any(
                                kw in line.lower() for kw in line_keywords
                            )
                            has_stt_keyword = any(
                                kw in stt_text.lower() for kw in required_keywords
                            )

                            if has_line_keyword and not has_stt_keyword:
                                should_include_line = False

                    elif filter_type == "signed_written_conditional":
                        if filter_config.get("enabled", False):
                            trigger_keywords = filter_config.get(
                                "trigger_keywords", ["signed", "written"]
                            )
                            required_stt_keywords = filter_config.get(
                                "required_stt_keywords", ["signed", "written"]
                            )

                            has_trigger = any(
                                kw in line.lower() for kw in trigger_keywords
                            )
                            has_stt_match = any(
                                kw in stt_text.lower() for kw in required_stt_keywords
                            )

                            if has_trigger and not has_stt_match:
                                should_include_line = False

        if should_include_line:
            filtered_lines.append(line)

    return "\n".join(filtered_lines)


def _process_consent_sections_fallback(
    content, stt_text
):  # pylint: disable = too-many-branches
    """Fallback consent processing with hardcoded logic."""
    if "TREATMENT CONSENT" in content:
        consent_lines = []
        for line in content.split("\n"):
            if "consent from the" in line.lower():
                if (
                    "patient was attained" in line.lower()
                    and "parent" not in line.lower()
                    and "guardian" not in line.lower()
                ):
                    consent_lines.append(line)
            else:
                consent_lines.append(line)
        content = "\n".join(consent_lines)

    if "FINANCIAL CONSENT" in content:  # pylint: disable = too-many-nested-blocks
        # Keep only patient financial consent, remove others and filter based on STT
        financial_lines = []
        for line in content.split("\n"):
            if "financial consent from the" in line.lower():
                # Only include verbal consent if STT mentions "verbal", exclude signed/written if not mentioned
                if (
                    "patient was attained" in line.lower()
                    and "parent" not in line.lower()
                    and "guardian" not in line.lower()
                ):
                    if "verbal" in line.lower() and "verbal" in stt_text.lower():
                        financial_lines.append(line)
                    elif "signed" in line.lower() or "written" in line.lower():
                        # Only include if STT explicitly mentions signed/written consent
                        if (
                            "signed" in stt_text.lower()
                            or "written" in stt_text.lower()
                        ):
                            financial_lines.append(line)
            else:
                financial_lines.append(line)
        content = "\n".join(financial_lines)

    return content


def resolve_option_if_blocks(
    content, stt_text, template_config=None
):  # pylint: disable = too-many-locals
    """Enhanced OPTION_IF block resolver with DEFAULT logic and group support."""
    if not content or not stt_text:
        return content or ""

    try:  # pylint: disable = too-many-nested-blocks
        # Use a simpler approach to avoid regex catastrophic backtracking
        result = content
        max_iterations = 100
        iteration = 0

        while "[OPTION_IF:" in result and iteration < max_iterations:
            iteration += 1

            start_pos = result.find("[OPTION_IF:")
            if start_pos == -1:
                break

            tag_end = result.find("]", start_pos)
            if tag_end == -1:
                break

            keyword_string = result[start_pos + 11 : tag_end]

            close_tag = "[/OPTION_IF]"
            close_pos = result.find(close_tag, tag_end)
            if close_pos == -1:
                break

            block_content = result[tag_end + 1 : close_pos]

            has_default = "[DEFAULT]" in keyword_string

            clean_keywords = _safe_regex_sub(r"\[[^\]]*\]", "", keyword_string).strip()
            clean_keywords = _safe_regex_sub(
                r'group="[^"]+"', "", clean_keywords
            ).strip()
            clean_keywords = _safe_regex_sub(r'id="[^"]+"', "", clean_keywords).strip()
            clean_keywords = _safe_regex_sub(r",\s*,", ",", clean_keywords).strip(", ")

            keywords = []
            if clean_keywords:
                keywords = [
                    k.strip().strip("\"'")
                    for k in clean_keywords.split(",")
                    if k.strip()
                ]

            matched = False
            for keyword in keywords:
                if keyword:
                    try:
                        if keyword_in_text(keyword, stt_text, template_config):
                            matched = True
                            break
                    except Exception as e:  # pylint: disable = broad-exception-caught
                        logger.warning(
                            "Error in note generation loop, skipping: %s",
                            e,
                            exc_info=True,
                        )
                        continue

            replacement = ""
            if matched or (has_default and not matched):
                replacement = block_content.strip()

            full_block = result[start_pos : close_pos + len(close_tag)]
            result = result.replace(full_block, replacement, 1)

        return result

    except Exception:  # pylint: disable = broad-exception-caught
        return content


def cleanup_defaults_phase2(
    content, stt_text, template_config=None
):  # pylint: disable = too-many-locals, too-many-branches, too-many-statements
    """
    Post-processing to remove default lines from sections when specific matches exist in the STT input.
    This function dynamically detects sections and their default/specific line patterns.
    Also processes SELECT_ONE blocks to select only one option.
    """
    if not content or not stt_text:
        return content or ""

    try:
        # FIRST: Process SELECT_ONE blocks and fix consent sections
        content = resolve_select_one_blocks(content, stt_text, template_config)
    except (RecursionError, OverflowError, AttributeError):
        # If SELECT_ONE processing fails, continue with original content
        pass

    # Process consent sections based on template configuration
    if template_config and "consent_processing" in template_config:
        consent_config = template_config["consent_processing"]

        # Process treatment consent
        if "treatment_consent" in consent_config:
            treatment_config = consent_config["treatment_consent"]
            section_header = treatment_config.get("section_header", "TREATMENT CONSENT")
            if section_header in content:
                content = _process_consent_section(content, stt_text, treatment_config)

        # Process financial consent
        if "financial_consent" in consent_config:
            financial_config = consent_config["financial_consent"]
            section_header = financial_config.get("section_header", "FINANCIAL CONSENT")
            if section_header in content:
                content = _process_consent_section(content, stt_text, financial_config)
    else:
        # Fallback to hardcoded logic for backward compatibility
        content = _process_consent_sections_fallback(content, stt_text)
    # Split content into sections manually for better control
    lines = content.split("\n")
    sections = []
    current_section = None
    current_content = []

    for line in lines:
        # Check if this line is a section header (ALL CAPS with spaces/ampersands/hyphens)
        if _safe_regex_search(r"^[A-Z][A-Z\s&\-]+$", line.strip()):
            # Save previous section if exists
            if current_section:
                sections.append((current_section, "\n".join(current_content)))
            # Start new section
            current_section = line.strip()
            current_content = []
        elif line.strip():  # Remove the current_section check to capture all content
            # Add content to current section (including content before first section)
            if current_section:
                current_content.append(line)
            else:
                # Handle content that appears before any section header
                if not current_section:
                    # Look for the first section header in the remaining lines
                    continue

    # Add the last section
    if current_section:
        sections.append((current_section, "\n".join(current_content)))

    sections_to_update = []

    for (  # pylint: disable = too-many-nested-blocks
        section_title,
        section_content,
    ) in sections:  # pylint: disable = too-many-nested-blocks
        # Find all lines in this section
        lines = [line.strip() for line in section_content.split("\n") if line.strip()]

        # Identify potential default and specific lines
        default_lines = []
        specific_lines = []

        for line in lines:
            if line.startswith("- "):
                # Check if this looks like a default (negative statements)
                is_default_pattern = any(
                    phrase in line.lower()
                    for phrase in [
                        "no known",
                        "does not have",
                        "not taking",
                        "not immunosuppressed",
                        "no history",
                        "no significant",
                        "not have any",
                        "does not have any",
                    ]
                )

                if is_default_pattern:
                    default_lines.append(line)
                else:
                    specific_lines.append(line)

        # Check for default suppression in two cases:
        # 1. When we have both defaults and specifics (original logic)
        # 2. When we have only defaults but STT contradicts them
        if default_lines and specific_lines:
            # Extract keywords from specific lines to check against STT
            specific_keywords = []
            for line in specific_lines:
                # Extract key medical terms from the line - use broader pattern
                line_lower = line.lower()
                # Look for any significant medical keywords in the line
                medical_terms = _safe_regex_findall(
                    r"\b(?:latex|nickel|diabetes|diabetic|hepatitis|hiv|aids|tuberculosis|haemophilia|von willebrand|immunosuppressed|allergy|allergic|disease|condition|radiation|therapy|chemotherapy)\b",
                    line_lower,
                )

                # Also extract any word that appears after "has" or "disease of" patterns
                context_terms = _safe_regex_findall(
                    r"(?:has|disease of|allergy to|sensitivity to)\s+(?:the\s+)?(?:systemic\s+)?(?:disease\s+)?(?:of\s+)?(\w+)",
                    line_lower,
                )

                specific_keywords.extend(medical_terms)
                specific_keywords.extend(context_terms)

            # Check if any specific keywords match the STT text
            # But first check for negative context to avoid false positives
            has_specific_match = False
            has_negative_context = False

            for keyword in specific_keywords:
                # Check for negative context before matching
                if keyword == "immunosuppressed":
                    if _safe_regex_search(
                        r"\b(?:not\s+immunosuppressed|is\s+not\s+immunosuppressed)",
                        stt_text.lower(),
                        flags=regex.IGNORECASE,
                    ):
                        has_negative_context = True
                        has_specific_match = True  # Negative context counts as a specific match for cleanup
                        break

                if keyword_in_text(keyword, stt_text):
                    has_specific_match = True
                    break

            # Fallback: also check if the STT contains any words from the specific lines directly
            if not has_specific_match:
                for line in specific_lines:
                    # Extract all words from specific lines and check if they appear in STT
                    line_words = _safe_regex_findall(
                        r"\b[a-zA-Z]{4,}\b", line.lower()
                    )  # Words 4+ chars
                    medical_words = [
                        w
                        for w in line_words
                        if w
                        in [
                            "diabetes",
                            "diabetic",
                            "hepatitis",
                            "latex",
                            "allergy",
                            "allergic",
                            "disease",
                            "tuberculosis",
                            "haemophilia",
                        ]
                    ]
                    if any(keyword_in_text(word, stt_text) for word in medical_words):
                        has_specific_match = True
                        break

            # Additional check: even if no specific match, check if defaults are contradicted by STT
            if not has_specific_match:
                contradicted_defaults = []
                for default_line in default_lines:
                    line_lower = default_line.lower()
                    # Check for specific contradictions
                    if "no history of radiation therapy" in line_lower and any(
                        term in stt_text.lower()
                        for term in ["radiation therapy", "has radiation"]
                    ):
                        contradicted_defaults.append(default_line)
                        has_specific_match = (
                            True  # Treat contradiction as a specific match
                        )
                    elif "no history of chemotherapy" in line_lower and any(
                        term in stt_text.lower()
                        for term in ["chemotherapy", "has chemotherapy"]
                    ):
                        contradicted_defaults.append(default_line)
                        has_specific_match = True

                # Remove contradicted defaults from the default_lines list for cleanup
                if contradicted_defaults:
                    # Update default_lines to exclude contradicted ones so they get removed
                    default_lines = [
                        line
                        for line in default_lines
                        if line not in contradicted_defaults
                    ]

            if has_specific_match:
                # If we have negative context, remove SPECIFIC lines and keep DEFAULT lines
                # If we have positive context, remove DEFAULT lines and keep SPECIFIC lines
                if has_negative_context:
                    # Remove specific lines, keep defaults
                    cleaned_lines = []
                    for line in lines:
                        if line not in specific_lines:
                            cleaned_lines.append(line)
                else:
                    # Remove default lines, keep specifics (original behavior)
                    original_default_lines = []
                    for line in lines:
                        line_lower = line.lower()
                        is_default_pattern = any(
                            phrase in line_lower
                            for phrase in [
                                "no known",
                                "does not have",
                                "not taking",
                                "not immunosuppressed",
                                "no history",
                                "no significant",
                                "not have any",
                                "does not have any",
                            ]
                        )
                        if line.startswith("- ") and is_default_pattern:
                            original_default_lines.append(line)

                    cleaned_lines = []
                    for line in lines:
                        if line not in original_default_lines:
                            cleaned_lines.append(line)

                # Reconstruct the section
                original_section = f"{section_title}\n{section_content}"
                cleaned_content = "\n".join(cleaned_lines)
                cleaned_section = f"{section_title}\n{cleaned_content}"

                sections_to_update.append((original_section, cleaned_section))

        # Case 2: Check if we have only default lines that are contradicted by STT
        elif default_lines and not specific_lines:
            # Check if any default line is contradicted by the STT input
            contradicted_defaults = []
            for default_line in default_lines:
                line_lower = default_line.lower()
                # Check for specific contradictions
                if "no history of radiation therapy" in line_lower and any(
                    term in stt_text.lower()
                    for term in ["radiation therapy", "has radiation"]
                ):
                    contradicted_defaults.append(default_line)
                elif "no history of chemotherapy" in line_lower and any(
                    term in stt_text.lower()
                    for term in ["chemotherapy", "has chemotherapy"]
                ):
                    contradicted_defaults.append(default_line)
                elif "does not have any infectious diseases" in line_lower and any(
                    term in stt_text.lower()
                    for term in ["hepatitis", "hiv", "tuberculosis"]
                ):
                    contradicted_defaults.append(default_line)

            if contradicted_defaults:

                # Remove contradicted default lines
                cleaned_lines = []
                for line in lines:
                    if line not in contradicted_defaults:
                        cleaned_lines.append(line)

                # Reconstruct the section
                original_section = f"{section_title}\n{section_content}"
                cleaned_content = "\n".join(cleaned_lines)
                cleaned_section = f"{section_title}\n{cleaned_content}"

                sections_to_update.append((original_section, cleaned_section))

    # Apply all section updates
    for original_section, cleaned_section in sections_to_update:
        content = content.replace(original_section, cleaned_section)

    return content


def resolve_section_blocks(content):
    """Enhanced section block resolver with fallback logic to prevent empty sections."""
    _check_template_size(content)
    # Use tempered greedy token to prevent catastrophic backtracking
    pattern = regex.compile(
        r"\[SECTION\]((?:[^\[]|\[(?!/SECTION\]))*?)\[/SECTION\]",
        regex.DOTALL,
    )

    def replacer(match):
        block = match.group(0)[9:-10].strip()  # Extract content between tags

        # Empty section: nothing to keep
        if not block:
            return ""

        # Check if the block contains only OPTION_IF blocks that might resolve to defaults
        # Use tempered greedy token to prevent backtracking
        option_if_pattern = regex.compile(
            r"\[OPTION_IF:[^\]]*?\[DEFAULT\][^\]]*?\]((?:[^\[]|\[(?!/OPTION_IF\]))*?)\[/OPTION_IF\]",
            regex.DOTALL,
        )
        has_default_options = option_if_pattern.search(block)

        if has_default_options:
            return block
        # Fallback: return the original block content
        return block

    # Use regex.sub with timeout
    result = regex.sub(pattern, replacer, content, timeout=REGEX_TIMEOUT)
    return result


def resolve_section_mandatory_blocks(content):
    _check_template_size(content)
    # Use tempered greedy token to prevent backtracking
    pattern = regex.compile(
        r"\[SECTION_MANDATORY\]((?:[^\[]|\[(?!/SECTION_MANDATORY\]))*?)\[/SECTION_MANDATORY\]",
        regex.DOTALL,
    )
    # Use regex.sub with timeout and extract content between tags
    return regex.sub(
        pattern,
        lambda match: match.group(0)[19:-20].strip(),
        content,
        timeout=REGEX_TIMEOUT,
    )


def resolve_include_if_option_blocks(content, active_option_ids):
    """Process INCLUDE_IF_OPTION blocks - include content only if the specified option ID is active."""
    _check_template_size(content)
    # Use tempered greedy token to prevent backtracking
    pattern = regex.compile(
        r"\[INCLUDE_IF_OPTION:\s*[\"']([^\"']+)[\"']\]((?:[^\[]|\[(?!/INCLUDE_IF_OPTION\]))*?)\[/INCLUDE_IF_OPTION\]",
        regex.DOTALL,
    )

    def replacer(match):
        required_option_id = match.group(1).strip()
        # Extract content between tags (skip opening tag, take until closing tag)
        full_match = match.group(0)
        start_tag_end = full_match.find("]") + 1
        block_content = full_match[
            start_tag_end:-21
        ].strip()  # -21 for [/INCLUDE_IF_OPTION]

        if required_option_id in active_option_ids:
            return block_content
        return ""

    return regex.sub(pattern, replacer, content, timeout=REGEX_TIMEOUT)


def resolve_section_name_blocks(content, active_option_ids=None):
    """Process SECTION_NAME blocks and extract their content.
    Also handles INCLUDE_IF_OPTION dependencies."""
    _check_template_size(content)
    if active_option_ids is None:
        active_option_ids = set()

    # Use tempered greedy token to prevent backtracking
    pattern = regex.compile(
        r"\[SECTION_NAME:\s*([^\]]+)\]((?:[^\[]|\[(?!/SECTION_NAME\]))*?)\[/SECTION_NAME\]",
        regex.DOTALL,
    )
    included_sections = []

    def replacer(match):
        section_name = match.group(1).strip().strip('"')
        # Extract content between tags
        full_match = match.group(0)
        start_tag_end = full_match.find("]") + 1
        block_content = full_match[start_tag_end:-15].strip()  # -15 for [/SECTION_NAME]

        if not block_content:
            return ""

        # Process INCLUDE_IF_OPTION blocks within this section
        block_content = resolve_include_if_option_blocks(
            block_content, active_option_ids
        )

        # Process SECTION_MANDATORY blocks
        block_content = resolve_section_mandatory_blocks(block_content)

        # Process regular SECTION blocks
        block_content = resolve_section_blocks(block_content)

        if block_content.strip():
            included_sections.append(section_name)
            return block_content
        return ""

    # Use regex.sub with timeout
    processed_content = regex.sub(pattern, replacer, content, timeout=REGEX_TIMEOUT)
    return processed_content, included_sections


def clean_up_newlines(text):
    """
    Safely clean up newlines using an iterative approach to prevent ReDoS.
    """
    if not text:
        return ""

    lines = text.split("\n")
    cleaned_lines = []
    empty_count = 0
    for line in lines:
        if line.strip():
            cleaned_lines.append(line)
            empty_count = 0
        else:
            empty_count += 1
            if empty_count <= 1:
                cleaned_lines.append(line)
    return "\n".join(cleaned_lines).strip()


def cleanup_stray_brackets(content):
    """Remove stray brackets and template artifacts from processed content."""
    if not content:
        return content

    # Be careful to preserve newlines
    content = _safe_regex_sub(r"\s*\]\s*(?=\n)", "", content)
    content = _safe_regex_sub(r"\s*\](?=\s)", " ", content)
    content = _safe_regex_sub(r"\s*\]$", "", content, flags=regex.MULTILINE)

    content = content.replace("[DEFAULT]", "")
    content = _safe_regex_sub(r"\[OPTION_ID:[^\]]*\]", "", content)
    content = _safe_regex_sub(r"\[/[^\]]*\]", "", content)
    content = _safe_regex_sub(r"\[INCLUDE_IF_ANY:[^\]]*\]", "", content)
    content = content.replace("[/INCLUDE_IF_ANY]", "")
    content = _safe_regex_sub(r"\[EXCLUDE_IF_ANY:[^\]]*\]", "", content)
    content = content.replace("[/EXCLUDE_IF_ANY]", "")
    content = _safe_regex_sub(r"\[SECTION_NAME[^\]]*\]", "", content)
    content = content.replace("[/SECTION_NAME]", "")
    content = _safe_regex_sub(r"\[OPTION_IF:[^\]]*\]", "", content)
    content = content.replace("[/OPTION_IF]", "")
    content = content.replace("[SELECT_ONE]", "")
    content = content.replace("[/SELECT_ONE]", "")
    content = content.replace("[/SELECT_ONE", "")
    content = _safe_regex_sub(r"\[[A-Z_]+:[^\]]*\]", "", content)
    content = _safe_regex_sub(r"\[/[A-Z_]+\]", "", content)
    content = _safe_regex_sub(r"\[[A-Z_]+[^\]]*\]", "", content)
    content = _safe_regex_sub(r'\[SECTION_NAME:\s*"[^"]*"', "", content)
    content = _safe_regex_sub(r'\[OPTION_IF:\s*"[^"]*"[^\]]*\]', "", content)
    content = _safe_regex_sub(r'\[OPTION_ID:\s*"[^"]*"', "", content)
    content = _safe_regex_sub(r"\[[A-Z_][^\]]*$", "", content, flags=regex.MULTILINE)

    lines = content.split("\n")
    cleaned_lines = []
    for line in lines:
        stripped = line.strip()
        if not stripped or not _safe_regex_search(r"^\[[A-Z_]", stripped):
            cleaned_lines.append(line)
    content = "\n".join(cleaned_lines)

    content = _safe_regex_sub(r"[ \t]+", " ", content)
    content = clean_up_newlines(content)

    # Split content into lines and process dynamically
    lines = content.split("\n")
    processed_lines = []

    for i, line in enumerate(lines):
        line = line.strip()
        if not line:
            processed_lines.append("")
            continue

        # Check if this line looks like a section header (starts with caps, no leading dash/bullet)
        is_section_header = (
            line
            and not line.startswith("-")
            and not line.startswith("•")
            and len(line.split()) <= 6
            and any(c.isupper() for c in line)
            and not line.endswith(".")
            and not line.startswith("The ")
            and not line.startswith("Based on")
        )

        if (
            is_section_header
            and i > 0
            and processed_lines
            and processed_lines[-1] != ""
        ):
            processed_lines.append("")

        processed_lines.append(line)

    content = "\n".join(processed_lines)

    return content.strip()


def remove_prompts(content):
    """
    Removes all [PROMPT: ...] tags from the content.
    Supports both single and multiple prompt syntax.
    """
    _check_template_size(content)
    pattern = regex.compile(r"\[PROMPT:\s*[^\]]*\]")
    content = regex.sub(pattern, "", content, timeout=REGEX_TIMEOUT)
    return content.strip()


def resolve_include_if_any_blocks(content, stt_text, template_config=None):
    """
    Process [INCLUDE_IF_ANY: option1, option2, ...] blocks.
    Include content if ANY of the specified options are present.
    """
    if not content:
        return content

    _check_template_size(content)
    pattern = r"\[INCLUDE_IF_ANY:\s*([^\]]+)\]((?:[^\[]|\[(?!/INCLUDE_IF_ANY\]))*?)\[/INCLUDE_IF_ANY\]"

    def replace_include_block(match):
        options_str = match.group(1).strip()
        # Extract content between tags
        full_match = match.group(0)
        start_tag_end = full_match.find("]") + 1
        block_content = full_match[start_tag_end:-17].strip()
        options = []
        for opt in options_str.split(","):
            opt = opt.strip().strip('"').strip("'").strip()
            if opt:
                options.append(opt)

        for option in options:
            if _score_keyword(option, stt_text, template_config) > 30:
                return block_content

        return ""

    return regex.sub(
        pattern,
        replace_include_block,
        content,
        flags=regex.DOTALL,
        timeout=REGEX_TIMEOUT,
    )


def resolve_exclude_if_any_blocks(content, stt_text, template_config=None):
    """
    Process [EXCLUDE_IF_ANY: option1, option2, ...] blocks.
    Exclude content if ANY of the specified options are present.
    """
    _check_template_size(content)
    if not content:
        return content

    # Use tempered greedy token to prevent backtracking
    pattern = r"\[EXCLUDE_IF_ANY:\s*([^\]]+)\]((?:[^\[]|\[(?!/EXCLUDE_IF_ANY\]))*?)\[/EXCLUDE_IF_ANY\]"

    def replace_exclude_block(match):
        options_str = match.group(1).strip()
        # Extract content between tags
        full_match = match.group(0)
        start_tag_end = full_match.find("]") + 1
        block_content = full_match[start_tag_end:-17].strip()

        # Parse options - handle both quoted and unquoted
        options = []
        for opt in options_str.split(","):
            opt = opt.strip().strip('"').strip("'").strip()
            if opt:
                options.append(opt)

        # Check if any option matches in the STT text or was previously selected
        for option in options:
            if (
                _score_keyword(option, stt_text, template_config) > 30
            ):  # Use existing scoring logic
                return ""  # Exclude this block

        # No match found, include this block
        return block_content

    return regex.sub(
        pattern,
        replace_exclude_block,
        content,
        flags=regex.DOTALL,
        timeout=REGEX_TIMEOUT,
    )


def resolve_standalone_option_defaults(content, stt_text, template_config=None):
    """
    Process standalone [OPTION_IF] blocks with [DEFAULT] tags that are not inside [SELECT_ONE] blocks.
    Include default options when no specific matches are found.
    """
    _check_template_size(content)
    if not content:
        return content

    # Find all standalone OPTION_IF blocks (not inside SELECT_ONE blocks)
    # First, remove all SELECT_ONE blocks temporarily to find standalone ones
    select_one_pattern = (
        r"\[SELECT_ONE\]((?:[^\[]|\[(?!/SELECT_ONE\]))*?)\[/SELECT_ONE\]"
    )
    select_one_blocks = regex.findall(
        select_one_pattern, content, flags=regex.DOTALL, timeout=REGEX_TIMEOUT
    )

    # Remove SELECT_ONE blocks temporarily
    temp_content = regex.sub(
        select_one_pattern,
        "<!-- SELECT_ONE_PLACEHOLDER -->",
        content,
        flags=regex.DOTALL,
        timeout=REGEX_TIMEOUT,
    )

    # Find standalone OPTION_IF blocks in the temp content
    option_if_pattern = (
        r"\[OPTION_IF:\s*([^\]]+)\]((?:[^\[]|\[(?!/OPTION_IF\]))*?)\[/OPTION_IF\]"
    )

    def process_standalone_option(match):
        keywords_str = match.group(1).strip()
        full_match = match.group(0)
        start_tag_end = full_match.find("]") + 1
        option_content = full_match[start_tag_end:-12].strip()

        is_default = "[DEFAULT]" in keywords_str

        if is_default:
            clean_keywords = keywords_str.replace("[DEFAULT]", "").strip()

            if not clean_keywords or clean_keywords == '""' or clean_keywords == "''":
                return option_content

            keywords = [
                k.strip().strip('"').strip("'")
                for k in clean_keywords.split(",")
                if k.strip()
            ]

            for keyword in keywords:
                if _score_keyword(keyword, stt_text, template_config) > 50:
                    return ""

            # No strong matches found, include the default
            return option_content

        # Non-default option, check for matches
        keywords = [
            k.strip().strip('"').strip("'")
            for k in keywords_str.split(",")
            if k.strip()
        ]

        for keyword in keywords:
            if _score_keyword(keyword, stt_text, template_config) > 50:
                return option_content

        # No match, don't include
        return ""

    # Process standalone OPTION_IF blocks with timeout
    processed_temp = regex.sub(
        option_if_pattern,
        process_standalone_option,
        temp_content,
        flags=regex.DOTALL,
        timeout=REGEX_TIMEOUT,
    )

    # Restore SELECT_ONE blocks
    result = processed_temp
    for block in select_one_blocks:
        result = result.replace(
            "<!-- SELECT_ONE_PLACEHOLDER -->", f"[SELECT_ONE]{block}[/SELECT_ONE]", 1
        )

    return result


# ------------------part-3-------------------------------


def generate_treatment_note(  # pylint: disable = too-many-branches
    master_template_content, stt_raw_text, template_config=None
):  # pylint: disable=too-many-locals, too-many-statements
    """Main function to generate treatment notes by processing blocks in order using advanced template syntax."""
    try:
        if not stt_raw_text:
            return {"treatment_note": "", "missed_data": []}

        if not master_template_content:
            return {"treatment_note": safe_strip(stt_raw_text), "missed_data": []}

        if len(master_template_content) > MAX_TEMPLATE_LENGTH:
            raise ValueError("Template too large to process safely.")

        stt_raw_text = safe_strip(stt_raw_text)

        template_content = remove_prompts(master_template_content)

        master_missed_data = []
        # Handle modern template syntax with SECTION_NAME, SECTION_MANDATORY, INCLUDE_IF_OPTION

        # Step 1: Process SECTION_NAME blocks first (they contain the structure)
        try:
            processed_content, _ = resolve_section_name_blocks(template_content, set())
        except (RecursionError, OverflowError, AttributeError):
            processed_content = template_content

        # Step 2: Process all SELECT_ONE and OPTION_IF blocks in the structured content
        try:
            processed_content = resolve_select_one_blocks(
                processed_content, stt_raw_text, template_config
            )
        except (RecursionError, OverflowError, AttributeError):
            pass

        try:
            processed_content = resolve_option_if_blocks(
                processed_content, stt_raw_text, template_config
            )
            # Process standalone OPTION_IF blocks with DEFAULT tags
            processed_content = resolve_standalone_option_defaults(
                processed_content, stt_raw_text, template_config
            )
        except (RecursionError, OverflowError, AttributeError):
            pass

        # Step 3: Process conditional blocks (INCLUDE_IF_ANY and EXCLUDE_IF_ANY)
        try:
            processed_content = resolve_include_if_any_blocks(
                processed_content, stt_raw_text, template_config
            )
            processed_content = resolve_exclude_if_any_blocks(
                processed_content, stt_raw_text, template_config
            )
        except (RecursionError, OverflowError, AttributeError):
            pass

        # Step 4: Clean up any remaining template syntax
        try:
            processed_content = resolve_section_mandatory_blocks(processed_content)
            processed_content = resolve_section_blocks(processed_content)
        except (RecursionError, OverflowError, AttributeError):
            pass

        # Substitute simple placeholders from STT where possible
        try:
            extracted = _extract_placeholder_values_from_stt(stt_raw_text)
            if extracted and processed_content:
                for key, val in extracted.items():
                    placeholder = "{" + key + "}"
                    if placeholder in processed_content:
                        processed_content = processed_content.replace(placeholder, val)
        except Exception as e:  # pylint: disable=broad-exception-caught
            logger.warning("Error in note generation: %s", e, exc_info=True)

        # Apply final cleanup to remove defaults when specific matches exist
        try:
            processed_content = cleanup_defaults_phase2(
                processed_content, stt_raw_text, template_config
            )
        except (RecursionError, OverflowError, AttributeError):
            pass

        # Clean up stray brackets and template artifacts
        processed_content = (
            cleanup_stray_brackets(processed_content) if processed_content else ""
        )

        # Clean up newlines and return
        final_note = clean_up_newlines(processed_content) if processed_content else ""

        # Detect unresolved placeholders like {placeholder_name} and include them in missed_data
        try:
            placeholder_names = _safe_regex_findall(
                r"\{([a-zA-Z0-9_]+)\}", final_note or ""
            )
            if placeholder_names:
                # Deduplicate while preserving order
                seen = set()
                unresolved = [
                    p for p in placeholder_names if not (p in seen or seen.add(p))
                ]
                for p in unresolved:
                    if p not in master_missed_data:
                        master_missed_data.append(p)
        except (regex.error, RecursionError, OverflowError):
            # If regex fails for any reason, skip placeholder collection gracefully
            pass

        return {"treatment_note": final_note, "missed_data": master_missed_data}

    except (RecursionError, OverflowError, MemoryError, AttributeError) as e:
        # Fallback response if everything fails
        return {
            "treatment_note": f"Error processing template: {str(e)[:100]}...",
            "missed_data": ["template_processing_error"],
        }
