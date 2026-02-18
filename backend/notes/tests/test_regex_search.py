import sys
import types

from django.test import SimpleTestCase
from notes import note_generate as ng

# Stub spaCy before importing note_generate to avoid model download during tests
if "spacy" not in sys.modules:
    spacy_mod = types.ModuleType("spacy")

    class _DummyToken:
        def __init__(self, text):
            self.lemma_ = text
            self.is_stop = False
            self.is_punct = False

    class _DummyDoc:
        def __init__(self, text):
            toks = [t for t in (text or "").lower().split() if t]
            self._tokens = [_DummyToken(t) for t in toks]

        def __iter__(self):
            return iter(self._tokens)

    class _DummyNLP:
        def __init__(self):
            self.vocab = {}

        def __call__(self, text):
            return _DummyDoc(text)

    def _dummy_load(name):  # pylint: disable = unused-argument
        return _DummyNLP()

    spacy_mod.load = _dummy_load

    # Create spacy.matcher submodule with a minimal Matcher class
    matcher_mod = types.ModuleType("spacy.matcher")

    class Matcher:  # pylint: disable=too-few-public-methods
        def __init__(self, vocab):
            self.vocab = vocab

    matcher_mod.Matcher = Matcher

    sys.modules["spacy"] = spacy_mod
    sys.modules["spacy.matcher"] = matcher_mod


class TestKeywordMatching(SimpleTestCase):
    def test_exact_and_case_insensitive(self):
        self.assertTrue(ng.keyword_in_text("bleeding", "patient has BLEEDING"))
        self.assertTrue(ng.keyword_in_text("LATEX ALLERGY", "has latex allergy"))

    def test_hyphen_underscore_normalization(self):
        self.assertTrue(ng.keyword_in_text("hand-scalers", "used hand scalers"))
        self.assertTrue(ng.keyword_in_text("hand_scalers", "used hand scalers"))
        self.assertTrue(ng.keyword_in_text("hand scalers", "used hand-scalers"))

    def test_multi_word_and_ordered_gap(self):
        self.assertTrue(
            ng.keyword_in_text("new patient", "this is a new patient visit")
        )
        self.assertTrue(ng.keyword_in_text("pulp visible", "pulp was clearly visible"))

    def test_number_word_equivalence(self):
        self.assertTrue(ng.keyword_in_text("quadrant 1", "quadrant one"))
        self.assertTrue(ng.keyword_in_text("quadrant one", "quadrant 1"))

    def test_compound_phrases(self):
        self.assertTrue(
            ng.keyword_in_text(
                "hand and ultrasonic scalers", "used hand and ultrasonic scalers"
            )
        )


class TestMedicalPatterns(SimpleTestCase):
    def test_quadrant_and_teeth_patterns(self):
        self.assertTrue(ng.keyword_in_text("all-quadrants", "cleaned all quadrants"))
        self.assertTrue(ng.keyword_in_text("lower-teeth", "cleaned lower teeth"))
        self.assertTrue(ng.keyword_in_text("upper-teeth", "examined upper teeth"))

    def test_instrument_patterns(self):
        self.assertTrue(ng.keyword_in_text("hand-scalers", "used hand scalers"))
        self.assertTrue(
            ng.keyword_in_text("ultrasonic-scaler", "ultrasonic scaler used")
        )
        self.assertTrue(
            ng.keyword_in_text(
                "hand-and-ultrasonic-scalers", "used both hand and ultrasonic"
            )
        )


class TestScoring(SimpleTestCase):
    def test_exact_match_high_score(self):
        score = ng._score_keyword(
            "bleeding", "patient has bleeding"
        )  # pylint: disable=protected-access
        self.assertGreater(score, 90)

    def test_negation_mismatch_zero_score(self):
        self.assertEqual(
            ng._score_keyword("bleeding", "no bleeding observed"), 0
        )  # pylint: disable=protected-access
        self.assertEqual(
            ng._score_keyword("no bleeding", "patient has bleeding"), 0
        )  # pylint: disable=protected-access

    def test_specificity_bonus(self):
        score_specific = ng._score_keyword(  # pylint: disable=protected-access
            "moderate gingival bleeding", "moderate gingival bleeding observed"
        )
        score_generic = ng._score_keyword(
            "bleeding", "bleeding observed"
        )  # pylint: disable=protected-access
        self.assertGreater(score_specific, score_generic)

    def test_medical_pattern_bonus(self):
        score = ng._score_keyword(  # pylint: disable=protected-access
            "left-mandibular-block", "left mandibular block given"
        )
        self.assertGreater(score, 80)


