import React, { useMemo, useState } from "react";
import CustomDropdown from "../../common/CustomDropdown";

// Edit-only: combine an existing section rule with another rule using AND/OR
// Saves to sections[si].depRulesGroups

const AndOrSectionDependencyModal = ({
  isOpen,
  sections,
  onClose,
  setSections,
}) => {
  const [draft, setDraft] = useState({
    sectionIndex: null,
    existingAction: "include", // include|exclude from existing rule (if present)
    existingMatch: "any", // any|all|one
    existingControllerSectionIndex: null,
    existingOptionIds: [],
    combineOp: "AND", // AND|OR
    combineAction: "HIDE", // HIDE|SHOW
    controllers: [{ sectionIndex: null, optionIds: [] }], // Array of controlling sections
    search1: "",
    search2: "",
    additionalRules: [], // Array to store multiple rule combinations
  });

  const existingControllerOptions = useMemo(() => {
    const idx = draft.existingControllerSectionIndex;
    const sec = idx === null ? null : sections[idx];
    const list = [];
    if (sec && Array.isArray(sec.blocks)) {
      sec.blocks.forEach((blk) => {
        if (blk && blk.type === "selectOne") {
          (blk.options || []).forEach((opt) => {
            const id = (opt?.id || "").trim();
            if (id) list.push({ id, label: opt.keyword || id });
          });
        } else if (blk && blk.type === "option") {
          const id = (blk.id || "").trim();
          if (id) list.push({ id, label: blk.keyword || id });
        }
      });
    }
    const q = (draft.search1 || "").toLowerCase();
    return list.filter(
      (o) =>
        o.id.toLowerCase().includes(q) || o.label.toLowerCase().includes(q),
    );
  }, [sections, draft.existingControllerSectionIndex, draft.search1]);

  const loadExisting = (sIdx) => {
    const s = sections[sIdx] || {};
    const groups = Array.isArray(s.depRulesGroups) ? s.depRulesGroups : null;
    const rules = groups ? groups[0]?.rules : s.depRules; // take first group for display
    const r = Array.isArray(rules) && rules.length ? rules[0] : null;

    if (!r) {
      // No existing rules for this section, reset to defaults
      setDraft((d) => ({
        ...d,
        sectionIndex: sIdx,
        existingAction: "include",
        existingMatch: "any",
        existingControllerSectionIndex: null,
        existingOptionIds: [],
      }));
      return;
    }

    const action = r?.action === "exclude" ? "exclude" : "include"; // normalize
    const match = r?.match || "any";
    let ctrlSec = r?.controllerSectionIndex ?? null;
    const ids = Array.isArray(r?.optionIds) ? r.optionIds : [];

    // If we have optionIds but no controllerSectionIndex, try to find which section contains these IDs
    if (ctrlSec === null && ids.length > 0) {
      sections.forEach((sec, secIdx) => {
        if (ctrlSec !== null) return; // Already found
        (sec.blocks || []).forEach((b) => {
          if (!b) return;
          if (b.type === "selectOne") {
            (b.options || []).forEach((o) => {
              if (ids.includes(o.id)) {
                ctrlSec = secIdx;
              }
            });
          } else if (b.type === "option") {
            if (ids.includes(b.id)) {
              ctrlSec = secIdx;
            }
          }
        });
      });
    }

    setDraft((d) => ({
      ...d,
      sectionIndex: sIdx,
      existingAction: action,
      existingMatch: match,
      existingControllerSectionIndex: ctrlSec,
      existingOptionIds: ids,
    }));
  };

  const canSave =
    draft.sectionIndex !== null &&
    draft.combineOp &&
    Array.isArray(draft.controllers) &&
    draft.controllers.some(
      (c) =>
        c.sectionIndex !== null &&
        Array.isArray(c.optionIds) &&
        c.optionIds.length > 0,
    );

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-lg shadow-xl p-6 w-full max-w-4xl max-h-[85vh] overflow-y-auto">
        <h3 className="text-2xl font-bold mb-4">
          And/or Logic Section Dependency
        </h3>

        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700">
              1. Edit the visibility of section.
            </label>
            <CustomDropdown
              className="mt-1"
              value={draft.sectionIndex}
              onChange={(value) => {
                if (value !== null) {
                  loadExisting(value);
                } else {
                  setDraft((d) => ({ ...d, sectionIndex: null }));
                }
              }}
              options={sections.map((s, i) => ({
                value: i,
                label: `${s.title || "Untitled"} (${s.id || ""})`,
              }))}
              placeholder="Select…"
              showMaxItems={5}
              showSearch={true}
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700">
              2. Existing rule for this section…
            </label>
            <input
              className="mt-1 w-full border rounded-md px-3 py-2 bg-gray-50"
              readOnly
              value={`${draft.existingAction === "exclude" ? "EXCLUDE_IF" : "INCLUDE_IF"}_${draft.existingMatch.toUpperCase()}… ${draft.existingMatch.toUpperCase()} of the following options are chosen.`}
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700">
              3. Select more or deselect existing controlling option(s)
            </label>
            {draft.sectionIndex !== null && (
              <div className="mb-2">
                <label className="text-xs text-gray-600">
                  Controlling section:
                </label>
                <CustomDropdown
                  className="mt-1"
                  value={draft.existingControllerSectionIndex}
                  onChange={(value) => {
                    setDraft((d) => ({
                      ...d,
                      existingControllerSectionIndex: value,
                      existingOptionIds: [], // Reset selections when changing section
                    }));
                  }}
                  options={sections.map((s, i) => ({
                    value: i,
                    label: `${s.title || "Untitled"} (${s.id || ""})`,
                  }))}
                  placeholder="Select controlling section..."
                  showMaxItems={5}
                  showSearch={true}
                />
              </div>
            )}
            <input
              className="mt-1 mb-2 w-full border rounded-md px-3 py-2"
              placeholder="Search existing controlling options"
              value={draft.search1}
              onChange={(e) =>
                setDraft((d) => ({ ...d, search1: e.target.value }))
              }
              disabled={draft.existingControllerSectionIndex === null}
            />
            <div className="mt-1 w-full border rounded-md min-h-[140px] max-h-56 overflow-auto bg-white">
              {draft.existingControllerSectionIndex === null && (
                <div className="text-sm text-gray-500 p-3">
                  Please select a section above to choose controlling options.
                </div>
              )}
              {draft.existingControllerSectionIndex !== null &&
                existingControllerOptions.length === 0 && (
                  <div className="text-sm text-gray-500 p-3">
                    No options with OPTION_ID found in selected section
                  </div>
                )}
              <div className="py-1">
                {existingControllerOptions.map((o) => {
                  const selected = draft.existingOptionIds.includes(o.id);
                  return (
                    <button
                      key={o.id}
                      type="button"
                      className={`w-full text-left px-3 py-1.5 text-sm rounded mb-0.5 ${
                        selected
                          ? "bg-teal-600 text-white"
                          : "hover:bg-gray-50 text-gray-800"
                      }`}
                      onClick={() => {
                        setDraft((d) => {
                          const set = new Set(d.existingOptionIds);
                          if (set.has(o.id)) set.delete(o.id);
                          else set.add(o.id);
                          return { ...d, existingOptionIds: Array.from(set) };
                        });
                      }}
                      disabled={draft.existingControllerSectionIndex === null}
                    >
                      {o.label}
                      {o.id ? (
                        <span className="ml-2 text-xs opacity-80">
                          ({o.id})
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700">
                4. Select the combine rule.
              </label>
              <select
                className="mt-1 w-full border rounded-md px-3 py-2"
                value={`${draft.combineOp}_${draft.combineAction}`}
                onChange={(e) => {
                  const [op, action] = e.target.value.split("_");
                  setDraft((d) => ({
                    ...d,
                    combineOp: op,
                    combineAction: action,
                  }));
                }}
              >
                <option value="AND_HIDE">
                  AND LOGIC… Select the option to add to HIDE this option.
                </option>
                <option value="AND_SHOW">
                  AND LOGIC… Select the option to add to SHOW this option.
                </option>
                <option value="OR_HIDE">
                  OR LOGIC… Select the option to add to HIDE this option.
                </option>
                <option value="OR_SHOW">
                  OR LOGIC… Select the option to add to SHOW this option.
                </option>
              </select>
            </div>
            <div className="flex items-end">
              <button
                type="button"
                className="ml-auto px-3 py-2 text-xs rounded bg-gray-100 hover:bg-gray-200"
                onClick={() =>
                  setDraft((d) => ({
                    ...d,
                    controllers: [
                      ...(d.controllers || []),
                      { sectionIndex: null, optionIds: [] },
                    ],
                  }))
                }
              >
                + Add controlling section
              </button>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700">
              5-6. Select additional controlling section(s) and option(s)
            </label>
            <div className="space-y-3">
              {(draft.controllers || []).map((c, idx) => (
                <div key={idx} className="border rounded p-2 bg-white">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-start">
                    <div className="md:col-span-1">
                      <label className="text-xs">
                        Controlling section #{idx + 1}
                      </label>
                      <CustomDropdown
                        className="mt-1"
                        value={c.sectionIndex}
                        onChange={(value) =>
                          setDraft((d) => {
                            const next = { ...d };
                            const arr = [...(next.controllers || [])];
                            arr[idx] = {
                              sectionIndex: value,
                              optionIds: [],
                            };
                            next.controllers = arr;
                            return next;
                          })
                        }
                        options={sections.map((s, i) => ({
                          value: i,
                          label: `${s.title || "Untitled"} (${s.id || ""})`,
                        }))}
                        placeholder="Select…"
                        showMaxItems={5}
                        showSearch={true}
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label className="text-xs">Controlling option(s)</label>
                      <div
                        className={`mt-1 w-full border rounded-md min-h-[100px] max-h-40 overflow-auto bg-white ${
                          c.sectionIndex === null
                            ? "opacity-60 pointer-events-none"
                            : ""
                        }`}
                      >
                        <div className="py-1">
                          {(c.sectionIndex !== null
                            ? (() => {
                                const sec = sections[c.sectionIndex] || {};
                                const list = [];
                                if (sec && Array.isArray(sec.blocks)) {
                                  sec.blocks.forEach((blk) => {
                                    if (blk && blk.type === "selectOne") {
                                      (blk.options || []).forEach((opt) => {
                                        const id = (opt?.id || "").trim();
                                        if (id)
                                          list.push({
                                            id,
                                            label: opt.keyword || id,
                                          });
                                      });
                                    } else if (blk && blk.type === "option") {
                                      const id = (blk.id || "").trim();
                                      if (id)
                                        list.push({
                                          id,
                                          label: blk.keyword || id,
                                        });
                                    }
                                  });
                                }
                                return list;
                              })()
                            : []
                          ).map((o) => {
                            const selected = (c.optionIds || []).includes(o.id);
                            return (
                              <button
                                key={o.id}
                                type="button"
                                className={`w-full text-left px-3 py-1.5 text-sm rounded mb-0.5 ${
                                  selected
                                    ? "bg-teal-600 text-white"
                                    : "hover:bg-gray-50 text-gray-800"
                                }`}
                                onClick={() =>
                                  setDraft((d) => {
                                    const next = { ...d };
                                    const arr = [...(next.controllers || [])];
                                    const set = new Set(
                                      (arr[idx] && arr[idx].optionIds) || [],
                                    );
                                    if (set.has(o.id)) set.delete(o.id);
                                    else set.add(o.id);
                                    arr[idx] = {
                                      ...arr[idx],
                                      optionIds: Array.from(set),
                                    };
                                    next.controllers = arr;
                                    return next;
                                  })
                                }
                              >
                                {o.label}
                                {o.id ? (
                                  <span className="ml-2 text-xs opacity-80">
                                    ({o.id})
                                  </span>
                                ) : null}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </div>
                  {(draft.controllers || []).length > 1 && (
                    <div className="mt-2 text-right">
                      <button
                        type="button"
                        className="text-xs text-red-600 hover:underline"
                        onClick={() =>
                          setDraft((d) => ({
                            ...d,
                            controllers: (d.controllers || []).filter(
                              (_, i) => i !== idx,
                            ),
                          }))
                        }
                      >
                        Remove
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Display summary of configured controllers */}
          {/* {(draft.controllers || []).filter(c => c.sectionIndex !== null && c.optionIds && c.optionIds.length > 0).length > 0 && (
            <div className="mt-4 p-4 bg-gray-50 rounded-md">
              <h4 className="font-medium text-gray-700 mb-2">Configured Rules:</h4>
              <div className="space-y-2">
                {(draft.controllers || [])
                  .filter(c => c.sectionIndex !== null && c.optionIds && c.optionIds.length > 0)
                  .map((controller, index) => {
                    const sectionName = sections[controller.sectionIndex]?.title || "Untitled";
                    return (
                      <div key={index} className="flex items-center justify-between bg-white p-2 rounded border">
                        <span className="text-sm">
                          <strong>{draft.combineOp}</strong> logic to <strong>{draft.combineAction}</strong> when "{sectionName}"
                          ({controller.optionIds.length} option{controller.optionIds.length !== 1 ? 's' : ''}) selected
                        </span>
                      </div>
                    );
                  })}
              </div>
            </div>
          )} */}
        </div>

        <div className="mt-6 flex justify-end gap-2">
          <button
            className="px-4 py-2 rounded-md bg-white border"
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            className="px-4 py-2 rounded-md bg-teal-600 text-white disabled:opacity-50"
            disabled={!canSave}
            onClick={() => {
              const { sectionIndex } = draft;
              setSections((prev) => {
                const next = JSON.parse(JSON.stringify(prev));
                const sec = next[sectionIndex];

                // Build all rules including existing and additional ones
                const allRules = [];

                // Add existing rule if it exists
                if (
                  draft.existingControllerSectionIndex !== null &&
                  draft.existingOptionIds.length > 0
                ) {
                  allRules.push({
                    action: draft.existingAction,
                    match: draft.existingMatch,
                    controllerSectionIndex:
                      draft.existingControllerSectionIndex,
                    optionIds: [...draft.existingOptionIds],
                  });
                }

                // Add all controller rules
                (draft.controllers || [])
                  .filter(
                    (c) =>
                      c.sectionIndex !== null &&
                      c.optionIds &&
                      c.optionIds.length > 0,
                  )
                  .forEach((controller) => {
                    const ruleAction =
                      draft.combineAction === "SHOW" ? "include" : "exclude";
                    allRules.push({
                      action: ruleAction,
                      match: draft.existingMatch, // Use same match as existing
                      controllerSectionIndex: controller.sectionIndex,
                      optionIds: [...controller.optionIds],
                    });
                  });

                // Add all additional rules
                draft.additionalRules.forEach((rule) => {
                  const ruleAction =
                    rule.combineAction === "SHOW" ? "include" : "exclude";
                  allRules.push({
                    action: ruleAction,
                    match: draft.existingMatch, // Use same match as existing
                    controllerSectionIndex: rule.controllerSectionIndex,
                    optionIds: [...rule.optionIds],
                  });
                });

                // Create rule groups based on combine operations
                if (allRules.length > 1) {
                  const group = {
                    op: draft.combineOp, // Use the main combine operation
                    rules: allRules,
                  };
                  delete sec.depRules; // migrate from flat to grouped
                  sec.depRulesGroups = [group];
                } else if (allRules.length === 1) {
                  // Single rule, use flat structure
                  sec.depRules = allRules;
                  delete sec.depRulesGroups;
                }

                next[sectionIndex] = sec;
                return next;
              });
              onClose();
            }}
          >
            Save Logic
          </button>
        </div>
      </div>
    </div>
  );
};

export default AndOrSectionDependencyModal;
