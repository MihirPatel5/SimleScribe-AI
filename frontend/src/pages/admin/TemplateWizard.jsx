import React, { useEffect, useMemo, useState, useCallback } from "react";
import { Copy, Plus, Save, Wand2, CreditCard, HelpCircle } from "lucide-react";
import useToothSurfaceSection from "../../components/Handler/TemplateWizard/useToothSurfaceSection";
import { useNavigate } from "react-router-dom";
import { useProfile } from "../../context/ProfileContext";
import {
  serializeSectionsToDSL,
  slugifyTitleToId,
} from "../../utils/templateWizard";
import { validateTemplate, patchNoteTemplate, getTemplate } from "../../api";
import NewSectionModal from "../../components/modals/TemplateWizard/NewSectionModal";
import AddOptionsModal from "../../components/modals/TemplateWizard/AddOptionsModal";
import EditSectionModal from "../../components/modals/TemplateWizard/EditSectionModal";
import EditOptionModal from "../../components/modals/TemplateWizard/EditOptionModal";
import ReorderModal from "../../components/modals/TemplateWizard/ReorderModal";
import AndOrOptionDependencyModal from "../../components/modals/TemplateWizard/AndOrOptionDependencyModal";
import CreateDependentOptionBlockModal from "../../components/modals/TemplateWizard/CreateDependentOptionBlockModal";
import DependentSectionCreateModal from "../../components/modals/TemplateWizard/DependentSectionCreateModal";
import DependentSectionEditModal from "../../components/modals/TemplateWizard/DependentSectionEditModal";
import EditDependentOptionBlockModal from "../../components/modals/TemplateWizard/EditDependentOptionBlockModal/index";
import AndOrSectionDependencyModal from "../../components/modals/TemplateWizard/AndOrSectionDependencyModal";
import OpenTemplateModal from "../../components/modals/TemplateWizard/OpenTemplateModal";
import ToothChartBuilderModal from "../../components/modals/TemplateWizard/ToothChartBuilderModal";
import DuplicateSectionModal from "../../components/modals/TemplateWizard/DuplicateSectionModal";
import AttachInfoSheetModal from "../../components/modals/TemplateWizard/AttachInfoSheetModal";
import ToothChartModal from "../../components/modals/TemplateWizard/ToothChartModal";
import ToothSurfaceSectionModal from "../../components/modals/TemplateWizard/ToothSurfaceSectionModal";

// NewSectionModal extracted to components/TemplateWizard/NewSectionModal.jsx

