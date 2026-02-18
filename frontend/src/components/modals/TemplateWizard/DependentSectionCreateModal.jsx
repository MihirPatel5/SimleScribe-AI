import React, { useEffect, useMemo, useState } from "react";
import CustomDropdown from "../../common/CustomDropdown";

const DependentSectionCreateModal = ({
  isOpen,
  sections,
  onClose,
  setSections,
}) => {
  const [draft, setDraft] = useState({
    targetSectionIndex: null,
    action: null,
    match: null,
    // Start with a single empty controlling option for ANY logic.
    // AND groups will be initialized when match === "all" is selected.
    controllingOptions: [{ sectionIndex: null, optionIds: [] }],
    andGroups: undefined,
    search: "",
  });

  // Reset draft to a clean state every time the modal is opened
  useEffect(() => {
    if (isOpen) {
      setDraft({
        targetSectionIndex: null,
        action: null,
        match: null,
        controllingOptions: [{ sectionIndex: null, optionIds: [] }],
        andGroups: undefined,
        search: "",
      });
    }
  }, [isOpen]);

  // Helper to get current controlling options array based on match type
  const getCurrentControllingOptions = () => {
    if (
      draft.match === "all" &&
      Array.isArray(draft.andGroups) &&
      draft.andGroups.length > 0
    ) {
      return draft.andGroups[0].controllingOptions || [];
    }
    return draft.controllingOptions || [];
  };

  // Helper to get all AND groups (for displaying multiple rules)
  const getAllAndGroups = () => {
    if (draft.match === "all" && Array.isArray(draft.andGroups)) {
      return draft.andGroups;
    }
    return [];
  };

  // Helper to update controlling options for a specific AND group
  const updateAndGroupOptions = (groupIndex, updater) => {
    setDraft((d) => {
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
      draft.match === "all" &&
      Array.isArray(draft.andGroups) &&
      draft.andGroups.length > 0
    ) {
      setDraft((d) => {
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
      setDraft((d) => ({
        ...d,
        controllingOptions: updater(d.controllingOptions || []),
      }));
    }
  };

  // Helper function to get options for a specific section
  const getOptionsForSection = (sectionIndex) => {
    const sec = sectionIndex === null ? null : sections[sectionIndex];
    const list = [];
    if (sec && Array.isArray(sec.blocks)) {
      sec.blocks.forEach((blk) => {
        if (
          blk &&
          (blk.type === "selectOne" || blk.type === "selectMultiple") &&
          Array.isArray(blk.options)
        ) {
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
        o.label.toLowerCase().includes((draft.search || "").toLowerCase()) ||
        o.id.toLowerCase().includes((draft.search || "").toLowerCase()),
    );
  };

  // Helper utilities to auto-generate OPTION_IDs similar to CreateDependentOptionBlockModal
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

  const collectExistingOptionIds = () => {
    const ids = new Set();
    try {
      sections.forEach((s) => {
        (s.blocks || []).forEach((b) => {
          if (b?.type === "selectOne" || b?.type === "selectMultiple") {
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
    } catch (error) {
      // Ignore errors when collecting existing option IDs
      console.warn("Error collecting existing option IDs:", error);
    }
    return ids;
  };

  const ensureUniqueId = (base, taken) => {
    if (!base || !taken.has(base)) return base;
    let n = 2;
    let candidate = `${base}${n}`;
    while (taken.has(candidate)) {
      n += 1;
      candidate = `${base}${n}`;
    }
    return candidate;
  };

  const canSave = useMemo(() => {
    // Require a target section, action, and match type to be selected
    if (draft.targetSectionIndex === null || !draft.action || !draft.match) {
      return false;
    }

    // For OPTION type (match === "one"), require exactly one option
    if (draft.match === "one") {
      const controllingOptions = getCurrentControllingOptions();
      const allOptionIds = [];
      controllingOptions.forEach((co) => {
        if (co.optionIds && Array.isArray(co.optionIds)) {
          allOptionIds.push(...co.optionIds);
        }
      });
      return allOptionIds.length === 1;
    }

    // For "include:all" or "exclude:all", check if we have at least one AND group with options
    if (draft.match === "all") {
      const andGroups = draft.andGroups || [];
      if (andGroups.length === 0) return false;

      // Check that at least one group has valid options
      return andGroups.some((group) => {
        const controllingOptions = group.controllingOptions || [];
        if (controllingOptions.length === 0) return false;

        // Check that at least one controlling option has a section and option IDs
        return controllingOptions.some(
          (co) =>
            co.sectionIndex !== null &&
            co.optionIds &&
            Array.isArray(co.optionIds) &&
            co.optionIds.length > 0,
        );
      });
    }

    // For other match types (ANY), use the old single-group logic
    const controllingOptions = draft.controllingOptions || [];
    return (
      controllingOptions.length > 0 &&
      controllingOptions.some(
        (co) =>
          co.sectionIndex !== null && co.optionIds && co.optionIds.length > 0,
      )
    );
  }, [draft]);

  // Collect all option IDs from current draft
  const currentDraftOptionIds = useMemo(() => {
    const ids = new Set();
    if (draft.match === "all" && Array.isArray(draft.andGroups)) {
      draft.andGroups.forEach((group) => {
        (group.controllingOptions || []).forEach((co) => {
          (co.optionIds || []).forEach((id) => ids.add(id));
        });
      });
    } else if (Array.isArray(draft.controllingOptions)) {
      draft.controllingOptions.forEach((co) => {
        (co.optionIds || []).forEach((id) => ids.add(id));
      });
    }
    return Array.from(ids);
  }, [draft]);

  // Check if target section already has any existing rules
  const conflictCheck = useMemo(() => {
    // If no target section, action, or match selected yet, skip conflict checks
    if (draft.targetSectionIndex === null || !draft.action || !draft.match) {
      return { hasConflict: false };
    }

    const targetSec = sections[draft.targetSectionIndex] || {};
    const ruleType = `${draft.action.toUpperCase()}_IF_${draft.match.toUpperCase()}`;
    const isORLogic = draft.match === "any";

    // Collect all existing rules and their option IDs
    let existingRulesList = [];
    const allUsedOptionIds = new Set(); // Track all option IDs used in existing rules

    // Check includeIfAny property (old system - OR logic)
    if (
      Array.isArray(targetSec.includeIfAny) &&
      targetSec.includeIfAny.length > 0
    ) {
      existingRulesList.push({
        type: "INCLUDE_IF_ANY",
        ids: targetSec.includeIfAny,
        source: "includeIfAny",
      });
      targetSec.includeIfAny.forEach((id) => allUsedOptionIds.add(id));
    }

    // Check depRules (new system)
    if (Array.isArray(targetSec.depRules) && targetSec.depRules.length > 0) {
      targetSec.depRules.forEach((rule, index) => {
        const rType = `${rule.action?.toUpperCase() || "UNKNOWN"}_IF_${rule.match?.toUpperCase() || "ANY"}`;
        const ruleIds = rule.optionIds || [];
        existingRulesList.push({
          type: rType,
          ids: ruleIds,
          source: "depRules",
          index: index,
        });
        ruleIds.forEach((id) => allUsedOptionIds.add(id));
      });
    }

    // Check depRulesGroups (grouped rules)
    if (
      Array.isArray(targetSec.depRulesGroups) &&
      targetSec.depRulesGroups.length > 0
    ) {
      targetSec.depRulesGroups.forEach((group, groupIndex) => {
        if (Array.isArray(group.rules)) {
          group.rules.forEach((rule, ruleIndex) => {
            const rType = `${rule.action?.toUpperCase() || "UNKNOWN"}_IF_${rule.match?.toUpperCase() || "ANY"}`;
            const ruleIds = rule.optionIds || [];
            existingRulesList.push({
              type: rType,
              ids: ruleIds,
              source: "depRulesGroups",
              groupIndex: groupIndex,
              ruleIndex: ruleIndex,
            });
            ruleIds.forEach((id) => allUsedOptionIds.add(id));
          });
        }
      });
    }

    // Check if section has existing AND logic (depRulesGroups with match="all")
    const hasExistingANDLogic = existingRulesList.some(
      (r) => r.type.includes("_IF_ALL") || r.source === "depRulesGroups",
    );

    // Check if section has existing OR logic (INCLUDE_IF_ANY or match="any")
    const hasExistingORLogic = existingRulesList.some(
      (r) => r.type === "INCLUDE_IF_ANY" || r.type.includes("_IF_ANY"),
    );

    // Constraint 1: Sections with OR logic (ANY) are locked to a single rule set
    if (hasExistingORLogic) {
      return {
        hasConflict: true,
        conflictType: "or_exists_conflict",
        message:
          "⚠️ Section Locked: This section already has OR logic (SHOW_OPTIONS_IF_ANY). Sections with OR logic cannot have additional rules added from this modal. Please edit the existing rule or remove it first if you want to add complex AND logic.",
      };
    }

    // Constraint 2: If section has AND logic (ALL), only allow adding more AND groups
    if (hasExistingANDLogic && draft.match !== "all") {
      return {
        hasConflict: true,
        conflictType: "and_mixing_conflict",
        message:
          "⚠️ Logic Conflict: This section already has AND logic (SHOW_OPTIONS_IF_ALL). You can only add additional AND (ALL) rules to this section. Please switch the interaction type to ALL (AND Logic) or remove the existing rules first.",
      };
    }

    // Rule 2: Check for duplicate exact rule
    // For AND logic, compare entire set of AND groups
    if (draft.match === "all") {
      // For AND groups, check if the entire set of groups matches an existing set
      const currentGroups = draft.andGroups || [];

      // Build current groups signature - only include groups with valid options
      const currentGroupsSignatures = currentGroups
        .map((group) => {
          const groupOptionIds = [];
          (group.controllingOptions || []).forEach((co) => {
            if (
              co.sectionIndex !== null &&
              co.optionIds &&
              Array.isArray(co.optionIds) &&
              co.optionIds.length > 0
            ) {
              groupOptionIds.push(...co.optionIds);
            }
          });
          // Only return signature if group has valid options
          return groupOptionIds.length > 0
            ? [...groupOptionIds].sort().join(",")
            : null;
        })
        .filter((sig) => sig !== null)
        .sort();

      const currentGroupsSignature = currentGroupsSignatures.join("|");

      // Check against existing depRulesGroups with the same action and match type
      if (
        Array.isArray(targetSec.depRulesGroups) &&
        currentGroupsSignature.length > 0
      ) {
        // Filter groups by action and match type first
        const matchingGroups = targetSec.depRulesGroups.filter((group) => {
          if (Array.isArray(group.rules) && group.rules.length > 0) {
            const rule = group.rules[0];
            return rule.action === draft.action && rule.match === draft.match;
          }
          return false;
        });

        // Build existing groups signature
        const existingGroupsSignatures = matchingGroups
          .map((group) => {
            if (Array.isArray(group.rules) && group.rules.length > 0) {
              const rule = group.rules[0];
              if (Array.isArray(rule.optionIds) && rule.optionIds.length > 0) {
                return [...rule.optionIds].sort().join(",");
              }
            }
            return null;
          })
          .filter((sig) => sig !== null)
          .sort();

        const existingGroupsSignature = existingGroupsSignatures.join("|");

        // Check if entire set matches
        if (
          currentGroupsSignature === existingGroupsSignature &&
          currentGroupsSignature.length > 0
        ) {
          return {
            hasConflict: true,
            conflictType: "duplicate_rule",
            message:
              "⚠️ Duplicate Rule: This exact set of AND groups already exists. Please edit the existing rule instead.",
          };
        }

        // Also check if any individual current group is a duplicate of an existing group
        // This helps catch cases where user is trying to add a duplicate group to existing groups
        const duplicateGroupSignatures = [];
        for (const currentSig of currentGroupsSignatures) {
          if (existingGroupsSignatures.includes(currentSig)) {
            duplicateGroupSignatures.push(currentSig);
          }
        }

        if (duplicateGroupSignatures.length > 0) {
          const duplicateOptionsList = duplicateGroupSignatures
            .map((sig) => `[${sig.replace(/,/g, ", ")}]`)
            .join(", ");
          return {
            hasConflict: true,
            conflictType: "duplicate_rule",
            message: `⚠️ Duplicate Rule: One or more of these AND groups already exist. The following group${duplicateGroupSignatures.length > 1 ? "s" : ""} ${duplicateGroupSignatures.length > 1 ? "are" : "is"} already present: ${duplicateOptionsList}. Please remove the duplicate group${duplicateGroupSignatures.length > 1 ? "s" : ""} or edit the existing rule.`,
          };
        }
      }
    } else {
      // For non-AND logic, check for duplicate exact rule (same action, match, and same option IDs)
      const currentRuleIds = currentDraftOptionIds.sort().join(",");
      const duplicateRule = existingRulesList.find((rule) => {
        if (rule.type !== ruleType) return false;
        const ruleIds = [...(rule.ids || [])].sort().join(",");
        return ruleIds === currentRuleIds;
      });

      if (duplicateRule) {
        return {
          hasConflict: true,
          conflictType: "duplicate_rule",
          message:
            "⚠️ Duplicate Rule: This rule already exists with the same conditions. Please edit the existing rule instead.",
          duplicateRule,
        };
      }
    }

    // Rule 3: Check for duplicate options
    // For AND logic, we allow the same option to appear in different groups (OR logic between groups)
    // So we only check for duplicate options within the same AND group, not across groups
    if (draft.match === "all") {
      // Check for duplicate options within the same AND group
      const currentGroups = draft.andGroups || [];
      for (const group of currentGroups) {
        const groupOptionIds = new Set();
        const duplicatesInGroup = [];

        (group.controllingOptions || []).forEach((co) => {
          if (co.optionIds && Array.isArray(co.optionIds)) {
            co.optionIds.forEach((id) => {
              if (groupOptionIds.has(id)) {
                duplicatesInGroup.push(id);
              } else {
                groupOptionIds.add(id);
              }
            });
          }
        });

        if (duplicatesInGroup.length > 0) {
          return {
            hasConflict: true,
            conflictType: "duplicate_option",
            message: `⚠️ Duplicate Option: The following option${duplicatesInGroup.length > 1 ? "s are" : " is"} used multiple times within the same AND group: ${[...new Set(duplicatesInGroup)].join(", ")}. Each option should appear only once per group.`,
            duplicateOptions: [...new Set(duplicatesInGroup)],
          };
        }
      }
    } else {
      // For non-AND logic, check if any option is already used in an existing rule
      // But only if it would create an exact duplicate (already handled in Rule 2)
      // So we skip this check for non-AND logic to allow flexibility
    }

    return { hasConflict: false };
  }, [
    draft.targetSectionIndex,
    draft.action,
    draft.match,
    draft.andGroups,
    sections,
    currentDraftOptionIds,
  ]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-lg shadow-xl p-6 w-full max-w-3xl max-h-[85vh] overflow-y-auto">
        <h3 className="text-2xl font-bold mb-4">Create Dependent Section</h3>

        {/* Show conflict warning */}
        {conflictCheck.hasConflict && (
          <div className="mb-4 p-3 bg-red-50 border border-red-300 rounded-md">
            <div className="flex items-start">
              <svg
                className="h-5 w-5 text-red-400 mr-2 mt-0.5 flex-shrink-0"
                viewBox="0 0 20 20"
                fill="currentColor"
              >
                <path
                  fillRule="evenodd"
                  d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z"
                  clipRule="evenodd"
                />
              </svg>
              <div className="flex-1">
                <p className="text-sm text-red-800 font-medium">
                  {conflictCheck.conflictType === "or_limit" &&
                    "OR Logic Limit"}
                  {conflictCheck.conflictType === "or_exists_conflict" &&
                    "Section Locked"}
                  {conflictCheck.conflictType === "and_mixing_conflict" &&
                    "Logic Conflict"}
                  {conflictCheck.conflictType === "or_with_and_conflict" &&
                    "Logic Conflict"}
                  {conflictCheck.conflictType === "duplicate_rule" &&
                    "Duplicate Rule"}
                  {conflictCheck.conflictType === "duplicate_option" &&
                    "Duplicate Option"}
                </p>
                <p className="text-sm text-red-700 mt-1">
                  {conflictCheck.message}
                </p>
                {conflictCheck.duplicateOptions &&
                  conflictCheck.duplicateOptions.length > 0 && (
                    <div className="mt-2 text-xs text-red-600 bg-red-100 p-2 rounded">
                      <strong>Conflicting options:</strong>{" "}
                      {conflictCheck.duplicateOptions.join(", ")}
                    </div>
                  )}
              </div>
            </div>
          </div>
        )}

        {/* Show informational message when section has existing logic (but not a conflict) */}
        {!conflictCheck.hasConflict &&
          draft.targetSectionIndex !== null &&
          (() => {
            const targetSec = sections[draft.targetSectionIndex] || {};
            const hasExistingLogic =
              (Array.isArray(targetSec.includeIfAny) &&
                targetSec.includeIfAny.length > 0) ||
              (Array.isArray(targetSec.depRules) &&
                targetSec.depRules.length > 0) ||
              (Array.isArray(targetSec.depRulesGroups) &&
                targetSec.depRulesGroups.length > 0);

            if (hasExistingLogic && draft.match === "all") {
              return (
                <div className="mb-4 p-3 bg-blue-50 border border-blue-300 rounded-md">
                  <div className="flex items-start">
                    <svg
                      className="h-5 w-5 text-blue-400 mr-2 mt-0.5 flex-shrink-0"
                      viewBox="0 0 20 20"
                      fill="currentColor"
                    >
                      <path
                        fillRule="evenodd"
                        d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z"
                        clipRule="evenodd"
                      />
                    </svg>
                    <div className="flex-1">
                      <p className="text-sm text-blue-800 font-medium">
                        ℹ️ Section Already Has Logic
                      </p>
                      <p className="text-sm text-blue-700 mt-1">
                        This section has existing AND logic. You are adding new
                        AND groups (SHOW_OPTIONS_IF_ALL), which will be added
                        alongside the existing AND rules.
                      </p>
                    </div>
                  </div>
                </div>
              );
            }
            return null;
          })()}

        <div className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1">
              1. Control visibility of the section
            </label>
            <CustomDropdown
              className="mt-1"
              value={draft.targetSectionIndex}
              onChange={(value) =>
                setDraft((d) => ({
                  ...d,
                  targetSectionIndex: value,
                }))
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

          {/* Action Type Selector */}
          <div className="mt-3">
            <label className="block text-xs font-medium text-gray-700 mb-1">
              2. Action Type
            </label>
            <div className="flex gap-2">
              <label
                className={`flex-1 flex items-center p-2 border rounded-md cursor-pointer transition-colors ${
                  draft.action === "include"
                    ? "bg-teal-50 border-teal-300 ring-2 ring-teal-500"
                    : "hover:bg-gray-50 border-gray-200"
                }`}
              >
                <input
                  type="radio"
                  name="action-create"
                  value="include"
                  checked={draft.action === "include"}
                  onChange={() => {
                    setDraft((d) => ({
                      ...d,
                      action: "include",
                    }));
                  }}
                  className="mr-3"
                />
                <div className="flex-1">
                  <span
                    className={`font-medium text-sm ${
                      draft.action === "include"
                        ? "text-teal-900"
                        : "text-gray-900"
                    }`}
                  >
                    INCLUDE (SHOW OPTION)
                  </span>
                  <p
                    className={`text-[11px] mt-0.5 ${
                      draft.action === "include"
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
                  draft.action === "exclude"
                    ? "bg-teal-50 border-teal-300 ring-2 ring-teal-500"
                    : "border-gray-200 hover:bg-teal-50"
                }`}
              >
                <input
                  type="radio"
                  name="action-create"
                  value="exclude"
                  checked={draft.action === "exclude"}
                  onChange={() => {
                    setDraft((d) => ({
                      ...d,
                      action: "exclude",
                    }));
                  }}
                  className="mr-3"
                />
                <div className="flex-1">
                  <span
                    className={`font-medium text-sm ${
                      draft.action === "exclude"
                        ? "text-teal-900"
                        : "text-gray-900"
                    }`}
                  >
                    EXCLUDE (HIDE OPTION)
                  </span>
                  <p
                    className={`text-[11px] mt-0.5 ${
                      draft.action === "exclude"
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
              3. How should the controlling options interact?
            </label>
            <div className="flex gap-2">
              <label
                className={`flex-1 flex items-center p-2 border rounded-md cursor-pointer transition-colors ${
                  draft.match === "any"
                    ? "bg-teal-50 border-teal-300 ring-2 ring-teal-500"
                    : "hover:bg-gray-50 border-gray-200"
                }`}
              >
                <input
                  type="radio"
                  name="match-create"
                  value="any"
                  checked={draft.match === "any"}
                  onChange={(e) => {
                    const m = e.target.value;
                    setDraft((d) => {
                      // Initialize structure based on match type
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
                          controllingOptions: undefined, // Clear old structure
                        };
                      } else {
                        return {
                          ...d,
                          match: m,
                          controllingOptions: [
                            { sectionIndex: null, optionIds: [] },
                          ],
                          andGroups: undefined, // Clear new structure
                        };
                      }
                    });
                  }}
                  className="mr-3"
                />
                <div className="flex-1">
                  <span
                    className={`font-medium text-sm ${
                      draft.match === "any" ? "text-teal-900" : "text-gray-900"
                    }`}
                  >
                    ANY (OR Logic)
                  </span>
                  <p
                    className={`text-[9px] mt-0.5 ${
                      draft.match === "any" ? "text-teal-700" : "text-gray-600"
                    }`}
                  >
                    {draft.action === "include"
                      ? "Show if Option A OR Option B is selected"
                      : "Hide if Option A OR Option B is selected"}
                  </p>
                </div>
              </label>

              <label
                className={`flex-1 flex items-center p-2 border rounded-md cursor-pointer transition-colors ${
                  draft.match === "all"
                    ? "bg-teal-50 border-teal-300 ring-2 ring-teal-500"
                    : "hover:bg-gray-50 border-gray-200"
                }`}
              >
                <input
                  type="radio"
                  name="match-create"
                  value="all"
                  checked={draft.match === "all"}
                  onChange={(e) => {
                    const m = e.target.value;
                    setDraft((d) => {
                      // Initialize structure based on match type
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
                          controllingOptions: undefined, // Clear old structure
                        };
                      } else {
                        return {
                          ...d,
                          match: m,
                          controllingOptions: [
                            { sectionIndex: null, optionIds: [] },
                          ],
                          andGroups: undefined, // Clear new structure
                        };
                      }
                    });
                  }}
                  className="mr-3"
                />
                <div className="flex-1">
                  <span
                    className={`font-medium text-sm ${
                      draft.match === "all" ? "text-teal-900" : "text-gray-900"
                    }`}
                  >
                    ALL (AND Logic)
                  </span>
                  <p
                    className={`text-[9px] mt-0.5 whitespace-nowrap ${
                      draft.match === "all" ? "text-teal-700" : "text-gray-600"
                    }`}
                  >
                    {draft.action === "include"
                      ? "Show ONLY if Option A AND Option B are selected"
                      : "Hide ONLY if Option A AND Option B are selected"}
                  </p>
                </div>
              </label>

              <label
                className={`flex-1 flex items-center p-2 border rounded-md cursor-pointer transition-colors ${
                  draft.match === "one"
                    ? "bg-teal-50 border-teal-300 ring-2 ring-teal-500"
                    : "hover:bg-gray-50 border-gray-200"
                }`}
              >
                <input
                  type="radio"
                  name="match-create"
                  value="one"
                  checked={draft.match === "one"}
                  onChange={(e) => {
                    const m = e.target.value;
                    setDraft((d) => {
                      // When switching to OPTION type, limit to one option
                      const currentOptions =
                        d.match === "all"
                          ? d.andGroups?.[0]?.controllingOptions || []
                          : d.controllingOptions || [];
                      const limitedOptions =
                        currentOptions.length > 1
                          ? [currentOptions[0]]
                          : currentOptions.length === 0
                            ? [{ sectionIndex: null, optionIds: [] }]
                            : currentOptions;

                      if (m === "all") {
                        return {
                          ...d,
                          match: m,
                          andGroups: [{ controllingOptions: limitedOptions }],
                          controllingOptions: undefined,
                        };
                      } else {
                        return {
                          ...d,
                          match: m,
                          controllingOptions: limitedOptions,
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
                      draft.match === "one" ? "text-teal-900" : "text-gray-900"
                    }`}
                  >
                    OPTION (Single Logic)
                  </span>
                  <p
                    className={`text-[9px] mt-0.5 ${
                      draft.match === "one" ? "text-teal-700" : "text-gray-600"
                    }`}
                  >
                    {draft.action === "include"
                      ? "Show if the specific option is selected"
                      : "Hide if the specific option is selected"}
                  </p>
                </div>
              </label>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1">
              4. Select controlling options from multiple sections
              {draft.match === "any" && (
                <span className="text-xs text-gray-500 ml-2">
                  (Only one OR rule block allowed per section)
                </span>
              )}
              {draft.match === "all" && (
                <span className="text-xs text-gray-500 ml-2">
                  (Multiple AND rule sets allowed - each set requires ALL
                  options)
                </span>
              )}
            </label>
            <div className="mt-2 space-y-4">
              {/* For AND logic: Show multiple rule groups */}
              {draft.match === "all" &&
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
                            setDraft((d) => {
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
                                    updateAndGroupOptions(
                                      groupIndex,
                                      (options) =>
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
                                  value={draft.search}
                                  onChange={(e) =>
                                    setDraft((d) => ({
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
                                                          const newIds = e
                                                            .target.checked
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
                                {getOptionsForSection(
                                  controllingOption.sectionIndex,
                                ).length === 0 && (
                                  <div className="mt-2 p-2 text-xs rounded border border-amber-200 bg-amber-50 text-amber-800">
                                    No controlling options found with OPTION_ID
                                    in this section. Options must have a unique
                                    OPTION_ID to be used for dependency rules.
                                    <div className="mt-2">
                                      <button
                                        type="button"
                                        className="px-3 py-1 text-xs rounded bg-teal-600 text-white hover:bg-teal-700"
                                        onClick={() => {
                                          const ctrlIdx =
                                            controllingOption.sectionIndex;
                                          if (ctrlIdx === null) return;
                                          setSections((prev) => {
                                            const next = JSON.parse(
                                              JSON.stringify(prev),
                                            );
                                            const taken =
                                              collectExistingOptionIds();
                                            const sec = next[ctrlIdx];
                                            (sec.blocks || []).forEach((b) => {
                                              if (b?.type === "selectOne") {
                                                b.options = (
                                                  b.options || []
                                                ).map((o, oi) => {
                                                  let id = (o.id || "").trim();
                                                  if (!id) {
                                                    const base = toPascalId(
                                                      o.keyword ||
                                                        `Choice${oi + 1}`,
                                                    );
                                                    id = ensureUniqueId(
                                                      base,
                                                      taken,
                                                    );
                                                    taken.add(id);
                                                  }
                                                  return { ...o, id };
                                                });
                                              } else if (b) {
                                                let id = (b.id || "").trim();
                                                if (!id) {
                                                  const base = toPascalId(
                                                    b.keyword || "Option",
                                                  );
                                                  id = ensureUniqueId(
                                                    base,
                                                    taken,
                                                  );
                                                  taken.add(id);
                                                }
                                                b.id = id;
                                              }
                                            });
                                            next[ctrlIdx] = sec;
                                            return next;
                                          });
                                        }}
                                      >
                                        Auto-generate OPTION_IDs for this
                                        section
                                      </button>
                                    </div>
                                  </div>
                                )}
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
              {draft.match === "all" && (
                <button
                  type="button"
                  className="inline-flex items-center px-4 py-2 rounded-md bg-teal-600 text-white hover:bg-teal-700 text-sm font-medium"
                  onClick={() => {
                    setDraft((d) => {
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
              {draft.match !== "all" &&
                getCurrentControllingOptions().map(
                  (controllingOption, index) => (
                    <div
                      key={index}
                      className="p-3 border rounded-md bg-gray-50"
                    >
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
                            value={draft.search}
                            onChange={(e) =>
                              setDraft((d) => ({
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
                                            // For OPTION type, only allow one option total
                                            if (
                                              draft.match === "one" &&
                                              e.target.checked
                                            ) {
                                              // If checking a new option, replace all existing options
                                              updateControllingOptions(
                                                (options) =>
                                                  options.map((co, i) => {
                                                    if (i === index) {
                                                      return {
                                                        ...co,
                                                        optionIds: [o.id], // Only this option
                                                      };
                                                    }
                                                    // Clear other controlling option blocks
                                                    return {
                                                      ...co,
                                                      optionIds: [],
                                                    };
                                                  }),
                                              );
                                            } else {
                                              // Normal behavior for ANY/ALL types
                                              updateControllingOptions(
                                                (options) =>
                                                  options.map((co, i) => {
                                                    if (i === index) {
                                                      const currentIds =
                                                        co.optionIds || [];
                                                      const newIds = e.target
                                                        .checked
                                                        ? [...currentIds, o.id]
                                                        : currentIds.filter(
                                                            (id) => id !== o.id,
                                                          );
                                                      return {
                                                        ...co,
                                                        optionIds: newIds,
                                                      };
                                                    }
                                                    return co;
                                                  }),
                                              );
                                            }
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
                          {getOptionsForSection(controllingOption.sectionIndex)
                            .length === 0 && (
                            <div className="mt-2 p-2 text-xs rounded border border-amber-200 bg-amber-50 text-amber-800">
                              No controlling options found with OPTION_ID in
                              this section. Options must have a unique OPTION_ID
                              to be used for dependency rules.
                              <div className="mt-2">
                                <button
                                  type="button"
                                  className="px-3 py-1 text-xs rounded bg-teal-600 text-white hover:bg-teal-700"
                                  onClick={() => {
                                    const ctrlIdx =
                                      controllingOption.sectionIndex;
                                    if (ctrlIdx === null) return;
                                    setSections((prev) => {
                                      const next = JSON.parse(
                                        JSON.stringify(prev),
                                      );
                                      const taken = collectExistingOptionIds();
                                      const sec = next[ctrlIdx];
                                      (sec.blocks || []).forEach((b) => {
                                        if (b?.type === "selectOne") {
                                          b.options = (b.options || []).map(
                                            (o, oi) => {
                                              let id = (o.id || "").trim();
                                              if (!id) {
                                                const base = toPascalId(
                                                  o.keyword ||
                                                    `Choice${oi + 1}`,
                                                );
                                                id = ensureUniqueId(
                                                  base,
                                                  taken,
                                                );
                                                taken.add(id);
                                              }
                                              return { ...o, id };
                                            },
                                          );
                                        } else if (b) {
                                          let id = (b.id || "").trim();
                                          if (!id) {
                                            const base = toPascalId(
                                              b.keyword || "Option",
                                            );
                                            id = ensureUniqueId(base, taken);
                                            taken.add(id);
                                          }
                                          b.id = id;
                                        }
                                      });
                                      next[ctrlIdx] = sec;
                                      return next;
                                    });
                                  }}
                                >
                                  Auto-generate OPTION_IDs for this section
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  ),
                )}
              {draft.match !== "one" && draft.match !== "all" && (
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
            disabled={!canSave || conflictCheck.hasConflict}
            onClick={() => {
              const { targetSectionIndex, action, match } = draft;

              if (targetSectionIndex === null) return;

              // Get controlling options based on match type
              const controllingOptions = getCurrentControllingOptions();

              // Collect all controlling options from all sections
              const allControllingOptionIds = [];
              const controllingSections = new Set();

              (controllingOptions || []).forEach((controllingOption) => {
                if (
                  controllingOption.sectionIndex !== null &&
                  controllingOption.optionIds &&
                  controllingOption.optionIds.length > 0
                ) {
                  allControllingOptionIds.push(...controllingOption.optionIds);
                  controllingSections.add(controllingOption.sectionIndex);
                }
              });

              // Validate OPTION type - must have exactly one option
              if (match === "one" && allControllingOptionIds.length !== 1) {
                alert(
                  "OPTION type requires exactly one controlling option. Please select only one option.",
                );
                return;
              }

              setSections((prev) => {
                const next = [...prev];
                const sec = next[targetSectionIndex] || {};

                // Special handling for INCLUDE_IF_ANY - use includeIfAny property instead of depRules
                // Only ONE OR rule block allowed per section
                if (action === "include" && match === "any") {
                  // Collect all option IDs from controlling options
                  const allOptionIds = [];
                  (controllingOptions || []).forEach((co) => {
                    if (co.optionIds && co.optionIds.length > 0) {
                      allOptionIds.push(...co.optionIds);
                    }
                  });

                  if (allOptionIds.length > 0) {
                    // Replace existing includeIfAny (only one allowed)
                    next[targetSectionIndex] = {
                      ...sec,
                      includeIfAny: [...allOptionIds],
                      // Remove any depRules with include:any to consolidate
                      depRules: Array.isArray(sec.depRules)
                        ? sec.depRules.filter(
                            (r) =>
                              !(r.action === "include" && r.match === "any"),
                          )
                        : undefined,
                    };
                  }
                } else if (match === "all") {
                  // For AND logic, save multiple groups as depRulesGroups
                  const groups = Array.isArray(sec.depRulesGroups)
                    ? [...sec.depRulesGroups]
                    : [];

                  // Process each AND group
                  (draft.andGroups || []).forEach((group) => {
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
                      const primaryControllerSection =
                        Array.from(groupSections)[0];
                      const rule = {
                        action,
                        match,
                        controllerSectionIndex: primaryControllerSection,
                        optionIds: [...groupOptionIds],
                      };
                      groups.push({ rules: [rule] });
                    }
                  });

                  if (groups.length > 0) {
                    next[targetSectionIndex] = {
                      ...sec,
                      depRulesGroups: groups,
                    };
                  }
                } else {
                  // For other rule types (exclude, OPTION), use depRules
                  const allOptionIds = [];
                  const controllingSections = new Set();

                  (controllingOptions || []).forEach((co) => {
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
                    const primaryControllerSection =
                      Array.from(controllingSections)[0];
                    const rule = {
                      action,
                      match,
                      controllerSectionIndex: primaryControllerSection,
                      optionIds: [...allOptionIds],
                    };
                    const rules = Array.isArray(sec.depRules)
                      ? [...sec.depRules]
                      : [];
                    rules.push(rule);
                    next[targetSectionIndex] = { ...sec, depRules: rules };
                  }
                }

                return next;
              });

              onClose();
            }}
          >
            Save Rule
          </button>
        </div>
      </div>
    </div>
  );
};

export default DependentSectionCreateModal;
