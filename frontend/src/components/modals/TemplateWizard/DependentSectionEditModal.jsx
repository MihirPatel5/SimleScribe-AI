import React, { useEffect, useMemo, useState } from "react";
import { Trash2 } from "lucide-react";
import CustomDropdown from "../../common/CustomDropdown";

// Edit existing section dependency rules: sections[target].depRules
// Allows update or delete of rules.

const DependentSectionEditModal = ({
  isOpen,
  sections,
  onClose,
  setSections,
}) => {
  const [selSectionIndex, setSelSectionIndex] = useState(null);
  const [selRuleIndex, setSelRuleIndex] = useState(null);
  // Track where the selected rule comes from so we can write back correctly
  const [selRuleMeta, setSelRuleMeta] = useState(null); // { source: 'group'|'flat', groupIndex?, ruleIndex? }
  const [successMessage, setSuccessMessage] = useState("");

  const rules = useMemo(() => {
    if (selSectionIndex === null) return [];
    const sec = sections[selSectionIndex] || {};
    const out = [];

    // Include includeIfAny as a virtual rule (old system)
    if (Array.isArray(sec.includeIfAny) && sec.includeIfAny.length) {
      out.push({
        source: "includeIfAny",
        rule: {
          action: null,
          match: null,
          controllerSectionIndex: null,
          optionIds: sec.includeIfAny,
        },
      });
    }

    // Prefer grouped rules if present (as produced by DSL parsing)
    if (Array.isArray(sec.depRulesGroups) && sec.depRulesGroups.length) {
      sec.depRulesGroups.forEach((g, gi) => {
        const rs = Array.isArray(g?.rules) ? g.rules : [];
        rs.forEach((r, ri) => {
          out.push({
            source: "group",
            groupIndex: gi,
            ruleIndex: ri,
            rule: r,
          });
        });
      });
    }
    // Also include flat rules if any (backward compatibility)
    if (Array.isArray(sec.depRules) && sec.depRules.length) {
      sec.depRules.forEach((r, ri) => {
        out.push({ source: "flat", ruleIndex: ri, rule: r });
      });
    }
    return out;
  }, [sections, selSectionIndex]);

  const [editor, setEditor] = useState({
    action: null,
    match: null,
    controllingOptions: [{ sectionIndex: null, optionIds: [] }], // Array of { sectionIndex, optionIds } objects
    andGroups: undefined,
    search: "",
  });

  // Helper function to get options for a specific section
  const getOptionsForSection = (sectionIndex) => {
    const sec = sectionIndex === null ? null : sections[sectionIndex];
    const list = [];
    if (sec && Array.isArray(sec.blocks)) {
      sec.blocks.forEach((blk) => {
        if (blk && blk.type === "selectOne" && Array.isArray(blk.options)) {
          blk.options.forEach((opt) => {
            const id = (opt?.id || "").trim();
            if (id) list.push({ id, label: opt.keyword || id });
          });
        } else if (blk && blk.type === "option") {
          const id = (blk.id || "").trim();
          if (id) list.push({ id, label: blk.keyword || id });
        }
      });
    }
    return list.filter(
      (o) =>
        o.label.toLowerCase().includes((editor.search || "").toLowerCase()) ||
        o.id.toLowerCase().includes((editor.search || "").toLowerCase()),
    );
  };

  const loadRule = (i) => {
    const item = rules[i] || {};
    const r = item.rule || {};
    const normalizedMatch = r?.match || "any";
    setSelRuleIndex(i);
    setSelRuleMeta({
      source: item.source,
      groupIndex: item.groupIndex,
      ruleIndex: item.ruleIndex,
    });

    // Convert loaded rule to controllingOptions format
    // Group option IDs by their source sections
    const controllingOptionsMap = new Map(); // sectionIndex -> optionIds[]

    if (Array.isArray(r?.optionIds) && r.optionIds.length > 0) {
      r.optionIds.forEach((optId) => {
        sections.forEach((sec, secIdx) => {
          if (sec && Array.isArray(sec.blocks)) {
            sec.blocks.forEach((blk) => {
              let hasOption = false;
              if (blk && blk.type === "selectOne") {
                hasOption = (blk.options || []).some(
                  (opt) => opt?.id?.trim() === optId,
                );
              } else if (blk && blk.type === "option") {
                hasOption = blk.id?.trim() === optId;
              }
              if (hasOption) {
                if (!controllingOptionsMap.has(secIdx)) {
                  controllingOptionsMap.set(secIdx, []);
                }
                if (!controllingOptionsMap.get(secIdx).includes(optId)) {
                  controllingOptionsMap.get(secIdx).push(optId);
                }
              }
            });
          }
        });
      });
    }

    // Convert Map to array format
    const controllingOptions = Array.from(controllingOptionsMap.entries()).map(
      ([sectionIndex, optionIds]) => ({
        sectionIndex,
        optionIds,
      }),
    );

    // If no options found, start with one empty box
    if (controllingOptions.length === 0) {
      controllingOptions.push({ sectionIndex: null, optionIds: [] });
    }

    setEditor({
      action: r?.action === "exclude" ? "exclude" : "include",
      match: normalizedMatch,
      controllingOptions:
        normalizedMatch === "all" ? undefined : controllingOptions,
      andGroups:
        normalizedMatch === "all" ? [{ controllingOptions }] : undefined,
      search: "",
    });
  };

  // Auto-select the first rule when a section is chosen or rules load
  useEffect(() => {
    if (selSectionIndex !== null && rules.length > 0 && selRuleIndex === null) {
      loadRule(0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selSectionIndex, rules]);

  // Reset state when modal opens
  useEffect(() => {
    if (isOpen) {
      // Reset to initial state when modal opens
      setSelSectionIndex(null);
      setSelRuleIndex(null);
      setSelRuleMeta(null);
      setEditor({
        action: null,
        match: null,
        controllingOptions: [{ sectionIndex: null, optionIds: [] }],
        andGroups: undefined,
        search: "",
      });
      setSuccessMessage("");
    }
  }, [isOpen]);

  const canSave = useMemo(() => {
    if (selSectionIndex === null || selRuleIndex === null) {
      return false;
    }

    if (editor.match === "all") {
      // For ALL logic, check if any group has at least one option
      return (editor.andGroups || []).some((group) =>
        (group.controllingOptions || []).some(
          (co) =>
            co.sectionIndex !== null && co.optionIds && co.optionIds.length > 0,
        ),
      );
    }

    // Check if we have at least one controlling option with options selected
    const hasOptions = (editor.controllingOptions || []).some(
      (co) =>
        co.sectionIndex !== null && co.optionIds && co.optionIds.length > 0,
    );

    if (!hasOptions) return false;

    // For OPTION type, must have exactly one option total
    if (editor.match === "one") {
      const allOptionIds = [];
      (editor.controllingOptions || []).forEach((co) => {
        if (co.optionIds && co.optionIds.length > 0) {
          allOptionIds.push(...co.optionIds);
        }
      });
      return allOptionIds.length === 1;
    }

    return true;
  }, [
    selSectionIndex,
    selRuleIndex,
    editor.controllingOptions,
    editor.andGroups,
    editor.match,
  ]);

  // Delete rule function
  const deleteRule = (ruleIndex) => {
    const item = rules[ruleIndex];
    if (!item) return;

    setSections((prev) => {
      const next = JSON.parse(JSON.stringify(prev));
      const sec = next[selSectionIndex];

      if (item.source === "includeIfAny") {
        // Delete includeIfAny property
        delete sec.includeIfAny;
      } else if (item.source === "group" && Array.isArray(sec.depRulesGroups)) {
        const group = sec.depRulesGroups[item.groupIndex];
        if (group && Array.isArray(group.rules)) {
          group.rules.splice(item.ruleIndex, 1);
          // Remove empty groups
          if (group.rules.length === 0) {
            sec.depRulesGroups.splice(item.groupIndex, 1);
          }
        }
      } else if (item.source === "flat" && Array.isArray(sec.depRules)) {
        sec.depRules.splice(item.ruleIndex, 1);
        if (sec.depRules.length === 0) {
          delete sec.depRules;
        }
      }

      next[selSectionIndex] = sec;
      return next;
    });

    // Reset selection if we deleted the currently selected rule
    if (ruleIndex === selRuleIndex) {
      setSelRuleIndex(null);
      setSelRuleMeta(null);
      setEditor({
        action: null,
        match: null,
        controllerSectionIndex: null,
        optionIds: [],
        search: "",
      });
    }
  };

  // Helper to get current controlling options array based on match type
  const getCurrentControllingOptions = () => {
    if (
      editor.match === "all" &&
      Array.isArray(editor.andGroups) &&
      editor.andGroups.length > 0
    ) {
      return editor.andGroups[0].controllingOptions || [];
    }
    return editor.controllingOptions || [];
  };

  // Helper to get all AND groups
  const getAllAndGroups = () => {
    if (editor.match === "all" && Array.isArray(editor.andGroups)) {
      return editor.andGroups;
    }
    return [];
  };

  // Helper to update controlling options for a specific AND group
  const updateAndGroupOptions = (groupIndex, updater) => {
    setEditor((d) => {
      const newGroups = [...(d.andGroups || [])];
      if (newGroups[groupIndex]) {
        newGroups[groupIndex] = {
          ...newGroups[groupIndex],
          controllingOptions: updater(
            newGroups[groupIndex].controllingOptions || [],
          ),
        };
      }
      return { ...d, andGroups: newGroups };
    });
  };

  // Helper to update controlling options based on match type
  const updateControllingOptions = (updater) => {
    if (
      editor.match === "all" &&
      Array.isArray(editor.andGroups) &&
      editor.andGroups.length > 0
    ) {
      setEditor((d) => {
        const newGroups = [...(d.andGroups || [])];
        if (newGroups.length > 0) {
          newGroups[0] = {
            ...newGroups[0],
            controllingOptions: updater(newGroups[0].controllingOptions || []),
          };
        }
        return { ...d, andGroups: newGroups };
      });
    } else {
      setEditor((d) => ({
        ...d,
        controllingOptions: updater(d.controllingOptions || []),
      }));
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-lg shadow-xl p-6 w-full max-w-4xl max-h-[85vh] overflow-y-auto">
        <h3 className="text-2xl font-bold mb-4">Edit Dependent Section</h3>

        {/* Success Message */}
        {successMessage && (
          <div className="mb-4 p-3 bg-green-100 border border-green-400 text-green-700 rounded">
            {successMessage}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700">
              1. Select Section
            </label>
            <CustomDropdown
              className="mt-1"
              value={selSectionIndex}
              onChange={(value) => {
                setSelSectionIndex(value);
                setSelRuleIndex(null);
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
          <div className="md:col-span-2">
            <label className="block text-sm font-medium text-gray-700 mb-1">
              2. Existing Rules
            </label>
            <div className="max-h-48 overflow-auto border rounded p-2 bg-white">
              {rules.length === 0 ? (
                <div className="text-xs text-gray-500">
                  No rules found for this section.
                </div>
              ) : (
                rules.map((item, i) => {
                  const r = item.rule || {};

                  // Find all sections that contain the option IDs in this rule
                  const sectionsInvolved = new Map(); // sectionIndex -> optionIds[]
                  if (Array.isArray(r.optionIds)) {
                    r.optionIds.forEach((optId) => {
                      sections.forEach((sec, secIdx) => {
                        if (sec && Array.isArray(sec.blocks)) {
                          sec.blocks.forEach((blk) => {
                            let hasOption = false;
                            if (blk && blk.type === "selectOne") {
                              hasOption = (blk.options || []).some(
                                (opt) => opt?.id?.trim() === optId,
                              );
                            } else if (blk && blk.type === "option") {
                              hasOption = blk.id?.trim() === optId;
                            }
                            if (hasOption) {
                              if (!sectionsInvolved.has(secIdx)) {
                                sectionsInvolved.set(secIdx, []);
                              }
                              sectionsInvolved.get(secIdx).push(optId);
                            }
                          });
                        }
                      });
                    });
                  }

                  // Build display text for sections
                  let controllerLabel = "-";
                  if (sectionsInvolved.size === 1) {
                    // Single section
                    const secIdx = Array.from(sectionsInvolved.keys())[0];
                    const sec = sections[secIdx];
                    controllerLabel = `${sec?.title || sec?.id || `#${secIdx}`}`;
                  } else if (sectionsInvolved.size > 1) {
                    // Multiple sections
                    const sectionLabels = Array.from(
                      sectionsInvolved.keys(),
                    ).map((secIdx) => {
                      const sec = sections[secIdx];
                      return sec?.title || sec?.id || `#${secIdx}`;
                    });
                    controllerLabel = sectionLabels.join(", ");
                  }

                  // Show effective match label
                  const effectiveMatch =
                    (r?.match || "any").toUpperCase() === "ALL"
                      ? "ALL"
                      : r?.match === "one"
                        ? "OPTION"
                        : "ANY";
                  const isExclude = r.action === "exclude";
                  return (
                    <div
                      key={i}
                      className={`mb-1 last:mb-0 px-2 py-1 rounded border ${
                        selRuleIndex === i
                          ? isExclude
                            ? "bg-teal-50 border-teal-300 ring-2 ring-teal-500"
                            : "bg-teal-50 border-teal-300 ring-2 ring-teal-500"
                          : isExclude
                            ? "bg-teal-50 border-teal-200 hover:bg-teal-100"
                            : "bg-white border-gray-200 hover:bg-gray-50"
                      } flex items-center justify-between`}
                    >
                      <button
                        type="button"
                        className="text-left text-sm flex-1"
                        onClick={() => loadRule(i)}
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className={`font-semibold ${
                              isExclude ? "text-teal-800" : "text-teal-800"
                            }`}
                          >
                            {isExclude ? "EXCLUDE" : "INCLUDE"} IF{" "}
                            {effectiveMatch}
                          </span>
                        </div>
                        <div className="text-xs text-gray-600 mt-1">
                          from section{sectionsInvolved.size > 1 ? "s" : ""}{" "}
                          {controllerLabel}: [
                          {Array.isArray(r.optionIds)
                            ? r.optionIds.join(", ")
                            : ""}
                          ]
                        </div>
                      </button>
                      <button
                        type="button"
                        className="ml-2 p-1 text-red-500 hover:text-red-700 hover:bg-red-50 rounded"
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteRule(i);
                          setSuccessMessage("Rule deleted successfully!");
                          setTimeout(() => setSuccessMessage(""), 3000);
                        }}
                        title="Delete rule"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* Action Type Selector */}
        <div className="mt-3">
          <label className="block text-xs font-medium text-gray-700 mb-1">
            3. Action Type
          </label>
          <div className="flex gap-2">
            <label
              className={`flex-1 flex items-center p-2 border rounded-md cursor-pointer transition-colors ${
                editor.action === "include"
                  ? "bg-teal-50 border-teal-300 ring-2 ring-teal-500"
                  : "hover:bg-gray-50 border-gray-200"
              }`}
            >
              <input
                type="radio"
                name={`action-${selRuleIndex}`}
                value="include"
                checked={editor.action === "include"}
                onChange={() => setEditor((d) => ({ ...d, action: "include" }))}
                className="mr-3"
              />
              <div className="flex-1">
                <span
                  className={`font-medium text-sm ${
                    editor.action === "include"
                      ? "text-teal-900"
                      : "text-gray-900"
                  }`}
                >
                  INCLUDE (SHOW OPTION)
                </span>
                <p
                  className={`text-[11px] mt-0.5 ${
                    editor.action === "include"
                      ? "text-teal-700"
                      : "text-gray-600"
                  }`}
                >
                  Show section when conditions are met
                </p>
              </div>
            </label>
            <label
              className={`flex-1 flex items-center p-2 border-2 rounded-md cursor-pointer transition-colors ${
                editor.action === "exclude"
                  ? "bg-teal-50 border-teal-300 ring-2 ring-teal-500"
                  : "border-gray-200 hover:bg-teal-50"
              }`}
            >
              <input
                type="radio"
                name={`action-${selRuleIndex}`}
                value="exclude"
                checked={editor.action === "exclude"}
                onChange={() => setEditor((d) => ({ ...d, action: "exclude" }))}
                className="mr-3"
              />
              <div className="flex-1">
                <span
                  className={`font-medium text-sm ${
                    editor.action === "exclude"
                      ? "text-teal-900"
                      : "text-gray-900"
                  }`}
                >
                  EXCLUDE (HIDE OPTION)
                </span>
                <p
                  className={`text-[11px] mt-0.5 ${
                    editor.action === "exclude"
                      ? "text-teal-700"
                      : "text-gray-600"
                  }`}
                >
                  Hide section when conditions are met
                </p>
              </div>
            </label>
          </div>
        </div>

        {/* Match Type Selector */}
        <div className="mt-3">
          <label className="block text-xs font-medium text-gray-700 mb-1">
            4. How should the controlling options interact?
          </label>
          <div className="flex gap-2">
            <label
              className={`flex-1 flex items-center p-2 border rounded-md cursor-pointer transition-colors ${
                editor.match === "any"
                  ? "bg-teal-50 border-teal-300 ring-2 ring-teal-500"
                  : "hover:bg-gray-50 border-gray-200"
              }`}
            >
              <input
                type="radio"
                name={`match-${selRuleIndex}`}
                value="any"
                checked={editor.match === "any"}
                onChange={(e) => {
                  const m = e.target.value;
                  setEditor((d) => {
                    if (m === "all") {
                      return {
                        ...d,
                        match: m,
                        andGroups: [
                          {
                            controllingOptions: [
                              { sectionIndex: null, optionIds: [] },
                            ],
                          },
                        ],
                        controllingOptions: undefined,
                      };
                    } else {
                      return {
                        ...d,
                        match: m,
                        controllingOptions: [
                          { sectionIndex: null, optionIds: [] },
                        ],
                        andGroups: undefined,
                      };
                    }
                  });
                }}
                className="mr-3"
              />
              <div className="flex-1">
                <span
                  className={`font-medium text-sm ${
                    editor.match === "any" ? "text-teal-900" : "text-gray-900"
                  }`}
                >
                  ANY (OR Logic)
                </span>
                <p
                  className={`text-[9px] mt-0.5 ${
                    editor.match === "any" ? "text-teal-700" : "text-gray-600"
                  }`}
                >
                  {editor.action === "include"
                    ? "Show if Option A OR Option B is selected"
                    : "Hide if Option A OR Option B is selected"}
                </p>
              </div>
            </label>

            <label
              className={`flex-1 flex items-center p-2 border rounded-md cursor-pointer transition-colors ${
                editor.match === "all"
                  ? "bg-teal-50 border-teal-300 ring-2 ring-teal-500"
                  : "hover:bg-gray-50 border-gray-200"
              }`}
            >
              <input
                type="radio"
                name={`match-${selRuleIndex}`}
                value="all"
                checked={editor.match === "all"}
                onChange={(e) => {
                  const m = e.target.value;
                  setEditor((d) => {
                    if (m === "all") {
                      return {
                        ...d,
                        match: m,
                        andGroups: [
                          {
                            controllingOptions: [
                              { sectionIndex: null, optionIds: [] },
                            ],
                          },
                        ],
                        controllingOptions: undefined,
                      };
                    } else {
                      return {
                        ...d,
                        match: m,
                        controllingOptions: [
                          { sectionIndex: null, optionIds: [] },
                        ],
                        andGroups: undefined,
                      };
                    }
                  });
                }}
                className="mr-3"
              />
              <div className="flex-1">
                <span
                  className={`font-medium text-sm ${
                    editor.match === "all" ? "text-teal-900" : "text-gray-900"
                  }`}
                >
                  ALL (AND Logic)
                </span>
                <p
                  className={`text-[9px] mt-0.5 ${
                    editor.match === "all" ? "text-teal-700" : "text-gray-600"
                  }`}
                >
                  {editor.action === "include"
                    ? "Show ONLY if Option A AND Option B are selected"
                    : "Hide ONLY if Option A AND Option B are selected"}
                </p>
              </div>
            </label>

            <label
              className={`flex-1 flex items-center p-2 border rounded-md cursor-pointer transition-colors ${
                editor.match === "one"
                  ? "bg-teal-50 border-teal-300 ring-2 ring-teal-500"
                  : "hover:bg-gray-50 border-gray-200"
              }`}
            >
              <input
                type="radio"
                name={`match-${selRuleIndex}`}
                value="one"
                checked={editor.match === "one"}
                onChange={(e) => {
                  setEditor((d) => {
                    // When switching to OPTION type, limit to one option
                    const options = d.controllingOptions || [];
                    const limitedOptions =
                      options.length > 1 ? [options[0]] : options;
                    return {
                      ...d,
                      match: e.target.value,
                      controllingOptions: limitedOptions,
                    };
                  });
                }}
                className="mr-3"
              />
              <div className="flex-1">
                <span
                  className={`font-medium text-sm ${
                    editor.match === "one" ? "text-teal-900" : "text-gray-900"
                  }`}
                >
                  OPTION (Single Logic)
                </span>
                <p
                  className={`text-[9px] mt-0.5 ${
                    editor.match === "one" ? "text-teal-700" : "text-gray-600"
                  }`}
                >
                  {editor.action === "include"
                    ? "Show if the specific option is selected"
                    : "Hide if the specific option is selected"}
                </p>
              </div>
            </label>
          </div>
        </div>

        <div className="mt-4">
          <label className="block text-sm font-medium text-gray-700">
            5. Select controlling options from multiple sections
          </label>
          <div className="mt-2 space-y-4">
            {/* For AND logic: Show multiple rule groups */}
            {editor.match === "all" &&
              getAllAndGroups().map((group, groupIndex) => (
                <div
                  key={groupIndex}
                  className="border-2 border-teal-200 rounded-lg p-4 bg-teal-50/30"
                >
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-sm font-semibold text-teal-900">
                      Rule {groupIndex + 1} (AND Group)
                    </span>
                    {getAllAndGroups().length > 1 && (
                      <button
                        type="button"
                        className="text-red-600 hover:text-red-800 text-sm font-medium"
                        onClick={() => {
                          setEditor((d) => {
                            const newGroups = [...(d.andGroups || [])];
                            newGroups.splice(groupIndex, 1);
                            return {
                              ...d,
                              andGroups:
                                newGroups.length > 0
                                  ? newGroups
                                  : [
                                      {
                                        controllingOptions: [
                                          {
                                            sectionIndex: null,
                                            optionIds: [],
                                          },
                                        ],
                                      },
                                    ],
                            };
                          });
                        }}
                      >
                        Remove Rule
                      </button>
                    )}
                  </div>
                  <div className="space-y-3">
                    {(group.controllingOptions || []).map(
                      (controllingOption, optionIndex) => (
                        <div
                          key={optionIndex}
                          className="p-3 border rounded-md bg-gray-50"
                        >
                          <div className="flex items-center justify-between mb-2">
                            <span className="text-sm font-medium">
                              Controlling Option {optionIndex + 1}
                            </span>
                            <button
                              type="button"
                              className="text-red-600 hover:text-red-800 text-sm"
                              onClick={() => {
                                updateAndGroupOptions(groupIndex, (options) =>
                                  options.filter((_, i) => i !== optionIndex),
                                );
                              }}
                            >
                              Remove
                            </button>
                          </div>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            <div>
                              <label className="block text-xs text-gray-600">
                                Section
                              </label>
                              <CustomDropdown
                                className="text-sm"
                                value={controllingOption.sectionIndex}
                                onChange={(value) => {
                                  updateAndGroupOptions(groupIndex, (options) =>
                                    options.map((co, i) =>
                                      i === optionIndex
                                        ? {
                                            ...co,
                                            sectionIndex: value,
                                            optionIds: [],
                                          }
                                        : co,
                                    ),
                                  );
                                }}
                                options={sections.map((s, i) => ({
                                  value: i,
                                  label: `${s.title || "Untitled"} (${s.id || ""})`,
                                }))}
                                placeholder="Select section..."
                                showMaxItems={5}
                                showSearch={true}
                              />
                            </div>
                            <div>
                              <label className="block text-xs text-gray-600">
                                Options
                              </label>
                              <div className="text-xs text-gray-500">
                                {controllingOption.optionIds?.length || 0}{" "}
                                selected
                              </div>
                            </div>
                          </div>
                          {controllingOption.sectionIndex !== null && (
                            <div className="mt-2">
                              <div className="text-xs text-gray-600 mb-1">
                                Search and select options:
                              </div>
                              <input
                                className="w-full text-xs border rounded px-2 py-1 mb-2"
                                placeholder="Search options..."
                                value={editor.search}
                                onChange={(e) =>
                                  setEditor((d) => ({
                                    ...d,
                                    search: e.target.value,
                                  }))
                                }
                              />
                              <div className="max-h-32 overflow-auto border rounded p-2 bg-white">
                                {(() => {
                                  const options = getOptionsForSection(
                                    controllingOption.sectionIndex,
                                  );
                                  return options.length === 0 ? (
                                    <div className="text-xs text-gray-400">
                                      No options available
                                    </div>
                                  ) : (
                                    <div className="space-y-1">
                                      {options.map((o) => {
                                        const selected =
                                          controllingOption.optionIds?.includes(
                                            o.id,
                                          ) || false;
                                        return (
                                          <label
                                            key={o.id}
                                            className="flex items-center gap-2 text-xs"
                                          >
                                            <input
                                              type="checkbox"
                                              checked={selected}
                                              onChange={(e) => {
                                                updateAndGroupOptions(
                                                  groupIndex,
                                                  (options) =>
                                                    options.map((co, i) => {
                                                      if (i === optionIndex) {
                                                        const currentIds =
                                                          co.optionIds || [];
                                                        const newIds = e.target
                                                          .checked
                                                          ? [
                                                              ...currentIds,
                                                              o.id,
                                                            ]
                                                          : currentIds.filter(
                                                              (id) =>
                                                                id !== o.id,
                                                            );
                                                        return {
                                                          ...co,
                                                          optionIds: newIds,
                                                        };
                                                      }
                                                      return co;
                                                    }),
                                                );
                                              }}
                                            />
                                            <span>
                                              {o.label} ({o.id})
                                            </span>
                                          </label>
                                        );
                                      })}
                                    </div>
                                  );
                                })()}
                              </div>
                            </div>
                          )}
                        </div>
                      ),
                    )}
                    <button
                      type="button"
                      className="inline-flex items-center text-teal-600 hover:text-teal-700 text-sm font-medium px-0 py-2"
                      onClick={() => {
                        updateAndGroupOptions(groupIndex, (options) => [
                          ...options,
                          { sectionIndex: null, optionIds: [] },
                        ]);
                      }}
                    >
                      + Add Another Option
                    </button>
                  </div>
                </div>
              ))}

            {/* Add Another Rule button for AND logic */}
            {editor.match === "all" && (
              <button
                type="button"
                className="inline-flex items-center px-4 py-2 rounded-md bg-teal-600 text-white hover:bg-teal-700 text-sm font-medium"
                onClick={() => {
                  setEditor((d) => {
                    const newGroups = [...(d.andGroups || [])];
                    newGroups.push({
                      controllingOptions: [
                        { sectionIndex: null, optionIds: [] },
                      ],
                    });
                    return { ...d, andGroups: newGroups };
                  });
                }}
              >
                + Add Another Rule (AND Group)
              </button>
            )}

            {/* For ANY and OPTION logic: Show regular controlling options */}
            {editor.match !== "all" &&
              getCurrentControllingOptions().map((controllingOption, index) => (
                <div key={index} className="p-3 border rounded-md bg-gray-50">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm font-medium">
                      Controlling Option {index + 1}
                    </span>
                    <button
                      type="button"
                      className="text-red-600 hover:text-red-800 text-sm"
                      onClick={() => {
                        updateControllingOptions((options) =>
                          options.filter((_, i) => i !== index),
                        );
                      }}
                    >
                      Remove
                    </button>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs text-gray-600">
                        Section
                      </label>
                      <CustomDropdown
                        className="text-sm"
                        value={controllingOption.sectionIndex}
                        onChange={(value) => {
                          updateControllingOptions((options) =>
                            options.map((co, i) =>
                              i === index
                                ? {
                                    ...co,
                                    sectionIndex: value,
                                    optionIds: [],
                                  }
                                : co,
                            ),
                          );
                        }}
                        options={sections.map((s, i) => ({
                          value: i,
                          label: `${s.title || "Untitled"} (${s.id || ""})`,
                        }))}
                        placeholder="Select section..."
                        showMaxItems={5}
                        showSearch={true}
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-gray-600">
                        Options
                      </label>
                      <div className="text-xs text-gray-500">
                        {controllingOption.optionIds?.length || 0} selected
                      </div>
                    </div>
                  </div>
                  {controllingOption.sectionIndex !== null && (
                    <div className="mt-2">
                      <div className="text-xs text-gray-600 mb-1">
                        Search and select options:
                      </div>
                      <input
                        className="w-full text-xs border rounded px-2 py-1 mb-2"
                        placeholder="Search options..."
                        value={editor.search}
                        onChange={(e) =>
                          setEditor((d) => ({ ...d, search: e.target.value }))
                        }
                      />
                      <div className="max-h-32 overflow-auto border rounded p-2 bg-white">
                        {(() => {
                          const options = getOptionsForSection(
                            controllingOption.sectionIndex,
                          );
                          return options.length === 0 ? (
                            <div className="text-xs text-gray-400">
                              No options available
                            </div>
                          ) : (
                            <div className="space-y-1">
                              {options.map((o) => {
                                const selected =
                                  controllingOption.optionIds?.includes(o.id) ||
                                  false;
                                return (
                                  <label
                                    key={o.id}
                                    className="flex items-center gap-2 text-xs"
                                  >
                                    <input
                                      type="checkbox"
                                      checked={selected}
                                      onChange={(e) => {
                                        updateControllingOptions((options) =>
                                          options.map((co, i) => {
                                            if (i === index) {
                                              // For OPTION type, only allow one option total
                                              if (
                                                editor.match === "one" &&
                                                e.target.checked
                                              ) {
                                                return {
                                                  ...co,
                                                  optionIds: [o.id],
                                                };
                                              }

                                              const currentIds =
                                                co.optionIds || [];
                                              const newIds = e.target.checked
                                                ? [...currentIds, o.id]
                                                : currentIds.filter(
                                                    (id) => id !== o.id,
                                                  );
                                              return {
                                                ...co,
                                                optionIds: newIds,
                                              };
                                            }

                                            // If match="one" and selecting new, clear others
                                            if (
                                              editor.match === "one" &&
                                              e.target.checked
                                            ) {
                                              return { ...co, optionIds: [] };
                                            }

                                            return co;
                                          }),
                                        );
                                      }}
                                    />
                                    <span>
                                      {o.label} ({o.id})
                                    </span>
                                  </label>
                                );
                              })}
                            </div>
                          );
                        })()}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            {editor.match !== "one" && editor.match !== "all" && (
              <button
                type="button"
                className="inline-flex items-center text-teal-600 hover:text-teal-700 text-sm font-medium px-0 py-2"
                onClick={() => {
                  updateControllingOptions((options) => [
                    ...options,
                    { sectionIndex: null, optionIds: [] },
                  ]);
                }}
              >
                + Add Another Option
              </button>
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
              // Validation: OPTION type requires exactly one option
              if (editor.match === "one") {
                const allOptionIds = [];
                (editor.controllingOptions || []).forEach((co) => {
                  if (co.optionIds && co.optionIds.length > 0) {
                    allOptionIds.push(...co.optionIds);
                  }
                });

                if (allOptionIds.length !== 1) {
                  setSuccessMessage("");
                  alert(
                    "OPTION type requires exactly one controlling option. Please select only one option.",
                  );
                  return;
                }
              }

              setSections((prev) => {
                const next = JSON.parse(JSON.stringify(prev));
                const sec = next[selSectionIndex];

                // Remove the old rule from depRules/depRulesGroups
                const item = rules[selRuleIndex];
                if (item.source === "includeIfAny") {
                  delete sec.includeIfAny;
                } else if (
                  item.source === "group" &&
                  Array.isArray(sec.depRulesGroups)
                ) {
                  const group = sec.depRulesGroups[item.groupIndex];
                  if (group && Array.isArray(group.rules)) {
                    group.rules.splice(item.ruleIndex, 1);
                    if (group.rules.length === 0) {
                      sec.depRulesGroups.splice(item.groupIndex, 1);
                    }
                  }
                } else if (
                  item.source === "flat" &&
                  Array.isArray(sec.depRules)
                ) {
                  sec.depRules.splice(item.ruleIndex, 1);
                  if (sec.depRules.length === 0) {
                    delete sec.depRules;
                  }
                }

                // Add the new rule(s)
                if (editor.action === "include" && editor.match === "any") {
                  const allOptionIds = [];
                  (editor.controllingOptions || []).forEach((co) => {
                    if (co.optionIds && co.optionIds.length > 0) {
                      allOptionIds.push(...co.optionIds);
                    }
                  });
                  if (allOptionIds.length > 0) {
                    sec.includeIfAny = [...allOptionIds];
                  }
                } else if (editor.match === "all") {
                  const groups = Array.isArray(sec.depRulesGroups)
                    ? [...sec.depRulesGroups]
                    : [];

                  (editor.andGroups || []).forEach((group) => {
                    const groupOptionIds = [];
                    const groupSections = new Set();
                    (group.controllingOptions || []).forEach((co) => {
                      if (
                        co.sectionIndex !== null &&
                        co.optionIds &&
                        co.optionIds.length > 0
                      ) {
                        groupOptionIds.push(...co.optionIds);
                        groupSections.add(co.sectionIndex);
                      }
                    });

                    if (groupOptionIds.length > 0) {
                      const rule = {
                        action: editor.action,
                        match: "all",
                        controllerSectionIndex: Array.from(groupSections)[0],
                        optionIds: [...groupOptionIds],
                      };
                      groups.push({ rules: [rule] });
                    }
                  });

                  if (groups.length > 0) {
                    sec.depRulesGroups = groups;
                  }
                } else {
                  // Flat rules (exclude, OPTION)
                  const allOptionIds = [];
                  const controllingSections = new Set();
                  (editor.controllingOptions || []).forEach((co) => {
                    if (
                      co.sectionIndex !== null &&
                      co.optionIds &&
                      co.optionIds.length > 0
                    ) {
                      allOptionIds.push(...co.optionIds);
                      controllingSections.add(co.sectionIndex);
                    }
                  });

                  if (allOptionIds.length > 0) {
                    const rule = {
                      action: editor.action,
                      match: editor.match,
                      controllerSectionIndex:
                        Array.from(controllingSections)[0],
                      optionIds: [...allOptionIds],
                    };
                    const rules = Array.isArray(sec.depRules)
                      ? [...sec.depRules]
                      : [];
                    rules.push(rule);
                    sec.depRules = rules;
                  }
                }

                next[selSectionIndex] = sec;
                return next;
              });

              setSuccessMessage("Rule updated successfully!");
              setTimeout(() => {
                setSuccessMessage("");
                onClose();
              }, 2000);
            }}
          >
            Save Changes
          </button>
        </div>
      </div>
    </div>
  );
};

export default DependentSectionEditModal;