const TemplateWizard = () => {
  const navigate = useNavigate();
  const { profile } = useProfile();
  const userRole = profile?.role;

  // Redirect Tenant Admin - they don't have access to Template Wizard
  useEffect(() => {
    if (userRole === "Tenant Admin") {
      navigate("/admin", { replace: true });
    }
  }, [userRole, navigate]);

  const [sections, setSections] = useState([]);
  const [selectedTemplate, setSelectedTemplate] = useState(null); // { id, template_name }

  const [showNewSection, setShowNewSection] = useState(false);
  const [validation, setValidation] = useState(null);
  const [validating, setValidating] = useState(false);
  const [selectedSectionIndex, setSelectedSectionIndex] = useState(null);
  const [showOptionsModal, setShowOptionsModal] = useState(false);
  const [optionDrafts, setOptionDrafts] = useState([
    {
      keyword: "",
      id: "",
      prompts: "",
      body: "",
      default: false,
      isTooltipOnly: false,
    },
  ]);
  const [optionModalError, setOptionModalError] = useState("");
  const [optionModalErrorIndex, setOptionModalErrorIndex] = useState(null);
  // Edit modals
  const [showEditSectionModal, setShowEditSectionModal] = useState(false);
  const [editSectionDraft, setEditSectionDraft] = useState({
    sectionIndex: null,
    id: "",
    title: "",
    content: "",
    mandatory: false,
    isTooltipOnly: false,
  });
  const [showEditOptionModal, setShowEditOptionModal] = useState(false);
  const [editOptionDraft, setEditOptionDraft] = useState({
    sectionIndex: null,
    blockIndex: 0,
    optionIndex: 0,
    keyword: "",
    id: "",
    default: false,
    prompts: "",
    body: "",
    isTooltipOnly: false,
  });
  // Reorder modal state
  const [showReorderModal, setShowReorderModal] = useState(false);
  const [showAndOrOptionModal, setShowAndOrOptionModal] = useState(false);
  const [showCreateDependentBlockModal, setShowCreateDependentBlockModal] =
    useState(false);
  const [showCreateDependentSectionModal, setShowCreateDependentSectionModal] =
    useState(false);
  const [showEditDependentSectionModal, setShowEditDependentSectionModal] =
    useState(false);
  const [showEditDependentBlockModal, setShowEditDependentBlockModal] =
    useState(false);
  const [showAndOrSectionModal, setShowAndOrSectionModal] = useState(false);
  const [showOpenTemplateModal, setShowOpenTemplateModal] = useState(false);
  const [showToothChartBuilderModal, setShowToothChartBuilderModal] =
    useState(false);
  const [showSingleSelectToothChartModal, setShowSingleSelectToothChartModal] =
    useState(false);
  const [showDuplicateSectionModal, setShowDuplicateSectionModal] =
    useState(false);
  const [showAttachInfoSheetModal, setShowAttachInfoSheetModal] =
    useState(false);
  const [showToothSurfaceSectionModal, setShowToothSurfaceSectionModal] =
    useState(false);

  // Save state
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [saveSuccess, setSaveSuccess] = useState("");

  // Manual DSL editing support
  const [isManualDsl, setIsManualDsl] = useState(false);
  const [dslInput, setDslInput] = useState("");

  const dsl = useMemo(() => serializeSectionsToDSL(sections), [sections]);

  // Keep the editable buffer in sync when not in manual editing mode
  useEffect(() => {
    if (!isManualDsl) setDslInput(dsl);
  }, [dsl, isManualDsl]);

  // Ensure a unique section id using underscore suffix (e.g., section, section_2, section_3)
  const makeUniqueSectionId = useCallback(
    (baseId, excludeIndex = null) => {
      const cleanedBase = (baseId || "section").toString().trim();
      let proposal = cleanedBase.length ? cleanedBase : "section";
      const existing = new Set(
        sections
          .map((s, idx) =>
            excludeIndex !== null && idx === excludeIndex
              ? null
              : (s?.id || "").trim(),
          )
          .filter((id) => !!id),
      );
      if (!existing.has(proposal)) return proposal;
      let i = 2;
      while (existing.has(`${cleanedBase}_${i}`)) i += 1;
      return `${cleanedBase}_${i}`;
    },
    [sections],
  );

  const addSection = (sec) => {
    setSections((prev) => {
      const nextIndex = prev.length;
      const uniqueId = makeUniqueSectionId((sec.id || "").toString().trim());
      const next = [...prev, { ...sec, id: uniqueId }];
      // Select the new section so Builder Tools actions (Edit Section, etc.) are enabled,
      // but do NOT auto-open the edit modal.
      try {
        setSelectedSectionIndex(nextIndex);
        setEditSectionDraft({
          sectionIndex: nextIndex,
          id: uniqueId || slugifyTitleToId(sec.title),
          title: sec.title || "",
          content: sec.content || "",
          mandatory: !!sec.mandatory,
        });
      } catch (e) {
        console.debug(
          "TemplateWizard: failed to initialize selection after addSection",
          e,
        );
      }
      return next;
    });
  };

  // Use the hook to handle tooth surface section creation
  const { handleCreateToothSurfaceSection } = useToothSurfaceSection(
    sections,
    addSection,
    setShowToothSurfaceSectionModal,
  );

  const handleInsertInfoSheetSection = (config) => {
    // Backwards-compat: if we ever called this with a simple mode string
    if (typeof config === "string") {
      config = {
        sectionName: "information-documents",
        includeEmailed: config === "emailed",
        includeHardcopy: config === "hardcopy",
        insertMode: "select_one",
      };
    }

    const {
      sectionName = "information-documents",
      includeEmailed = true,
      includeHardcopy = false,
      insertMode = "select_one",
    } = config || {};

    const options = [];

    if (includeEmailed) {
      options.push({
        keyword: "Emailed Info Sheet",
        id: "ProcedureInfoEmailed",
        prompts: "",
        body:
          "[INFO_SHEET_EMAILED]\n" +
          "- Information sheets emailed to patient; receipt confirmed, key points reviewed during appointment, patient verbalised full understanding of content.",
        default: true,
        isTooltipOnly: false,
      });
    }

    if (includeHardcopy) {
      options.push({
        keyword: "Hardcopy Info Sheet",
        id: "HardcopyInfoSheet",
        prompts: "",
        body:
          "[INFO_SHEET_HARDCOPY]\n" +
          "- The below hard copy information sheets were provided to the patient; key points were reviewed, and the patient verbalised understanding of the content during the appointment.",
        default: !includeEmailed, // default to hardcopy if emailed not included
        isTooltipOnly: false,
      });
    }

    if (options.length === 0) {
      return;
    }

    let blocks;

    if (insertMode === "option_if") {
      blocks = options.map((opt) => ({
        type: "option",
        ...opt,
      }));
    } else {
      blocks = [
        {
          type: "selectOne",
          label: "",
          options,
        },
      ];
    }

    const newSection = {
      id: sectionName,
      title: (sectionName || "INFORMATION DOCUMENTS")
        .toString()
        .replace(/[_-]/g, " ")
        .toUpperCase(),
      content: "",
      mandatory: false,
      isTooltipOnly: false,
      blocks,
    };

    addSection(newSection);
  };

  const handleValidate = async () => {
    if (!dsl.trim()) return;
    setValidating(true);
    try {
      const res = await validateTemplate(dsl);
      setValidation(res.data);
    } catch {
      setValidation({
        valid: false,
        errors: [
          {
            line_number: 0,
            error_message: "Validation service error",
            error_type: "SERVICE_ERROR",
          },
        ],
      });
    } finally {
      setValidating(false);
    }
  };

  const copyDSL = async () => {
    try {
      await navigator.clipboard.writeText(dsl);
    } catch (e) {
      console.error("Copy failed", e);
    }
  };

  const handleSave = async () => {
    setSaveError("");
    setSaveSuccess("");
    if (!selectedTemplate || !selectedTemplate.id) {
      setSaveError("Please select a template first, then click Save.");
      return;
    }
    if (!dsl.trim()) {
      setSaveError("Nothing to save. Please add sections or edit the DSL.");
      return;
    }
    try {
      setSaving(true);
      await patchNoteTemplate(selectedTemplate.id, { template_content: dsl });
      setSaveSuccess("Template content saved successfully.");
      // Immediately refetch the template to keep local state in sync with the DB
      try {
        const { data } = await getTemplate(selectedTemplate.id);
        // Update the selectedTemplate name (in case it changed elsewhere)
        setSelectedTemplate({
          id: data.id,
          template_name: data.template_name || data.name,
        });
        // Do not attempt to parse here; rely on current sections as source of truth
        // Parsing is done on explicit Open action.
      } catch (reloadErr) {
        // Non-fatal; log only
        console.warn(
          "Post-save reload of template failed (non-fatal)",
          reloadErr,
        );
      }
    } catch (e) {
      console.error("Failed to save template content", e);
      setSaveError(
        e?.response?.data?.detail ||
          "Failed to save. Please check the console for details.",
      );
    } finally {
      setSaving(false);
      // Auto-clear success after a short delay
      setTimeout(() => setSaveSuccess(""), 3000);
    }
  };

  const ensureDashes = (secs) => {
    if (!Array.isArray(secs)) return secs;
    return secs.map((s) => {
      let content = (s.content || "").trim();
      if (content) {
        if (content === "-") {
          content = "- ";
        } else if (!/^\s*[-–—]/.test(content)) {
          content = "- " + content;
        }
      }

      const blocks = Array.isArray(s.blocks)
        ? s.blocks.map((b) => {
            if (
              b.type === "selectOne" ||
              b.type === "selectMultiple" ||
              b.type === "optionsIf"
            ) {
              return {
                ...b,
                options: Array.isArray(b.options)
                  ? b.options.map((o) => {
                      let body = (o.body || "").trim();
                      if (body) {
                        if (body === "-") {
                          body = "- ";
                        } else if (!/^\s*[-–—]/.test(body)) {
                          body = "- " + body;
                        }
                      }
                      return { ...o, body };
                    })
                  : [],
              };
            } else if (b.type === "option") {
              let body = (b.body || "").trim();
              if (body) {
                if (body === "-") {
                  body = "- ";
                } else if (!/^\s*[-–—]/.test(body)) {
                  body = "- " + body;
                }
              }
              return { ...b, body };
            }
            return b;
          })
        : [];

      return { ...s, content, blocks };
    });
  };

  // Don't render if Tenant Admin (will be redirected)
  if (userRole === "Tenant Admin") {
    return (
      <div className="p-8 bg-gray-50 min-h-screen flex items-center justify-center">
        <div className="text-center">
          <p className="text-gray-600 mb-4">Redirecting...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 md:p-8 bg-gray-50 min-h-screen">
      <div className="max-w-7xl mx-auto">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-6">
          <div className="flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-8">
            <div className="flex items-center gap-3">
              <h1 className="text-xl md:text-2xl font-bold text-gray-800 flex items-center gap-2">
                <Wand2 size={22} className="text-teal-600" /> Template Wizard
              </h1>
              {/* Help Button */}
              <button
                type="button"
                onClick={() => navigate("/admin/template-wizard-help")}
                className="p-2 bg-teal-600 text-white rounded-full hover:bg-teal-700 transition-colors duration-200 shadow-lg hover:shadow-xl"
                title="Template Wizard Help & Documentation"
              >
                <HelpCircle size={18} className="font-bold" />
              </button>
            </div>
            {/* Selected template name display */}
            <div className="sm:ml-4 border-2 rounded px-4 py-2 text-xs sm:text-sm text-gray-800 bg-white min-w-[160px] text-center">
              {selectedTemplate?.template_name
                ? selectedTemplate.template_name
                : "No template selected"}
            </div>
          </div>
          <div className="flex flex-wrap gap-2 items-center justify-start md:justify-end">
            {/* Open Template */}
            <button
              type="button"
              onClick={() => setShowOpenTemplateModal(true)}
              className="px-3 py-2 bg-white border text-gray-700 rounded hover:bg-gray-50 flex items-center gap-2"
            >
              <CreditCard size={22} className="text-gray-600" />
              Open Template
            </button>
            {/* Save */}
            <button
              type="button"
              onClick={handleSave}
              disabled={sections.length === 0 || saving}
              className="px-3 py-2 bg-teal-600 text-white rounded hover:bg-teal-700 disabled:opacity-60 flex items-center gap-2"
            >
              <Save size={16} /> {saving ? "Saving..." : "Save"}
            </button>
            <button
              onClick={copyDSL}
              className="px-3 py-2 bg-gray-100 text-gray-700 rounded hover:bg-gray-200 flex items-center gap-2"
            >
              <Copy size={16} /> Copy
            </button>
            <button
              onClick={handleValidate}
              disabled={!dsl.trim() || validating}
              className="px-3 py-2 bg-teal-600 text-white rounded hover:bg-teal-700 disabled:opacity-50 flex items-center gap-2"
            >
              {validating ? "Validating..." : "Validate"}
            </button>
          </div>
        </div>

        {(saveError || saveSuccess) && (
          <div className="mb-4">
            {saveError && (
              <div className="bg-red-100 border border-red-300 text-red-800 px-4 py-2 rounded">
                {saveError}
              </div>
            )}
            {saveSuccess && (
              <div className="bg-green-100 border border-green-300 text-green-800 px-4 py-2 rounded">
                {saveSuccess}
              </div>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Builder Tools */}
          <div className="bg-white rounded-lg shadow p-4 h-max">
            <h2 className="text-sm font-semibold text-gray-700 mb-3">
              BUILDER TOOLS
            </h2>
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => setShowToothChartBuilderModal(true)}
                className="w-full text-left px-3 py-2 bg-gray-100 rounded hover:bg-gray-200 flex items-center gap-2"
              >
                <Plus size={16} /> Insert Multi-Select Dental Chart
              </button>
              <button
                type="button"
                onClick={() => setShowSingleSelectToothChartModal(true)}
                className="w-full text-left px-3 py-2 bg-gray-100 rounded hover:bg-gray-200 flex items-center gap-2"
              >
                <Plus size={16} /> Insert Single-Select Dental Chart
              </button>
              <button
                type="button"
                onClick={() => setShowToothSurfaceSectionModal(true)}
                className="w-full text-left px-3 py-2 bg-gray-100 rounded hover:bg-gray-200 flex items-center gap-2"
              >
                <Plus size={16} /> Insert Single-Tooth Surface Section
              </button>
              <button
                onClick={() => setShowNewSection(true)}
                className="w-full text-left px-3 py-2 bg-gray-100 rounded hover:bg-gray-200 flex items-center gap-2"
              >
                <Plus size={16} /> Add New Section
              </button>
              <button
                onClick={() => setShowDuplicateSectionModal(true)}
                disabled={sections.length === 0}
                className="w-full text-left px-3 py-2 bg-gray-100 rounded hover:bg-gray-200 disabled:opacity-50 flex items-center gap-2"
              >
                <Plus size={16} /> Duplicate Section
              </button>
              <button
                onClick={() => {
                  if (sections.length === 0) return;
                  const idx = selectedSectionIndex ?? 0;
                  const s = sections[idx];
                  setEditSectionDraft({
                    sectionIndex: idx,
                    id: s.id || slugifyTitleToId(s.title),
                    title: s.title || "",
                    content: s.content || "",
                    mandatory: !!s.mandatory,
                    isTooltipOnly: !!s.isTooltipOnly,
                  });
                  if (selectedSectionIndex === null) setSelectedSectionIndex(0);
                  setShowEditSectionModal(true);
                }}
                disabled={sections.length === 0}
                className="w-full text-left px-3 py-2 bg-gray-100 rounded hover:bg-gray-200 disabled:opacity-50 flex items-center gap-2"
              >
                <Plus size={16} /> Edit Section
              </button>
              {/* Open modal to add options/select-one. Section selection happens inside the modal. */}
              <button
                onClick={() => setShowOptionsModal(true)}
                disabled={sections.length === 0}
                className="w-full text-left px-3 py-2 bg-gray-100 rounded hover:bg-gray-200 disabled:opacity-50 flex items-center gap-2"
              >
                <Plus size={16} /> Add Options / SELECT_ONE
              </button>
              <button
                onClick={() => {
                  if (sections.length === 0) return;
                  const idx = selectedSectionIndex ?? 0;
                  const s = sections[idx] || {};
                  const blocks = s.blocks || [];
                  if (!Array.isArray(blocks) || blocks.length === 0) {
                    setEditOptionDraft({
                      sectionIndex: idx,
                      blockIndex: -1,
                      optionIndex: -1,
                      keyword: "",
                      id: "",
                      default: false,
                      prompts: "",
                      body: "",
                    });
                  } else {
                    const bIdx = blocks.findIndex(
                      (b) => b?.type === "selectOne",
                    );
                    const useIdx = bIdx !== -1 ? bIdx : 0; // default to first block
                    const blk = blocks[useIdx] || {};
                    let opt = {};
                    if (blk.type === "selectOne") {
                      opt = (blk.options || [])[0] || {};
                    } else {
                      opt = blk; // single option block
                    }
                    setEditOptionDraft({
                      sectionIndex: idx,
                      blockIndex: useIdx,
                      optionIndex: 0,
                      keyword: opt.keyword || "",
                      id: opt.id || "",
                      default: !!opt.default,
                      isTooltipOnly: !!opt.isTooltipOnly,
                      prompts: Array.isArray(opt.prompts)
                        ? opt.prompts.join(", ")
                        : opt.prompts || "",
                      body: opt.body || "",
                    });
                  }
                  if (selectedSectionIndex === null) setSelectedSectionIndex(0);
                  setShowEditOptionModal(true);
                }}
                disabled={sections.length === 0}
                className="w-full text-left px-3 py-2 bg-gray-100 rounded hover:bg-gray-200 disabled:opacity-50 flex items-center gap-2"
              >
                <Plus size={16} /> Edit Option
              </button>
              {/* Additional tools per mock (placeholders) */}
              <button
                type="button"
                onClick={() => setShowReorderModal(true)}
                disabled={sections.length === 0}
                className="w-full text-left px-3 py-2 bg-gray-100 rounded hover:bg-gray-200 disabled:opacity-50 flex items-center gap-2"
              >
                <Plus size={16} /> Re-Order Template
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowCreateDependentSectionModal(true);
                }}
                disabled={sections.length === 0}
                className="w-full text-left px-3 py-2 bg-gray-100 rounded hover:bg-gray-200 disabled:opacity-50 flex items-center gap-2"
              >
                <Plus size={16} /> Create Dependent Section
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowEditDependentSectionModal(true);
                }}
                disabled={sections.length === 0}
                className="w-full text-left px-3 py-2 bg-gray-100 rounded hover:bg-gray-200 disabled:opacity-50 flex items-center gap-2"
              >
                <Plus size={16} /> Edit Dependent Section
              </button>
              <button
                type="button"
                onClick={() => setShowCreateDependentBlockModal(true)}
                disabled={
                  sections.length === 0 ||
                  sections.every(
                    (s) => !Array.isArray(s.blocks) || s.blocks.length === 0,
                  )
                }
                className="w-full text-left px-3 py-2 bg-gray-100 rounded hover:bg-gray-200 disabled:opacity-50 flex items-center gap-2"
              >
                <Plus size={16} /> Create Dependent Option Block
              </button>
              <button
                type="button"
                onClick={() => setShowEditDependentBlockModal(true)}
                disabled={
                  sections.length === 0 ||
                  sections.every(
                    (s) => !Array.isArray(s.blocks) || s.blocks.length === 0,
                  )
                }
                className="w-full text-left px-3 py-2 bg-gray-100 rounded hover:bg-gray-200 disabled:opacity-50 flex items-center gap-2"
              >
                <Plus size={16} /> Edit Dependent Option Block
              </button>
              <button
                type="button"
                onClick={() => setShowAttachInfoSheetModal(true)}
                className="w-full text-left px-3 py-2 bg-gray-100 rounded hover:bg-gray-200 disabled:opacity-50 flex items-center gap-2"
              >
                <Plus size={16} /> Attach Information Sheets
              </button>
            </div>

            <div className="mt-6 border-t pt-3">
              <h3 className="text-xs font-semibold text-gray-500">
                NEW FEATURES
              </h3>
              <p className="text-xs text-gray-500 mt-1">
                Additional tools are planned. Some items above are placeholders
                and disabled until Phase 2.
              </p>
            </div>
          </div>

          {/* Section List and Editors */}
          <div className="lg:col-span-2 space-y-4">
            <div className="bg-white rounded-lg shadow p-4">
              <h3 className="text-sm font-semibold text-gray-700 mb-3">
                Generated DSL
              </h3>
              <div className="border rounded overflow-hidden">
                <textarea
                  className="w-full min-h-[70vh] p-3 font-mono text-sm resize-y"
                  readOnly={true}
                  value={dsl}
                />
              </div>
              {/* Manual DSL editing disabled intentionally */}
            </div>

            {validation && (
              <div className="bg-white rounded-lg shadow p-4">
                <h3 className="text-sm font-semibold text-gray-700 mb-3">
                  Validation Result
                </h3>
                {validation.valid ? (
                  <div className="p-3 bg-green-50 border border-green-200 rounded text-green-800 text-sm">
                    No issues found.
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="p-3 bg-red-50 border border-red-200 rounded text-red-800 text-sm">
                      Syntax errors detected.
                    </div>
                    <ul className="space-y-2">
                      {(validation.errors || []).map((err, i) => (
                        <li key={i} className="text-sm text-red-700">
                          Line {err.line_number}: {err.error_message}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      <NewSectionModal
        isOpen={showNewSection}
        onClose={() => setShowNewSection(false)}
        onCreate={addSection}
      />

      {/* Add Options Modal */}
      <AddOptionsModal
        isOpen={showOptionsModal}
        onClose={() => setShowOptionsModal(false)}
        sections={sections}
        selectedSectionIndex={selectedSectionIndex}
        setSelectedSectionIndex={setSelectedSectionIndex}
        optionDrafts={optionDrafts}
        setOptionDrafts={setOptionDrafts}
        optionModalError={optionModalError}
        setOptionModalError={setOptionModalError}
        optionModalErrorIndex={optionModalErrorIndex}
        setOptionModalErrorIndex={setOptionModalErrorIndex}
        setSections={setSections}
      />

      {/* Edit Section Modal */}
      <EditSectionModal
        isOpen={showEditSectionModal}
        sections={sections}
        editSectionDraft={editSectionDraft}
        setEditSectionDraft={setEditSectionDraft}
        selectedSectionIndex={selectedSectionIndex}
        onCancel={() => setShowEditSectionModal(false)}
        onDelete={(idx) => {
          // Remove the section and intelligently maintain selection so Edit actions stay enabled
          setSections((prev) => {
            const next = prev.filter((_, i) => i !== idx);
            // Compute the next selected index:
            // - Prefer to keep the same index if it still exists
            // - Otherwise, select the previous index if available
            // - If no sections remain, clear selection
            setSelectedSectionIndex((sel) => {
              if (next.length === 0) return null;
              if (sel === null) return Math.min(idx, next.length - 1);
              if (sel === idx) return Math.min(idx, next.length - 1);
              return sel > idx ? sel - 1 : sel;
            });
            return next;
          });
          setShowEditSectionModal(false);
        }}
        onSave={() => {
          const targetIdx =
            editSectionDraft.sectionIndex ?? selectedSectionIndex;
          if (targetIdx === null) return;
          setSections((prev) => {
            const desiredId = (editSectionDraft.id || prev[targetIdx]?.id || "")
              .toString()
              .trim();
            const uniqueId = makeUniqueSectionId(desiredId, targetIdx);
            return prev.map((s, i) =>
              i === targetIdx
                ? {
                    ...s,
                    id: uniqueId,
                    title: (editSectionDraft.title || s.title || "")
                      .toString()
                      .toUpperCase(),
                    content: (() => {
                      let c = (editSectionDraft.content || "").trim();
                      if (c) {
                        if (c === "-") {
                          c = "- ";
                        } else if (!/^\s*[-–—]/.test(c)) {
                          c = "- " + c;
                        }
                      }
                      return c;
                    })(),
                    mandatory: !!editSectionDraft.mandatory,
                    isTooltipOnly: !!editSectionDraft.isTooltipOnly,
                  }
                : s,
            );
          });
          setShowEditSectionModal(false);
        }}
        onSaveAndNext={() => {
          const targetIdx =
            editSectionDraft.sectionIndex ?? selectedSectionIndex;
          if (targetIdx === null) return;

          // Save current section
          setSections((prev) => {
            const desiredId = (editSectionDraft.id || prev[targetIdx]?.id || "")
              .toString()
              .trim();
            const uniqueId = makeUniqueSectionId(desiredId, targetIdx);
            return prev.map((s, i) =>
              i === targetIdx
                ? {
                    ...s,
                    id: uniqueId,
                    title: (editSectionDraft.title || s.title || "")
                      .toString()
                      .toUpperCase(),
                    content: (() => {
                      let c = (editSectionDraft.content || "").trim();
                      if (c) {
                        if (c === "-") {
                          c = "- ";
                        } else if (!/^\s*[-–—]/.test(c)) {
                          c = "- " + c;
                        }
                      }
                      return c;
                    })(),
                    mandatory: !!editSectionDraft.mandatory,
                    isTooltipOnly: !!editSectionDraft.isTooltipOnly,
                  }
                : s,
            );
          });

          // Move to next section
          const nextIdx = targetIdx + 1;
          if (nextIdx < sections.length) {
            const nextSection = sections[nextIdx];
            setEditSectionDraft({
              sectionIndex: nextIdx,
              id: nextSection.id || slugifyTitleToId(nextSection.title),
              title: nextSection.title || "",
              content: nextSection.content || "",
              mandatory: !!nextSection.mandatory,
              isTooltipOnly: !!nextSection.isTooltipOnly,
            });
            setSelectedSectionIndex(nextIdx);
          }
        }}
      />

      {/* Edit Option Modal */}
      <EditOptionModal
        isOpen={showEditOptionModal}
        sections={sections}
        editOptionDraft={editOptionDraft}
        setEditOptionDraft={setEditOptionDraft}
        onClose={() => setShowEditOptionModal(false)}
        setSections={setSections}
        autoSave={true}
      />

      {/* Reorder Modal */}
      <ReorderModal
        isOpen={showReorderModal}
        sections={sections}
        onClose={() => setShowReorderModal(false)}
        setSections={setSections}
      />
      <AndOrOptionDependencyModal
        isOpen={showAndOrOptionModal}
        sections={sections}
        onClose={() => setShowAndOrOptionModal(false)}
        setSections={setSections}
      />
      <CreateDependentOptionBlockModal
        isOpen={showCreateDependentBlockModal}
        sections={sections}
        onClose={() => setShowCreateDependentBlockModal(false)}
        setSections={setSections}
      />
      <DependentSectionCreateModal
        isOpen={showCreateDependentSectionModal}
        sections={sections}
        onClose={() => setShowCreateDependentSectionModal(false)}
        setSections={setSections}
      />
      <DependentSectionEditModal
        isOpen={showEditDependentSectionModal}
        sections={sections}
        onClose={() => setShowEditDependentSectionModal(false)}
        setSections={setSections}
      />
      <EditDependentOptionBlockModal
        isOpen={showEditDependentBlockModal}
        sections={sections}
        onClose={() => setShowEditDependentBlockModal(false)}
        setSections={setSections}
      />
      <AndOrSectionDependencyModal
        isOpen={showAndOrSectionModal}
        sections={sections}
        onClose={() => setShowAndOrSectionModal(false)}
        setSections={setSections}
      />

      {/* Single-Tooth Surface Section Modal */}
      <ToothSurfaceSectionModal
        isOpen={showToothSurfaceSectionModal}
        onClose={() => setShowToothSurfaceSectionModal(false)}
        onCreate={handleCreateToothSurfaceSection}
      />

      <OpenTemplateModal
        isOpen={showOpenTemplateModal}
        onClose={() => setShowOpenTemplateModal(false)}
        onLoadTemplate={(template) => {
          setSections(ensureDashes(template.sections || []));
          // Auto-select the first section so Edit actions are enabled immediately
          const hasSections =
            Array.isArray(template.sections) && template.sections.length > 0;
          setSelectedSectionIndex(hasSections ? 0 : null);
          // Track which template is opened so Save knows what to update and header can display name
          setSelectedTemplate({
            id: template.id,
            template_name: template.template_name || template.name,
          });
        }}
      />

      {/* Multi-Select Teeth Chart Builder Modal */}
      <ToothChartBuilderModal
        isOpen={showToothChartBuilderModal}
        onClose={() => setShowToothChartBuilderModal(false)}
        sections={sections}
        setSections={setSections}
        mode="multi-select"
      />

      {/* Single-Select Teeth Chart Builder Modal */}
      <ToothChartBuilderModal
        isOpen={showSingleSelectToothChartModal}
        onClose={() => setShowSingleSelectToothChartModal(false)}
        sections={sections}
        setSections={setSections}
        mode="single-select"
      />

      {/* Duplicate Section Modal */}
      <DuplicateSectionModal
        isOpen={showDuplicateSectionModal}
        onClose={() => setShowDuplicateSectionModal(false)}
        sections={sections}
        setSections={setSections}
      />
      <AttachInfoSheetModal
        isOpen={showAttachInfoSheetModal}
        onClose={() => setShowAttachInfoSheetModal(false)}
        onInsert={handleInsertInfoSheetSection}
      />
    </div>
  );
};

export default TemplateWizard;
