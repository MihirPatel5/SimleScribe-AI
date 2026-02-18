import React, { useMemo, useState, useEffect } from "react";
import CustomDropdown from "../../common/CustomDropdown";

// Create-only UI for SHOW/HIDE_OPTIONS_IF on an option block
// Saves a rule to the chosen block as blk.depRules (flat) with shape:
// { action: 'show'|'hide', match: 'any'|'all'|'one', controllerSectionIndex, optionIds, targetOptionIds }

// Robust rule signature helper for deduplication (consistent with EditDependentOptionBlockModal)
const getRuleSig = (r) => {
  if (!r) return "";
  const action = (r.action || "show").toLowerCase();
  const match = (r.match || "any").toLowerCase();
  const ctrl = r.controllerSectionIndex ?? "null";
  const ids = Array.isArray(r.optionIds)
    ? [...r.optionIds].sort().join(",")
    : "";
  return `${action}_${match}_${ctrl}_${ids}`;
};

const CreateDependentOptionBlockModal = ({
  isOpen,
  sections,
  onClose,
  setSections,
}) => {
  const [draft, setDraft] = useState({
    sectionIndex: null,
    selectedOptionKeys: [], // keys of the dependent options in the chosen section: `${blockIndex}:${optionIndex}` or `${blockIndex}:0` for single option block
    action: null, // hide|show
    match: null, // any|all|one
    // Start with a single empty controlling option for ANY logic.
    // AND groups will be initialized when match === "all" is selected.
    controllingOptions: [{ sectionIndex: null, optionIds: [] }],
    andGroups: undefined,
    search: "",
  });

  // Reset draft state whenever modal opens
  useEffect(() => {
    if (isOpen) {
      setDraft({
        sectionIndex: null,
        selectedOptionKeys: [],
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

  const blocks = useMemo(() => {
    const s = sections[draft.sectionIndex] || {};
    return Array.isArray(s.blocks) ? s.blocks : [];
  }, [sections, draft.sectionIndex]);

  const dependentOptions = useMemo(() => {
    // Flatten all options (selectOne, selectMultiple, and single option blocks) for the selected section
    const items = [];
    blocks.forEach((b, bi) => {
      if (!b) return;
      if (b.type === "selectOne" || b.type === "selectMultiple") {
        (b.options || []).forEach((o, oi) => {
          const id = (o.id || "").trim();
          items.push({
            key: `${bi}:${oi}`,
            blockIndex: bi,
            optionIndex: oi,
            id,
            label: o.keyword || id || `Option #${oi + 1}`,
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
        });
      }
    });
    return items;
  }, [blocks]);

  // Compute the IDs of currently selected dependent options (from the chosen section)
  const selectedDependentIds = useMemo(() => {
    const ids = new Set();
    draft.selectedOptionKeys.forEach((k) => {
      const [biStr, oiStr] = k.split(":");
      const bi = Number(biStr);
      const oi = Number(oiStr);
      const blk = blocks[bi];
      if (blk?.type === "selectOne" || blk?.type === "selectMultiple") {
        const id = (blk.options?.[oi]?.id || "").trim();
        if (id) ids.add(id);
      } else if (blk?.type === "option") {
        const id = (blk.id || "").trim();
        if (id) ids.add(id);
      }
    });
    return ids;
  }, [draft.selectedOptionKeys, blocks]);

  // Helper function to get options for a specific section
  const getOptionsForSection = (sectionIndex) => {
    const sec = sectionIndex === null ? null : sections[sectionIndex];
    const list = [];
    if (sec && Array.isArray(sec.blocks)) {
      sec.blocks.forEach((blk) => {
        if (
          blk &&
          (blk.type === "selectOne" || blk.type === "selectMultiple")
        ) {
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
    // If controlling section is the same as the dependent section, remove any options
    // that are currently selected as dependent targets to avoid self-referencing
    if (sectionIndex === draft.sectionIndex && selectedDependentIds.size > 0) {
      return list.filter((o) => o.id && !selectedDependentIds.has(o.id));
    }
    return list;
  };

  // Helpers to generate globally unique OPTION_IDs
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
      // Ignore errors when collecting option IDs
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

  // Ensure all selected dependent options belong to the same block
  const targetBlockIndex = useMemo(() => {
    if (draft.selectedOptionKeys.length === 0) return null;
    const first = draft.selectedOptionKeys[0];
    const [bi] = first.split(":");
    const allSame = draft.selectedOptionKeys.every(
      (k) => k.split(":")[0] === bi,
    );
    return allSame ? Number(bi) : "mixed";
  }, [draft.selectedOptionKeys]);

  // Removed mixedBlockWarning since we now allow cross-block selection

  // Get current draft option IDs for validation
  const currentDraftOptionIds = useMemo(() => {
    const ids = [];
    if (draft.match === "all" && Array.isArray(draft.andGroups)) {
      (draft.andGroups || []).forEach((group) => {
        (group.controllingOptions || []).forEach((co) => {
          if (co.optionIds && Array.isArray(co.optionIds)) {
            ids.push(...co.optionIds);
          }
        });
      });
    } else {
      (getCurrentControllingOptions() || []).forEach((co) => {
        if (co.optionIds && Array.isArray(co.optionIds)) {
          ids.push(...co.optionIds);
        }
      });
    }
    return ids;
  }, [draft]);

  // Check for conflicts with existing rules
  const conflictCheck = useMemo(() => {
    // If no section, selected options, action, or match selected yet, skip conflict checks
    if (
      draft.sectionIndex === null ||
      draft.selectedOptionKeys.length === 0 ||
      !draft.action ||
      !draft.match
    ) {
      return { hasConflict: false };
    }

    const sec = sections[draft.sectionIndex] || {};
    const ruleType = `${draft.action.toUpperCase()}_IF_${draft.match.toUpperCase()}`;
    const isORLogic = draft.match === "any";

    // Get target option IDs from selectedOptionKeys
    const targetOptionIds = new Set();
    draft.selectedOptionKeys.forEach((k) => {
      const [biStr, oiStr] = k.split(":");
      const bi = Number(biStr);
      const oi = Number(oiStr);
      const blk = blocks[bi];
      if (blk?.type === "selectOne") {
        const id = (blk.options?.[oi]?.id || "").trim();
        if (id) targetOptionIds.add(id);
      } else if (blk?.type === "option") {
        const id = (blk.id || "").trim();
        if (id) targetOptionIds.add(id);
      }
    });

    // Collect all existing rules from target blocks/options
    let existingRulesList = [];
    const allUsedOptionIds = new Set();

    // Check each target block
    draft.selectedOptionKeys.forEach((k) => {
      const [biStr] = k.split(":");
      const bi = Number(biStr);
      const blk = sec.blocks?.[bi];
      if (!blk) return;

      // Check block-level depRules
      if (Array.isArray(blk.depRules) && blk.depRules.length > 0) {
        blk.depRules.forEach((rule) => {
          const rType = `${rule.action?.toUpperCase() || "UNKNOWN"}_IF_${rule.match?.toUpperCase() || "ANY"}`;
          const ruleIds = rule.optionIds || [];
          // Only include if this rule affects any of our target options
          const affectsTarget = rule.targetOptionIds?.some((id) =>
            targetOptionIds.has(id),
          );
          if (affectsTarget) {
            existingRulesList.push({
              type: rType,
              ids: ruleIds,
              source: "block_depRules",
              blockIndex: bi,
            });
            ruleIds.forEach((id) => allUsedOptionIds.add(id));
          }
        });
      }

      // Check block-level depRulesGroups
      if (Array.isArray(blk.depRulesGroups) && blk.depRulesGroups.length > 0) {
        blk.depRulesGroups.forEach((group, groupIndex) => {
          if (Array.isArray(group.rules)) {
            group.rules.forEach((rule) => {
              const rType = `${rule.action?.toUpperCase() || "UNKNOWN"}_IF_${rule.match?.toUpperCase() || "ANY"}`;
              const ruleIds = rule.optionIds || [];
              const affectsTarget = rule.targetOptionIds?.some((id) =>
                targetOptionIds.has(id),
              );
              if (affectsTarget) {
                existingRulesList.push({
                  type: rType,
                  ids: ruleIds,
                  source: "block_depRulesGroups",
                  blockIndex: bi,
                  groupIndex: groupIndex,
                });
                ruleIds.forEach((id) => allUsedOptionIds.add(id));
              }
            });
          }
        });
      }

      // Check option-level depRulesGroups (for SELECT_ONE blocks)
      if (blk.type === "selectOne" && Array.isArray(blk.options)) {
        blk.options.forEach((opt, optIndex) => {
          const optId = (opt.id || "").trim();
          if (!targetOptionIds.has(optId)) return;

          if (
            Array.isArray(opt.depRulesGroups) &&
            opt.depRulesGroups.length > 0
          ) {
            opt.depRulesGroups.forEach((group, groupIndex) => {
              if (Array.isArray(group.rules)) {
                group.rules.forEach((rule) => {
                  const rType = `${rule.action?.toUpperCase() || "UNKNOWN"}_IF_${rule.match?.toUpperCase() || "ANY"}`;
                  const ruleIds = rule.optionIds || [];
                  existingRulesList.push({
                    type: rType,
                    ids: ruleIds,
                    source: "option_depRulesGroups",
                    blockIndex: bi,
                    optionIndex: optIndex,
                    groupIndex: groupIndex,
                  });
                  ruleIds.forEach((id) => allUsedOptionIds.add(id));
                });
              }
            });
          }
        });
      }
    });

    // Rule 1: For OR Logic (ANY) - Only ONE rule block allowed per option
    if (isORLogic) {
      const hasORRule = existingRulesList.some((r) =>
        r.type.includes("_IF_ANY"),
      );
      if (hasORRule) {
        return {
          hasConflict: true,
          conflictType: "or_limit",
          message:
            "⚠️ OR Logic Limit: Only one OR rule block (ANY logic) is allowed per option. The selected option(s) already have an OR rule. Please edit the existing rule or use AND logic instead.",
        };
      }
    }

    // Rule 2: Check for duplicate exact rule
    // For AND logic, compare entire set of AND groups
    if (draft.match === "all") {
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
          return groupOptionIds.length > 0
            ? [...groupOptionIds].sort().join(",")
            : null;
        })
        .filter((sig) => sig !== null)
        .sort();

      const currentGroupsSignature = currentGroupsSignatures.join("|");

      // Check against existing rules with the same action and match type
      if (currentGroupsSignature.length > 0) {
        // Filter existing rules by action and match type
        const matchingRules = existingRulesList.filter(
          (r) => r.type === ruleType,
        );

        // Build existing groups signatures
        const existingGroupsSignatures = matchingRules
          .map((r) => {
            const ruleIds = r.ids || [];
            return ruleIds.length > 0 ? [...ruleIds].sort().join(",") : null;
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
              "⚠️ Duplicate Rule: This exact set of AND groups already exists for the selected option(s). Please edit the existing rule instead.",
          };
        }

        // Also check if any individual current group is a duplicate of an existing group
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
            message: `⚠️ Duplicate Rule: One or more of these AND groups already exist for the selected option(s). The following group${duplicateGroupSignatures.length > 1 ? "s" : ""} ${duplicateGroupSignatures.length > 1 ? "are" : "is"} already present: ${duplicateOptionsList}. Please remove the duplicate group${duplicateGroupSignatures.length > 1 ? "s" : ""} or edit the existing rule.`,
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
            "⚠️ Duplicate Rule: This rule already exists for the selected option(s) with the same conditions. Please edit the existing rule instead.",
          duplicateRule,
        };
      }
    }

    // Rule 3: Check for duplicate options
    // For AND logic, we allow the same option to appear in different groups (OR logic between groups)
    // So we only check for duplicate options within the same AND group, not across groups
    if (draft.match === "all") {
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
    }

    return { hasConflict: false };
  }, [
    draft.sectionIndex,
    draft.selectedOptionKeys,
    draft.action,
    draft.match,
    draft.andGroups,
    sections,
    blocks,
    currentDraftOptionIds,
  ]);

  const canSave = useMemo(() => {
    if (
      draft.sectionIndex === null ||
      draft.selectedOptionKeys.length === 0 ||
      !draft.action ||
      !draft.match
    ) {
      return false;
    }

    // Don't allow saving if there's a conflict
    if (conflictCheck.hasConflict) {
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

    // For AND logic, check if we have at least one AND group with valid options
    if (draft.match === "all") {
      const andGroups = draft.andGroups || [];
      if (andGroups.length === 0) return false;

      return andGroups.some((group) => {
        const controllingOptions = group.controllingOptions || [];
        if (controllingOptions.length === 0) return false;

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
  }, [draft, conflictCheck]);

  // Check if there's an existing rule that would be merged
  const existingRuleToMerge = useMemo(() => {
    if (targetBlockIndex === null || targetBlockIndex === "mixed") return null;
    const blk = blocks[targetBlockIndex];
    if (!blk) return null;
    const rules = Array.isArray(blk.depRules) ? blk.depRules : [];
    return rules.find(
      (r) =>
        r.action === draft.action &&
        r.match === draft.match &&
        r.controllerSectionIndex === draft.controllerSectionIndex,
    );
  }, [
    blocks,
    targetBlockIndex,
    draft.action,
    draft.match,
    draft.controllerSectionIndex,
  ]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-lg shadow-xl p-6 w-full max-w-3xl max-h-[85vh] overflow-y-auto">
        <h3 className="text-2xl font-bold mb-4">
          Create Dependent Option Block
        </h3>

        {/* Validation Error: Mixing Rule Types */}
        {(() => {
          // Strict Validation Logic
          // 1. One rule per option (exception: multiple AND groups for complex logic)
          // 2. No mixing logic types
          // 3. No nesting (enforced by structure, but we validation preventing adding to existing)

          let conflictError = null;
          const currentIsAnd = draft.match === "all";

          for (const k of draft.selectedOptionKeys) {
            const [bStr, oStr] = k.split(":");
            const blockIndex = Number(bStr);
            const optionIndex = Number(oStr);

            const blk =
              sections[draft.sectionIndex] &&
              sections[draft.sectionIndex].blocks
                ? sections[draft.sectionIndex].blocks[blockIndex]
                : null;
            if (!blk) continue;

            const targetOptionId =
              blk.type === "selectOne" &&
              blk.options &&
              blk.options[optionIndex]
                ? blk.options[optionIndex].id
                : blk.type === "option"
                  ? blk.id
                  : null;

            if (!targetOptionId) continue;

            // Collect existing rules for THIS SPECIFIC option
            let existingRules = [];

            // Check block-level depRulesGroups
            if (Array.isArray(blk.depRulesGroups)) {
              blk.depRulesGroups.forEach((g) => {
                if (Array.isArray(g.rules)) {
                  g.rules.forEach((r) => {
                    if (
                      r.targetOptionIds &&
                      r.targetOptionIds.includes(targetOptionId)
                    ) {
                      existingRules.push(r);
                    }
                  });
                }
              });
            }
            // Check block-level depRules (flat)
            if (Array.isArray(blk.depRules)) {
              blk.depRules.forEach((r) => {
                if (
                  r.targetOptionIds &&
                  r.targetOptionIds.includes(targetOptionId)
                ) {
                  existingRules.push(r);
                }
              });
            }
            // Check option-level depRulesGroups
            if (
              blk.type === "selectOne" &&
              blk.options &&
              blk.options[optionIndex]
            ) {
              const opt = blk.options[optionIndex];
              if (Array.isArray(opt.depRulesGroups)) {
                opt.depRulesGroups.forEach((g) => {
                  if (Array.isArray(g.rules)) {
                    existingRules.push(...g.rules);
                  }
                });
              }
              if (Array.isArray(opt.depRules)) {
                existingRules.push(...opt.depRules);
              }
            }
            // Check option-level depRules groups for standalone option block
            if (blk.type === "option" && Array.isArray(blk.depRulesGroups)) {
              blk.depRulesGroups.forEach((g) => {
                if (Array.isArray(g.rules)) {
                  existingRules.push(...g.rules);
                }
              });
            }

            if (existingRules.length > 0) {
              const hasAnyRule = existingRules.some((r) => r.match !== "all"); // ANY or OPTION (treated as ANY-single)
              const hasAndRule = existingRules.some((r) => r.match === "all");

              if (hasAnyRule) {
                // RULE: If ANY exist, NO NEW RULES ALLOWED
                conflictError = (
                  <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-md">
                    <div className="flex items-start gap-2">
                      <svg
                        className="w-5 h-5 text-red-600 mt-0.5"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
                        />
                      </svg>
                      <div className="text-sm text-red-800">
                        <div className="font-bold mb-1">Rule Limit Reached</div>
                        <div>
                          This option already has a visibility condition (OR/ANY
                          type).
                          <strong>Adding another rule is not allowed.</strong>
                          <div className="mt-1">
                            Please edit the existing rule instead.
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                );
                break;
              }

              if (hasAndRule) {
                if (!currentIsAnd) {
                  // RULE: If AND exist, can only add AND (mixing forbidden)
                  conflictError = (
                    <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-md">
                      <div className="flex items-start gap-2">
                        <svg
                          className="w-5 h-5 text-red-600 mt-0.5"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
                          />
                        </svg>
                        <div className="text-sm text-red-800">
                          <div className="font-bold mb-1">
                            Logic Type Conflict
                          </div>
                          <div>
                            This option uses <strong>AND</strong> logic. You
                            cannot mix it with{" "}
                            <strong>
                              {draft.match === "any" ? "OR" : "SINGLE OPTION"}
                            </strong>{" "}
                            logic.
                            <div className="mt-1">
                              Use <strong>ALL (AND Logic)</strong> to add
                              another condition group (Complex Logic), or edit
                              the existing rule.
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                  break;
                }
                // Allowed: Adding another AND rule to existing AND rules (Complex Logic support)
              }
            }
          }

          return conflictError;
        })()}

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
                  {conflictCheck.message}
                </p>
              </div>
            </div>
          </div>
        )}

        <div className="space-y-5">
          <div>
            <label className="block text-sm font-medium text-gray-700">
              1. Control visibility of options in the section.
            </label>
            <CustomDropdown
              className="mt-1"
              value={draft.sectionIndex}
              onChange={(value) =>
                setDraft((d) => ({
                  ...d,
                  sectionIndex: value,
                  selectedOptionKeys: [],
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

          <div>
            <label className="block text-sm font-medium text-gray-700">
              2. Select dependent option(s).
            </label>
            <div className="mt-1 max-h-56 overflow-auto border rounded p-2">
              {dependentOptions.map((opt) => {
                const checked = draft.selectedOptionKeys.includes(opt.key);
                // Allow multi-select across different blocks for conditional logic
                const disabled = false;
                return (
                  <label
                    key={opt.key}
                    className={`flex items-center gap-2 px-2 py-1 rounded ${disabled ? "opacity-50" : "hover:bg-gray-50"}`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={disabled}
                      onChange={(e) => {
                        setDraft((d) => {
                          const set = new Set(d.selectedOptionKeys);
                          if (e.target.checked) set.add(opt.key);
                          else set.delete(opt.key);
                          return { ...d, selectedOptionKeys: Array.from(set) };
                        });
                      }}
                    />
                    <span className="text-sm font-mono">
                      {opt.label} {opt.id ? `(${opt.id})` : ""}
                    </span>
                  </label>
                );
              })}
              {/* Multi-block selection is now allowed for conditional logic */}
            </div>
          </div>

          {/* Action Type Selector */}
          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1">
              3. Action Type
            </label>
            <div className="flex gap-2">
              <label
                className={`flex-1 flex items-center p-2 border rounded-md cursor-pointer transition-colors ${
                  draft.action === "show"
                    ? "bg-teal-50 border-teal-300 ring-2 ring-teal-500"
                    : "hover:bg-gray-50 border-gray-200"
                }`}
              >
                <input
                  type="radio"
                  name="action-option-create"
                  value="show"
                  checked={draft.action === "show"}
                  onChange={() => {
                    setDraft((d) => ({
                      ...d,
                      action: "show",
                    }));
                  }}
                  className="mr-3"
                />
                <div className="flex-1">
                  <span
                    className={`font-medium text-sm ${
                      draft.action === "show"
                        ? "text-teal-900"
                        : "text-gray-900"
                    }`}
                  >
                    SHOW OPTIONS
                  </span>
                  <p
                    className={`text-[11px] mt-0.5 ${
                      draft.action === "show"
                        ? "text-teal-700"
                        : "text-gray-600"
                    }`}
                  >
                    Show options when conditions are met
                  </p>
                </div>
              </label>
              <label
                className={`flex-1 flex items-center p-2 border-2 rounded-md cursor-pointer transition-colors ${
                  draft.action === "hide"
                    ? "bg-teal-50 border-teal-300 ring-2 ring-teal-500"
                    : "border-gray-200 hover:bg-teal-50"
                }`}
              >
                <input
                  type="radio"
                  name="action-option-create"
                  value="hide"
                  checked={draft.action === "hide"}
                  onChange={() => {
                    setDraft((d) => ({
                      ...d,
                      action: "hide",
                    }));
                  }}
                  className="mr-3"
                />
                <div className="flex-1">
                  <span
                    className={`font-medium text-sm ${
                      draft.action === "hide"
                        ? "text-teal-900"
                        : "text-gray-900"
                    }`}
                  >
                    HIDE OPTIONS
                  </span>
                  <p
                    className={`text-[11px] mt-0.5 ${
                      draft.action === "hide"
                        ? "text-teal-700"
                        : "text-gray-600"
                    }`}
                  >
                    Hide options when conditions are met
                  </p>
                </div>
              </label>
            </div>
          </div>

          {/* Match Type Selector */}
          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1">
              4. How should the controlling options interact?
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
                  name="match-option-create"
                  value="any"
                  checked={draft.match === "any"}
                  onChange={(e) => {
                    const m = e.target.value;
                    setDraft((d) => {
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
                    {draft.action === "show"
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
                  name="match-option-create"
                  value="all"
                  checked={draft.match === "all"}
                  onChange={(e) => {
                    const m = e.target.value;
                    setDraft((d) => {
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
                      draft.match === "all" ? "text-teal-900" : "text-gray-900"
                    }`}
                  >
                    ALL (AND Logic)
                  </span>
                  <p
                    className={`text-[9px] mt-0.5 ${
                      draft.match === "all" ? "text-teal-700" : "text-gray-600"
                    }`}
                  >
                    {draft.action === "show"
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
                  name="match-option-create"
                  value="one"
                  checked={draft.match === "one"}
                  onChange={(e) => {
                    const m = e.target.value;
                    setDraft((d) => {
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
                    {draft.action === "show"
                      ? "Show if the specific option is selected"
                      : "Hide if the specific option is selected"}
                  </p>
                </div>
              </label>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1">
              5. Select controlling options from multiple sections
              {draft.match === "any" && (
                <span className="text-xs text-gray-500 ml-2">
                  (Only one OR rule block allowed per option)
                </span>
              )}
              {draft.match === "all" && (
                <span className="text-xs text-gray-500 ml-2">
                  (Multiple AND rule sets allowed - each set requires ALL
                  options)
                </span>
              )}
              {draft.match === "one" && (
                <span className="text-xs text-amber-600 ml-2 font-medium">
                  (OPTION type requires exactly one controlling option)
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
                                              updateControllingOptions(
                                                (options) =>
                                                  options.map((co, i) => {
                                                    if (i === index) {
                                                      return {
                                                        ...co,
                                                        optionIds: [o.id],
                                                      };
                                                    }
                                                    return {
                                                      ...co,
                                                      optionIds: [],
                                                    };
                                                  }),
                                              );
                                            } else {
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
              {draft.match === "one" && (
                <div className="text-xs text-amber-600 italic">
                  OPTION type allows only one controlling option. Remove extra
                  options if needed.
                </div>
              )}
            </div>
          </div>

          {existingRuleToMerge && (
            <div className="p-3 bg-blue-50 border border-blue-200 rounded-md">
              <div className="flex items-start gap-2">
                <svg
                  className="w-5 h-5 text-blue-600 mt-0.5"
                  fill="currentColor"
                  viewBox="0 0 20 20"
                >
                  <path
                    fillRule="evenodd"
                    d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z"
                    clipRule="evenodd"
                  />
                </svg>
                <div className="text-sm text-blue-800">
                  <div className="font-semibold mb-1">
                    Existing rule will be updated
                  </div>
                  <div>
                    The selected options already have a{" "}
                    {draft.action === "show" ? "SHOW" : "HIDE"}_OPTIONS_IF_
                    {draft.match.toUpperCase()} rule. The new controlling
                    options will be added to the existing rule instead of
                    creating a nested one.
                  </div>
                  <div className="mt-2 text-xs">
                    Current controlling options:{" "}
                    {existingRuleToMerge.optionIds?.join(", ") || "none"}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="mt-6 flex justify-end gap-2">
          <button
            className="px-4 py-2 rounded-md bg-white border"
            onClick={() => {
              // Reset state when canceling
              setDraft({
                sectionIndex: null,
                selectedOptionKeys: [],
                action: "hide",
                match: "any",
                controllingOptions: [],
              });
              onClose();
            }}
          >
            Cancel
          </button>
          <button
            className="px-4 py-2 rounded-md bg-teal-600 text-white disabled:opacity-50"
            disabled={
              !canSave ||
              (() => {
                // Also disable if there is a conflict
                let hasAndRules = false;
                let hasAnyRules = false;

                if (draft.selectedOptionKeys.length === 0) return false;

                draft.selectedOptionKeys.forEach((k) => {
                  const [bStr] = k.split(":");
                  const blockIndex = Number(bStr);
                  const blk =
                    sections[draft.sectionIndex] &&
                    sections[draft.sectionIndex].blocks
                      ? sections[draft.sectionIndex].blocks[blockIndex]
                      : {};

                  if (!blk) return;

                  if (Array.isArray(blk.depRulesGroups)) {
                    blk.depRulesGroups.forEach((g) => {
                      if (
                        g.op === "AND" &&
                        g.rules &&
                        g.rules.some((r) => r.match === "all")
                      ) {
                        hasAndRules = true;
                      }
                      if (g.rules && g.rules.some((r) => r.match !== "all")) {
                        hasAnyRules = true;
                      }
                    });
                  }
                  if (Array.isArray(blk.depRules) && blk.depRules.length > 0) {
                    if (blk.depRules.some((r) => r.match !== "all"))
                      hasAnyRules = true;
                    if (blk.depRules.some((r) => r.match === "all"))
                      hasAndRules = true;
                  }

                  if (blk.type === "selectOne" && Array.isArray(blk.options)) {
                    blk.options.forEach((opt) => {
                      if (Array.isArray(opt.depRulesGroups)) {
                        opt.depRulesGroups.forEach((g) => {
                          if (
                            g.op === "AND" &&
                            g.rules &&
                            g.rules.some((r) => r.match === "all")
                          ) {
                            hasAndRules = true;
                          }
                          if (
                            g.rules &&
                            g.rules.some((r) => r.match !== "all")
                          ) {
                            hasAnyRules = true;
                          }
                        });
                      }
                      if (
                        Array.isArray(opt.depRules) &&
                        opt.depRules.length > 0
                      ) {
                        if (opt.depRules.some((r) => r.match !== "all"))
                          hasAnyRules = true;
                        if (opt.depRules.some((r) => r.match === "all"))
                          hasAndRules = true;
                      }
                    });
                  }
                });

                const currentIsAnd = draft.match === "all";
                const currentIsAny = draft.match === "any";

                if (hasAnyRules && currentIsAny) return true;
                if (
                  (hasAndRules && draft.match !== "all") ||
                  (hasAnyRules && currentIsAnd)
                )
                  return true;

                return false;
              })()
            }
            onClick={() => {
              const { sectionIndex } = draft;

              // Group selected options by their block index
              const optionsByBlock = {};
              draft.selectedOptionKeys.forEach((k) => {
                const [bStr] = k.split(":");
                const blockIndex = Number(bStr);
                if (!optionsByBlock[blockIndex]) {
                  optionsByBlock[blockIndex] = [];
                }
                optionsByBlock[blockIndex].push(k);
              });

              setSections((prev) => {
                const next = JSON.parse(JSON.stringify(prev));
                const sec = next[sectionIndex];

                // Iterate over each block that has selected options
                Object.entries(optionsByBlock).forEach(
                  ([blockIndexStr, selectedKeys]) => {
                    const blockIndex = Number(blockIndexStr);
                    const blk = sec.blocks[blockIndex] || {};

                    // Get target IDs for this specific block
                    const targetIds = selectedKeys
                      .map((k) => {
                        const [bi, oi] = k.split(":").map(Number);
                        const block = blocks[bi];
                        if (
                          block?.type === "selectOne" ||
                          block?.type === "selectMultiple"
                        )
                          return (block.options?.[oi]?.id || "").trim();
                        if (block?.type === "option")
                          return (block.id || "").trim();
                        return "";
                      })
                      .filter(Boolean);

                    // Handle AND logic with multiple groups
                    if (
                      draft.match === "all" &&
                      Array.isArray(draft.andGroups)
                    ) {
                      // For AND logic, save to depRulesGroups
                      // First, collect existing groups from block-level
                      const groups = Array.isArray(blk.depRulesGroups)
                        ? [...blk.depRulesGroups]
                        : [];

                      // Also collect existing groups from option-level for the target options
                      // This ensures we don't lose groups that were previously saved
                      const existingOptionGroups = new Map();
                      if (
                        (blk.type === "selectOne" ||
                          blk.type === "selectMultiple") &&
                        Array.isArray(blk.options)
                      ) {
                        blk.options.forEach((opt) => {
                          const optId = (opt.id || "").trim();
                          if (
                            targetIds.includes(optId) &&
                            Array.isArray(opt.depRulesGroups)
                          ) {
                            opt.depRulesGroups.forEach((group) => {
                              if (
                                group.op === "AND" &&
                                Array.isArray(group.rules) &&
                                group.rules.length > 0
                              ) {
                                const rule = group.rules[0];
                                if (
                                  rule.action === draft.action &&
                                  rule.match === draft.match
                                ) {
                                  // Create a signature for this group
                                  const sig = [...(rule.optionIds || [])]
                                    .sort()
                                    .join(",");
                                  if (!existingOptionGroups.has(sig)) {
                                    existingOptionGroups.set(sig, {
                                      op: "AND",
                                      rules: [
                                        {
                                          ...rule,
                                          targetOptionIds: targetIds,
                                        },
                                      ],
                                    });
                                  }
                                }
                              }
                            });
                          }
                        });
                      }

                      // Merge existing option-level groups into block-level groups (avoid duplicates)
                      existingOptionGroups.forEach((group) => {
                        const rule = group.rules[0];
                        const sig = [...(rule.optionIds || [])]
                          .sort()
                          .join(",");
                        const existsInBlock = groups.some((g) => {
                          if (
                            g.op === "AND" &&
                            Array.isArray(g.rules) &&
                            g.rules.length > 0
                          ) {
                            const r = g.rules[0];
                            return (
                              r.action === rule.action &&
                              r.match === rule.match &&
                              [...(r.optionIds || [])].sort().join(",") === sig
                            );
                          }
                          return false;
                        });
                        if (!existsInBlock) {
                          groups.push(group);
                        }
                      });

                      // Also maintain flat block-level depRules so the serializer
                      // can generate multiple SHOW_OPTIONS_IF_ALL wrappers,
                      // one per AND group.
                      const flatRules = Array.isArray(blk.depRules)
                        ? blk.depRules.map((r) => ({ ...r }))
                        : [];

                      // Process each AND group from the draft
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
                            action: draft.action,
                            match: draft.match,
                            controllerSectionIndex: primaryControllerSection,
                            optionIds: [...groupOptionIds],
                            targetOptionIds: targetIds,
                          };

                          // Block-level groups (for option-level propagation)
                          const ruleSig = getRuleSig(rule);
                          const groupExists = groups.some((g) => {
                            if (
                              g.op === "AND" &&
                              Array.isArray(g.rules) &&
                              g.rules.length > 0
                            ) {
                              return getRuleSig(g.rules[0]) === ruleSig;
                            }
                            return false;
                          });

                          if (!groupExists) {
                            groups.push({ op: "AND", rules: [rule] });
                          }

                          // Flat depRules: do NOT merge; keep one rule per AND group
                          const flatExists = flatRules.some(
                            (r) => getRuleSig(r) === getRuleSig(rule),
                          );

                          if (!flatExists) {
                            flatRules.push(rule);
                          }
                        }
                      });

                      if (groups.length > 0 || flatRules.length > 0) {
                        sec.blocks[blockIndex] = {
                          ...blk,
                          depRulesGroups: groups,
                          depRules: flatRules,
                        };
                      }
                    } else {
                      // For non-AND logic, use depRules (flat structure)
                      const rules = Array.isArray(blk.depRules)
                        ? blk.depRules.map((r) => ({ ...r }))
                        : [];

                      // Collect all controlling options from all sections
                      const allControllingOptionIds = [];
                      const controllingSections = new Set();

                      (getCurrentControllingOptions() || []).forEach(
                        (controllingOption) => {
                          if (
                            controllingOption.sectionIndex !== null &&
                            controllingOption.optionIds &&
                            controllingOption.optionIds.length > 0
                          ) {
                            allControllingOptionIds.push(
                              ...controllingOption.optionIds,
                            );
                            controllingSections.add(
                              controllingOption.sectionIndex,
                            );
                          }
                        },
                      );

                      if (allControllingOptionIds.length > 0) {
                        // Do NOT merge with existing rules; always append a new
                        // rule so multiple dependency rules are preserved.
                        const primaryControllerSection =
                          Array.from(controllingSections)[0];

                        rules.push({
                          action: draft.action,
                          match: draft.match,
                          controllerSectionIndex: primaryControllerSection,
                          optionIds: [...allControllingOptionIds],
                          targetOptionIds: targetIds,
                        });
                      }

                      // Update block-level depRules
                      sec.blocks[blockIndex] = { ...blk, depRules: rules };
                    }

                    // IMPORTANT: Also update option-level depRulesGroups for SELECT_ONE and SELECT_MULTIPLE blocks
                    // This ensures proper serialization with sequential (not nested) conditional wrappers
                    if (
                      (blk.type === "selectOne" ||
                        blk.type === "selectMultiple") &&
                      Array.isArray(blk.options)
                    ) {
                      // Get the updated block (which may have been modified above with depRulesGroups)
                      const updatedBlock = sec.blocks[blockIndex] || blk;

                      // Get block-level groups if we saved AND groups
                      let blockLevelGroups = [];
                      if (
                        draft.match === "all" &&
                        Array.isArray(draft.andGroups)
                      ) {
                        blockLevelGroups = Array.isArray(
                          updatedBlock.depRulesGroups,
                        )
                          ? updatedBlock.depRulesGroups
                          : [];
                      }

                      const updatedOptions = (
                        updatedBlock.options ||
                        blk.options ||
                        []
                      ).map((opt) => {
                        const optionId = opt.id;

                        // Check if this option is a target of the new rule
                        const isTarget = targetIds.includes(optionId);

                        if (isTarget) {
                          // Clone the option to avoid mutation
                          const updatedOpt = { ...opt };

                          const existingGroups = Array.isArray(
                            opt.depRulesGroups,
                          )
                            ? opt.depRulesGroups.map((g) => ({
                                ...g,
                                rules: g.rules
                                  ? g.rules.map((r) => ({ ...r }))
                                  : [],
                              }))
                            : [];

                          if (blockLevelGroups.length > 0) {
                            blockLevelGroups.forEach((blockGroup) => {
                              if (
                                blockGroup.op === "AND" &&
                                Array.isArray(blockGroup.rules) &&
                                blockGroup.rules.length > 0
                              ) {
                                const blockRule = blockGroup.rules[0];
                                // Check if this block-level group is for this target option
                                const isForThisOption = Array.isArray(
                                  blockRule.targetOptionIds,
                                )
                                  ? blockRule.targetOptionIds.includes(optionId)
                                  : false;

                                if (isForThisOption) {
                                  // Check if this group already exists in option-level (using getRuleSig)
                                  const exists = existingGroups.some((g) => {
                                    if (
                                      g.op === "AND" &&
                                      Array.isArray(g.rules) &&
                                      g.rules.length > 0
                                    ) {
                                      return (
                                        getRuleSig(g.rules[0]) ===
                                        getRuleSig(blockRule)
                                      );
                                    }
                                    return false;
                                  });

                                  if (!exists) {
                                    // Add the block-level group to option-level (without targetOptionIds)
                                    const newGroup = {
                                      op: "AND",
                                      rules: [
                                        {
                                          action: blockRule.action,
                                          match: blockRule.match,
                                          controllerSectionIndex:
                                            blockRule.controllerSectionIndex,
                                          optionIds: [
                                            ...(blockRule.optionIds || []),
                                          ],
                                        },
                                      ],
                                    };
                                    existingGroups.push(newGroup);
                                  }
                                }
                              }
                            });
                          }

                          updatedOpt.depRulesGroups = existingGroups;

                          if (
                            draft.match === "all" &&
                            Array.isArray(draft.andGroups)
                          ) {
                            // For AND logic, add multiple groups (each group is separate for OR logic)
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

                                // Check if this exact AND group already exists (using getRuleSig)
                                const newRule = {
                                  action: draft.action,
                                  match: draft.match,
                                  controllerSectionIndex:
                                    primaryControllerSection,
                                  optionIds: [...groupOptionIds],
                                };

                                const groupExists =
                                  updatedOpt.depRulesGroups.some((g) => {
                                    if (
                                      g.op !== "AND" ||
                                      !Array.isArray(g.rules) ||
                                      g.rules.length === 0
                                    ) {
                                      return false;
                                    }
                                    return (
                                      getRuleSig(g.rules[0]) ===
                                      getRuleSig(newRule)
                                    );
                                  });

                                if (!groupExists) {
                                  // Create a new AND group for this rule (OR logic between groups)
                                  const newGroup = {
                                    op: "AND",
                                    rules: [
                                      {
                                        action: draft.action,
                                        match: draft.match,
                                        controllerSectionIndex:
                                          primaryControllerSection,
                                        optionIds: [...groupOptionIds],
                                      },
                                    ],
                                  };
                                  updatedOpt.depRulesGroups.push(newGroup);
                                }
                              }
                            });
                          } else {
                            // For non-AND logic, use existing behavior
                            const allControllingOptionIds = [];
                            const controllingSections = new Set();

                            (getCurrentControllingOptions() || []).forEach(
                              (co) => {
                                if (
                                  co.sectionIndex !== null &&
                                  co.optionIds &&
                                  co.optionIds.length > 0
                                ) {
                                  allControllingOptionIds.push(...co.optionIds);
                                  controllingSections.add(co.sectionIndex);
                                }
                              },
                            );

                            if (allControllingOptionIds.length > 0) {
                              // Find or create AND group
                              let andGroup = updatedOpt.depRulesGroups.find(
                                (g) => g.op === "AND",
                              );
                              if (!andGroup) {
                                andGroup = { op: "AND", rules: [] };
                                updatedOpt.depRulesGroups.push(andGroup);
                              }

                              // Check if rule already exists
                              const ruleExists = andGroup.rules.some(
                                (r) =>
                                  r.action === draft.action &&
                                  r.match === draft.match &&
                                  r.controllerSectionIndex ===
                                    (Array.from(controllingSections)[0] ||
                                      null) &&
                                  JSON.stringify(r.optionIds) ===
                                    JSON.stringify(allControllingOptionIds),
                              );

                              if (!ruleExists) {
                                // Add new rule to this option's depRulesGroups
                                // Ensure controllerSectionIndex is explicitly null (not undefined) for consistency
                                const controllerSectionIndex =
                                  controllingSections.size > 0
                                    ? Array.from(controllingSections)[0]
                                    : null;

                                andGroup.rules.push({
                                  action: draft.action,
                                  match: draft.match,
                                  controllerSectionIndex:
                                    controllerSectionIndex,
                                  optionIds: [...allControllingOptionIds],
                                });
                              }
                            }
                          }

                          return updatedOpt;
                        }
                        return opt;
                      });

                      // Update the entire block with the new options array
                      sec.blocks[blockIndex] = {
                        ...updatedBlock,
                        options: updatedOptions,
                      };
                    } else if (blk.type === "option") {
                      const updatedBlock = { ...blk };

                      const existingGroups = Array.isArray(
                        updatedBlock.depRulesGroups,
                      )
                        ? updatedBlock.depRulesGroups.map((g) => ({
                            ...g,
                            rules: g.rules
                              ? g.rules.map((r) => ({ ...r }))
                              : [],
                          }))
                        : [];

                      if (
                        draft.match === "all" &&
                        Array.isArray(draft.andGroups)
                      ) {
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

                            const groupSig = [...groupOptionIds]
                              .sort()
                              .join(",");
                            const groupExists = existingGroups.some((g) => {
                              if (
                                g.op !== "AND" ||
                                !Array.isArray(g.rules) ||
                                g.rules.length === 0
                              ) {
                                return false;
                              }
                              const rule = g.rules[0];
                              const ruleSig = [...(rule.optionIds || [])]
                                .sort()
                                .join(",");
                              return (
                                rule.action === draft.action &&
                                rule.match === draft.match &&
                                rule.controllerSectionIndex ===
                                  primaryControllerSection &&
                                ruleSig === groupSig
                              );
                            });

                            if (!groupExists) {
                              existingGroups.push({
                                op: "AND",
                                rules: [
                                  {
                                    action: draft.action,
                                    match: draft.match,
                                    controllerSectionIndex:
                                      primaryControllerSection,
                                    optionIds: [...groupOptionIds],
                                  },
                                ],
                              });
                            }
                          }
                        });
                      } else {
                        const allControllingOptionIds = [];
                        const controllingSections = new Set();

                        (getCurrentControllingOptions() || []).forEach((co) => {
                          if (
                            co.sectionIndex !== null &&
                            co.optionIds &&
                            co.optionIds.length > 0
                          ) {
                            allControllingOptionIds.push(...co.optionIds);
                            controllingSections.add(co.sectionIndex);
                          }
                        });

                        if (allControllingOptionIds.length > 0) {
                          let andGroup = existingGroups.find(
                            (g) => g.op === "AND",
                          );
                          if (!andGroup) {
                            andGroup = { op: "AND", rules: [] };
                            existingGroups.push(andGroup);
                          }

                          const primaryControllerSection =
                            controllingSections.size > 0
                              ? Array.from(controllingSections)[0]
                              : null;

                          const ruleExists = andGroup.rules.some((r) => {
                            return (
                              r.action === draft.action &&
                              r.match === draft.match &&
                              r.controllerSectionIndex ===
                                primaryControllerSection &&
                              JSON.stringify(r.optionIds) ===
                                JSON.stringify(allControllingOptionIds)
                            );
                          });

                          if (!ruleExists) {
                            andGroup.rules.push({
                              action: draft.action,
                              match: draft.match,
                              controllerSectionIndex: primaryControllerSection,
                              optionIds: [...allControllingOptionIds],
                            });
                          }
                        }
                      }

                      updatedBlock.depRulesGroups = existingGroups;
                      sec.blocks[blockIndex] = updatedBlock;
                    }
                  },
                );

                next[sectionIndex] = sec;
                return next;
              });

              // Reset state after saving
              setDraft({
                sectionIndex: null,
                selectedOptionKeys: [],
                action: "hide",
                match: "any",
                controllingOptions: [{ sectionIndex: null, optionIds: [] }],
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

export default CreateDependentOptionBlockModal;
