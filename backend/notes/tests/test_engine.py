from django.test import SimpleTestCase
from notes.keyword_generation.conditional_processor import ConditionalProcessor

# Core engine and processors
from notes.keyword_generation.core import generate_note_from_keywords
from notes.keyword_generation.option_processor import OptionProcessor
from notes.keyword_generation.section_processor import SectionProcessor


def _compact(s: str) -> str:
    return "\n".join([line.rstrip() for line in (s or "").splitlines() if line.strip()])


class TestConditionalProcessor(SimpleTestCase):
    def test_include_if_any_wraps_section(self):
        tpl = (
            '[INCLUDE_IF_ANY: "condA"]\n'
            '[SECTION_NAME: "secA"][SECTION]\n'
            "HEADING A\n"
            '[OPTION_IF: "X", [OPTION_ID: "optX"], [DEFAULT]]\n- X body.\n[/OPTION_IF]\n'
            "[/SECTION][/SECTION_NAME]\n"
            "[/INCLUDE_IF_ANY]"
        )

        proc = ConditionalProcessor()
        out_when_true = proc.process_conditional_blocks(tpl, {"condA": True})
        out_when_false = proc.process_conditional_blocks(tpl, {"condA": False})

        self.assertIn("HEADING A", out_when_true)
        self.assertNotIn("HEADING A", out_when_false)

    def test_show_options_if_any_gates_option(self):
        tpl = (
            '[SECTION_NAME: "gated"][SECTION]\n'
            "HEADING GATED\n"
            '[SHOW_OPTIONS_IF_ANY: "gate"]\n'
            '[OPTION_IF: "GATED", [OPTION_ID: "gatedOpt"]]\n- Gated line.\n[/OPTION_IF]\n'
            "[/SHOW_OPTIONS_IF_ANY]\n"
            "[/SECTION][/SECTION_NAME]"
        )

        proc = ConditionalProcessor()
        # Gate enabled retains the OPTION_IF block for further processing
        kept = proc.process_conditional_blocks(tpl, {"gate": True})
        removed = proc.process_conditional_blocks(tpl, {"gate": False})
        self.assertIn("OPTION_IF", kept)
        self.assertNotIn("OPTION_IF", removed)


class TestSectionAndOptionProcessors(SimpleTestCase):
    def test_select_one_default_and_specific_selection(self):
        # SECTION_NAME with SELECT_ONE default and specific override
        tpl = (
            '[SECTION_NAME: "sec1"][SECTION]\n'
            "HEADING ONE\n"
            "[SELECT_ONE]\n"
            '[OPTION_IF: "A", [OPTION_ID: "optA"], [DEFAULT]]\n- A selected.\n[/OPTION_IF]\n'
            '[OPTION_IF: "B", [OPTION_ID: "optB"]]\n- B selected.\n[/OPTION_IF]\n'
            "[/SELECT_ONE]\n"
            "[/SECTION][/SECTION_NAME]"
        )

        # First, process structure
        option_proc = OptionProcessor(tpl, {})
        sec_proc = SectionProcessor(tpl, option_proc)
        structured = sec_proc.process_section_structure(tpl, {})

        rendered_default = option_proc.process_select_one_blocks(structured, {}, {})
        rendered_default = option_proc.process_option_if_blocks(
            rendered_default, {}, {}
        )
        txt_default = _compact(rendered_default)
        self.assertEqual("", txt_default)

        # Select B
        sel = {"optB": True}
        structured_b = sec_proc.process_section_structure(tpl, sel)
        rendered_b = option_proc.process_select_one_blocks(structured_b, sel, {})
        rendered_b = option_proc.process_option_if_blocks(rendered_b, sel, {})
        txt_b = _compact(rendered_b)
        self.assertIn("HEADING ONE", txt_b)
        self.assertIn("B selected.", txt_b)
        self.assertNotIn("A selected.", txt_b)

    def test_tooltip_only_option_filtered(self):
        tpl = (
            '[SECTION_NAME: "tips"][SECTION]\n'
            "TIP SECTION\n"
            "[SELECT_ONE]\n"
            '[OPTION_IF: "T", [OPTION_ID: "optT"], [TOOLTIP_ONLY], [DEFAULT]]\n- Should NOT render.\n[/OPTION_IF]\n'
            '[OPTION_IF: "U", [OPTION_ID: "optU"]]\n- Visible.\n[/OPTION_IF]\n'
            "[/SELECT_ONE]\n"
            "[/SECTION][/SECTION_NAME]"
        )
        option_proc = OptionProcessor(tpl, {})
        sec_proc = SectionProcessor(tpl, option_proc)

        # Even if selected, tooltip-only content is filtered
        sel = {"optT": True}
        structured = sec_proc.process_section_structure(tpl, sel)
        rendered = option_proc.process_select_one_blocks(structured, sel, {})
        rendered = option_proc.process_option_if_blocks(rendered, sel, {})
        txt = _compact(rendered)
        # Tooltip-only selection should result in no visible content for the section
        self.assertNotIn("TIP SECTION", txt)
        self.assertNotIn("Should NOT render.", txt)

    def test_mandatory_section_no_options_produces_assessment(self):
        tpl = (
            '[SECTION_NAME: "mand"][SECTION]\n'
            "[SECTION_MANDATORY]\n"
            "MANDATORY HEADING\n"
            "[/SECTION_MANDATORY]\n"
            "[/SECTION][/SECTION_NAME]"
        )

        option_proc = OptionProcessor(tpl, {})
        sec_proc = SectionProcessor(tpl, option_proc)
        structured = sec_proc.process_section_structure(tpl, {})
        txt = _compact(structured)
        # Section heading plus default assessment text from processor
        self.assertIn("MANDATORY HEADING", txt)
        self.assertIn("Assessment completed and documented.", txt)


