import React, { useMemo, useState } from "react";
import CustomDropdown from "../../common/CustomDropdown";

// Edit-only: combine an existing option/block rule with another rule using AND/OR
// Saves to blocks[bi].depRulesGroups

const AndOrOptionDependencyModal = ({
  isOpen,
  sections,
  onClose,
  setSections,
}) => {
  const [draft, setDraft] = useState({
    sectionIndex: null,
    selectedOptionKeys: [], // Array of "blockIndex:optionIndex" strings for multi-select
    existingAction: "show", // show|hide from existing rule (if present)
    existingMatch: "any", // any|all|one
    existingControllerSectionIndex: null,
    existingOptionIds: [],
    combineOp: "AND", // AND|OR
    combineAction: "HIDE", // HIDE|SHOW
    controllers: [{ sectionIndex: null, optionIds: [] }],
    search1: "",
    search2: "",
  });

  const sectionBlocks = useMemo(() => {
    const s = sections[draft.sectionIndex] || {};
    return Array.isArray(s.blocks) ? s.blocks : [];
  }, [sections, draft.sectionIndex]);

  const dependentOptions = useMemo(() => {
    // Flatten all options for the selected section
    const items = [];
    sectionBlocks.forEach((b, bi) => {
      if (!b) return;
      if (b.type === "selectOne") {
        (b.options || []).forEach((o, oi) => {
          const id = (o.id || "").trim();
          items.push({
            key: `${bi}:${oi}`,
            blockIndex: bi,
            optionIndex: oi,
            id,
            label: o.keyword || id || `Option #${oi + 1}`,
            hasExistingRule: !!(b.depRules?.length || b.depRulesGroups?.length),
          });
        });
      } else if (b.type === "option") {
        const id = (b.id || "").trim();
        items.push({
          key: `${bi}:0`,
          blockIndex: bi,
          optionIndex: 0,
          id,
          label: b.keyword || id || `Option Block #${bi + 1}`,
          hasExistingRule: !!(b.depRules?.length || b.depRulesGroups?.length),
        });
      }
    });
    return items;
  }, [sectionBlocks]);

  const controllerOptions = (sectionIdx) => {
    const sec = sections[sectionIdx] || {};
    const list = [];
    (sec.blocks || []).forEach((b) => {
      if (!b) return;
      if (b.type === "selectOne")
        (b.options || []).forEach((o) =>
          list.push({ id: (o.id || "").trim(), label: o.keyword || o.id }),
        );
      else if (b.type === "option")
        list.push({ id: (b.id || "").trim(), label: b.keyword || b.id });
    });
    return list.filter((o) => o.id);
  };

  const loadExistingFromFirst = () => {
    // Load existing rule from first selected option
    if (draft.selectedOptionKeys.length === 0) return;
    const [firstKey] = draft.selectedOptionKeys;
    const [bStr] = firstKey.split(":");
    const bIdx = Number(bStr);

    const s = sections[draft.sectionIndex] || {};
    const blk = (s.blocks || [])[bIdx] || {};
    const groups = Array.isArray(blk.depRulesGroups)
      ? blk.depRulesGroups
      : null;
    const rules = groups ? groups[0]?.rules : blk.depRules;
    const r = Array.isArray(rules) && rules.length ? rules[0] : null;
    const action = r?.action === "hide" ? "hide" : "show";
    const match = r?.match || "any";
    // Fix: If controllerSectionIndex is missing but optionIds exist, try to find the section
    let ctrlSec = r?.controllerSectionIndex ?? null;
    const ids = Array.isArray(r?.optionIds) ? r.optionIds : [];

    // If we have optionIds but no section index, search for the section containing these IDs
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
      existingAction: action,
      existingMatch: match,
      existingControllerSectionIndex: ctrlSec,
      existingOptionIds: ids,
    }));
  };

  const canSave = (() => {
    if (draft.sectionIndex === null || draft.selectedOptionKeys.length === 0)
      return false;
    if (!draft.combineOp) return false;
    // At least one controller with selections
    return draft.controllers.some(
      (c) =>
        c.sectionIndex !== null &&
        Array.isArray(c.optionIds) &&
        c.optionIds.length > 0,
    );
  })();

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-lg shadow-xl p-6 w-full max-w-3xl max-h-[85vh] overflow-y-auto">
        <h3 className="text-2xl font-bold mb-4">
          And/or Logic Option Dependency
        </h3>

        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700">
              1. Edit the visibility of options in the section.
            </label>
            <CustomDropdown
              className="mt-1"
              value={draft.sectionIndex}
              onChange={(value) => {
                setDraft((d) => ({
                  ...d,
                  sectionIndex: value,
                  selectedOptionKeys: [],
                  existingAction: "show",
                  existingMatch: "any",
                  existingControllerSectionIndex: null,
                  existingOptionIds: [],
                }));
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
              2. Select the dependent option(s) to edit.
            </label>
            <div className="mt-1 max-h-56 overflow-auto border rounded p-2">
              {draft.sectionIndex === null ? (
                <div className="text-sm text-gray-400 p-2">
                  Select a section first
                </div>
              ) : dependentOptions.length === 0 ? (
                <div className="text-sm text-gray-400 p-2">
                  No options available in this section
                </div>
              ) : (
                dependentOptions.map((opt) => {
                  const checked = draft.selectedOptionKeys.includes(opt.key);
                  return (
                    <label
                      key={opt.key}
                      className={`flex items-center gap-2 px-2 py-1.5 rounded cursor-pointer ${
                        checked ? "bg-teal-100" : "hover:bg-gray-50"
                      } ${opt.hasExistingRule ? "font-semibold" : ""}`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          setDraft((d) => {
                            const set = new Set(d.selectedOptionKeys);
                            if (e.target.checked) {
                              set.add(opt.key);
                              // Load existing rule from first selected option
                              if (set.size === 1) {
                                setTimeout(loadExistingFromFirst, 0);
                              }
                            } else {
                              set.delete(opt.key);
                            }
                            return {
                              ...d,
                              selectedOptionKeys: Array.from(set),
                            };
                          });
                        }}
                      />
                      <span className="text-sm">
                        {opt.label}
                        {opt.hasExistingRule && (
                          <span className="ml-2 text-xs text-teal-600">
                            (has rule)
                          </span>
                        )}
                      </span>
                    </label>
                  );
                })
              )}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700">
              3. Existing rule for this option…
            </label>
            <input
              className="mt-1 w-full border rounded-md px-3 py-2 bg-gray-50"
              readOnly
              value={`${draft.existingAction === "hide" ? "HIDE_OPTIONS_IF" : "SHOW_OPTIONS_IF"}… ${draft.existingMatch.toUpperCase()} of the following options are chosen.`}
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700">
              4. Edit existing controlling option(s)
            </label>
            <div className="mb-2">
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
            <div className="mt-1 w-full border rounded-md min-h-[140px] max-h-56 overflow-auto bg-white">
              {draft.existingControllerSectionIndex === null &&
                draft.selectedOptionKeys.length > 0 && (
                  <div className="text-sm text-gray-500 p-3">
                    Please select a section above to choose controlling options.
                  </div>
                )}
              <div className="py-1">
                {(draft.existingControllerSectionIndex !== null
                  ? controllerOptions(draft.existingControllerSectionIndex)
                  : []
                ).map((o) => {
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
                5. Select the combine rule.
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
                      ...d.controllers,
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
              6–7. Select additional controlling section(s) and option(s)
            </label>
            <div className="space-y-3">
              {draft.controllers.map((c, idx) => (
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
                            const arr = [...next.controllers];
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
                            ? controllerOptions(c.sectionIndex)
                            : []
                          ).map((o) => {
                            const selected = c.optionIds.includes(o.id);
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
                                    const arr = [...next.controllers];
                                    const set = new Set(arr[idx].optionIds);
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
                  {draft.controllers.length > 1 && (
                    <div className="mt-2 text-right">
                      <button
                        type="button"
                        className="text-xs text-red-600 hover:underline"
                        onClick={() =>
                          setDraft((d) => ({
                            ...d,
                            controllers: d.controllers.filter(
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

            {/* Display summary of additional rules */}
            {draft.controllers.filter(
              (c) => c.sectionIndex !== null && c.optionIds.length > 0,
            ).length > 0 && (
              <div className="mt-4 p-4 bg-gray-50 rounded-md">
                <h4 className="font-medium text-gray-700 mb-2">
                  Additional Rules:
                </h4>
                <div className="space-y-2">
                  {draft.controllers
                    .filter(
                      (c) => c.sectionIndex !== null && c.optionIds.length > 0,
                    )
                    .map((controller, index) => {
                      const sectionName =
                        sections[controller.sectionIndex]?.title || "Untitled";
                      return (
                        <div
                          key={index}
                          className="flex items-center justify-between bg-white p-2 rounded border"
                        >
                          <span className="text-sm">
                            <strong>{draft.combineOp}</strong> logic to{" "}
                            <strong>{draft.combineAction}</strong> options when
                            "{sectionName}" ({controller.optionIds.length}{" "}
                            option{controller.optionIds.length !== 1 ? "s" : ""}
                            ) selected
                          </span>
                        </div>
                      );
                    })}
                </div>
              </div>
            )}
          </div>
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
              const { sectionIndex, selectedOptionKeys } = draft;
              setSections((prev) => {
                const next = JSON.parse(JSON.stringify(prev));
                const sec = next[sectionIndex];

                // Apply rule to each selected option
                selectedOptionKeys.forEach((key) => {
                  const [bStr] = key.split(":");
                  const blockIndex = Number(bStr);
                  const blk = sec.blocks[blockIndex];

                  // Build existing rule from edited selections
                  const existingRule = {
                    action: draft.existingAction === "hide" ? "hide" : "show",
                    match: draft.existingMatch,
                    optionIds: [...draft.existingOptionIds],
                  };
                  // Only include controllerSectionIndex if we have one
                  if (draft.existingControllerSectionIndex !== null) {
                    existingRule.controllerSectionIndex =
                      draft.existingControllerSectionIndex;
                  }
                  const newRules = draft.controllers
                    .filter(
                      (c) => c.sectionIndex !== null && c.optionIds.length > 0,
                    )
                    .map((c) => ({
                      action: draft.combineAction === "SHOW" ? "show" : "hide",
                      match: draft.existingMatch,
                      controllerSectionIndex: c.sectionIndex,
                      optionIds: [...c.optionIds],
                    }));
                  const group = {
                    op: draft.combineOp,
                    rules: [existingRule, ...newRules],
                  };
                  delete blk.depRules; // migrate
                  blk.depRulesGroups = [group];
                  sec.blocks[blockIndex] = blk;
                });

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

export default AndOrOptionDependencyModal;
