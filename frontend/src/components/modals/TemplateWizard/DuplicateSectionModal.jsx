import React, { useState, useEffect, useCallback } from "react";
import { X, Copy } from "lucide-react";
import { slugifyTitleToId } from "../../../utils/templateWizard";

const DuplicateSectionModal = ({ isOpen, onClose, sections, setSections }) => {
  const [selectedSectionId, setSelectedSectionId] = useState("");
  const [newSectionId, setNewSectionId] = useState("");
  const [newTitle, setNewTitle] = useState("");
  const [newOptionIdPrefix, setNewOptionIdPrefix] = useState("");
  const [error, setError] = useState("");

  // Reset form when modal opens
  useEffect(() => {
    if (isOpen) {
      setSelectedSectionId("");
      setNewSectionId("");
      setNewTitle("");
      setNewOptionIdPrefix("");
      setOriginalPrefix("");
      setError("");
    }
  }, [isOpen]);

  // Extract common prefix from OPTION_IDs in a section
  const extractOptionIdPrefix = useCallback((section) => {
    const optionIds = [];

    // Collect OPTION_IDs from all blocks
    if (section.blocks) {
      section.blocks.forEach((block) => {
        if (block.type === "selectOne" && block.options) {
          block.options.forEach((option) => {
            if (option.id) optionIds.push(option.id);
          });
        } else if (block.type === "option" && block.id) {
          optionIds.push(block.id);
        } else if (block.type === "dentalChart" && block.selectedTeeth) {
          // For dental charts, extract from the DSL or selectedTeeth
          block.selectedTeeth.forEach((tooth) => {
            const optionId = getToothOptionId(tooth);
            if (optionId) optionIds.push(optionId);
          });
        }
      });
    }

    if (optionIds.length === 0) {
      // Fallback: Try to extract from section ID or title
      const sectionId = section.id || "";
      const sectionTitle = section.title || "";

      // Check if section ID looks like a tooth section (e.g., "UR8-current-condition")
      const toothMatch =
        sectionId.match(/^([A-Z]{2}\d+)/i) ||
        sectionTitle.match(/^([A-Z]{2}\d+)/);
      if (toothMatch) {
        return toothMatch[1].toUpperCase();
      }

      return "";
    }

    // Find common prefix from OPTION_IDs
    // For tooth sections, this will be like "UR8", "UL5", etc.
    let commonPrefix = "";

    // Count occurrences of each potential prefix
    const prefixCounts = {};

    optionIds.forEach((id) => {
      // Match tooth-like prefixes: UR8, UL5, LL3, LR6, etc.
      const toothMatch = id.match(/^([A-Z]{2}\d+)/);
      if (toothMatch) {
        const prefix = toothMatch[1];
        prefixCounts[prefix] = (prefixCounts[prefix] || 0) + 1;
      } else {
        // Try to extract just letter prefix for non-tooth sections
        const letterMatch = id.match(/^([A-Z]+)/);
        if (letterMatch) {
          const prefix = letterMatch[1];
          prefixCounts[prefix] = (prefixCounts[prefix] || 0) + 1;
        }
      }
    });

    // Find the most common prefix
    let maxCount = 0;
    for (const [prefix, count] of Object.entries(prefixCounts)) {
      if (count > maxCount) {
        maxCount = count;
        commonPrefix = prefix;
      }
    }

    return commonPrefix;
  }, []);

  // Store the original prefix from the source section
  const [originalPrefix, setOriginalPrefix] = useState("");

  // Auto-generate new section ID and title when source section changes
  useEffect(() => {
    if (selectedSectionId) {
      const selectedSection = sections.find((s) => s.id === selectedSectionId);
      if (selectedSection) {
        const baseTitle = selectedSection.title || "Section";
        const newTitleSuggestion = baseTitle;
        const newIdSuggestion = slugifyTitleToId(newTitleSuggestion);

        setNewTitle(newTitleSuggestion);
        setNewSectionId(newIdSuggestion);

        // Extract common prefix from existing OPTION_IDs in the section
        const extractedPrefix = extractOptionIdPrefix(selectedSection);
        setOriginalPrefix(extractedPrefix); // Store the OLD prefix
        setNewOptionIdPrefix(extractedPrefix); // Suggest it as the new one (user can change)
      }
    }
  }, [selectedSectionId, sections, extractOptionIdPrefix]);

  // Helper function for tooth option IDs (import from mapping utility if needed)
  const getToothOptionId = (toothNumber) => {
    // This should match your tooth mapping utility
    const toothToOptionIdMap = {
      18: "UR8",
      17: "UR7",
      16: "UR6",
      15: "UR5",
      14: "UR4",
      13: "UR3",
      12: "UR2",
      11: "UR1",
      21: "UL1",
      22: "UL2",
      23: "UL3",
      24: "UL4",
      25: "UL5",
      26: "UL6",
      27: "UL7",
      28: "UL8",
      // Add more mappings as needed
    };
    return toothToOptionIdMap[toothNumber] || `T${toothNumber}`;
  };

  const handleDuplicate = () => {
    if (!selectedSectionId) {
      setError("Please select a section to duplicate.");
      return;
    }

    if (!newSectionId.trim()) {
      setError("Please provide a new section ID.");
      return;
    }

    if (!newTitle.trim()) {
      setError("Please provide a new section title.");
      return;
    }

    if (!newOptionIdPrefix.trim()) {
      setError("Please provide a new OPTION_ID prefix.");
      return;
    }

    // Check if new section ID already exists
    const existingIds = sections.map((s) => s.id);
    if (existingIds.includes(newSectionId)) {
      setError("Section ID already exists. Please choose a different ID.");
      return;
    }

    try {
      const selectedSection = sections.find((s) => s.id === selectedSectionId);
      if (!selectedSection) {
        setError("Selected section not found.");
        return;
      }

      // Deep clone the selected section
      const duplicatedSection = JSON.parse(JSON.stringify(selectedSection));

      // Update basic properties
      duplicatedSection.id = newSectionId;
      duplicatedSection.title = newTitle;

      // Update all prefixes throughout the section (OPTION_IDs, conditions, placeholders, etc.)
      if (
        originalPrefix &&
        newOptionIdPrefix &&
        originalPrefix !== newOptionIdPrefix
      ) {
        updateAllPrefixesInSection(
          duplicatedSection,
          originalPrefix,
          newOptionIdPrefix,
        );
      }

      // Add the duplicated section to the sections array
      setSections((prevSections) => {
        const newSections = [...prevSections, duplicatedSection];
        const newSectionIndex = newSections.length - 1;

        // CRITICAL: Update controllerSectionIndex in all dependency rules
        // After duplication, internal dependencies should point to the new section, not the old one
        updateControllerSectionIndex(duplicatedSection, newSectionIndex);

        // CRITICAL: Convert block-level depRules to option-level depRulesGroups
        // This ensures proper serialization with SHOW_OPTIONS_IF_ANY wrapping
        convertBlockDepRulesToOptionDepRulesGroups(duplicatedSection);

        return newSections;
      });

      // Reset form and close modal
      setSelectedSectionId("");
      setNewSectionId("");
      setNewTitle("");
      setNewOptionIdPrefix("");
      setOriginalPrefix("");
      setError("");
      onClose();
    } catch (err) {
      setError("Failed to duplicate section. Please try again.");
      console.error("Section duplication error:", err);
    }
  };

  /**
   * Convert block-level depRules to option-level depRulesGroups
   * This ensures proper serialization where SHOW_OPTIONS_IF_ANY wraps the controlled options
   */
  const convertBlockDepRulesToOptionDepRulesGroups = (section) => {
    if (!section.blocks || !Array.isArray(section.blocks)) return;

    section.blocks.forEach((block, blockIndex) => {
      // Only process SELECT_ONE blocks with depRules
      if (
        block.type === "selectOne" &&
        block.depRules &&
        Array.isArray(block.depRules) &&
        block.options &&
        Array.isArray(block.options)
      ) {
        block.depRules.forEach((rule) => {
          // Find target options (the options that should be wrapped by this rule)
          const targetIds = Array.isArray(rule.targetOptionIds)
            ? rule.targetOptionIds
            : [];

          if (targetIds.length === 0) {
            console.warn(`    [Rule] No targetOptionIds specified - skipping`);
            return;
          }

          // Add depRulesGroups to each target option
          block.options.forEach((option) => {
            if (targetIds.includes(option.id)) {
              // Initialize depRulesGroups if not exists
              if (!option.depRulesGroups) {
                option.depRulesGroups = [];
              }

              // Check if this rule already exists
              const ruleExists = option.depRulesGroups.some(
                (group) =>
                  group.rules &&
                  group.rules.some(
                    (r) =>
                      r.action === rule.action &&
                      r.match === rule.match &&
                      JSON.stringify(r.optionIds) ===
                        JSON.stringify(rule.optionIds),
                  ),
              );

              if (!ruleExists) {
                // Add rule to option's depRulesGroups
                const group = {
                  op: "AND",
                  rules: [
                    {
                      action: rule.action,
                      match: rule.match,
                      controllerSectionIndex: rule.controllerSectionIndex,
                      optionIds: rule.optionIds,
                    },
                  ],
                };

                option.depRulesGroups.push(group);
              }
            }
          });
        });
      }
    });
  };

  /**
   * Update controllerSectionIndex in all dependency rules to point to the new section
   * This fixes the issue where duplicated sections have dependencies pointing to the old section
   */
  const updateControllerSectionIndex = (section, newSectionIndex) => {
    // Update section-level depRulesGroups
    if (section.depRulesGroups && Array.isArray(section.depRulesGroups)) {
      section.depRulesGroups.forEach((group) => {
        if (group.rules && Array.isArray(group.rules)) {
          group.rules.forEach((rule) => {
            if (rule.controllerSectionIndex !== undefined) {
              rule.controllerSectionIndex = newSectionIndex;
            }
          });
        }
      });
    }

    // Update section-level flat depRules
    if (section.depRules && Array.isArray(section.depRules)) {
      section.depRules.forEach((rule) => {
        if (rule.controllerSectionIndex !== undefined) {
          rule.controllerSectionIndex = newSectionIndex;
        }
      });
    }

    // Update block-level depRulesGroups
    if (section.blocks && Array.isArray(section.blocks)) {
      section.blocks.forEach((block, blockIndex) => {
        // Block-level depRulesGroups
        if (block.depRulesGroups && Array.isArray(block.depRulesGroups)) {
          block.depRulesGroups.forEach((group) => {
            if (group.rules && Array.isArray(group.rules)) {
              group.rules.forEach((rule) => {
                if (rule.controllerSectionIndex !== undefined) {
                  rule.controllerSectionIndex = newSectionIndex;
                }
              });
            }
          });
        }

        // Block-level flat depRules
        if (block.depRules && Array.isArray(block.depRules)) {
          block.depRules.forEach((rule) => {
            if (rule.controllerSectionIndex !== undefined) {
              rule.controllerSectionIndex = newSectionIndex;
            }
          });
        }

        // Option-level depRulesGroups (inside SELECT_ONE blocks)
        if (
          block.type === "selectOne" &&
          block.options &&
          Array.isArray(block.options)
        ) {
          block.options.forEach((option, optIndex) => {
            if (option.depRulesGroups && Array.isArray(option.depRulesGroups)) {
              option.depRulesGroups.forEach((group) => {
                if (group.rules && Array.isArray(group.rules)) {
                  group.rules.forEach((rule) => {
                    if (rule.controllerSectionIndex !== undefined) {
                      rule.controllerSectionIndex = newSectionIndex;
                    }
                  });
                }
              });
            }
          });
        }

        // Standalone option blocks with depRules
        if (
          block.type === "option" &&
          block.depRules &&
          Array.isArray(block.depRules)
        ) {
          block.depRules.forEach((rule) => {
            if (rule.controllerSectionIndex !== undefined) {
              rule.controllerSectionIndex = newSectionIndex;
            }
          });
        }
      });
    }
  };

  /**
   * Update DSL content string with new prefix
   * Handles all DSL tags and text content
   */
  const updateDslContent = (dslText, oldPrefix, newPrefix) => {
    if (!dslText || !oldPrefix || !newPrefix) {
      return dslText;
    }

    const replacePrefixInString = (str) => {
      if (!str) return str;

      if (typeof str !== "string") {
        console.warn(`[REPLACE] Received non-string value:`, typeof str, str);
        return str;
      }

      const regex = new RegExp(`${oldPrefix}(?=\\b|[A-Z]|[0-9])`, "g");
      return str.replace(regex, newPrefix);
    };

    let updatedDsl = dslText;
    const originalDsl = dslText;

    // 1. Replace in OPTION_ID tags
    updatedDsl = updatedDsl.replace(
      /\[OPTION_ID:\s*["']([^"']+)["']\]/g,
      (match, optionId) => {
        const newOptionId = replacePrefixInString(optionId);
        return `[OPTION_ID: "${newOptionId}"]`;
      },
    );

    // 2. Replace in INCLUDE_IF_ANY tags
    updatedDsl = updatedDsl.replace(
      /\[INCLUDE_IF_ANY:\s*["']([^"']+)["']\]/g,
      (match, condition) => {
        const newCondition = replacePrefixInString(condition);
        return `[INCLUDE_IF_ANY: "${newCondition}"]`;
      },
    );

    // 3. Replace in SHOW_OPTIONS_IF_ANY tags (with or without quotes)
    updatedDsl = updatedDsl.replace(
      /\[SHOW_OPTIONS_IF_ANY:\s*([^\]]+)\]/g,
      (match, conditions) => {
        const newConditions = replacePrefixInString(conditions);
        return `[SHOW_OPTIONS_IF_ANY: ${newConditions}]`;
      },
    );

    // 4. Replace in SHOW_OPTIONS_IF_ALL tags
    updatedDsl = updatedDsl.replace(
      /\[SHOW_OPTIONS_IF_ALL:\s*([^\]]+)\]/g,
      (match, conditions) => {
        const newConditions = replacePrefixInString(conditions);
        return `[SHOW_OPTIONS_IF_ALL: ${newConditions}]`;
      },
    );

    // 5. Replace in HIDE_OPTIONS_IF_ANY tags
    updatedDsl = updatedDsl.replace(
      /\[HIDE_OPTIONS_IF_ANY:\s*([^\]]+)\]/g,
      (match, conditions) => {
        const newConditions = replacePrefixInString(conditions);
        return `[HIDE_OPTIONS_IF_ANY: ${newConditions}]`;
      },
    );

    // 6. Replace in HIDE_OPTIONS_IF_ALL tags
    updatedDsl = updatedDsl.replace(
      /\[HIDE_OPTIONS_IF_ALL:\s*([^\]]+)\]/g,
      (match, conditions) => {
        const newConditions = replacePrefixInString(conditions);
        return `[HIDE_OPTIONS_IF_ALL: ${newConditions}]`;
      },
    );

    // 7. Replace in INCLUDE_IF_ALL tags
    updatedDsl = updatedDsl.replace(
      /\[INCLUDE_IF_ALL:\s*([^\]]+)\]/g,
      (match, conditions) => {
        const newConditions = replacePrefixInString(conditions);
        return `[INCLUDE_IF_ALL: ${newConditions}]`;
      },
    );

    // 8. Replace in EXCLUDE_IF_ANY tags
    updatedDsl = updatedDsl.replace(
      /\[EXCLUDE_IF_ANY:\s*([^\]]+)\]/g,
      (match, conditions) => {
        const newConditions = replacePrefixInString(conditions);
        return `[EXCLUDE_IF_ANY: ${newConditions}]`;
      },
    );

    // 9. Replace in EXCLUDE_IF_ALL tags
    updatedDsl = updatedDsl.replace(
      /\[EXCLUDE_IF_ALL:\s*([^\]]+)\]/g,
      (match, conditions) => {
        const newConditions = replacePrefixInString(conditions);
        return `[EXCLUDE_IF_ALL: ${newConditions}]`;
      },
    );

    // 10. Replace in SECTION_NAME tags
    updatedDsl = updatedDsl.replace(
      /\[SECTION_NAME:\s*["']([^"']+)["']\]/g,
      (match, sectionName) => {
        const newSectionName = replacePrefixInString(sectionName);
        return `[SECTION_NAME: "${newSectionName}"]`;
      },
    );

    // 11. Replace in placeholder names like {degrees_of_rotation_UR8}
    updatedDsl = updatedDsl.replace(/\{([^}]+)\}/g, (match, placeholder) => {
      const newPlaceholder = replacePrefixInString(placeholder);
      return `{${newPlaceholder}}`;
    });

    // 12. Replace in regular text content (lines starting with -)
    updatedDsl = updatedDsl.replace(
      /^(\s*-\s*)(.+)$/gm,
      (match, prefix, text) => {
        const newText = replacePrefixInString(text);
        return `${prefix}${newText}`;
      },
    );

    // 13. Replace in section titles (lines that are all caps and standalone)
    updatedDsl = updatedDsl.replace(/^([A-Z0-9\s]+)$/gm, (match) => {
      return replacePrefixInString(match);
    });

    const changesMade = originalDsl !== updatedDsl;
    return updatedDsl;
  };

  /**
   * Comprehensive prefix replacement throughout the entire section
   * Replaces old prefix with new prefix in:
   * - OPTION_IDs
   * - Conditional statements (INCLUDE_IF_ANY, SHOW_OPTIONS_IF_ANY, etc.)
   * - Placeholder names
   * - Text content
   */
  const updateAllPrefixesInSection = (section, oldPrefix, newPrefix) => {
    if (!oldPrefix || !newPrefix || oldPrefix === newPrefix) {
      console.warn("[DUPLICATE] Skipping replacement - invalid prefixes", {
        oldPrefix,
        newPrefix,
      });
      return;
    }

    const replacePrefixInString = (str) => {
      if (!str) return str;

      if (typeof str !== "string") {
        console.warn(`  [REPLACE] Received non-string value:`, typeof str, str);
        return str;
      }

      const regex = new RegExp(`${oldPrefix}(?=\\b|[A-Z]|[0-9])`, "g");
      const result = str.replace(regex, newPrefix);

      return result;
    };

    // Update section ID if it contains the old prefix
    if (section.id) {
      const oldId = section.id;
      section.id = replacePrefixInString(section.id);
    }

    // Update section title if it contains the old prefix
    if (section.title) {
      const oldTitle = section.title;
      section.title = replacePrefixInString(section.title);
    }

    // Update section content if present (raw DSL text)
    if (section.content) {
      section.content = updateDslContent(section.content, oldPrefix, newPrefix);
    }

    // Update section DSL if present (alternative storage)
    if (section.dsl) {
      section.dsl = updateDslContent(section.dsl, oldPrefix, newPrefix);
    }

    // Update conditional dependencies

    // Update depRulesGroups if present (modern storage for dependencies)
    if (section.depRulesGroups && Array.isArray(section.depRulesGroups)) {
      section.depRulesGroups.forEach((group, groupIndex) => {
        if (group.rules && Array.isArray(group.rules)) {
          group.rules.forEach((rule, ruleIndex) => {
            // Update optionIds (controller IDs)
            if (rule.optionIds && Array.isArray(rule.optionIds)) {
              const oldIds = [...rule.optionIds];
              rule.optionIds = rule.optionIds.map((id) =>
                typeof id === "string" ? replacePrefixInString(id) : id,
              );
            }

            // Update targetOptionIds (target IDs)
            if (rule.targetOptionIds && Array.isArray(rule.targetOptionIds)) {
              const oldTargets = [...rule.targetOptionIds];
              rule.targetOptionIds = rule.targetOptionIds.map((id) =>
                typeof id === "string" ? replacePrefixInString(id) : id,
              );
            }
          });
        }
      });
    }

    if (section.includeIfAny && Array.isArray(section.includeIfAny)) {
      section.includeIfAny = section.includeIfAny.map((cond) =>
        typeof cond === "string" ? replacePrefixInString(cond) : cond,
      );
    }
    if (section.includeIfAll && Array.isArray(section.includeIfAll)) {
      section.includeIfAll = section.includeIfAll.map((cond) =>
        typeof cond === "string" ? replacePrefixInString(cond) : cond,
      );
    }
    if (section.excludeIfAny && Array.isArray(section.excludeIfAny)) {
      section.excludeIfAny = section.excludeIfAny.map((cond) =>
        typeof cond === "string" ? replacePrefixInString(cond) : cond,
      );
    }
    if (section.excludeIfAll && Array.isArray(section.excludeIfAll)) {
      section.excludeIfAll = section.excludeIfAll.map((cond) =>
        typeof cond === "string" ? replacePrefixInString(cond) : cond,
      );
    }

    // Update blocks
    if (!section.blocks) {
      return;
    }

    section.blocks.forEach((block, blockIndex) => {
      // Update block-level depRulesGroups (for entire block dependencies)
      if (block.depRulesGroups && Array.isArray(block.depRulesGroups)) {
        block.depRulesGroups.forEach((group, groupIndex) => {
          if (group.rules && Array.isArray(group.rules)) {
            group.rules.forEach((rule, ruleIndex) => {
              if (rule.optionIds && Array.isArray(rule.optionIds)) {
                const oldIds = [...rule.optionIds];
                rule.optionIds = rule.optionIds.map((id) =>
                  typeof id === "string" ? replacePrefixInString(id) : id,
                );
                if (JSON.stringify(oldIds) !== JSON.stringify(rule.optionIds)) {
                }
              }
            });
          }
        });
      }

      // Update block-level flat depRules (alternative storage)
      if (block.depRules && Array.isArray(block.depRules)) {
        block.depRules.forEach((rule, ruleIndex) => {
          // Update optionIds (controller option IDs)
          if (rule.optionIds && Array.isArray(rule.optionIds)) {
            const oldIds = [...rule.optionIds];
            rule.optionIds = rule.optionIds.map((id) =>
              typeof id === "string" ? replacePrefixInString(id) : id,
            );
            if (JSON.stringify(oldIds) !== JSON.stringify(rule.optionIds)) {
            }
          }

          // CRITICAL: Update targetOptionIds (the target option IDs)
          if (rule.targetOptionIds && Array.isArray(rule.targetOptionIds)) {
            const oldTargets = [...rule.targetOptionIds];
            rule.targetOptionIds = rule.targetOptionIds.map((id) =>
              typeof id === "string" ? replacePrefixInString(id) : id,
            );
          }
        });
      }

      // Update block ID if present
      if (block.id) {
        const oldBlockId = block.id;
        block.id = replacePrefixInString(block.id);
      }

      // Update block content/text
      if (block.content) {
        block.content = replacePrefixInString(block.content);
      }
      if (block.text) {
        block.text = replacePrefixInString(block.text);
      }

      // Update SELECT_ONE blocks
      if (block.type === "selectOne" && block.options) {
        block.options.forEach((option, optIndex) => {
          // Debug: Show actual values
          if (option.id) {
            const oldOptId = option.id;
            option.id = replacePrefixInString(option.id);
          }

          // Update the keyword field (display name)
          if (option.keyword) {
            const oldKeyword = option.keyword;
            option.keyword = replacePrefixInString(option.keyword);
          }

          // CRITICAL: Update the body property (this contains the actual option text)
          if (option.body) {
            const oldBody = option.body;
            option.body = replacePrefixInString(option.body);
          }

          if (option.text) {
            const oldText = option.text;
            option.text = replacePrefixInString(option.text);
          }

          if (
            option.keywords &&
            Array.isArray(option.keywords) &&
            option.keywords.length > 0
          ) {
            option.keywords = option.keywords.map((kw) => {
              if (typeof kw === "string") {
                return replacePrefixInString(kw);
              }
              return kw;
            });
          }

          // Update prompts if they contain the prefix
          if (option.prompts) {
            const oldPrompts = option.prompts;
            option.prompts = replacePrefixInString(option.prompts);
          }

          // CRITICAL: Update option-level depRulesGroups (for SHOW_OPTIONS_IF_ANY dependencies)
          if (option.depRulesGroups && Array.isArray(option.depRulesGroups)) {
            option.depRulesGroups.forEach((group, groupIndex) => {
              if (group.rules && Array.isArray(group.rules)) {
                group.rules.forEach((rule, ruleIndex) => {
                  // Update optionIds (controller IDs)
                  if (rule.optionIds && Array.isArray(rule.optionIds)) {
                    const oldIds = [...rule.optionIds];
                    rule.optionIds = rule.optionIds.map((id) =>
                      typeof id === "string" ? replacePrefixInString(id) : id,
                    );
                  }

                  // Update targetOptionIds
                  if (
                    rule.targetOptionIds &&
                    Array.isArray(rule.targetOptionIds)
                  ) {
                    const oldTargets = [...rule.targetOptionIds];
                    rule.targetOptionIds = rule.targetOptionIds.map((id) =>
                      typeof id === "string" ? replacePrefixInString(id) : id,
                    );
                  }
                });
              }
            });
          }
        });
      }

      // Update standalone OPTION blocks
      if (block.type === "option") {
        if (block.id) {
          const oldId = block.id;
          block.id = replacePrefixInString(block.id);
        }

        if (block.keyword) {
          const oldKeyword = block.keyword;
          block.keyword = replacePrefixInString(block.keyword);
        }

        if (block.body) {
          const oldBody = block.body;
          block.body = replacePrefixInString(block.body);
        }

        if (
          block.keywords &&
          Array.isArray(block.keywords) &&
          block.keywords.length > 0
        ) {
          block.keywords = block.keywords.map((kw) => {
            if (typeof kw === "string") {
              return replacePrefixInString(kw);
            }
            return kw;
          });
        }

        // Update standalone option depRules
        if (block.depRules && Array.isArray(block.depRules)) {
          block.depRules.forEach((rule, ruleIndex) => {
            // Update optionIds
            if (rule.optionIds && Array.isArray(rule.optionIds)) {
              const oldIds = [...rule.optionIds];
              rule.optionIds = rule.optionIds.map((id) =>
                typeof id === "string" ? replacePrefixInString(id) : id,
              );
            }

            // Update targetOptionIds
            if (rule.targetOptionIds && Array.isArray(rule.targetOptionIds)) {
              const oldTargets = [...rule.targetOptionIds];
              rule.targetOptionIds = rule.targetOptionIds.map((id) =>
                typeof id === "string" ? replacePrefixInString(id) : id,
              );
            }
          });
        }
      }

      // Update conditional show/hide options
      if (block.showOptionsIfAny && Array.isArray(block.showOptionsIfAny)) {
        block.showOptionsIfAny = block.showOptionsIfAny.map((cond) =>
          typeof cond === "string" ? replacePrefixInString(cond) : cond,
        );
      }
      if (block.showOptionsIfAll && Array.isArray(block.showOptionsIfAll)) {
        block.showOptionsIfAll = block.showOptionsIfAll.map((cond) =>
          typeof cond === "string" ? replacePrefixInString(cond) : cond,
        );
      }
      if (block.hideOptionsIfAny && Array.isArray(block.hideOptionsIfAny)) {
        block.hideOptionsIfAny = block.hideOptionsIfAny.map((cond) =>
          typeof cond === "string" ? replacePrefixInString(cond) : cond,
        );
      }
      if (block.hideOptionsIfAll && Array.isArray(block.hideOptionsIfAll)) {
        block.hideOptionsIfAll = block.hideOptionsIfAll.map((cond) =>
          typeof cond === "string" ? replacePrefixInString(cond) : cond,
        );
      }

      // Update dental chart blocks
      if (block.type === "dentalChart") {
        // Update DSL content
        if (block.dsl) {
          // Replace in OPTION_ID tags
          block.dsl = block.dsl.replace(
            /\[OPTION_ID:\s*["']([^"']+)["']\]/g,
            (match, optionId) => {
              const newOptionId = replacePrefixInString(optionId);
              return `[OPTION_ID: "${newOptionId}"]`;
            },
          );

          // Replace in INCLUDE_IF_ANY tags
          block.dsl = block.dsl.replace(
            /\[INCLUDE_IF_ANY:\s*["']([^"']+)["']\]/g,
            (match, condition) => {
              const newCondition = replacePrefixInString(condition);
              return `[INCLUDE_IF_ANY: "${newCondition}"]`;
            },
          );

          // Replace in SHOW_OPTIONS_IF_ANY tags
          block.dsl = block.dsl.replace(
            /\[SHOW_OPTIONS_IF_ANY:\s*([^\]]+)\]/g,
            (match, conditions) => {
              const newConditions = replacePrefixInString(conditions);
              return `[SHOW_OPTIONS_IF_ANY: ${newConditions}]`;
            },
          );

          // Replace in placeholder names like {degrees_of_rotation_UR8}
          block.dsl = block.dsl.replace(
            /\{([^}]+)\}/g,
            (match, placeholder) => {
              const newPlaceholder = replacePrefixInString(placeholder);
              return `{${newPlaceholder}}`;
            },
          );

          // Replace in section names
          block.dsl = block.dsl.replace(
            /\[SECTION_NAME:\s*["']([^"']+)["']\]/g,
            (match, sectionName) => {
              const newSectionName = replacePrefixInString(sectionName);
              return `[SECTION_NAME: "${newSectionName}"]`;
            },
          );
        }

        // Update selectedTeeth array
        if (block.selectedTeeth && Array.isArray(block.selectedTeeth)) {
          // Teeth numbers stay the same, but we might need to update related data
          // The DSL update above should handle the OPTION_IDs for teeth
        }
      }
    });
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-md">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b">
          <h2 className="text-lg font-semibold text-gray-800">
            Duplicate Section
          </h2>
          <button
            onClick={onClose}
            className="text-gray-500 hover:text-gray-700 transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        {/* Content */}
        <div className="p-4 space-y-4">
          <p className="text-sm text-gray-600">Select a section to duplicate</p>

          {/* Section Selection */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Select Section to Duplicate *
            </label>
            <select
              value={selectedSectionId}
              onChange={(e) => setSelectedSectionId(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">Choose a section...</option>
              {sections.map((section) => (
                <option key={section.id} value={section.id}>
                  {section.title || section.id} ({section.id})
                </option>
              ))}
            </select>
          </div>

          {/* New Section Details */}
          {selectedSectionId && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    New Section ID *
                  </label>
                  <input
                    type="text"
                    value={newSectionId}
                    onChange={(e) => setNewSectionId(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                    placeholder="e.g., ur7-current-condition"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    New Title *
                  </label>
                  <input
                    type="text"
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                    placeholder="e.g., UR7 CURRENT CONDITION"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  New OPTION_ID Prefix *
                </label>
                <input
                  type="text"
                  value={newOptionIdPrefix}
                  onChange={(e) =>
                    setNewOptionIdPrefix(e.target.value.toUpperCase())
                  }
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="e.g., UR7"
                />
                <p className="text-xs text-gray-500 mt-1">
                  This prefix will replace existing prefixes in all OPTION_IDs
                  within the duplicated section
                </p>
              </div>
            </>
          )}

          {/* Error Display */}
          {error && (
            <div className="bg-red-50 border border-red-200 rounded-md p-3">
              <p className="text-sm text-red-800">{error}</p>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between p-4 border-t bg-gray-50">
          <button
            onClick={onClose}
            className="px-4 py-2 text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50 transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleDuplicate}
            disabled={
              !selectedSectionId ||
              !newSectionId ||
              !newTitle ||
              !newOptionIdPrefix
            }
            className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 transition-colors flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Copy size={16} />
            Duplicate Section
          </button>
        </div>
      </div>
    </div>
  );
};

export default DuplicateSectionModal;