class TestKeywordNoteGenerator(SimpleTestCase):
    def test_pipeline_include_and_selection(self):
        tpl = (
            '[INCLUDE_IF_ANY: "condA"]\n'
            '[SECTION_NAME: "secA"][SECTION]\n'
            "SEC A\n"
            "[SELECT_ONE]\n"
            '[OPTION_IF: "X", [OPTION_ID: "x"], [DEFAULT]]\n- X dflt.\n[/OPTION_IF]\n'
            '[OPTION_IF: "Y", [OPTION_ID: "y"]]\n- Y body.\n[/OPTION_IF]\n'
            "[/SELECT_ONE]\n"
            "[/SECTION][/SECTION_NAME]\n"
            "[/INCLUDE_IF_ANY]"
        )

        # When condition not met but an OPTION_ID inside is selected, engine includes the block
        r1 = generate_note_from_keywords(tpl, {"y": True}, {})
        note1 = _compact(r1["treatment_note"]) if isinstance(r1, dict) else ""
        self.assertIn("SEC A", note1)
        self.assertIn("Y body.", note1)

        # Included when condition met; selecting y overrides default
        sel = {"condA": True, "y": True}
        r2 = generate_note_from_keywords(tpl, sel, {})
        note2 = _compact(r2["treatment_note"]) if isinstance(r2, dict) else ""
        self.assertIn("SEC A", note2)
        self.assertIn("Y body.", note2)
        self.assertNotIn("X dflt.", note2)

    def test_placeholder_interpolation_and_missed_data(self):
        tpl = (
            '[SECTION_NAME: "psec"][SECTION]\n'
            "PLACEHOLDERS\n"
            '[OPTION_IF: "P", [OPTION_ID: "p1"], [DEFAULT]]\n- Patient: {patient_name}\n[/OPTION_IF]\n'
            "[/SECTION][/SECTION_NAME]"
        )

        # With value
        sel = {"p1": True}
        res_ok = generate_note_from_keywords(tpl, sel, {"patient_name": "Alice"})
        note_ok = _compact(res_ok["treatment_note"]) if isinstance(res_ok, dict) else ""
        self.assertIn("Patient: Alice", note_ok)
        self.assertNotIn("{patient_name}", note_ok)

        # Missing value should surface as missed_data
        res_miss = generate_note_from_keywords(tpl, sel, {})
        self.assertIn("patient_name", res_miss.get("missed_data", []))

    def test_gated_option_flow(self):
        tpl = (
            '[SECTION_NAME: "gated2"][SECTION]\n'
            "GATED TWO\n"
            '[SHOW_OPTIONS_IF_ANY: "gate"]\n'
            '[OPTION_IF: "G", [OPTION_ID: "g1"]]\n- Gated visible when gate.\n[/OPTION_IF]\n'
            "[/SHOW_OPTIONS_IF_ANY]\n"
            "[/SECTION][/SECTION_NAME]"
        )

        # Without gate, nothing
        r0 = generate_note_from_keywords(tpl, {"g1": True}, {})
        note0 = _compact(r0["treatment_note"]) if isinstance(r0, dict) else ""
        self.assertNotIn("Gated visible when gate.", note0)

        # With gate and option selected
        r1 = generate_note_from_keywords(tpl, {"gate": True, "g1": True}, {})
        note1 = _compact(r1["treatment_note"]) if isinstance(r1, dict) else ""
        self.assertIn("GATED TWO", note1)
        self.assertIn("Gated visible when gate.", note1)

    def test_treatment_coordinator_tasks_extraction(self):
        tpl = (
            '[SECTION_NAME: "tc"][SECTION]\n'
            "TREATMENT COORDINATOR TASKS:\n"
            "- Upload signed consent.\n"
            "- Call patient for follow-up.\n"
            "[/SECTION][/SECTION_NAME]"
        )

        res = generate_note_from_keywords(tpl, {}, {})
        note = _compact(res.get("treatment_note", ""))
        tasks = res.get("tc_tasks", [])

        # The header block should be removed from the final note
        self.assertNotIn("TREATMENT COORDINATOR TASKS", note)
        # Tasks should be extracted
        self.assertIn("Upload signed consent.", "\n".join(tasks))
        self.assertIn("Call patient for follow-up.", "\n".join(tasks))
