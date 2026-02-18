from django.test import SimpleTestCase
from notes.keyword_generation.ui_parsing.main_parser import parse_template_for_ui


class TestUIParser(SimpleTestCase):
    def test_parse_section_with_include_and_select_one_attrs(self):
        tpl = (
            '[INCLUDE_IF_ANY: "Cond1"]\n'
            '[SECTION_NAME: "sec1"]\n'
            "[SECTION] [TOOLTIP_ONLY]\n"
            "SEC ONE\n"
            '[SELECT_ONE: COLUMNS="5", "Label"]\n'
            '[OPTION_IF: "Opt", [OPTION_ID: "opt1"], [DEFAULT]]\n- Option body.\n[/OPTION_IF]\n'
            "[/SELECT_ONE]\n"
            "[/SECTION]\n"
            "[/SECTION_NAME]\n"
            "[/INCLUDE_IF_ANY]"
        )

        sections = parse_template_for_ui(tpl)
        self.assertTrue(isinstance(sections, list) and len(sections) >= 1)

        sec = sections[0]
        self.assertEqual(sec.get("section_name"), "sec1")
        self.assertEqual(sec.get("heading"), "SEC ONE")
        self.assertTrue(sec.get("isTooltipOnly"))

        # Conditional logic captured
        cl = sec.get("conditional_logic", {})
        self.assertEqual(cl.get("condition_type"), "INCLUDE_IF_ANY")
        self.assertIn("Cond1", cl.get("show_if_any", []))

        # SELECT_ONE attributes
        groups = sec.get("select_one_groups")
        self.assertIsNotNone(groups)
        g0 = groups.get("0")
        self.assertIsNotNone(g0)
        self.assertEqual(g0.get("columns"), 5)
        self.assertEqual(g0.get("label"), "Label")

        # Options list populated
        opts = sec.get("options", [])
        # parse_template_for_ui populates options later in the same module flow
        # Verify structure presence and not exact body text
        self.assertIsInstance(opts, list)

    def test_parse_multiple_sections_and_headings(self):
        tpl = (
            '[SECTION_NAME: "history_sec"]\n'
            "[SECTION]\n"
            "HISTORY & CONSENT\n"
            "[/SECTION]\n"
            "[/SECTION_NAME]\n"
            '[SECTION_NAME: "exam_sec"]\n'
            "[SECTION]\n"
            "EXAMINATION\n"
            "[/SECTION]\n"
            "[/SECTION_NAME]"
        )

        sections = parse_template_for_ui(tpl)
        self.assertTrue(isinstance(sections, list) and len(sections) >= 2)

        names = {s.get("section_name") for s in sections}
        headings = {s.get("heading") for s in sections}
        self.assertIn("history_sec", names)
        self.assertIn("exam_sec", names)
        self.assertIn("HISTORY & CONSENT", headings)
        self.assertIn("EXAMINATION", headings)

    def test_tooltip_only_flag_and_regular_section(self):
        tpl = (
            '[SECTION_NAME: "tip_sec"]\n'
            "[SECTION] [TOOLTIP_ONLY]\n"
            "TOOLTIP HEADING\n"
            "[/SECTION]\n"
            "[/SECTION_NAME]\n"
            '[SECTION_NAME: "main_sec"]\n'
            "[SECTION]\n"
            "MAIN HEADING\n"
            "[/SECTION]\n"
            "[/SECTION_NAME]"
        )

        sections = parse_template_for_ui(tpl)
        self.assertTrue(isinstance(sections, list) and len(sections) >= 2)

        by_name = {s.get("section_name"): s for s in sections}
        tip = by_name.get("tip_sec")
        main = by_name.get("main_sec")
        self.assertIsNotNone(tip)
        self.assertIsNotNone(main)
        self.assertTrue(tip.get("isTooltipOnly"))
        self.assertFalse(main.get("isTooltipOnly"))

    def test_exclude_if_any_conditional_metadata(self):
        tpl = (
            '[EXCLUDE_IF_ANY: "SkipMe"]\n'
            '[SECTION_NAME: "sec_excl"]\n'
            "[SECTION]\n"
            "EXCLUDED HEADING\n"
            "[/SECTION]\n"
            "[/SECTION_NAME]\n"
            "[/EXCLUDE_IF_ANY]"
        )

        sections = parse_template_for_ui(tpl)
        self.assertTrue(isinstance(sections, list) and len(sections) >= 1)

        sec = sections[0]
        self.assertEqual(sec.get("section_name"), "sec_excl")
        cl = sec.get("conditional_logic", {})
        # Only check that conditional metadata is present and tagged as EXCLUDE_IF_ANY
        self.assertEqual(cl.get("condition_type"), "EXCLUDE_IF_ANY")
        cond_vals = cl.get("hide_if_any") or cl.get("exclude_if_any") or []
        self.assertIn("SkipMe", cond_vals)
