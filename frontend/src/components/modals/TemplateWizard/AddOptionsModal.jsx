import React, { useMemo, useState, useEffect } from "react";
import { getSelectOneBlockDisplayName } from "../../../utils/templateWizard";
import CustomDropdown from "../../common/CustomDropdown";

const AddOptionsModal = ({
  isOpen,
  onClose,
  sections,
  selectedSectionIndex,
  setSelectedSectionIndex,
  optionDrafts,
  setOptionDrafts,
  optionModalError,
  setOptionModalError,
  optionModalErrorIndex,
  setOptionModalErrorIndex,
  setSections,
}) => {
  // Rule selector: 'selectOne' (exclusive), 'selectMultiple' (multi-select with layout), or 'optionsIf' (multi-select)
  const [rule, setRule] = useState("selectOne");
  // Destination for selectOne: create new block or append to existing
  const [destination, setDestination] = useState("new"); // 'new' | 'existing'
  const [targetSelectOneBlockIndex, setTargetSelectOneBlockIndex] =
    useState(null);
  // Track which option IDs have been manually edited so we don't override
  const [idTouched, setIdTouched] = useState({});
  // Group label for SELECT_ONE blocks and OPTIONS_IF groups
  const [groupLabel, setGroupLabel] = useState("");

  // Multi-column layout settings for SELECT_ONE
  const [displayColumns, setDisplayColumns] = useState(1);
  const [flowDirection, setFlowDirection] = useState("LEFT_TO_RIGHT");

  const sectionOptions = useMemo(
    () =>
      sections.map((s, i) => ({
        label: `${s.title || "Untitled"} (${s.id})`,
        value: i,
      })),
    [sections],
  );

  const hasExistingTargetBlocks = useMemo(() => {
    if (selectedSectionIndex === null) return false;
    const sec = sections[selectedSectionIndex] || {};
    const bs = Array.isArray(sec.blocks) ? sec.blocks : [];
    return bs.some(
      (b) =>
        b &&
        (rule === "selectOne"
          ? b.type === "selectOne"
          : rule === "selectMultiple"
            ? b.type === "selectMultiple"
            : b.type === "optionsIf"),
    );
  }, [sections, selectedSectionIndex, rule]);

  // Force destination to 'new' if no compatible existing blocks are found
  useEffect(() => {
    if (!hasExistingTargetBlocks) {
      setDestination("new");
      setTargetSelectOneBlockIndex(null);
    }
  }, [hasExistingTargetBlocks]);

  if (!isOpen) return null;

  const toPascalId = (text) => {
    if (!text) return "";
    // Convert to PascalCase, remove non-alphanumeric
    const words = text
      .toString()
      .trim()
      .split(/[^a-zA-Z0-9]+/)
      .filter(Boolean)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1));
    let base = words.join("");
    base = base.replace(/[^a-zA-Z0-9]/g, "");
    if (!base) base = "Option";
    if (/^[0-9]/.test(base)) base = `Opt${base}`;
    return base;
  };

  // Collect all existing OPTION_IDs across all sections/blocks
  const collectExistingOptionIds = () => {
    const ids = new Set();
    try {
      sections.forEach((s) => {
        (s.blocks || []).forEach((b) => {
          if (b?.type === "selectOne") {
            (b.options || []).forEach((o) => {
              const id = (o.id || "").trim();
              if (id) ids.add(id);
            });
          } else if (b) {
            const id = (b.id || "").trim();
            if (id) ids.add(id);
          }
        });
      });
    } catch {
      // Ignore collection errors
    }
    return ids;
  };

  // Ensure uniqueness versus both drafts (excluding current) and existing IDs in sections
  const ensureUniqueDraftId = (base, currentIndex) => {
    const existing = collectExistingOptionIds();
    optionDrafts.forEach((o, i) => {
      if (i !== currentIndex) {
        const id = (o.id || "").trim();
        if (id) existing.add(id);
      }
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

  // Validate placeholder format in option body content
  const validatePlaceholders = (text) => {
    // Regex to find placeholders with hyphens: {word-word} or {word-word-word}, etc.
    const placeholderWithHyphenPattern = /\{[^}]*-[^}]*\}/g;
    const matches = text.match(placeholderWithHyphenPattern);

    if (matches && matches.length > 0) {
      return {
        isValid: false,
        error:
          "Invalid placeholder format. Please use underscores (_) instead of hyphens (-) inside placeholders.",
        invalidPlaceholders: matches,
      };
    }

    return { isValid: true, error: null, invalidPlaceholders: [] };
  };

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-lg shadow-xl p-6 w-full max-w-2xl max-h-[90vh] overflow-y-auto">
        <h3 className="text-2xl font-bold mb-4">Add Options</h3>
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700">
              1. Select the Section to add the options to.
            </label>
            <CustomDropdown
              className="mt-1"
              value={selectedSectionIndex}
              onChange={(val) => {
                setSelectedSectionIndex(val === null ? null : Number(val));
                // Reset destination-related state on section change
                setDestination("new");
                setTargetSelectOneBlockIndex(null);
                setGroupLabel("");
              }}
              options={sectionOptions}
              placeholder="Select…"
              showMaxItems={8}
              showSearch={true}
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700">
              2. Select the add options rule.
            </label>
            <CustomDropdown
              className="mt-1"
              value={rule}
              onChange={(val) => {
                const newRule = val || "selectOne";
                setRule(newRule);
                // Clear any prior error when switching rules
                setOptionModalError("");
                setOptionModalErrorIndex(null);
                // If switching to selectOne or selectMultiple and multiple defaults are set,
                // keep the first default and unset the rest to reduce friction.
                if (newRule === "selectOne" || newRule === "selectMultiple") {
                  setOptionDrafts((d) => {
                    let found = false;
                    return d.map((o) => {
                      if (o.default && !found) {
                        found = true;
                        return o;
                      }
                      return { ...o, default: false };
                    });
                  });
                }
                // Reset destination when switching rules
                setDestination("new");
                setTargetSelectOneBlockIndex(null);
                // Reset layout settings
                setDisplayColumns(1);
                setFlowDirection("LEFT_TO_RIGHT");
              }}
              options={[
                {
                  value: "selectOne",
                  label: "Add exclusive options rule (SELECT_ONE)",
                },
                {
                  value: "selectMultiple",
                  label:
                    "Add multi-select options with layout (SELECT_MULTIPLE)",
                },
                {
                  value: "optionsIf",
                  label: "Add multiple select options rule (OPTIONS_IF)",
                },
              ]}
              placeholder="Select rule…"
              showMaxItems={5}
              showSearch={false}
            />
          </div>

          {(rule === "selectOne" ||
            rule === "selectMultiple" ||
            rule === "optionsIf") &&
            selectedSectionIndex !== null &&
            hasExistingTargetBlocks && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700">
                    3. Destination
                  </label>
                  <CustomDropdown
                    className="mt-1"
                    value={destination}
                    onChange={(val) => {
                      const dest = val || "new";
                      setDestination(dest);
                      setOptionModalError("");
                      setOptionModalErrorIndex(null);
                      if (dest === "new") {
                        setTargetSelectOneBlockIndex(null);
                        setGroupLabel(""); // Clear group label when switching to new
                        // Reset layout settings for new block
                        setDisplayColumns(1);
                        setFlowDirection("LEFT_TO_RIGHT");
                      }
                    }}
                    options={[
                      {
                        value: "new",
                        label: `Create new ${rule === "selectOne" ? "exclusive" : rule === "selectMultiple" ? "multi-select with layout" : "multi-select"} group`,
                      },
                      {
                        value: "existing",
                        label: `Append to existing ${rule === "selectOne" ? "exclusive" : rule === "selectMultiple" ? "multi-select with layout" : "multi-select"} group`,
                      },
                    ]}
                    placeholder="Select destination…"
                    showMaxItems={5}
                    showSearch={false}
                  />
                </div>
                {destination === "existing" && (
                  <div>
                    <label className="block text-sm font-medium text-gray-700">
                      4. Target{" "}
                      {rule === "selectOne"
                        ? "Exclusive"
                        : rule === "selectMultiple"
                          ? "Multi-select (with layout)"
                          : "Multi-select"}{" "}
                      group
                    </label>
                    <CustomDropdown
                      className="mt-1"
                      value={targetSelectOneBlockIndex}
                      onChange={(val) => {
                        const blockIndex =
                          val === null || val === "" ? null : Number(val);
                        setTargetSelectOneBlockIndex(blockIndex);

                        // Auto-populate group label from existing block
                        if (
                          blockIndex !== null &&
                          selectedSectionIndex !== null
                        ) {
                          const sec = sections[selectedSectionIndex] || {};
                          const blocks = Array.isArray(sec.blocks)
                            ? sec.blocks
                            : [];
                          const targetBlock = blocks[blockIndex];
                          if (
                            targetBlock &&
                            (targetBlock.type === "selectOne" ||
                              targetBlock.type === "selectMultiple" ||
                              targetBlock.type === "optionsIf")
                          ) {
                            if (targetBlock.label)
                              setGroupLabel(targetBlock.label);
                            // Auto-populate layout settings from existing block
                            setDisplayColumns(targetBlock.columns || 1);
                            setFlowDirection(
                              targetBlock.flow || "LEFT_TO_RIGHT",
                            );
                          }
                        } else {
                          // Clear group label when no target is selected
                          setGroupLabel("");
                          setDisplayColumns(1);
                          setFlowDirection("LEFT_TO_RIGHT");
                        }
                      }}
                      options={(() => {
                        const sec = sections[selectedSectionIndex] || {};
                        const bs = Array.isArray(sec.blocks) ? sec.blocks : [];
                        return bs
                          .map((b, i) => ({ b, i }))
                          .filter(
                            ({ b }) =>
                              b &&
                              (rule === "selectOne"
                                ? b.type === "selectOne"
                                : rule === "selectMultiple"
                                  ? b.type === "selectMultiple"
                                  : b.type === "optionsIf"),
                          )
                          .map(({ b, i }) => ({
                            value: i,
                            label: getSelectOneBlockDisplayName(b, i),
                          }));
                      })()}
                      placeholder="Select group…"
                      showMaxItems={6}
                      showSearch={false}
                    />
                  </div>
                )}
              </div>
            )}

          {/* Group Label Section */}
          {selectedSectionIndex !== null && (
            <div className="p-4 bg-gray-50 border border-gray-200 rounded-lg">
              <div className="mb-2">
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  {rule === "selectOne" || rule === "optionsIf"
                    ? destination === "existing" &&
                      targetSelectOneBlockIndex !== null
                      ? `Existing ${rule === "selectOne" ? "Exclusive" : rule === "selectMultiple" ? "Multi-select (with layout)" : "Multi-select"} Group Label`
                      : `${rule === "selectOne" ? "Exclusive" : rule === "selectMultiple" ? "Multi-select (with layout)" : "Multi-select"} Group Label (Optional)`
                    : "Individual Option Label"}
                </label>
                <p className="text-xs text-gray-600 mb-2">
                  {rule === "selectOne" || rule === "selectMultiple"
                    ? destination === "existing" &&
                      targetSelectOneBlockIndex !== null
                      ? `This shows the current label of the selected ${rule === "selectOne" ? "SELECT_ONE" : "SELECT_MULTIPLE"} block. This field is read-only when appending to existing blocks.`
                      : 'This text will appear as the title for this group of options (e.g., "How was the form completed?").'
                    : 'This text will appear as the heading for this group of checkboxes (e.g., "Significant Medical/Medication History"). It can also be used as an instruction for a single checkbox.'}
                </p>
              </div>
              <div className="relative">
                <input
                  type="text"
                  className={`w-full px-3 py-2 border rounded-md focus:ring-teal-500 focus:border-teal-500 ${
                    (rule === "selectOne" || rule === "optionsIf") &&
                    destination === "existing" &&
                    targetSelectOneBlockIndex !== null &&
                    groupLabel
                      ? "border-blue-300 bg-blue-50 cursor-not-allowed"
                      : "border-gray-300"
                  }`}
                  placeholder={
                    rule === "selectOne" || rule === "optionsIf"
                      ? destination === "existing" &&
                        targetSelectOneBlockIndex !== null
                        ? `Current label from existing group...`
                        : "Enter the question or label for this group..."
                      : "Enter the label for this option..."
                  }
                  value={groupLabel}
                  onChange={(e) => setGroupLabel(e.target.value)}
                  readOnly={
                    (rule === "selectOne" || rule === "optionsIf") &&
                    destination === "existing" &&
                    targetSelectOneBlockIndex !== null &&
                    groupLabel
                  }
                />
                {rule === "selectOne" &&
                  destination === "existing" &&
                  targetSelectOneBlockIndex !== null &&
                  groupLabel && (
                    <div className="absolute right-3 top-1/2 transform -translate-y-1/2"></div>
                  )}
              </div>
            </div>
          )}

          {/* Multi-Column Layout Settings (Only for New SELECT_ONE or SELECT_MULTIPLE Blocks) */}
          {((rule === "selectOne" && destination === "new") ||
            (rule === "selectMultiple" && destination === "new") ||
            rule === "optionsIf") && (
            <div className="p-4 bg-gray-50 border border-gray-200 rounded-lg mt-4">
              <h4 className="text-sm font-bold text-gray-700 mb-3">
                Multi-Column Layout Settings
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Display Columns
                  </label>
                  <CustomDropdown
                    value={displayColumns}
                    onChange={(val) => setDisplayColumns(Number(val))}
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
                    value={flowDirection}
                    onChange={(val) => setFlowDirection(val)}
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
              <div className="mt-4">
                <label className="block text-xs font-medium text-gray-500 mb-1">
                  Layout Preview Hint
                </label>
                <div className="bg-white border border-gray-300 rounded p-2 text-xs text-center text-gray-400">
                  {displayColumns === 1 ? (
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
                        gridTemplateColumns: `repeat(${displayColumns}, 1fr)`,
                        gridAutoFlow:
                          flowDirection === "TOP_TO_BOTTOM" ? "column" : "row",
                      }}
                    >
                      {[...Array(Math.max(displayColumns * 2, 6))].map(
                        (_, i) => (
                          <span
                            key={i}
                            className="border border-gray-200 px-1 py-0.5 rounded"
                          >
                            Option {i + 1}
                          </span>
                        ),
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Read-only info for Existing Block Layout */}
          {(rule === "selectOne" || rule === "selectMultiple") &&
            destination === "existing" &&
            targetSelectOneBlockIndex !== null && (
              <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg flex justify-between items-center text-sm text-blue-800 mt-4">
                <span>
                  <strong>Layout:</strong> {displayColumns} Column
                  {displayColumns > 1 ? "s" : ""},{" "}
                  {flowDirection === "TOP_TO_BOTTOM"
                    ? "Top to Bottom"
                    : "Left to Right"}
                </span>
                <span className="text-xs text-blue-600">
                  (To change this, edit the block itself)
                </span>
              </div>
            )}

          {(() => {
            // Section-wide default warning removed: each SELECT_ONE block can have its own Default
            return null;
          })()}

          {optionModalError && optionModalErrorIndex === null && (
            <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded p-2">
              {optionModalError}
            </div>
          )}

          {(() => {
            // When appending to existing block, disallow choosing a default if target already has one
            let targetBlockHasDefault = false;
            if (
              rule === "selectOne" &&
              destination === "existing" &&
              selectedSectionIndex !== null &&
              targetSelectOneBlockIndex !== null
            ) {
              const sec = sections[selectedSectionIndex] || {};
              const blk = (sec.blocks || [])[targetSelectOneBlockIndex] || {};
              if (blk.type === "selectOne" || blk.type === "selectMultiple") {
                targetBlockHasDefault = (blk.options || []).some(
                  (o) => !!o.default,
                );
              }
            }

            return (
              <div className="space-y-3 max-h-80 overflow-y-auto pr-2 mt-4">
                {optionDrafts.map((opt, idx) => (
                  <div key={idx} className="p-3 border rounded-md bg-gray-50">
                    <div className="flex justify-between items-center mb-2">
                      <p className="font-semibold text-sm">Option {idx + 1}</p>
                      <button
                        className="text-xs text-red-500 hover:text-red-700"
                        onClick={() =>
                          setOptionDrafts((d) => d.filter((_, i) => i !== idx))
                        }
                      >
                        Remove
                      </button>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div>
                        <label className="text-xs">Keywords (visible)</label>
                        <input
                          type="text"
                          className="w-full text-sm p-2 border rounded"
                          value={opt.keyword}
                          onChange={(e) =>
                            setOptionDrafts((d) => {
                              const next = d.map((o, i) =>
                                i === idx
                                  ? { ...o, keyword: e.target.value }
                                  : o,
                              );
                              // Auto-generate ID if not manually touched or empty
                              const touched = !!idTouched[idx];
                              const currentId = (next[idx].id || "").trim();
                              if (!touched || currentId.length === 0) {
                                const gen = ensureUniqueDraftId(
                                  toPascalId(e.target.value),
                                  idx,
                                );
                                next[idx] = { ...next[idx], id: gen };
                              }
                              return next;
                            })
                          }
                        />
                      </div>
                      <div>
                        <label className="text-xs">Unique Option ID</label>
                        <input
                          type="text"
                          className="w-full text-sm p-2 border rounded font-mono"
                          value={opt.id}
                          onChange={(e) => {
                            const raw = e.target.value;
                            setIdTouched((m) => ({ ...m, [idx]: true }));
                            setOptionDrafts((d) => {
                              const val = raw.trim();
                              const unique = ensureUniqueDraftId(val, idx);
                              return d.map((o, i) =>
                                i === idx ? { ...o, id: unique } : o,
                              );
                            });
                          }}
                        />
                      </div>
                      <div className="md:col-span-2">
                        <label className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            className="rounded border-gray-300 text-teal-600 focus:ring-teal-500"
                            checked={opt.default}
                            onChange={(e) =>
                              setOptionDrafts((d) =>
                                d.map((o, i) => {
                                  if (i === idx) {
                                    return {
                                      ...o,
                                      default: e.target.checked,
                                    };
                                  }
                                  // FIX BUG-012: Only uncheck other defaults for SELECT_ONE, not SELECT_MULTIPLE
                                  // SELECT_MULTIPLE should allow multiple defaults
                                  if (
                                    rule === "selectOne" &&
                                    e.target.checked &&
                                    o.default
                                  ) {
                                    return { ...o, default: false };
                                  }
                                  return o;
                                }),
                              )
                            }
                          />
                          <span className="text-sm">Set as default option</span>
                        </label>
                        {(() => {
                          // FIX BUG-012: Only show single-default error for SELECT_ONE
                          // SELECT_MULTIPLE and OPTIONS_IF allow multiple defaults
                          if (rule === "selectOne") {
                            const defaultIndex = optionDrafts.findIndex(
                              (o, i) => i !== idx && o.default,
                            );
                            if (!opt.default && defaultIndex !== -1) {
                              return (
                                <div className="text-xs text-red-600 mt-1">
                                  Default already selected in Option{" "}
                                  {defaultIndex + 1}. Selecting this will
                                  uncheck the other.
                                </div>
                              );
                            }
                            // Show warning if target block already has default
                            if (targetBlockHasDefault && opt.default) {
                              return (
                                <div className="text-xs text-amber-600 mt-1">
                                  Target block already has a default option.
                                  This will override the existing default.
                                </div>
                              );
                            }
                          }
                          return null;
                        })()}
                      </div>
                      <div className="md:col-span-2">
                        <label className="text-xs">
                          On-Screen Prompts (comma-separated)
                        </label>
                        <input
                          type="text"
                          className="w-full text-sm p-2 border rounded"
                          value={opt.prompts}
                          onChange={(e) =>
                            setOptionDrafts((d) =>
                              d.map((o, i) =>
                                i === idx
                                  ? { ...o, prompts: e.target.value }
                                  : o,
                              ),
                            )
                          }
                        />
                      </div>
                      <div className="md:col-span-2">
                        <label className="text-xs">Option Body</label>
                        {optionModalError && optionModalErrorIndex === idx && (
                          <div className="text-xs text-red-600 mb-2 flex items-start gap-1 bg-red-50 border border-red-200 rounded p-2">
                            <span className="text-red-500">⚠</span>
                            <span>{optionModalError}</span>
                          </div>
                        )}
                        <textarea
                          className={`w-full text-sm p-2 border rounded font-mono ${
                            optionModalError && optionModalErrorIndex === idx
                              ? "border-red-500 bg-red-50"
                              : "border-gray-300"
                          }`}
                          rows={3}
                          value={opt.body}
                          onChange={(e) => {
                            const newValue = e.target.value;

                            // Validate placeholders
                            const validation = validatePlaceholders(newValue);

                            if (!validation.isValid) {
                              setOptionModalError(validation.error);
                              setOptionModalErrorIndex(idx);
                            } else {
                              // Clear error if this option had the error
                              if (optionModalErrorIndex === idx) {
                                setOptionModalError("");
                                setOptionModalErrorIndex(null);
                              }
                            }

                            setOptionDrafts((d) =>
                              d.map((o, i) =>
                                i === idx ? { ...o, body: newValue } : o,
                              ),
                            );
                          }}
                          placeholder="e.g. your content here (bullet point will be added automatically)"
                        />
                      </div>
                      <div className="md:col-span-2">
                        <label className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            className="rounded border-gray-300 text-teal-600 focus:ring-teal-500"
                            checked={!!opt.isTooltipOnly}
                            onChange={(e) =>
                              setOptionDrafts((d) =>
                                d.map((o, i) =>
                                  i === idx
                                    ? { ...o, isTooltipOnly: e.target.checked }
                                    : o,
                                ),
                              )
                            }
                          />
                          <span className="text-xs">
                            Use the Option Body content text as a tool tip, do
                            not include in the clinical note generated.
                          </span>
                        </label>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            );
          })()}
          <div>
            <button
              className="text-sm text-teal-700 hover:text-teal-900"
              onClick={() =>
                setOptionDrafts((d) => [
                  ...d,
                  {
                    keyword: "",
                    id: "",
                    prompts: "",
                    body: "",
                    default: false,
                    isTooltipOnly: false,
                  },
                ])
              }
            >
              + Add Another Option
            </button>
          </div>
        </div>

        <div className="mt-6 flex justify-end gap-2">
          <button
            className="bg-gray-200 text-gray-800 px-4 py-2 rounded-md"
            onClick={() => {
              setGroupLabel(""); // Reset group label on cancel
              onClose();
            }}
          >
            Cancel
          </button>
          <button
            className="bg-teal-600 text-white px-4 py-2 rounded-md disabled:opacity-50"
            disabled={
              selectedSectionIndex === null || optionDrafts.length === 0
            }
            onClick={() => {
              // Validate all option bodies for placeholder format before saving
              for (let i = 0; i < optionDrafts.length; i++) {
                const validation = validatePlaceholders(
                  optionDrafts[i].body || "",
                );
                if (!validation.isValid) {
                  setOptionModalError(validation.error);
                  setOptionModalErrorIndex(i);
                  return;
                }
              }

              // For selectOne or selectMultiple append to existing, ensure target selected
              if (
                (rule === "selectOne" || rule === "selectMultiple") &&
                destination === "existing" &&
                (selectedSectionIndex === null ||
                  targetSelectOneBlockIndex === null)
              ) {
                setOptionModalError(
                  `Please select a target ${rule === "selectOne" ? "SELECT_ONE" : "SELECT_MULTIPLE"} block to append to.`,
                );
                setOptionModalErrorIndex(null);
                return;
              }
              // Build a global set of existing OPTION_IDs for validation
              const existingIds = collectExistingOptionIds();
              // Also include other draft IDs to detect duplicates within this submission
              const draftIds = new Set();
              for (let i = 0; i < optionDrafts.length; i++) {
                const id = (optionDrafts[i].id || "").trim();
                if (id) {
                  if (draftIds.has(id)) {
                    setOptionModalError(
                      `Duplicate OPTION_ID in drafts: ${id}. Each option must have a unique OPTION_ID.`,
                    );
                    setOptionModalErrorIndex(null);
                    return;
                  }
                  draftIds.add(id);
                }
              }
              setSections((prev) => {
                const next = [...prev];
                const sec = next[selectedSectionIndex];
                const blocks = Array.isArray(sec.blocks) ? [...sec.blocks] : [];
                if (
                  rule === "selectOne" ||
                  rule === "selectMultiple" ||
                  rule === "optionsIf"
                ) {
                  const type =
                    rule === "selectOne"
                      ? "selectOne"
                      : rule === "selectMultiple"
                        ? "selectMultiple"
                        : "optionsIf";
                  const newOptions = optionDrafts.map((o, i) => {
                    // Auto-generate an ID from keyword if empty, ensure globally unique
                    let idVal = (o.id || "").trim();
                    if (!idVal) {
                      idVal = ensureUniqueDraftId(
                        toPascalId(o.keyword || `Choice${i + 1}`),
                        i,
                      );
                    }
                    let body = (o.body || "").trim();
                    if (body) {
                      if (body === "-") {
                        body = "- ";
                      } else if (!/^\s*[-–—]/.test(body)) {
                        body = "- " + body;
                      }
                    }
                    return {
                      keyword: o.keyword || `Choice ${i + 1}`,
                      id: idVal,
                      prompts: (o.prompts || "")
                        .split(",")
                        .map((s) => s.trim())
                        .filter(Boolean),
                      default: !!o.default,
                      body: body,
                      isTooltipOnly: !!o.isTooltipOnly,
                    };
                  });
                  // Validation: prevent duplicate OPTION_ID against existing IDs
                  for (const opt of newOptions) {
                    if (opt.id && existingIds.has(opt.id)) {
                      setOptionModalError(
                        `OPTION_ID already exists: ${opt.id}. Please choose a unique OPTION_ID.`,
                      );
                      setOptionModalErrorIndex(null);
                      return prev; // abort without changes
                    }
                  }
                  if (
                    destination === "existing" &&
                    targetSelectOneBlockIndex !== null
                  ) {
                    const blk = blocks[targetSelectOneBlockIndex] || {};
                    const existingOptions = Array.isArray(blk.options)
                      ? blk.options
                      : [];
                    // For selectOne or selectMultiple, if a new option has default, remove default from existing options
                    const newHasDefault = newOptions.some((o) => !!o.default);
                    const updatedExistingOptions =
                      (type === "selectOne" || type === "selectMultiple") &&
                      newHasDefault
                        ? existingOptions.map((o) => ({ ...o, default: false }))
                        : existingOptions;

                    const targetIds = new Set(
                      existingOptions
                        .map((o) => (o.id || "").trim())
                        .filter(Boolean),
                    );
                    for (const opt of newOptions) {
                      if (opt.id && targetIds.has(opt.id)) {
                        setOptionModalError(
                          `OPTION_ID already exists in target block: ${opt.id}.`,
                        );
                        setOptionModalErrorIndex(null);
                        return prev;
                      }
                    }
                    blocks[targetSelectOneBlockIndex] = {
                      ...(blk || { type, options: [] }),
                      type,
                      options: [...updatedExistingOptions, ...newOptions],
                    };
                  } else {
                    // Create a new block with optional label and layout settings
                    const newBlock = {
                      type,
                      options: newOptions,
                      columns: displayColumns,
                      flow: flowDirection,
                    };
                    if (groupLabel && groupLabel.trim().length > 0) {
                      newBlock.label = groupLabel.trim();
                    }
                    blocks.push(newBlock);
                  }
                }
                next[selectedSectionIndex] = { ...sec, blocks };
                return next;
              });
              setOptionDrafts([
                {
                  keyword: "",
                  id: "",
                  prompts: "",
                  body: "",
                  default: false,
                  isTooltipOnly: false,
                },
              ]);
              setOptionModalError("");
              setOptionModalErrorIndex(null);
              setGroupLabel(""); // Reset group label
              onClose();
            }}
          >
            Save Options
          </button>
        </div>
      </div>
    </div>
  );
};

export default AddOptionsModal;
