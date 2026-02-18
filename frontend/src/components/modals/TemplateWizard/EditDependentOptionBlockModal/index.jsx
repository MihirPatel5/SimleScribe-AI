import React, { useState, useMemo, useEffect } from "react";
import { getSelectOneBlockDisplayName } from "../../../../utils/templateWizard";
import CustomDropdown from "../../../common/CustomDropdown";
import {
  getRuleSignature,
  getOptionsForSection,
} from "../../../Handler/TemplateWizard/ruleUtils";

// Sub-components
import RuleListDisplay from "./RuleListDisplay";
import ControllingOptionsEditor from "./ControllingOptionsEditor";
import TargetOptionsSelector from "./TargetOptionsSelector";

const EditDependentOptionBlockModal = ({
  isOpen,
  sections,
  onClose,
  setSections,
}) => {
  const [selSectionIndex, setSelSectionIndex] = useState(null);
  const [selBlockIndex, setSelBlockIndex] = useState(null);
  const [selRuleIndex, setSelRuleIndex] = useState(null);

  // Helper to generate group signature (sorted concat of rule signatures)
  const getGroupSignature = (group) => {
    if (!group || !Array.isArray(group.rules)) return "";
    return group.rules
      .map((r) => getRuleSignature(r))
      .sort()
      .join("|||");
  };

  const getRuleGroupSignature = (group) => {
    if (!group || !Array.isArray(group.rules) || group.rules.length === 0)
      return "";
    // Signatures for each rule in the group
    return group.rules.map((r) => getRuleSignature(r)).sort();
  };

  const blocks = useMemo(() => {
    if (selSectionIndex === null) return [];
    const sec = sections[selSectionIndex] || {};
    return Array.isArray(sec.blocks) ? sec.blocks : [];
  }, [sections, selSectionIndex]);

  // Logic for flattening and displaying rules
  const rules = useMemo(() => {
    if (selSectionIndex === null || selBlockIndex === null) return [];
    const blk = blocks[selBlockIndex] || {};
    const blockRules = Array.isArray(blk.depRules) ? blk.depRules : [];

    if (blk.type === "selectOne" || blk.type === "selectMultiple") {
      const handledRuleSignatures = new Set();
      // Block level groups - all rules in these groups are "handled"
      if (Array.isArray(blk.depRulesGroups)) {
        blk.depRulesGroups.forEach((g) => {
          if (Array.isArray(g.rules)) {
            g.rules.forEach((r) =>
              handledRuleSignatures.add(getRuleSignature(r)),
            );
          }
        });
      }
      // Option level groups
      if (Array.isArray(blk.options)) {
        blk.options.forEach((opt) => {
          if (Array.isArray(opt.depRulesGroups)) {
            opt.depRulesGroups.forEach((g) => {
              if (Array.isArray(g.rules)) {
                g.rules.forEach((r) =>
                  handledRuleSignatures.add(getRuleSignature(r)),
                );
              }
            });
          }
        });
      }
      return blockRules.filter((r) => {
        return !handledRuleSignatures.has(getRuleSignature(r));
      });
    }

    // For plain option blocks, merge optional Logic from option-level depRulesGroups
    const optionRulesMap = new Map();
    if (blk.type === "option" && Array.isArray(blk.options)) {
      blk.options.forEach((opt) => {
        if (opt.depRulesGroups && Array.isArray(opt.depRulesGroups)) {
          opt.depRulesGroups.forEach((group) => {
            if (group.rules && Array.isArray(group.rules)) {
              group.rules.forEach((rule) => {
                const existsInBlock = blockRules.some(
                  (br) => getRuleSignature(br) === getRuleSignature(rule),
                );
                if (existsInBlock) return;

                const sig = getRuleSignature(rule);
                const optId = (opt.id || "").trim();
                if (!optionRulesMap.has(sig)) {
                  optionRulesMap.set(sig, {
                    ...rule,
                    targetOptionIds: optId ? [optId] : [],
                    _source: "option",
                    _optionId: optId, // Keep track of one option for deletion if needed
                  });
                } else if (optId) {
                  const existing = optionRulesMap.get(sig);
                  if (!existing.targetOptionIds.includes(optId)) {
                    existing.targetOptionIds.push(optId);
                  }
                }
              });
            }
          });
        }
      });
    }
    return [...blockRules, ...Array.from(optionRulesMap.values())];
  }, [blocks, selSectionIndex, selBlockIndex]);

  const depRulesGroups = useMemo(() => {
    if (selSectionIndex === null || selBlockIndex === null) return [];
    const blk = blocks[selBlockIndex] || {};
    const blockGroups = Array.isArray(blk.depRulesGroups)
      ? blk.depRulesGroups
      : [];

    if (blk.type === "option") {
      const blockId = (blk.id || "").trim();
      return blockGroups.map((group) => ({
        ...group,
        _source: "block",
        _targetOptionIds: blockId ? [blockId] : [],
      }));
    }

    const optionGroupsMap = new Map();
    if (
      (blk.type === "selectOne" || blk.type === "selectMultiple") &&
      Array.isArray(blk.options)
    ) {
      blk.options.forEach((opt) => {
        if (opt.depRulesGroups && Array.isArray(opt.depRulesGroups)) {
          opt.depRulesGroups.forEach((group) => {
            if (
              group.rules &&
              Array.isArray(group.rules) &&
              group.rules.length > 0
            ) {
              const sig = getGroupSignature(group);
              // Check existing block groups
              const existsInBlockGroups = blockGroups.some((bg) => {
                return getGroupSignature(bg) === sig;
              });

              if (!existsInBlockGroups) {
                if (!optionGroupsMap.has(sig)) {
                  optionGroupsMap.set(sig, {
                    ...group,
                    _source: "option",
                    _targetOptionIds: [opt.id].filter(Boolean),
                  });
                } else {
                  const existing = optionGroupsMap.get(sig);
                  existing._targetOptionIds.push(opt.id);
                }
              }
            }
          });
        }
      });
    }
    return [...blockGroups, ...Array.from(optionGroupsMap.values())];
  }, [blocks, selSectionIndex, selBlockIndex]);

  const initialEditorState = {
    action: null,
    match: null,
    controllingOptions: [{ sectionIndex: null, optionIds: [] }],
    andGroups: undefined,
    targetOptionIds: [],
    search: "",
    ruleSource: null,
    ruleIndex: null,
    groupIndex: null,
  };

  const [editor, setEditor] = useState(initialEditorState);

  // LOAD LOGIC
  const loadRule = (i) => {
    const r = rules[i] || {};
    setSelRuleIndex(i);

    const controllingOptionsMap = new Map();
    if (Array.isArray(r?.optionIds)) {
      r.optionIds.forEach((optId) => {
        sections.forEach((sec, secIdx) => {
          if (sec && Array.isArray(sec.blocks)) {
            sec.blocks.forEach((blk) => {
              let hasOption = false;
              if (blk.type === "selectOne" || blk.type === "selectMultiple") {
                hasOption = (blk.options || []).some((o) => o.id === optId);
              } else if (blk.type === "option") {
                hasOption = blk.id === optId;
              }
              if (hasOption) {
                if (!controllingOptionsMap.has(secIdx))
                  controllingOptionsMap.set(secIdx, []);
                if (!controllingOptionsMap.get(secIdx).includes(optId))
                  controllingOptionsMap.get(secIdx).push(optId);
              }
            });
          }
        });
      });
    }

    const derivedControllingOptions = Array.from(
      controllingOptionsMap.entries(),
    ).map(([sectionIndex, optionIds]) => ({
      sectionIndex,
      optionIds,
    }));

    // Ensure at least one item exists
    if (derivedControllingOptions.length === 0) {
      derivedControllingOptions.push({ sectionIndex: null, optionIds: [] });
    }

    const matchType = r?.match || "any";

    setEditor({
      action: r?.action || "show",
      match: matchType,
      controllingOptions:
        matchType === "all" ? undefined : derivedControllingOptions,
      andGroups:
        matchType === "all"
          ? [{ controllingOptions: derivedControllingOptions }]
          : undefined,
      targetOptionIds: Array.isArray(r?.targetOptionIds)
        ? r.targetOptionIds
        : r._optionId
          ? [r._optionId]
          : [],
      search: "",
      ruleSource: r._source === "option" ? "option" : "depRules",
      ruleIndex: i,
      groupIndex: null,
    });
  };

  const loadRuleGroup = (groupIndex) => {
    const group = depRulesGroups[groupIndex] || {};
    const groupRules = group.rules || [];
    if (groupRules.length === 0) return;

    const firstRule = groupRules[0];
    const match = firstRule.match || "all";
    const action = firstRule.action || "show";

    // Reconstruct controlling options from the first rule (simplified for now, ideally reconstructs from all AND rules)
    // For this refactor I am keeping the logic simple: one rule group in display = one AND group in editor?
    // No, `depRulesGroups` contains ONE object with `op: "AND"`, `rules: [...]`.
    // `editor.andGroups` is `[{ controllingOptions: ... }, { controllingOptions: ... }]`.
    // We need to map `group.rules` -> `editor.andGroups`.

    const loadedAndGroups = groupRules.map((rule) => {
      const coMap = new Map();
      (rule.optionIds || []).forEach((optId) => {
        sections.forEach((sec, secIdx) => {
          // ... (same finding logic) ...
          // Optimization: Extract finding logic to helper if used 3 times
          if (sec && Array.isArray(sec.blocks)) {
            sec.blocks.forEach((blk) => {
              let hasOption = false;
              if (blk.type === "selectOne" || blk.type === "selectMultiple") {
                hasOption = (blk.options || []).some((o) => o.id === optId);
              } else if (blk.type === "option") {
                hasOption = blk.id === optId;
              }
              if (hasOption) {
                if (!coMap.has(secIdx)) coMap.set(secIdx, []);
                if (!coMap.get(secIdx).includes(optId))
                  coMap.get(secIdx).push(optId);
              }
            });
          }
        });
      });
      const co = Array.from(coMap.entries()).map(([si, oids]) => ({
        sectionIndex: si,
        optionIds: oids,
      }));
      if (co.length === 0) co.push({ sectionIndex: null, optionIds: [] });
      return { controllingOptions: co };
    });

    setEditor({
      action,
      match,
      // FIX: Populate controllingOptions OR andGroups based on match type
      // If match is "any" or "one", use controllingOptions (flat structure)
      // If match is "all", use andGroups (AND logic structure)
      controllingOptions:
        match === "all"
          ? undefined
          : loadedAndGroups[0]?.controllingOptions || [
              { sectionIndex: null, optionIds: [] },
            ],
      andGroups: match === "all" ? loadedAndGroups : undefined,
      targetOptionIds: group._targetOptionIds || [],
      search: "",
      ruleSource: group._source === "option" ? "option" : "depRulesGroups",
      ruleIndex: null,
      groupIndex: groupIndex,
    });
    setSelRuleIndex(null);
  };

  // SAVE LOGIC
  const handleSave = () => {
    // 1. Capture precisely what needs to be removed
    let oldRuleSigs = [];

    if (
      (editor.ruleSource === "depRules" || editor.ruleSource === "option") &&
      editor.ruleIndex !== null &&
      selRuleIndex !== null
    ) {
      const oldRule = rules[selRuleIndex];
      if (oldRule) oldRuleSigs.push(getRuleSignature(oldRule));
    } else if (
      (editor.ruleSource === "depRulesGroups" ||
        editor.ruleSource === "option") &&
      editor.groupIndex !== null
    ) {
      const oldGroup = depRulesGroups[editor.groupIndex];
      if (oldGroup && Array.isArray(oldGroup.rules)) {
        oldRuleSigs = oldGroup.rules.map((r) => getRuleSignature(r));
      }
    }

    setSections((prev) => {
      const next = JSON.parse(JSON.stringify(prev));
      const sec = next[selSectionIndex];
      const blk = sec.blocks[selBlockIndex];

      // --- STEP 1: REMOVAL ---
      // 1.1 Remove from Block Level by Index (if applicable)
      if (editor.ruleSource === "depRules" && editor.ruleIndex !== null) {
        if (blk.depRules) blk.depRules.splice(editor.ruleIndex, 1);
      } else if (
        editor.ruleSource === "depRulesGroups" &&
        editor.groupIndex !== null
      ) {
        if (blk.depRulesGroups) blk.depRulesGroups.splice(editor.groupIndex, 1);
      }

      // 1.2 Remove related rules from all Options and Block Groups (by signature)
      const cleanupRuleArray = (arr) => {
        if (!Array.isArray(arr)) return [];
        return arr.filter((r) => !oldRuleSigs.includes(getRuleSignature(r)));
      };

      const cleanupGroupsArray = (arr) => {
        if (!Array.isArray(arr)) return [];
        arr.forEach((group) => {
          if (group.rules) group.rules = cleanupRuleArray(group.rules);
        });
        return arr.filter((g) => g.rules && g.rules.length > 0);
      };

      // Cleanup Block level
      if (blk.depRules) blk.depRules = cleanupRuleArray(blk.depRules);
      if (blk.depRulesGroups)
        blk.depRulesGroups = cleanupGroupsArray(blk.depRulesGroups);

      // Cleanup Option level
      if (Array.isArray(blk.options)) {
        blk.options.forEach((opt) => {
          if (opt.depRulesGroups)
            opt.depRulesGroups = cleanupGroupsArray(opt.depRulesGroups);
          if (opt.depRules) opt.depRules = cleanupRuleArray(opt.depRules);
        });
      }

      // Final cleanup of empty arrays
      if (blk.depRules && blk.depRules.length === 0) delete blk.depRules;
      if (blk.depRulesGroups && blk.depRulesGroups.length === 0)
        delete blk.depRulesGroups;

      // --- STEP 2: ADDITION ---
      const isSelectBlock =
        blk.type === "selectOne" || blk.type === "selectMultiple";

      // 2.1 Prepare New Rules
      const newRulesToAdd = [];
      const currentMatch = editor.match || "any";

      if (currentMatch === "all") {
        (editor.andGroups || []).forEach((g) => {
          const ids = [];
          let controllerSec = null;
          (g.controllingOptions || []).forEach((co) => {
            if (co.sectionIndex !== null && co.optionIds?.length > 0) {
              ids.push(...co.optionIds);
              controllerSec = co.sectionIndex;
            }
          });
          if (ids.length > 0) {
            newRulesToAdd.push({
              action: editor.action,
              match: "all",
              controllerSectionIndex: controllerSec,
              optionIds: [...ids],
            });
          }
        });
      } else {
        const ids = [];
        let controllerSec = null;
        (editor.controllingOptions || []).forEach((co) => {
          if (co.sectionIndex !== null && co.optionIds?.length > 0) {
            ids.push(...co.optionIds);
            controllerSec = co.sectionIndex;
          }
        });
        if (ids.length > 0) {
          newRulesToAdd.push({
            action: editor.action,
            match: currentMatch,
            controllerSectionIndex: controllerSec,
            optionIds: [...ids],
          });
        }
      }

      // 2.2 Add to Block (if not select-type)
      if (!isSelectBlock && newRulesToAdd.length > 0) {
        if (editor.match === "all") {
          if (!blk.depRulesGroups) blk.depRulesGroups = [];
          blk.depRulesGroups.push({ op: "AND", rules: newRulesToAdd });
        } else {
          if (!blk.depRules) blk.depRules = [];
          blk.depRules.push({
            ...newRulesToAdd[0],
            targetOptionIds: [...editor.targetOptionIds],
          });
        }
      }

      // 2.3 Add to Options (if select-type or targeting specific options)
      if (isSelectBlock && Array.isArray(blk.options)) {
        blk.options.forEach((opt) => {
          const optId = (opt.id || "").trim();
          if (editor.targetOptionIds.includes(optId)) {
            if (!opt.depRulesGroups) opt.depRulesGroups = [];

            if (editor.match === "all") {
              // Add as dedicated AND group
              opt.depRulesGroups.push({
                op: "AND",
                rules: newRulesToAdd,
              });
            } else {
              // For ANY/ONE logic, ensure it's in a group
              let targetGroup = opt.depRulesGroups.find((g) => g.op === "AND");
              if (!targetGroup) {
                targetGroup = { op: "AND", rules: [] };
                opt.depRulesGroups.push(targetGroup);
              }
              const sig = getRuleSignature(newRulesToAdd[0]);
              const exists = targetGroup.rules.some(
                (r) => getRuleSignature(r) === sig,
              );
              if (!exists) {
                targetGroup.rules.push(newRulesToAdd[0]);
              }
            }
          }
        });
      }

      return next;
    });
    onClose();
  };

  const handleDeleteRule = (index) => {
    const oldRule = rules[index];
    if (!oldRule) return;
    const oldSig = getRuleSignature(oldRule);

    setSections((prev) => {
      const next = JSON.parse(JSON.stringify(prev));
      const sec = next[selSectionIndex];
      const blk = sec.blocks[selBlockIndex];

      const cleanupRuleArray = (arr) => {
        if (!Array.isArray(arr)) return [];
        return arr.filter((r) => getRuleSignature(r) !== oldSig);
      };

      const cleanupGroupsArray = (arr) => {
        if (!Array.isArray(arr)) return [];
        arr.forEach((group) => {
          if (group.rules) group.rules = cleanupRuleArray(group.rules);
        });
        return arr.filter((g) => g.rules && g.rules.length > 0);
      };

      if (blk.depRules) blk.depRules = cleanupRuleArray(blk.depRules);
      if (blk.depRulesGroups)
        blk.depRulesGroups = cleanupGroupsArray(blk.depRulesGroups);

      if (Array.isArray(blk.options)) {
        blk.options.forEach((opt) => {
          if (opt.depRulesGroups)
            opt.depRulesGroups = cleanupGroupsArray(opt.depRulesGroups);
          if (opt.depRules) opt.depRules = cleanupRuleArray(opt.depRules);
        });
      }

      // Cleanup block level empty arrays
      if (blk.depRules && blk.depRules.length === 0) delete blk.depRules;
      if (blk.depRulesGroups && blk.depRulesGroups.length === 0)
        delete blk.depRulesGroups;

      return next;
    });
  };

  const handleDeleteGroup = (index) => {
    const oldGroup = depRulesGroups[index];
    if (!oldGroup || !Array.isArray(oldGroup.rules)) return;
    const ruleSigs = oldGroup.rules.map((r) => getRuleSignature(r));

    setSections((prev) => {
      const next = JSON.parse(JSON.stringify(prev));
      const sec = next[selSectionIndex];
      const blk = sec.blocks[selBlockIndex];

      const cleanupRuleArray = (arr) => {
        if (!Array.isArray(arr)) return [];
        return arr.filter((r) => !ruleSigs.includes(getRuleSignature(r)));
      };

      const cleanupGroupsArray = (arr) => {
        if (!Array.isArray(arr)) return [];
        arr.forEach((group) => {
          if (group.rules) group.rules = cleanupRuleArray(group.rules);
        });
        return arr.filter((g) => g.rules && g.rules.length > 0);
      };

      if (blk.depRules) blk.depRules = cleanupRuleArray(blk.depRules);
      if (blk.depRulesGroups)
        blk.depRulesGroups = cleanupGroupsArray(blk.depRulesGroups);

      if (Array.isArray(blk.options)) {
        blk.options.forEach((opt) => {
          if (opt.depRulesGroups)
            opt.depRulesGroups = cleanupGroupsArray(opt.depRulesGroups);
          if (opt.depRules) opt.depRules = cleanupRuleArray(opt.depRules);
        });
      }

      // Cleanup block level empty arrays
      if (blk.depRules && blk.depRules.length === 0) delete blk.depRules;
      if (blk.depRulesGroups && blk.depRulesGroups.length === 0)
        delete blk.depRulesGroups;

      return next;
    });
  };

  // Calculate target options list (logic moved from main file)
  const targetOptionsList = useMemo(() => {
    if (selSectionIndex === null || selBlockIndex === null) return [];
    const blk = blocks[selBlockIndex] || {};
    const items = [];
    if (blk.type === "selectOne" || blk.type === "selectMultiple") {
      (blk.options || []).forEach((o, i) =>
        items.push({
          id: o.id?.trim(),
          label: o.keyword || o.id || `Option #${i + 1}`,
        }),
      );
    } else if (blk.type === "option") {
      items.push({
        id: blk.id?.trim(),
        label: blk.keyword || blk.id || `Option Block`,
      });
    }
    return items.filter((o) => o.id);
  }, [blocks, selSectionIndex, selBlockIndex]);

  // Reset on open
  useEffect(() => {
    if (isOpen) {
      setSelSectionIndex(null);
      setSelBlockIndex(null);
      setSelRuleIndex(null);
      setEditor(initialEditorState);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-lg shadow-xl p-6 w-full max-w-5xl max-h-[85vh] overflow-y-auto">
        <h3 className="text-2xl font-bold mb-4">Edit Dependent Option Block</h3>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700">
              1. Select Section
            </label>
            <CustomDropdown
              className="mt-1"
              value={selSectionIndex}
              onChange={(value) => {
                setSelSectionIndex(value);
                setSelBlockIndex(null);
                setSelRuleIndex(null);
                setEditor(initialEditorState);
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
              2. Select Block
            </label>
            <CustomDropdown
              className="mt-1"
              value={selBlockIndex}
              onChange={(value) => {
                setSelBlockIndex(value);
                setSelRuleIndex(null);
                setEditor(initialEditorState);
              }}
              options={blocks
                .map((b, i) => {
                  if (!b) return null;
                  return {
                    value: i,
                    label:
                      b.type === "selectOne"
                        ? getSelectOneBlockDisplayName(b, i)
                        : b.keyword || b.id || `Block #${i + 1}`,
                  };
                })
                .filter(Boolean)}
              placeholder="Select…"
              disabled={selSectionIndex === null}
              showMaxItems={5}
              showSearch={false}
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-sm font-medium text-gray-700">
              3. Existing Rules
            </label>
            <div className="mt-1 max-h-32 overflow-auto border rounded p-2 bg-white">
              <RuleListDisplay
                rules={rules}
                depRulesGroups={depRulesGroups}
                selectedRuleIndex={selRuleIndex}
                selectedGroupIndex={editor.groupIndex}
                ruleSource={editor.ruleSource}
                sections={sections}
                onLoadRule={loadRule}
                onLoadGroup={loadRuleGroup}
                onDeleteRule={handleDeleteRule}
                onDeleteGroup={handleDeleteGroup}
              />
            </div>
          </div>
        </div>

        {/* Action Type Selector */}
        <div className="mt-4">
          <label className="block text-xs font-medium text-gray-700 mb-1">
            4. Action Type
          </label>
          <div className="flex gap-2">
            <label
              className={`flex-1 flex items-center p-2 border rounded-md cursor-pointer transition-colors ${
                editor.action === "show"
                  ? "bg-teal-50 border-teal-300 ring-2 ring-teal-500"
                  : "hover:bg-gray-50 border-gray-200"
              }`}
            >
              <input
                type="radio"
                name="action-option-edit"
                value="show"
                checked={editor.action === "show"}
                onChange={() => {
                  setEditor((d) => ({
                    ...d,
                    action: "show",
                  }));
                }}
                className="mr-3"
              />
              <div className="flex-1">
                <span
                  className={`font-medium text-sm ${
                    editor.action === "show" ? "text-teal-900" : "text-gray-900"
                  }`}
                >
                  SHOW OPTIONS
                </span>
                <p
                  className={`text-[11px] mt-0.5 ${
                    editor.action === "show" ? "text-teal-700" : "text-gray-600"
                  }`}
                >
                  Show options when conditions are met
                </p>
              </div>
            </label>
            <label
              className={`flex-1 flex items-center p-2 border rounded-md cursor-pointer transition-colors ${
                editor.action === "hide"
                  ? "bg-teal-50 border-teal-300 ring-2 ring-teal-500"
                  : "hover:bg-gray-50 border-gray-200"
              }`}
            >
              <input
                type="radio"
                name="action-option-edit"
                value="hide"
                checked={editor.action === "hide"}
                onChange={() => {
                  setEditor((d) => ({
                    ...d,
                    action: "hide",
                  }));
                }}
                className="mr-3"
              />
              <div className="flex-1">
                <span
                  className={`font-medium text-sm ${
                    editor.action === "hide" ? "text-teal-900" : "text-gray-900"
                  }`}
                >
                  HIDE OPTIONS
                </span>
                <p
                  className={`text-[11px] mt-0.5 ${
                    editor.action === "hide" ? "text-teal-700" : "text-gray-600"
                  }`}
                >
                  Hide options when conditions are met
                </p>
              </div>
            </label>
          </div>
        </div>

        {/* Match Type Selector */}
        <div className="mt-4">
          <label className="block text-xs font-medium text-gray-700 mb-1">
            5. How should the controlling options interact?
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
                name="match-option-edit"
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
                            controllingOptions: d.controllingOptions || [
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
                        controllingOptions: (d.andGroups &&
                          d.andGroups[0]?.controllingOptions) || [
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
                  {editor.action === "show"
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
                name="match-option-edit"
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
                            controllingOptions: d.controllingOptions || [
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
                        controllingOptions: (d.andGroups &&
                          d.andGroups[0]?.controllingOptions) || [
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
                  {editor.action === "show"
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
                name="match-option-edit"
                value="one"
                checked={editor.match === "one"}
                onChange={(e) => {
                  const m = e.target.value;
                  setEditor((d) => {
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
                  {editor.action === "show"
                    ? "Show if the specific option is selected"
                    : "Hide if the specific option is selected"}
                </p>
              </div>
            </label>
          </div>
        </div>

        {/* Target Options */}
        <TargetOptionsSelector
          selBlockIndex={selBlockIndex}
          targetOptions={targetOptionsList}
          selectedOptionIds={editor.targetOptionIds}
          onToggleOption={(id) => {
            setEditor((d) => {
              const set = new Set(d.targetOptionIds);
              if (set.has(id)) set.delete(id);
              else set.add(id);
              return { ...d, targetOptionIds: Array.from(set) };
            });
          }}
        />

        {/* Controlling Options Editor */}
        <div className="mt-4">
          <label className="block text-xs font-medium text-gray-700 mb-1">
            7. Select controlling options
          </label>

          <ControllingOptionsEditor
            match={editor.match || "any"}
            controllingOptions={
              editor.controllingOptions || [
                { sectionIndex: null, optionIds: [] },
              ]
            }
            andGroups={editor.andGroups || []}
            sections={sections}
            search={editor.search || ""}
            onSearchChange={(val) => setEditor((d) => ({ ...d, search: val }))}
            onUpdateOptions={(updater) =>
              setEditor((d) => ({
                ...d,
                controllingOptions: updater(d.controllingOptions || []),
              }))
            }
            onUpdateAndGroup={(index, updater) =>
              setEditor((d) => {
                const groups = [...(d.andGroups || [])];
                if (groups[index]) {
                  groups[index] = {
                    ...groups[index],
                    controllingOptions: updater(
                      groups[index].controllingOptions || [],
                    ),
                  };
                }
                return { ...d, andGroups: groups };
              })
            }
            onAddAndGroup={() =>
              setEditor((d) => ({
                ...d,
                andGroups: [
                  ...(d.andGroups || []),
                  {
                    controllingOptions: [{ sectionIndex: null, optionIds: [] }],
                  },
                ],
              }))
            }
            onRemoveAndGroup={(index) =>
              setEditor((d) => {
                const groups = [...(d.andGroups || [])];
                groups.splice(index, 1);
                return { ...d, andGroups: groups };
              })
            }
          />
        </div>

        {/* Footer */}
        <div className="mt-6 flex justify-end gap-2">
          <button
            className="px-4 py-2 rounded-md bg-white border"
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            className="px-4 py-2 rounded-md bg-teal-600 text-white"
            onClick={handleSave}
          >
            Save Changes
          </button>
        </div>
      </div>
    </div>
  );
};

export default EditDependentOptionBlockModal;
