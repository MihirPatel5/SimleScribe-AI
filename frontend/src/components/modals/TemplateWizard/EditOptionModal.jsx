import React, { useState, useMemo, useCallback, useEffect } from "react";
import { getSelectOneBlockDisplayName } from "../../../utils/templateWizard";
import CustomDropdown from "../../common/CustomDropdown";

const EditOptionModal = ({
  isOpen,
  sections,
  editOptionDraft,
  setEditOptionDraft,
  onClose,
  setSections,
  autoSave = false, // Only used for DEFAULT checkbox auto-save
}) => {
  const [errorMsg, setErrorMsg] = useState("");
  const [moveToBlockIndex, setMoveToBlockIndex] = useState(null);
  const [saveStatus, setSaveStatus] = useState(""); // "saving", "saved", "error"
  const [saveSuccessMessage, setSaveSuccessMessage] = useState("");

  // Clear messages when modal closes
  useEffect(() => {
    if (!isOpen) {
      setSaveSuccessMessage("");
      setErrorMsg("");
      setMoveToBlockIndex(null);
    }
  }, [isOpen]);

  const sec = sections[editOptionDraft?.sectionIndex] || {};
  const blocks = useMemo(() => {
    return Array.isArray(sec?.blocks) ? sec.blocks : [];
  }, [sec?.blocks]);

  // Determine available group blocks (SELECT_ONE, SELECT_MULTIPLE, or OPTIONS_IF) for potential move
  const groupBlocks = useMemo(() => {
    if (!Array.isArray(blocks)) return [];
    return blocks
      .map((b, i) => ({ b, i }))
      .filter(
        ({ b }) =>
          b &&
          (b.type === "selectOne" ||
            b.type === "selectMultiple" ||
            b.type === "optionsIf"),
      );
  }, [blocks]);

  const collectExistingOptionIdsExcludingCurrent = useCallback(() => {
    const ids = new Set();
    try {
      sections.forEach((s, si) => {
        (s.blocks || []).forEach((b, bi) => {
          if (b?.type === "selectOne" || b?.type === "selectMultiple") {
            (b.options || []).forEach((o, oi) => {
              // Exclude the current edited option
              const isCurrent =
                si === editOptionDraft.sectionIndex &&
                bi === editOptionDraft.blockIndex &&
                oi === editOptionDraft.optionIndex;
              if (isCurrent) return;
              const id = (o?.id || "").trim();
              if (id) ids.add(id);
            });
          } else if (b) {
            // Single option block
            const isCurrent =
              si === editOptionDraft.sectionIndex &&
              bi === editOptionDraft.blockIndex &&
              editOptionDraft.optionIndex === 0;
            if (isCurrent) return;
            const id = (b.id || "").trim();
            if (id) ids.add(id);
          }
        });
      });
    } catch (error) {
      console.warn("Error collecting existing option IDs:", error);
    }
    return ids;
  }, [
    sections,
    editOptionDraft.sectionIndex,
    editOptionDraft.blockIndex,
    editOptionDraft.optionIndex,
  ]);

  // Auto-save functionality - ONLY for DEFAULT checkbox changes
  const performDefaultSave = useCallback(
    (draftData) => {
      setSaveStatus("saving");
      setErrorMsg("");

      try {
        const secIdx = draftData.sectionIndex;
        const blkIdx = draftData.blockIndex;
        const optIdx = draftData.optionIndex;

        // Perform the save - ONLY update the default status
        setSections((prev) => {
          const next = [...prev];
          const sec = next[secIdx];
          const blocks = Array.isArray(sec.blocks) ? [...sec.blocks] : [];
          const blkExisting = blocks[blkIdx] || {};

          if (
            blkExisting.type === "selectOne" ||
            blkExisting.type === "selectMultiple" ||
            blkExisting.type === "optionsIf"
          ) {
            const blk = {
              ...(blkExisting || { type: blkExisting.type, options: [] }),
            };
            const options = Array.isArray(blk.options) ? [...blk.options] : [];
            const wasDefault = draftData.default;

            if (wasDefault && blk.type === "selectOne") {
              // If this option is being set as default in a radio group, clear all other defaults
              for (let i = 0; i < options.length; i++) {
                options[i] = { ...options[i], default: i === optIdx };
              }
            } else {
              // For checkbox groups or unsetting a radio default
              if (options[optIdx]) {
                options[optIdx] = { ...options[optIdx], default: !!wasDefault };
              }
            }

            blk.options = options;
            blocks[blkIdx] = blk;
          } else {
            // Update single option block directly - only default status
            const updated = {
              ...blkExisting,
              default: !!draftData.default,
            };
            blocks[blkIdx] = updated;
          }

          next[secIdx] = { ...sec, blocks };
          return next;
        });

        setSaveStatus("saved");

        // Clear saved status after 2 seconds
        setTimeout(() => setSaveStatus(""), 2000);

        return true;
      } catch (error) {
        console.error("Default auto-save error:", error);
        setErrorMsg("Failed to save default status automatically");
        setSaveStatus("error");
        return false;
      }
    },
    [setSections],
  );

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-lg shadow-xl p-6 w-full max-w-2xl max-h-[85vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-2xl font-bold">Edit Option</h3>
          {saveStatus && (
            <div className="flex items-center gap-2 text-sm">
              {saveStatus === "saving" && (
                <div className="flex items-center gap-1 text-blue-600">
                  <div className="w-3 h-3 border-2 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
                  <span>Saving default...</span>
                </div>
              )}
              {saveStatus === "saved" && (
                <div className="flex items-center gap-1 text-green-600">
                  <svg
                    className="w-4 h-4"
                    fill="currentColor"
                    viewBox="0 0 20 20"
                  >
                    <path
                      fillRule="evenodd"
                      d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                      clipRule="evenodd"
                    />
                  </svg>
                  <span>Default saved</span>
                </div>
              )}
              {saveStatus === "error" && (
                <div className="flex items-center gap-1 text-red-600">
                  <svg
                    className="w-4 h-4"
                    fill="currentColor"
                    viewBox="0 0 20 20"
                  >
                    <path
                      fillRule="evenodd"
                      d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z"
                      clipRule="evenodd"
                    />
                  </svg>
                  <span>Default save failed</span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Success Message Banner */}
        {saveSuccessMessage && (
          <div className="mb-4 p-3 bg-green-100 border border-green-400 text-green-700 rounded flex items-center justify-between">
            <span>{saveSuccessMessage}</span>
            <button
              type="button"
              onClick={() => setSaveSuccessMessage("")}
              className="text-green-700 hover:text-green-900"
            >
              ✕
            </button>
          </div>
        )}
        <div className="space-y-4">
          {/* Move option between SELECT_ONE/SELECT_MULTIPLE blocks (only shown when source is selectOne/selectMultiple and there are >= 2 group blocks) */}
          {(() => {
            const sourceIsGroup = [
              "selectOne",
              "selectMultiple",
              "optionsIf",
            ].includes(
              (sections[editOptionDraft.sectionIndex]?.blocks || [])[
                editOptionDraft.blockIndex
              ]?.type,
            );
            if (!sourceIsGroup) return null;
            if (groupBlocks.length < 2) return null;
            const currentIdx = editOptionDraft.blockIndex;
            return (
              <div>
                <label className="block text-sm font-medium text-gray-700">
                  Move to SELECT_ONE block
                </label>
                <CustomDropdown
                  className="mt-1"
                  value={moveToBlockIndex}
                  onChange={(value) => {
                    setMoveToBlockIndex(value);
                  }}
                  options={[
                    { value: null, label: "Do not move" },
                    ...groupBlocks.map(({ i, b }) => ({
                      value: i,
                      label: `${getSelectOneBlockDisplayName(b, i)} ${i === currentIdx ? "(current)" : ""}`,
                    })),
                  ]}
                  placeholder="Do not move"
                  showMaxItems={5}
                  showSearch={false}
                />
                <p className="text-xs text-gray-500 mt-1">
                  This will append the option to the selected group and remove
                  it from the current group.
                </p>
              </div>
            );
          })()}
          <div>
            <label className="block text-sm font-medium text-gray-700">
              Section
            </label>
            <CustomDropdown
              className="mt-1"
              value={editOptionDraft.sectionIndex}
              onChange={(sIdx) => {
                // When section changes, auto-select that section's first option
                const sec = sections[sIdx] || {};
                const blocks = Array.isArray(sec.blocks) ? sec.blocks : [];

                if (!blocks.length) {
                  // No blocks in this section – clear option-related fields
                  setEditOptionDraft((d) => ({
                    ...d,
                    sectionIndex: sIdx,
                    blockIndex: -1,
                    optionIndex: -1,
                    keyword: "",
                    id: "",
                    default: false,
                    prompts: "",
                    body: "",
                    isTooltipOnly: false,
                    groupLabel: "",
                    columns: 1,
                    flow: "LEFT_TO_RIGHT",
                  }));
                  return;
                }

                // Prefer the first SELECT_ONE/SELECT_MULTIPLE block; otherwise fall back to first block
                const firstGroupIdx = blocks.findIndex(
                  (b) =>
                    b?.type === "selectOne" || b?.type === "selectMultiple",
                );
                const useIdx = firstGroupIdx !== -1 ? firstGroupIdx : 0;
                const blk = blocks[useIdx] || {};

                if (
                  blk.type === "selectOne" ||
                  blk.type === "selectMultiple" ||
                  blk.type === "optionsIf"
                ) {
                  const opt = (blk.options || [])[0] || {};
                  setEditOptionDraft((d) => ({
                    ...d,
                    sectionIndex: sIdx,
                    blockIndex: useIdx,
                    optionIndex: 0,
                    keyword: opt.keyword || "",
                    id: opt.id || "",
                    default: !!opt.default,
                    prompts: Array.isArray(opt.prompts)
                      ? opt.prompts.join(", ")
                      : opt.prompts || "",
                    body: opt.body || "",
                    isTooltipOnly: !!opt.isTooltipOnly,
                    groupLabel: blk.label || "",
                    columns: blk.columns || 1,
                    flow: blk.flow || "LEFT_TO_RIGHT",
                  }));
                } else {
                  // Single option block
                  setEditOptionDraft((d) => ({
                    ...d,
                    sectionIndex: sIdx,
                    blockIndex: useIdx,
                    optionIndex: 0,
                    keyword: blk.keyword || "",
                    id: blk.id || "",
                    default: !!blk.default,
                    prompts: Array.isArray(blk.prompts)
                      ? blk.prompts.join(", ")
                      : blk.prompts || "",
                    body: blk.body || "",
                    isTooltipOnly: !!blk.isTooltipOnly,
                    groupLabel: blk.groupLabel || "",
                  }));
                }
              }}
              options={sections.map((s, i) => ({
                value: i,
                label: `${s.title || "Untitled"} (${s.id || ""})`,
              }))}
              placeholder="Select a section…"
              showMaxItems={5}
              showSearch={true}
            />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-gray-700">
                Select Option
              </label>
              <CustomDropdown
                className="mt-1"
                value={`${editOptionDraft.blockIndex}:${editOptionDraft.optionIndex}`}
                disabled={editOptionDraft.sectionIndex === null}
                onChange={(value) => {
                  if (!value || value === "-1:-1") return;
                  const [bStr, oStr] = value.split(":");
                  const bIdx = Number(bStr);
                  const oIdx = Number(oStr);
                  const blk =
                    (sections[editOptionDraft.sectionIndex]?.blocks || [])[
                      bIdx
                    ] || {};
                  if (
                    blk.type === "selectOne" ||
                    blk.type === "selectMultiple" ||
                    blk.type === "optionsIf"
                  ) {
                    const opt = (blk.options || [])[oIdx] || {};
                    setEditOptionDraft((d) => ({
                      ...d,
                      blockIndex: bIdx,
                      optionIndex: oIdx,
                      keyword: opt.keyword || "",
                      id: opt.id || "",
                      default: !!opt.default,
                      prompts: Array.isArray(opt.prompts)
                        ? opt.prompts.join(", ")
                        : opt.prompts || "",
                      body: opt.body || "",
                      isTooltipOnly: !!opt.isTooltipOnly,
                      groupLabel: blk.label || "",
                      columns: blk.columns || 1,
                      flow: blk.flow || "LEFT_TO_RIGHT",
                    }));
                  } else {
                    setEditOptionDraft((d) => ({
                      ...d,
                      blockIndex: bIdx,
                      optionIndex: 0,
                      keyword: blk.keyword || "",
                      id: blk.id || "",
                      default: !!blk.default,
                      prompts: Array.isArray(blk.prompts)
                        ? blk.prompts.join(", ")
                        : blk.prompts || "",
                      body: blk.body || "",
                      isTooltipOnly: !!blk.isTooltipOnly,
                      groupLabel: blk.groupLabel || "", // OPTIONS_IF group label
                    }));
                  }
                }}
                options={(() => {
                  const s = sections[editOptionDraft.sectionIndex] || {};
                  const bs = Array.isArray(s.blocks) ? s.blocks : [];
                  const items = [];
                  bs.forEach((b, bi) => {
                    if (!b) return;
                    if (
                      b.type === "selectOne" ||
                      b.type === "selectMultiple" ||
                      b.type === "optionsIf"
                    ) {
                      (b.options || []).forEach((o, oi) => {
                        const label = o?.keyword?.trim()
                          ? o.keyword
                          : o?.id?.trim() || `Option #${oi + 1}`;
                        const blockTypeLabel =
                          b.type === "selectOne"
                            ? "SELECT_ONE"
                            : b.type === "selectMultiple"
                              ? "SELECT_MULTIPLE"
                              : "OPTIONS_IF";
                        items.push({
                          value: `${bi}:${oi}`,
                          label: `[${blockTypeLabel}] ${label}`,
                        });
                      });
                    } else {
                      const label = b?.keyword?.trim()
                        ? b.keyword
                        : b?.id?.trim() || `Option Block #${bi + 1}`;
                      items.push({
                        value: `${bi}:0`,
                        label: `[OPTION_IF] ${label}`,
                      });
                    }
                  });
                  return items;
                })()}
                placeholder="Select..."
                showMaxItems={5}
                showSearch={true}
              />
            </div>
          </div>

          {/* Group Label and Layout Settings */}
          {(() => {
            const sec = sections[editOptionDraft.sectionIndex] || {};
            const blk = (sec.blocks || [])[editOptionDraft.blockIndex] || {};
            const isSelectOne = blk.type === "selectOne";
            const isSelectMultiple = blk.type === "selectMultiple";
            const isOptionsIf = blk.type === "optionsIf";
            const isStandalone = blk.type === "option";

            if (
              !isSelectOne &&
              !isSelectMultiple &&
              !isOptionsIf &&
              !isStandalone
            )
              return null;

            return (
              <div className="p-4 bg-gray-50 border border-gray-200 rounded-lg space-y-4">
                <div>
                  <div className="mb-2">
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      {isSelectOne
                        ? "SELECT_ONE Block Label"
                        : isSelectMultiple
                          ? "SELECT_MULTIPLE Block Label"
                          : "Multi-Select Group Label"}
                    </label>
                    <p className="text-xs text-gray-600 mb-2">
                      {isSelectOne
                        ? 'This text will appear as the title for this group of options (e.g., "How was the form completed?").'
                        : isSelectMultiple
                          ? 'This text will appear as the title for this multi-select group with layout control (e.g., "Select all that apply").'
                          : 'This text will appear as the heading for this group of checkboxes (e.g., "Significant Medical/Medication History"). It can also be used as an instruction for a single checkbox.'}
                    </p>
                  </div>
                  <input
                    type="text"
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-teal-500 focus:border-teal-500"
                    placeholder={
                      isSelectOne
                        ? "Enter the question or label for this group..."
                        : "Enter the heading or instruction for this group..."
                    }
                    value={editOptionDraft.groupLabel || ""}
                    onChange={(e) =>
                      setEditOptionDraft((d) => ({
                        ...d,
                        groupLabel: e.target.value,
                      }))
                    }
                  />
                </div>

                {(isSelectOne ||
                  isSelectMultiple ||
                  isOptionsIf ||
                  isStandalone) && (
                  <>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Display Columns
                        </label>
                        <CustomDropdown
                          value={editOptionDraft.columns || 1}
                          onChange={(val) =>
                            setEditOptionDraft((d) => ({
                              ...d,
                              columns: Number(val),
                            }))
                          }
                          options={[1, 2, 3, 4, 5].map((n) => ({
                            label: `${n} Column${n > 1 ? "s" : ""}`,
                            value: n,
                          }))}
                          placeholder="Select columns..."
                          showSearch={false}
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Flow Direction
                        </label>
                        <CustomDropdown
                          value={editOptionDraft.flow || "LEFT_TO_RIGHT"}
                          onChange={(val) =>
                            setEditOptionDraft((d) => ({ ...d, flow: val }))
                          }
                          options={[
                            {
                              label: "Left to Right (Row-major)",
                              value: "LEFT_TO_RIGHT",
                            },
                            {
                              label: "Top to Bottom (Column-major)",
                              value: "TOP_TO_BOTTOM",
                            },
                          ]}
                          placeholder="Select flow..."
                          showSearch={false}
                        />
                      </div>
                    </div>
                    {/* Dynamic Preview Hint */}
                    <div>
                      <label className="block text-xs font-medium text-gray-500 mb-1">
                        Layout Preview Hint
                      </label>
                      <div className="bg-white border border-gray-300 rounded p-2 text-xs text-center text-gray-400">
                        {(editOptionDraft.columns || 1) === 1 ? (
                          <div className="flex flex-col gap-1 items-center">
                            <span className="block border border-gray-200 px-2 py-0.5 rounded w-1/2">
                              Option 1
                            </span>
                            <span className="block border border-gray-200 px-2 py-0.5 rounded w-1/2">
                              Option 2
                            </span>
                            <span className="block border border-gray-200 px-2 py-0.5 rounded w-1/2">
                              Option 3
                            </span>
                          </div>
                        ) : (
                          <div
                            className="grid gap-1"
                            style={{
                              gridTemplateColumns: `repeat(${editOptionDraft.columns || 1}, 1fr)`,
                              gridAutoFlow:
                                (editOptionDraft.flow || "LEFT_TO_RIGHT") ===
                                "TOP_TO_BOTTOM"
                                  ? "column"
                                  : "row",
                            }}
                          >
                            {[
                              ...Array(
                                Math.max((editOptionDraft.columns || 1) * 2, 6),
                              ),
                            ].map((_, i) => (
                              <span
                                key={i}
                                className="border border-gray-200 px-1 py-0.5 rounded"
                              >
                                Option {i + 1}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </>
                )}
              </div>
            );
          })()}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="text-sm">Keyword (visible)</label>
              <input
                className="w-full p-2 border rounded"
                value={editOptionDraft.keyword}
                onChange={(e) =>
                  setEditOptionDraft((d) => ({ ...d, keyword: e.target.value }))
                }
              />
            </div>
            <div>
              <label className="text-sm">OPTION_ID</label>
              <div className="flex items-center gap-2">
                <input
                  className="w-full p-2 border rounded font-mono"
                  value={editOptionDraft.id}
                  onChange={(e) =>
                    setEditOptionDraft((d) => ({ ...d, id: e.target.value }))
                  }
                />
                <button
                  type="button"
                  className="px-2 py-2 text-xs bg-gray-100 border rounded hover:bg-gray-200"
                  onClick={() => {
                    const toPascalId = (text) => {
                      if (!text) return "";
                      const words = text
                        .toString()
                        .trim()
                        .split(/[^a-zA-Z0-9]+/)
                        .filter(Boolean)
                        .map((w) => w.charAt(0).toUpperCase() + w.slice(1));
                      let base = words.join("").replace(/[^a-zA-Z0-9]/g, "");
                      if (!base) base = "Option";
                      if (/^[0-9]/.test(base)) base = `Opt${base}`;
                      return base;
                    };
                    const ensureUniqueGlobalId = (base) => {
                      const existing = new Set();
                      sections.forEach((s) => {
                        (s.blocks || []).forEach((b) => {
                          if (
                            b?.type === "selectOne" ||
                            b?.type === "selectMultiple"
                          ) {
                            (b.options || []).forEach((o) => {
                              const id = (o.id || "").trim();
                              if (id) existing.add(id);
                            });
                          } else if (b) {
                            const id = (b.id || "").trim();
                            if (id) existing.add(id);
                          }
                        });
                      });
                      if (!base || !existing.has(base)) return base;
                      let n = 2;
                      let candidate = `${base}${n}`;
                      while (existing.has(candidate)) {
                        n += 1;
                        candidate = `${base}${n}`;
                      }
                      return candidate;
                    };
                    const gen = ensureUniqueGlobalId(
                      toPascalId(editOptionDraft.keyword),
                    );
                    setEditOptionDraft((d) => ({ ...d, id: gen }));
                  }}
                >
                  Generate
                </button>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={!!editOptionDraft.default}
              onChange={(e) => {
                const newValue = e.target.checked;
                setEditOptionDraft((d) => ({ ...d, default: newValue }));

                // Immediate save for DEFAULT changes when auto-save is enabled
                if (
                  autoSave &&
                  editOptionDraft.sectionIndex !== null &&
                  editOptionDraft.blockIndex >= 0
                ) {
                  const updatedDraft = {
                    ...editOptionDraft,
                    default: newValue,
                  };
                  setTimeout(() => performDefaultSave(updatedDraft), 100); // Small delay to ensure state update
                }
              }}
            />
            <span className="text-sm">Default</span>
          </div>
          <div>
            <label className="text-sm">Prompts (comma separated)</label>
            <input
              className="w-full p-2 border rounded"
              value={editOptionDraft.prompts}
              onChange={(e) =>
                setEditOptionDraft((d) => ({ ...d, prompts: e.target.value }))
              }
            />
          </div>
          <div>
            <label className="text-sm">Body</label>
            <textarea
              className="w-full p-2 border rounded font-mono"
              rows={4}
              value={editOptionDraft.body}
              onChange={(e) =>
                setEditOptionDraft((d) => ({ ...d, body: e.target.value }))
              }
              placeholder="e.g. your content here (bullet point will be added automatically)"
            />
          </div>
          <div>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                className="rounded border-gray-300 text-teal-600 focus:ring-teal-500"
                checked={!!editOptionDraft.isTooltipOnly}
                onChange={(e) =>
                  setEditOptionDraft((d) => ({
                    ...d,
                    isTooltipOnly: e.target.checked,
                  }))
                }
              />
              <span className="text-sm">
                Use the Option Body content text as a tool tip, do not include
                in the clinical note generated.
              </span>
            </label>
          </div>
        </div>
        {errorMsg && (
          <div className="mt-4 p-3 bg-red-100 border border-red-400 text-red-700 rounded">
            {errorMsg}
          </div>
        )}
        {(() => {
          // compute dirty state
          const sec = sections[editOptionDraft.sectionIndex] || {};
          const blk = (sec.blocks || [])[editOptionDraft.blockIndex] || {};
          let current = {};
          if (
            blk.type === "selectOne" ||
            blk.type === "selectMultiple" ||
            blk.type === "optionsIf"
          ) {
            current = (blk.options || [])[editOptionDraft.optionIndex] || {};
          } else {
            current = blk;
          }
          const isDirty =
            (editOptionDraft.keyword || "") !== (current.keyword || "") ||
            (editOptionDraft.id || "") !== (current.id || "") ||
            !!editOptionDraft.default !== !!current.default ||
            (editOptionDraft.prompts || "") !==
              (Array.isArray(current.prompts)
                ? current.prompts.join(", ")
                : current.prompts || "") ||
            (editOptionDraft.body || "") !== (current.body || "") ||
            !!editOptionDraft.isTooltipOnly !== !!current.isTooltipOnly ||
            (editOptionDraft.groupLabel || "") !==
              (blk.type === "selectOne" ||
              blk.type === "selectMultiple" ||
              blk.type === "optionsIf"
                ? blk.label || ""
                : current.groupLabel || "") ||
            (editOptionDraft.columns || 1) !== (blk.columns || 1) ||
            (editOptionDraft.flow || "LEFT_TO_RIGHT") !==
              (blk.flow || "LEFT_TO_RIGHT");

          return (
            <div className="mt-6 flex justify-between gap-2">
              <button
                className="px-4 py-2 rounded-md bg-red-100 text-red-700 disabled:opacity-50"
                disabled={
                  editOptionDraft.sectionIndex === null ||
                  editOptionDraft.blockIndex < 0
                }
                onClick={() => {
                  const secIdx = editOptionDraft.sectionIndex;
                  const blkIdx = editOptionDraft.blockIndex;
                  const optIdx = editOptionDraft.optionIndex;
                  setSections((prev) => {
                    const next = [...prev];
                    const sec = next[secIdx];
                    const blocks = Array.isArray(sec.blocks)
                      ? [...sec.blocks]
                      : [];
                    const blkExisting = blocks[blkIdx] || {};
                    if (
                      blkExisting.type === "selectOne" ||
                      blkExisting.type === "optionsIf"
                    ) {
                      const options = Array.isArray(blkExisting.options)
                        ? [...blkExisting.options]
                        : [];
                      options.splice(optIdx, 1);
                      if (options.length === 0) {
                        // Remove the empty group entirely
                        blocks.splice(blkIdx, 1);
                      } else {
                        blocks[blkIdx] = { ...blkExisting, options };
                      }
                    } else {
                      // Remove entire standalone option block
                      blocks.splice(blkIdx, 1);
                    }
                    next[secIdx] = { ...sec, blocks };
                    return next;
                  });

                  // Show success message and keep modal open
                  setSaveSuccessMessage(
                    "Option deleted successfully! You can select another option to edit.",
                  );
                  setTimeout(() => setSaveSuccessMessage(""), 3000);

                  // Reset to section view so user can select another option
                  setEditOptionDraft((d) => ({
                    ...d,
                    blockIndex: 0,
                    optionIndex: 0,
                    keyword: "",
                    id: "",
                    default: false,
                    prompts: "",
                    body: "",
                    isTooltipOnly: false,
                    groupLabel: "",
                    columns: 1,
                    flow: "LEFT_TO_RIGHT",
                  }));
                }}
              >
                Delete Option
              </button>
              <div className="flex gap-2">
                <button
                  className="bg-gray-200 text-gray-800 px-4 py-2 rounded-md"
                  onClick={onClose}
                >
                  Close
                </button>
                <button
                  className="bg-teal-600 text-white px-4 py-2 rounded-md disabled:opacity-50"
                  disabled={
                    // allow save if fields changed OR a move destination is selected
                    (!isDirty &&
                      !(
                        moveToBlockIndex !== null &&
                        moveToBlockIndex !== editOptionDraft.blockIndex
                      )) ||
                    editOptionDraft.sectionIndex === null ||
                    editOptionDraft.blockIndex < 0
                  }
                  onClick={() => {
                    setErrorMsg("");
                    const secIdx = editOptionDraft.sectionIndex;
                    const blkIdx = editOptionDraft.blockIndex;
                    const optIdx = editOptionDraft.optionIndex;
                    // Global OPTION_ID uniqueness validation (excluding current option)
                    const existingIds =
                      collectExistingOptionIdsExcludingCurrent();
                    const newId = (editOptionDraft.id || "").trim();
                    if (newId && existingIds.has(newId)) {
                      setErrorMsg(
                        `OPTION_ID already exists elsewhere: ${newId}. Please choose a unique OPTION_ID.`,
                      );
                      return;
                    }
                    setSections((prev) => {
                      const next = [...prev];
                      const sec = next[secIdx];
                      const blocks = Array.isArray(sec.blocks)
                        ? [...sec.blocks]
                        : [];
                      const blkExisting = blocks[blkIdx] || {};
                      if (
                        blkExisting.type === "selectOne" ||
                        blkExisting.type === "selectMultiple" ||
                        blkExisting.type === "optionsIf"
                      ) {
                        const blk = {
                          ...(blkExisting || {
                            type: blkExisting.type,
                            options: [],
                          }),
                        };
                        const options = Array.isArray(blk.options)
                          ? [...blk.options]
                          : [];
                        const wasDefault = editOptionDraft.default;
                        if (wasDefault) {
                          // If this option is being set as default, clear all other defaults
                          for (let i = 0; i < options.length; i++) {
                            options[i] = {
                              ...options[i],
                              default: i === optIdx,
                            };
                          }
                        } else {
                          // If this option is being unset as default, just clear its default
                          // (don't modify other options)
                          if (options[optIdx]?.default) {
                            options[optIdx] = {
                              ...options[optIdx],
                              default: false,
                            };
                          }
                        }
                        const updatedOption = {
                          ...(options[optIdx] || {}),
                          keyword:
                            editOptionDraft.keyword || `Choice ${optIdx + 1}`,
                          id: (editOptionDraft.id || "").trim(),
                          default: wasDefault,
                          isTooltipOnly: !!editOptionDraft.isTooltipOnly,
                          prompts: (editOptionDraft.prompts || "")
                            .split(",")
                            .map((s) => s.trim())
                            .filter(Boolean),
                          body: (() => {
                            let b = (editOptionDraft.body || "").trim();
                            if (b) {
                              if (b === "-") {
                                b = "- ";
                              } else if (!/^\s*[-–—]/.test(b)) {
                                b = "- " + b;
                              }
                            }
                            return b;
                          })(),
                        };
                        // Update group layout settings
                        blk.columns = editOptionDraft.columns || 1;
                        blk.flow = editOptionDraft.flow || "LEFT_TO_RIGHT";

                        if (editOptionDraft.groupLabel !== undefined) {
                          if (editOptionDraft.groupLabel.trim().length > 0) {
                            blk.label = editOptionDraft.groupLabel.trim();
                          } else {
                            delete blk.label; // Remove label if empty
                          }
                        }

                        // If moving to another SELECT_ONE block
                        if (
                          moveToBlockIndex !== null &&
                          moveToBlockIndex !== blkIdx &&
                          (blocks[moveToBlockIndex]?.type === "selectOne" ||
                            blocks[moveToBlockIndex]?.type ===
                              "selectMultiple" ||
                            blocks[moveToBlockIndex]?.type === "optionsIf")
                        ) {
                          // Append to destination
                          const destBlk = {
                            ...(blocks[moveToBlockIndex] || {
                              type:
                                blocks[moveToBlockIndex]?.type || "optionsIf",
                              options: [],
                            }),
                          };
                          const destOptions = Array.isArray(destBlk.options)
                            ? [...destBlk.options]
                            : [];
                          // Enforce default uniqueness in destination
                          if (updatedOption.default) {
                            for (let i = 0; i < destOptions.length; i++) {
                              destOptions[i] = {
                                ...destOptions[i],
                                default: false,
                              };
                            }
                          }
                          destOptions.push(updatedOption);
                          destBlk.options = destOptions;
                          blocks[moveToBlockIndex] = destBlk;

                          // Remove from source
                          options.splice(optIdx, 1);
                          if (options.length === 0) {
                            blocks.splice(blkIdx, 1);
                          } else {
                            blk.options = options;
                            blocks[blkIdx] = blk;
                          }
                        } else {
                          // Normal in-place update
                          options[optIdx] = updatedOption;
                          blk.options = options;
                          // Update group label if changed
                          if (editOptionDraft.groupLabel !== undefined) {
                            if (editOptionDraft.groupLabel.trim().length > 0) {
                              blk.label = editOptionDraft.groupLabel.trim();
                            } else {
                              delete blk.label; // Remove label if empty
                            }
                          }
                          blocks[blkIdx] = blk;
                        }
                      } else {
                        // Update single option block directly
                        const updated = {
                          ...(blkExisting || { type: "option" }),
                          type: "option",
                          keyword:
                            editOptionDraft.keyword ||
                            blkExisting.keyword ||
                            "Choice",
                          id: (editOptionDraft.id || "").trim(),
                          default: !!editOptionDraft.default,
                          isTooltipOnly: !!editOptionDraft.isTooltipOnly,
                          prompts: (editOptionDraft.prompts || "")
                            .split(",")
                            .map((s) => s.trim())
                            .filter(Boolean),
                          body: (() => {
                            let b = (editOptionDraft.body || "").trim();
                            if (b) {
                              if (b === "-") {
                                b = "- ";
                              } else if (!/^\s*[-–—]/.test(b)) {
                                b = "- " + b;
                              }
                            }
                            return b;
                          })(),
                          columns: editOptionDraft.columns || 1,
                          flow: editOptionDraft.flow || "LEFT_TO_RIGHT",
                        };
                        // Update OPTIONS_IF group label if changed
                        if (editOptionDraft.groupLabel !== undefined) {
                          if (editOptionDraft.groupLabel.trim().length > 0) {
                            updated.groupLabel =
                              editOptionDraft.groupLabel.trim();
                          } else {
                            delete updated.groupLabel; // Remove group label if empty
                          }
                        }
                        blocks[blkIdx] = updated;
                      }
                      next[secIdx] = { ...sec, blocks };
                      return next;
                    });

                    // Show success message and keep modal open
                    setSaveSuccessMessage(
                      "Option saved successfully! You can continue editing other options.",
                    );
                    setTimeout(() => setSaveSuccessMessage(""), 3000);

                    // Reset move to block index after save
                    setMoveToBlockIndex(null);
                  }}
                >
                  Save Option
                </button>
              </div>
            </div>
          );
        })()}
      </div>
    </div>
  );
};

export default EditOptionModal;