class TestBlockProcessing(SimpleTestCase):
    def test_option_if_basic_match(self):
        template = '[OPTION_IF: "bleeding"]Some bleeding text[/OPTION_IF]'
        result = ng.resolve_option_if_blocks(template, "patient has bleeding")
        self.assertIn("Some bleeding text", result)

    def test_option_if_with_default(self):
        template = '[OPTION_IF: "specific", [DEFAULT]]Default text[/OPTION_IF]'
        self.assertIn(
            "Default text", ng.resolve_option_if_blocks(template, "nothing specific")
        )
        self.assertIn(
            "Default text",
            ng.resolve_option_if_blocks(template, "something specific here"),
        )

    def test_select_one_default_and_specific(self):
        template = """[SELECT_ONE]
[OPTION_IF: "option_a", [DEFAULT]]Option A text[/OPTION_IF]
[OPTION_IF: "option_b"]Option B text[/OPTION_IF]
[/SELECT_ONE]"""
        # No match uses default
        res_default = ng.resolve_select_one_blocks(template, "no keywords")
        self.assertIn("Option A text", res_default)
        # Specific match overrides default
        res_b = ng.resolve_select_one_blocks(template, "patient has option_b condition")
        self.assertIn("Option B text", res_b)
        self.assertNotIn("Option A text", res_b)

    def test_include_exclude_blocks(self):
        inc_tpl = '[INCLUDE_IF_ANY: "cond1", "cond2"]Included[/INCLUDE_IF_ANY]'
        exc_tpl = '[EXCLUDE_IF_ANY: "exclude_this"]Blocked[/EXCLUDE_IF_ANY]'
        self.assertIn(
            "Included", ng.resolve_include_if_any_blocks(inc_tpl, "cond1 present")
        )
        self.assertNotIn(
            "Blocked", ng.resolve_exclude_if_any_blocks(exc_tpl, "exclude_this here")
        )


class TestComplexScenarios(SimpleTestCase):
    def test_dental_procedure_flow(self):
        template = """[SELECT_ONE]
[OPTION_IF: "hand-scalers", [DEFAULT]]Used hand scalers only[/OPTION_IF]
[OPTION_IF: "ultrasonic-scaler"]Used ultrasonic scaler only[/OPTION_IF]
[OPTION_IF: "hand-and-ultrasonic-scalers"]Used both hand and ultrasonic scalers[/OPTION_IF]
[/SELECT_ONE]

[SELECT_ONE]
[OPTION_IF: "no-gingival-bleeding", [DEFAULT]]No bleeding observed[/OPTION_IF]
[OPTION_IF: "light-gingival-bleeding"]Light bleeding noted[/OPTION_IF]
[OPTION_IF: "moderate-gingival-bleeding"]Moderate bleeding present[/OPTION_IF]
[/SELECT_ONE]"""
        stt = "cleaned using hand and ultrasonic scalers, moderate bleeding noted"
        res = ng.resolve_select_one_blocks(template, stt)
        res = ng.resolve_option_if_blocks(res, stt)
        self.assertIn("both hand and ultrasonic", res)
        self.assertIn("Moderate bleeding", res)
        self.assertNotIn("No bleeding", res)


class TestRegressionCases(SimpleTestCase):
    def test_placeholder_extraction(self):
        vals = (
            ng._extract_placeholder_values_from_stt(  # pylint: disable=protected-access
                "administered 2.5 ml of septanest"
            )
        )
        self.assertEqual(vals.get("anaesthetic_volume"), "2.5")

    def test_prophy_paste_detection(self):
        vals = (
            ng._extract_placeholder_values_from_stt(  # pylint: disable=protected-access
                "polishing using Nupro prophy paste"
            )
        )
        self.assertIn("prophy_paste_product", vals)
        self.assertEqual(vals["prophy_paste_product"], "Nupro")
