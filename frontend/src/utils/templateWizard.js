// Utilities for Template Wizard Phase 1
// - ID generation from titles
// - DSL serialization for sections only (Phase 1)

export const slugifyTitleToId = (title) => {
  if (!title) return "section";
  return title
    .toString()
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 60);
};

export const ensureUniqueId = (baseId, existingIds) => {
  let id = baseId || "section";
  let i = 1;
  const set = new Set(existingIds || []);
  while (set.has(id) || id.length === 0) {
    id = `${baseId || "section"}-${i++}`;
  }
  return id;
};

const prefixBodyBulletLines = (text) => {
  if (!text) return "";

  return text
    .toString()
    .split("\n")
    .map((line) => {
      const raw = line.toString();
      const trimmed = raw.trimStart();

      // Skip empty lines
      if (!trimmed.length) return raw;

      // Don't add bullet if already has one or if it's a tag line
      if (
        trimmed.startsWith("- ") ||
        trimmed.startsWith("-\t") ||
        trimmed.startsWith("[") || // Don't add bullets to tag lines
        trimmed.startsWith("]")
      )
        return raw;

      return `- ${raw}`;
    })
    .join("\n");
};

// FIXED: Properly serialize option attributes - PRESERVE OPTION_ID for all option types
const serializeOptionAttributes = ({
  keyword,
  id,
  isDefault,
  isTooltipOnly,
}) => {
  const parts = [];

  // 1. Required keyword (always first)
  const kw = (keyword || "").toString().replace(/"/g, '\\"');
  parts.push(`"${kw}"`);

  // 2. CRITICAL FIX: Preserve OPTION_ID for ALL option types (standalone AND select-one)
  if (id && id.trim().length > 0) {
    parts.push(`[OPTION_ID: "${id}"]`);
  }

  // 3. Include DEFAULT flag (keep it on the same line)
  if (isDefault) {
    parts.push(`[DEFAULT]`);
  }

  // 4. Include TOOLTIP_ONLY if needed
  if (isTooltipOnly) {
    parts.push(`[TOOLTIP_ONLY]`);
  }

  const result = parts.join(", ");
  return result;
};

const serializeOptionBlock = (
  opt,
  groupLabel = null,
  skipDependencyWrappers = false, // New parameter to skip dependency wrappers when grouping
) => {
  const baseAttrs = serializeOptionAttributes({
    keyword: opt.keyword,
    id: opt.id, // Preserve OPTION_ID for ALL option types
    isDefault: !!opt.default,
    isTooltipOnly: !!opt.isTooltipOnly,
    prompts: [],
  });

  // New: append SURFACES tag when surfaces metadata is present
  const surfaces = Array.isArray(opt?.metadata?.surfaces)
    ? opt.metadata.surfaces
    : [];

  const surfacesTag =
    surfaces.length > 0 ? `, [SURFACES: ["${surfaces.join('", "')}"]]` : "";

  const attrs = `${baseAttrs}${surfacesTag}`;

  // PRESERVE original body content without adding extra dashes
  const bodyRaw = (opt.body || "").toString();

  // Only normalize whitespace, don't add bullet points
  let body = bodyRaw.trim();
  if (body) {
    // Clean up excessive whitespace but preserve original bullet formatting
    body = body
      .split("\n")
      .map((line) => {
        const trimmed = line.trim();
        // Remove completely empty lines, preserve lines with content
        return trimmed.length > 0 ? trimmed : null;
      })
      .filter((line) => line !== null)
      .join("\n");
  }

  // Build the OPTION_IF tag with proper attribute order
  let optionTag = `[OPTION_IF: ${attrs}]`;
  if (groupLabel && groupLabel.trim().length > 0) {
    optionTag = `[OPTION_IF: ${attrs}, GROUP_LABEL: "${groupLabel.trim()}"]`;
  }

  // Build the option content
  const parts = [optionTag];
  if (body.length > 0) {
    parts.push(body);
  }
  parts.push(`[/OPTION_IF]`);

  const optionContent = parts.join("\n");

  // Skip dependency wrappers if we're grouping options (wrapper will be added at group level)
  if (skipDependencyWrappers) {
    return optionContent;
  }

  // Handle grouped dependency rules for standalone options with multiple AND groups.
  if (
    opt.depRulesGroups &&
    Array.isArray(opt.depRulesGroups) &&
    opt.depRulesGroups.length > 0
  ) {
    let wrappedContent = optionContent;

    opt.depRulesGroups.forEach((group) => {
      if (Array.isArray(group.rules) && group.rules.length > 0) {
        wrappedContent = wrapContentWithDeps(wrappedContent, group.rules);
      }
    });

    return wrappedContent;
  }

  // Fallback: flat depRules array
  if (opt.depRules && Array.isArray(opt.depRules) && opt.depRules.length > 0) {
    return wrapContentWithDeps(optionContent, opt.depRules);
  }

  return optionContent;
};

// Wrap block content with SHOW/HIDE options rules (block-level dependencies)
// Supports either blk.depRulesGroups (preferred) or blk.depRules (flat)
const wrapBlockWithDeps = (blk, content) => {
  // If no dependency rules, return content as-is
  const groups = Array.isArray(blk?.depRulesGroups) ? blk.depRulesGroups : null;
  const flatRules = Array.isArray(blk?.depRules) ? blk.depRules : [];

  if ((!groups || groups.length === 0) && flatRules.length === 0) {
    return content;
  }

  // Collect all rules from groups and flat rules
  const allRules = [];
  if (groups && groups.length) {
    groups.forEach((g) => {
      const rules = Array.isArray(g?.rules) ? g.rules : [];
      allRules.push(...rules);
    });
  }
  if (flatRules.length) {
    allRules.push(...flatRules);
  }

  if (allRules.length === 0) {
    return content;
  }

  // For SELECT_ONE or SELECT_MULTIPLE blocks, handle dependency rules properly
  if (blk?.type === "selectOne" || blk?.type === "selectMultiple") {
    // Collect option-level dependency rules to ensure they are preserved
    // when the block is rewritten by wrapSelectOneWithDeps
    if (Array.isArray(blk.options)) {
      blk.options.forEach((opt) => {
        const optId = opt.id;
        if (!optId) return;

        // Process rule groups
        if (Array.isArray(opt.depRulesGroups)) {
          opt.depRulesGroups.forEach((g) => {
            if (Array.isArray(g?.rules)) {
              g.rules.forEach((r) => {
                allRules.push({ ...r, targetOptionIds: [optId] });
              });
            }
          });
        }

        // Process flat rules
        if (Array.isArray(opt.depRules)) {
          opt.depRules.forEach((r) => {
            allRules.push({ ...r, targetOptionIds: [optId] });
          });
        }
      });
    }

    return wrapSelectOneWithDeps(content, allRules);
  }

  // For other block types, apply rules to entire content
  if (groups && groups.length > 0) {
    let wrappedContent = content;
    groups.forEach((group) => {
      if (Array.isArray(group.rules) && group.rules.length > 0) {
        wrappedContent = wrapContentWithDeps(wrappedContent, group.rules);
      }
    });
    return wrappedContent;
  }

  return wrapContentWithDeps(content, allRules);
};

// Validate nesting depth and enforce 2-level limitation (HIDE → SHOW)
const validateNestingDepth = (rules) => {
  const warnings = [];
  const flattenedRules = [];

  rules.forEach((rule, index) => {
    // Check if this rule would create deeper than 2-level nesting
    if (rule.action === "hide") {
      // HIDE rules are always at level 1
      flattenedRules.push({
        ...rule,
        nestingLevel: 1,
        originalIndex: index,
      });
    } else if (rule.action === "show") {
      // Check if this SHOW rule would be nested within a HIDE rule
      const lastRule = flattenedRules[flattenedRules.length - 1];
      if (
        lastRule &&
        lastRule.action === "hide" &&
        lastRule.nestingLevel === 1
      ) {
        // This SHOW rule can be nested within the HIDE rule (level 2)
        flattenedRules.push({
          ...rule,
          nestingLevel: 2,
          parentRuleIndex: flattenedRules.length - 1,
          originalIndex: index,
        });
      } else {
        // This SHOW rule cannot be nested, flatten it to level 1
        warnings.push({
          type: "nesting_flattened",
          message: `SHOW rule for options [${rule.targetOptionIds?.join(", ") || "unknown"}] was flattened to prevent deep nesting`,
          originalRule: rule,
          flattenedRule: {
            ...rule,
            nestingLevel: 1,
            originalIndex: index,
          },
        });
        flattenedRules.push({
          ...rule,
          nestingLevel: 1,
          originalIndex: index,
        });
      }
    }
  });

  return {
    rules: flattenedRules,
    warnings,
    isValid: warnings.length === 0,
  };
};

// Handle dependency rules for SELECT_ONE and SELECT_MULTIPLE blocks
const wrapSelectOneWithDeps = (content, rules) => {
  // Extract SELECT_ONE or SELECT_MULTIPLE header and footer
  const selectOneMatch = content.match(
    /^(\[SELECT_ONE[^\]]*\])([\s\S]*?)(\[\/SELECT_ONE\])$/,
  );
  const selectMultipleMatch = content.match(
    /^(\[SELECT_MULTIPLE[^\]]*\])([\s\S]*?)(\[\/SELECT_MULTIPLE\])$/,
  );

  let selectHeader, selectContent, selectFooter;
  if (selectOneMatch) {
    [, selectHeader, selectContent, selectFooter] = selectOneMatch;
  } else if (selectMultipleMatch) {
    [, selectHeader, selectContent, selectFooter] = selectMultipleMatch;
  } else {
    return content;
  }

  // Validate nesting depth and enforce 2-level limitation
  const validation = validateNestingDepth(rules);
  const validatedRules = validation.rules;

  // Log warnings if any rules were flattened (only in development)
  if (validation.warnings.length > 0 && import.meta.env?.DEV) {
    console.info(
      "Template Wizard: Dependency rules optimized for better performance:",
      validation.warnings.map((w) => w.message).join(", "),
    );
  }

  // Parse all OPTION_IF blocks and their dependency rules
  const optionPattern = /(\[OPTION_IF:[^\]]*\][\s\S]*?\[\/OPTION_IF\])/g;
  const allOptionBlocks = [];
  let optionMatch;

  while ((optionMatch = optionPattern.exec(selectContent)) !== null) {
    const optionBlock = optionMatch[1];
    const optionIdMatch = optionBlock.match(/OPTION_ID:\s*"([^"]+)"/);
    const optionId = optionIdMatch ? optionIdMatch[1] : null;

    allOptionBlocks.push({
      block: optionBlock,
      id: optionId,
      start: optionMatch.index,
      end: optionMatch.index + optionMatch[0].length,
    });
  }

  // Group options by their FULL set of rules (Signature based grouping)
  // This supports options having multiple rules (e.g. (A&B) OR (C&D)) and mixed nesting.
  const optionRulesMap = new Map(); // OptionID -> Rule[]

  // Initialize map for all found options
  allOptionBlocks.forEach((opt) => {
    if (opt.id) optionRulesMap.set(opt.id, []);
  });

  // Distribute rules to options with DEDUPLICATION
  validatedRules.forEach((rule) => {
    const targetIds = Array.isArray(rule?.targetOptionIds)
      ? rule.targetOptionIds
      : [];
    targetIds.forEach((id) => {
      if (optionRulesMap.has(id)) {
        const existingRules = optionRulesMap.get(id);

        // Check for duplicates
        const isDuplicate = existingRules.some((existing) => {
          // Basic properties check
          if (existing.action !== rule.action) return false;
          if (existing.match !== rule.match) return false;
          if ((existing.nestingLevel || 1) !== (rule.nestingLevel || 1))
            return false;

          // Option IDs check (order insensitive)
          const ids1 = (existing.optionIds || []).slice().sort();
          const ids2 = (rule.optionIds || []).slice().sort();
          if (ids1.length !== ids2.length) return false;
          return ids1.every((val, idx) => val === ids2[idx]);
        });

        if (!isDuplicate) {
          existingRules.push(rule);
        }
      }
    });
  });

  // Group options by Rule Signature
  const ruleSetGroups = new Map(); // Signature -> { options: [], rules: [], nestingKey: string }

  allOptionBlocks.forEach((optBlock, index) => {
    if (!optBlock.id) {
      // Option with no ID? Include as unwrapped/standalone or handle gracefully
      const key = "__no_id__";
      if (!ruleSetGroups.has(key))
        ruleSetGroups.set(key, { options: [], rules: [], firstIndex: index });
      ruleSetGroups.get(key).options.push(optBlock.block);
      return;
    }

    const rules = optionRulesMap.get(optBlock.id) || [];

    // Sort rules to create deterministic signature AND ensure consistent output
    // Sort by nesting level (asc), then action (hide first), then content (IDs)
    rules.sort((a, b) => {
      if ((a.nestingLevel || 1) !== (b.nestingLevel || 1))
        return (a.nestingLevel || 1) - (b.nestingLevel || 1);
      if (a.action !== b.action) return a.action === "hide" ? -1 : 1;

      // Secondary sort by IDs to ensure deterministic order (and group identical rules)
      const idsA = (a.optionIds || []).slice().sort().join(",");
      const idsB = (b.optionIds || []).slice().sort().join(",");
      return idsA.localeCompare(idsB);
    });

    // Create signature
    const signature = rules
      .map(
        (r) =>
          `${r.action}_${r.match}_${r.controllerSectionIndex}_${(r.optionIds || []).slice().sort().join(",")}_${r.nestingLevel || 1}`,
      )
      .join("|");

    const key = signature || "__no_rules__";

    if (!ruleSetGroups.has(key)) {
      ruleSetGroups.set(key, {
        options: [],
        rules: rules,
        firstIndex: index,
        nestingLevel:
          rules.length > 0 ? rules[rules.length - 1].nestingLevel : 0,
      });
    }

    ruleSetGroups.get(key).options.push(optBlock.block);
  });

  // Convert groups to array and sort
  // We want to preserve relative order of groups based on when they first appear,
  // but we might need to respect nesting if we were doing the old valid structure.
  // With the new structure, we render each "Rule Set Group" independently in sequence.
  const sortedGroups = Array.from(ruleSetGroups.values()).sort(
    (a, b) => a.firstIndex - b.firstIndex,
  );

  let result = selectHeader + "\n";

  sortedGroups.forEach((group) => {
    const { rules, options } = group;

    if (!rules || rules.length === 0) {
      result += options.join("\n") + "\n";
      return;
    }

    // Render Rules
    // Organize rules by nesting level
    // Level 1: [Rule1, Rule2] (Peers -> OR logic)
    // Level 2: [Rule3] (Nested)
    const levels = new Map();
    rules.forEach((r) => {
      const lvl = r.nestingLevel || 1;
      if (!levels.has(lvl)) levels.set(lvl, []);
      levels.get(lvl).push(r);
    });

    const sortedLevels = Array.from(levels.keys()).sort((a, b) => a - b);
    const openingTags = [];
    const closingTags = [];

    sortedLevels.forEach((lvl) => {
      let levelRules = levels.get(lvl);

      // Consolidate rules of the same type (action + match) at this level
      // to avoid redundant tags and nested wrappers.
      const merged = [];
      const buckets = new Map(); // "action_match" -> Rule

      levelRules.forEach((rule) => {
        if (hasComplexConditions(rule)) {
          merged.push(rule);
        } else {
          const match = rule.match || "any";
          // Only merge ANY (OR) rules - they can be safely combined.
          // ALL rules represent specific groups and should be kept distinct if they come from different groups.
          if (match === "any") {
            const key = `${rule.action}_${match}`;
            if (!buckets.has(key)) {
              buckets.set(key, {
                ...rule,
                optionIds: [...(rule.optionIds || [])],
              });
            } else {
              const existing = buckets.get(key);
              const newIds = new Set(existing.optionIds);
              (rule.optionIds || []).forEach((id) => newIds.add(id));
              existing.optionIds = Array.from(newIds);
            }
          } else {
            merged.push(rule);
          }
        }
      });

      levelRules = [...merged, ...Array.from(buckets.values())];

      // Render each rule at this level in its own tag pair.
      // Sequential wrapping ensures balanced tags: [TAG1][TAG2] content [/TAG2][/TAG1]
      levelRules.forEach((rule) => {
        const action = rule.action === "hide" ? "HIDE" : "SHOW";
        const match = rule.match || "any";
        const controllerIds = Array.isArray(rule.optionIds)
          ? rule.optionIds
          : [];

        let tag, tagValue;
        if (hasComplexConditions(rule)) {
          tag = `${action}_OPTIONS_IF_COMPLEX`;
          tagValue = buildComplexExpression(rule.conditions);
        } else if (match === "one" && controllerIds.length === 1) {
          tag = `${action}_OPTIONS_IF_OPTION`;
          tagValue = `"${controllerIds[0]}"`;
        } else if (match === "all" && controllerIds.length > 0) {
          tag = `${action}_OPTIONS_IF_ALL`;
          tagValue = controllerIds.map((v) => `"${v}"`).join(", ");
        } else {
          tag = `${action}_OPTIONS_IF_ANY`;
          tagValue = controllerIds.map((v) => `"${v}"`).join(", ");
        }

        openingTags.push(`[${tag}: ${tagValue}]`);
        closingTags.unshift(`[/${tag}]`);
      });
    });

    // Render Opening Tags
    result += openingTags.join("\n") + "\n";

    // Render Content
    result += options.join("\n") + "\n";

    // Render Closing Tags
    result += closingTags.join("\n") + "\n";
  });

  // Append footer
  result += selectFooter;

  return cleanupTemplateSpacing(result);
};

// Detect deep nesting patterns in template content and provide warnings
const detectDeepNesting = (content) => {
  const warnings = [];
  const suggestions = [];

  // Look for patterns that indicate deep nesting (more than 2 levels)
  const deepNestingPatterns = [
    // Pattern: HIDE_OPTIONS_IF containing SHOW_OPTIONS_IF containing HIDE_OPTIONS_IF
    /\[HIDE_OPTIONS_IF_[^\]]+\][\s\S]*?\[SHOW_OPTIONS_IF_[^\]]+\][\s\S]*?\[HIDE_OPTIONS_IF_[^\]]+\]/g,
    // Pattern: SHOW_OPTIONS_IF containing HIDE_OPTIONS_IF containing SHOW_OPTIONS_IF
    /\[SHOW_OPTIONS_IF_[^\]]+\][\s\S]*?\[HIDE_OPTIONS_IF_[^\]]+\][\s\S]*?\[SHOW_OPTIONS_IF_[^\]]+\]/g,
  ];

  deepNestingPatterns.forEach((pattern, index) => {
    const matches = content.match(pattern);
    if (matches) {
      warnings.push({
        type: "deep_nesting_detected",
        message: `Deep nesting pattern detected (${index === 0 ? "HIDE→SHOW→HIDE" : "SHOW→HIDE→SHOW"})`,
        pattern: matches[0],
        suggestion:
          "Consider flattening this logic into separate sequential blocks",
      });

      suggestions.push({
        type: "flattening_suggestion",
        message:
          "Flatten deep nesting by using separate HIDE/SHOW blocks sequentially",
        example: `Instead of:
[HIDE_OPTIONS_IF_ANY: "A"]
  [SHOW_OPTIONS_IF_OPTION: "B"]
    [HIDE_OPTIONS_IF_OPTION: "C"]
      [OPTION_IF: "X"]
    [/HIDE_OPTIONS_IF_OPTION]
  [/SHOW_OPTIONS_IF_OPTION]
[/HIDE_OPTIONS_IF_ANY]

Use:
[HIDE_OPTIONS_IF_ANY: "A"]
  [OPTION_IF: "Y"]
[/HIDE_OPTIONS_IF_ANY]

[SHOW_OPTIONS_IF_OPTION: "B"]
  [OPTION_IF: "Z"]
[/SHOW_OPTIONS_IF_OPTION]`,
      });
    }
  });

  return {
    warnings,
    suggestions,
    hasDeepNesting: warnings.length > 0,
  };
};

// Enhanced function to build complex boolean expressions
const buildComplexExpression = (conditions) => {
  if (!conditions) return "";

  // Handle simple array of conditions (backward compatibility)
  if (Array.isArray(conditions)) {
    return conditions.map((c) => `"${c}"`).join(", ");
  }

  // Handle complex nested conditions
  if (conditions.operator && conditions.groups) {
    const groupExpressions = conditions.groups.map((group) => {
      if (group.operator === "OR") {
        const items = group.items.map((item) => `"${item}"`).join(" OR ");
        return group.items.length > 1 ? `(${items})` : items;
      } else if (group.operator === "AND") {
        const items = group.items.map((item) => `"${item}"`).join(" AND ");
        return group.items.length > 1 ? `(${items})` : items;
      }
      return group.items.map((item) => `"${item}"`).join(", ");
    });

    return groupExpressions.join(` ${conditions.operator} `);
  }

  // Handle simple conditions object
  if (conditions.items) {
    return conditions.items.map((item) => `"${item}"`).join(", ");
  }

  return "";
};

// Check if conditions have nested groups requiring complex expression
const hasComplexConditions = (rule) => {
  return (
    rule.conditions &&
    rule.conditions.operator &&
    rule.conditions.groups &&
    rule.conditions.groups.length > 0
  );
};

// Detect if content already has dependency wrappers to prevent double-wrapping
const hasExistingDependencyWrapper = (content, newRules) => {
  if (!content || !newRules || newRules.length === 0) return false;

  // Check for each new rule if it already exists in the content
  return newRules.some((rule) => {
    const action = rule?.action === "hide" ? "HIDE" : "SHOW";
    const match = rule?.match || "any";
    const ids = Array.isArray(rule?.optionIds) ? rule.optionIds : [];

    if (ids.length === 0) return false;

    let expectedTag;
    if (match === "one" && ids.length === 1) {
      expectedTag = `${action}_OPTIONS_IF_OPTION`;
    } else if (match === "all") {
      expectedTag = `${action}_OPTIONS_IF_ALL`;
    } else {
      expectedTag = `${action}_OPTIONS_IF_ANY`;
    }

    // Check if this exact tag with these option IDs already exists
    const tagPattern = new RegExp(`\\[${expectedTag}:[^\\]]*\\]`, "i");
    const hasTag = tagPattern.test(content);

    if (hasTag) {
      // Also check if the option IDs match
      const idsPattern = ids.map((id) => `"${id}"`).join("|");
      const fullPattern = new RegExp(
        `\\[${expectedTag}:[^\\]]*(?:${idsPattern})[^\\]]*\\]`,
        "i",
      );
      return fullPattern.test(content);
    }

    return false;
  });
};

// Remove duplicate dependency wrappers from content
const removeDuplicateDependencyWrappers = (content) => {
  if (!content) return content;

  // Pattern to match dependency wrapper blocks
  const dependencyPatterns = [
    // HIDE/SHOW_OPTIONS_IF patterns
    /(\[(HIDE|SHOW)_OPTIONS_IF_(ANY|ALL|OPTION|COMPLEX):[^\]]+\])\s*\n\s*\1/gi,
    // INCLUDE/EXCLUDE_IF patterns
    /(\[(INCLUDE|EXCLUDE)_IF_(ANY|ALL|OPTION|SECTION|GROUP|CONDITION):[^\]]+\])\s*\n\s*\1/gi,
  ];

  let cleaned = content;

  // Remove duplicate opening tags
  dependencyPatterns.forEach((pattern) => {
    cleaned = cleaned.replace(pattern, "$1");
  });

  // Remove duplicate closing tags
  const closingPatterns = [
    /(\[\/(?:HIDE|SHOW)_OPTIONS_IF_(?:ANY|ALL|OPTION|COMPLEX)\])\s*\n\s*\1/gi,
    /(\[\/(?:INCLUDE|EXCLUDE)_IF_(?:ANY|ALL|OPTION|SECTION|GROUP|CONDITION)\])\s*\n\s*\1/gi,
  ];

  closingPatterns.forEach((pattern) => {
    cleaned = cleaned.replace(pattern, "$1");
  });

  return cleaned;
};

// Clean up excessive line breaks and spacing in template content
const cleanupTemplateSpacing = (content) => {
  if (!content) return content;

  // First remove duplicate dependency wrappers
  let cleaned = removeDuplicateDependencyWrappers(content);

  return (
    cleaned
      // Remove triple+ line breaks, keep maximum of 2
      .replace(/\n\s*\n\s*\n+/g, "\n\n")
      // Remove excessive spacing between closing tags
      .replace(/(\[\/[A-Z_]+\])\n\n+(\[\/[A-Z_]+\])/g, "$1\n$2")
      // Remove excessive spacing between opening and closing tags
      .replace(/(\[[A-Z_]+[^\]]*\])\n\n+(\[\/[A-Z_]+\])/g, "$1\n$2")
      // Clean up spacing around option blocks
      .replace(/(\[OPTION_IF[^\]]*\])\n\n+/g, "$1\n")
      .replace(/\n\n+(\[\/OPTION_IF\])/g, "\n$1")
      // Remove trailing whitespace from each line
      .split("\n")
      .map((line) => line.trimEnd())
      .join("\n")
      // Remove leading/trailing empty lines
      .trim()
  );
};

// Handle dependency rules for other block types
const wrapContentWithDeps = (content, rules) => {
  if (!rules || rules.length === 0) return content;

  // Check if content already has these dependency wrappers to prevent double-wrapping
  if (hasExistingDependencyWrapper(content, rules)) {
    if (import.meta.env?.DEV) {
      console.info(
        "Template Wizard: Dependency rules already exist - skipping duplicates for cleaner output",
      );
    }
    return content;
  }

  // Group rules into nested structure: outer rules wrap inner rules
  // This supports proper nesting like HIDE → SHOW or SHOW → HIDE
  let wrapped = content;

  // Consolidate rules of the same type (action + match) to avoid redundant tags
  const mergedRules = [];
  const buckets = new Map(); // "action_match" -> Rule

  rules.forEach((rule) => {
    if (hasComplexConditions(rule)) {
      mergedRules.push(rule);
    } else {
      const match = rule.match || "any";
      // Only merge ANY (OR) rules - they can be safely combined.
      // ALL rules represent specific groups and should be kept distinct as requested.
      if (match === "any") {
        const key = `${rule.action}_${match}`;
        if (!buckets.has(key)) {
          buckets.set(key, {
            ...rule,
            optionIds: [...(rule.optionIds || [])],
          });
        } else {
          const existing = buckets.get(key);
          const newIds = new Set(existing.optionIds);
          (rule.optionIds || []).forEach((id) => newIds.add(id));
          existing.optionIds = Array.from(newIds);
        }
      } else {
        mergedRules.push(rule);
      }
    }
  });

  const finalRules = [...mergedRules, ...Array.from(buckets.values())];

  // Process rules from innermost to outermost (reverse order)
  // This ensures proper nesting when serializing
  const reversedRules = finalRules.reverse();

  reversedRules.forEach((rule) => {
    const action = rule?.action === "hide" ? "HIDE" : "SHOW";

    // Check for enhanced complex conditions
    if (hasComplexConditions(rule)) {
      const expression = buildComplexExpression(rule.conditions);
      const tag = `${action}_OPTIONS_IF_COMPLEX`;
      // Use single line breaks to prevent extra spacing
      wrapped = `[${tag}: ${expression}]\n${wrapped}\n[/${tag}]`;
      return;
    }

    // Fallback to original logic for backward compatibility
    const match = rule?.match || "any";
    const ids = Array.isArray(rule?.optionIds) ? rule.optionIds : [];

    if (ids.length === 0) return;

    let tag, tagValue;
    if (match === "one" && ids.length === 1) {
      tag = `${action}_OPTIONS_IF_OPTION`;
      tagValue = `"${ids[0]}"`;
    } else if (match === "all") {
      tag = `${action}_OPTIONS_IF_ALL`;
      tagValue = ids.map((v) => `"${v}"`).join(", ");
    } else {
      tag = `${action}_OPTIONS_IF_ANY`;
      tagValue = ids.map((v) => `"${v}"`).join(", ");
    }

    // Use single line breaks to prevent extra spacing
    wrapped = `[${tag}: ${tagValue}]\n${wrapped}\n[/${tag}]`;
  });

  // Clean up any excessive spacing that may have been introduced
  return cleanupTemplateSpacing(wrapped);
};

// Helper function to wrap section content with a single dependency rule
const wrapSectionWithRule = (content, r) => {
  const action = r?.action === "exclude" ? "EXCLUDE" : "INCLUDE";
  const match = r?.match || "any"; // any | all | one | section | group | condition
  const ids = Array.isArray(r?.optionIds)
    ? r.optionIds.filter((s) => typeof s === "string" && s.trim().length)
    : [];

  // Check if content already has this section-level dependency wrapper
  if (ids.length > 0) {
    let expectedTag;
    if (match === "section") {
      expectedTag = `${action}_IF_SECTION`;
    } else if (match === "group") {
      expectedTag = `${action}_IF_GROUP`;
    } else if (match === "condition") {
      expectedTag = `${action}_IF_CONDITION`;
    } else if (match === "one") {
      expectedTag = `${action}_IF_OPTION`;
    } else if (match === "all") {
      expectedTag = `${action}_IF_ALL`;
    } else {
      expectedTag = `${action}_IF_ANY`;
    }

    // Check if this exact tag with these option IDs already exists
    const idsPattern = ids.map((id) => `"${id}"`).join("|");
    const fullPattern = new RegExp(
      `\\[${expectedTag}:[^\\]]*(?:${idsPattern})[^\\]]*\\]`,
      "i",
    );
    if (fullPattern.test(content)) {
      if (import.meta.env?.DEV) {
        console.info(
          `Template Wizard: Section dependency already exists - skipping ${expectedTag} for cleaner output`,
        );
      }
      return content;
    }
  }

  let wrappedContent = content;

  // Handle different match types
  if (match === "section" && ids.length > 0) {
    const tag = `${action}_IF_SECTION`;
    wrappedContent = [
      `[${tag}: ${ids.map((v) => `"${v}"`).join(", ")}]`,
      content,
      `[/${tag}]`,
    ].join("\n");
  } else if (match === "group" && ids.length > 0) {
    const tag = `${action}_IF_GROUP`;
    wrappedContent = [
      `[${tag}: ${ids.map((v) => `"${v}"`).join(", ")}]`,
      content,
      `[/${tag}]`,
    ].join("\n");
  } else if (match === "condition" && ids.length > 0) {
    const tag = `${action}_IF_CONDITION`;
    wrappedContent = [`[${tag}: ${ids.join(", ")}]`, content, `[/${tag}]`].join(
      "\n",
    );
  } else if (match === "one" && ids.length >= 1) {
    const tag = `${action}_IF_OPTION`;
    wrappedContent = [
      `[${tag}: ${ids.map((v) => `"${v}"`).join(", ")}]`,
      content,
      `[/${tag}]`,
    ].join("\n");
  } else if (match === "all" && ids.length > 0) {
    const tag = `${action}_IF_ALL`;
    wrappedContent = [
      `[${tag}: ${ids.map((v) => `"${v}"`).join(", ")}]`,
      content,
      `[/${tag}]`,
    ].join("\n");
  } else if (ids.length > 0) {
    // default any
    const tag = `${action}_IF_ANY`;
    wrappedContent = [
      `[${tag}: ${ids.map((v) => `"${v}"`).join(", ")}]`,
      content,
      `[/${tag}]`,
    ].join("\n");
  }

  // Clean up spacing in the wrapped content
  return cleanupTemplateSpacing(wrappedContent);
};

const serializeSectionInner = (sec) => {
  const lines = [];
  const title = (sec.title || "").toString().trim();
  let body = (sec.content || "").toString();
  const bodyTrim = body.trim();
  // Remove any placeholder text
  if (/^(your content here|section content here)$/i.test(bodyTrim)) {
    body = "";
  }

  // Check if content starts with [TOOTH_SURFACES] tag
  // If so, add it before the title
  const toothSurfacesMatch = body.match(/^\[TOOTH_SURFACES\]/);
  if (toothSurfacesMatch) {
    lines.push("[TOOTH_SURFACES]");
    // Remove the tag from body so it's not duplicated
    body = body.replace(/^\[TOOTH_SURFACES\]\s*/, "").trim();
  }

  lines.push(title);
  if (body.trim().length) lines.push(body);

  // Serialize blocks if present
  if (Array.isArray(sec.blocks) && sec.blocks.length) {
    let blocks = Array.isArray(sec.blocks) ? sec.blocks : [];

    // NEW: Convert standalone options with layout settings to SELECT_MULTIPLE blocks
    // This ensures that when users set columns/flow on standalone options,
    // they are properly wrapped in SELECT_MULTIPLE in the generated DSL
    // Strategy: If ANY standalone option has layout settings, group ALL standalone
    // options in that section together (using the first layout settings found)
    const standaloneOptionsWithLayout = blocks.filter(
      (blk) =>
        blk?.type === "option" &&
        (blk.columns > 1 || blk.flow === "TOP_TO_BOTTOM"),
    );

    if (standaloneOptionsWithLayout.length > 0) {
      // Get layout settings from the first standalone option with layout
      const firstWithLayout = standaloneOptionsWithLayout[0];
      const layoutColumns = firstWithLayout.columns || 1;
      const layoutFlow = firstWithLayout.flow || "LEFT_TO_RIGHT";
      const layoutLabel = firstWithLayout.groupLabel || null;

      // Collect all standalone options (with or without layout settings)
      const allStandaloneOptions = blocks.filter(
        (blk) => blk?.type === "option",
      );
      const otherBlocks = blocks.filter((blk) => blk?.type !== "option");

      // FIX BUG-014: Only group standalone options if there are no existing SELECT_MULTIPLE blocks
      // This prevents overwriting existing SELECT_MULTIPLE blocks and losing their labels/structure
      const hasExistingSelectMultiple = otherBlocks.some(
        (blk) => blk?.type === "selectMultiple",
      );

      // If we have standalone options and no existing SELECT_MULTIPLE blocks, group them
      if (allStandaloneOptions.length > 0 && !hasExistingSelectMultiple) {
        const selectMultipleBlock = {
          type: "selectMultiple",
          options: allStandaloneOptions.map((blk) => ({
            keyword: blk.keyword,
            id: blk.id,
            default: blk.default,
            isTooltipOnly: blk.isTooltipOnly,
            prompts: blk.prompts,
            body: blk.body,
            depRulesGroups: blk.depRulesGroups || [],
            depRules: blk.depRules || [],
          })),
          columns: layoutColumns,
          flow: layoutFlow,
          label: layoutLabel,
          depRulesGroups: [],
          depRules: [],
        };

        // Merge dependency rules from all standalone options at block level
        allStandaloneOptions.forEach((blk) => {
          if (blk.depRulesGroups && Array.isArray(blk.depRulesGroups)) {
            selectMultipleBlock.depRulesGroups.push(...blk.depRulesGroups);
          }
          if (blk.depRules && Array.isArray(blk.depRules)) {
            selectMultipleBlock.depRules.push(...blk.depRules);
          }
        });

        // Reconstruct blocks: other blocks first, then the SELECT_MULTIPLE block
        // Preserve original order by inserting SELECT_MULTIPLE where first standalone was
        const firstStandaloneIndex = blocks.findIndex(
          (blk) => blk?.type === "option",
        );
        const newBlocks = [...otherBlocks];
        newBlocks.splice(firstStandaloneIndex, 0, selectMultipleBlock);
        blocks = newBlocks;
      }
    }

    // Pre-compute grouping for standalone OPTION blocks (sections without SELECT_ONE).
    // Any blk.type === "option" that share the same dependency rules are
    // grouped under a single SHOW/HIDE wrapper, regardless of contiguity, while
    // preserving the order of first appearance.
    const optionGroupMap = new Map();
    const optionBlockGroupKeyByIndex = new Map();

    blocks.forEach((blk, idx) => {
      if (!blk || blk.type !== "option") return;

      const depGroups = Array.isArray(blk.depRulesGroups)
        ? blk.depRulesGroups
        : [];
      const extractedRules = [];

      depGroups.forEach((grp) => {
        if (Array.isArray(grp?.rules)) extractedRules.push(...grp.rules);
      });

      if (extractedRules.length === 0) {
        const directRules = Array.isArray(blk.depRules) ? blk.depRules : [];
        if (directRules.length) extractedRules.push(...directRules);
      }

      const firstRule = extractedRules[0] || null;
      if (!firstRule) return; // no dependency to group on

      // Build a signature that takes ALL dependency rules into account so that
      // options with multiple AND groups like (A&B) OR (C&D) are grouped only
      // when their full rule-set matches.
      const ruleSignature = extractedRules
        .map((rule) => {
          const {
            action = "",
            match = "any",
            optionIds = [],
            controllerSectionIndex,
          } = rule;
          const sortedIds = [...optionIds].sort();
          const ctrl =
            controllerSectionIndex == null
              ? "null"
              : String(controllerSectionIndex);
          return `${action}_${match}_${ctrl}_${sortedIds.join(",")}`;
        })
        .join("|");

      const key = ruleSignature;
      if (!optionGroupMap.has(key)) {
        optionGroupMap.set(key, {
          ruleSignature,
          rules: extractedRules, // Store ALL rules, not just first
          blocks: [],
          firstIdx: idx,
        });
      }
      optionGroupMap.get(key).blocks.push(blk);
      optionBlockGroupKeyByIndex.set(idx, key);
    });

    const renderedOptionGroups = new Set();

    blocks.forEach((blk, index) => {
      if (blk.type === "selectOne" || blk.type === "selectMultiple") {
        const isSelectMultiple = blk.type === "selectMultiple";
        const inner = (() => {
          const out = [];
          // Add SELECT_ONE tag with optional label, columns, and flow
          const parts = [];
          if (blk.columns && Number(blk.columns) > 1) {
            parts.push(`COLUMNS="${Number(blk.columns)}"`);
          }
          if (blk.flow && blk.flow === "TOP_TO_BOTTOM") {
            parts.push(`FLOW="TOP_TO_BOTTOM"`);
          }
          if (blk.label && blk.label.trim().length > 0) {
            parts.push(`"${blk.label.trim()}"`);
          }

          const tagName = isSelectMultiple ? "SELECT_MULTIPLE" : "SELECT_ONE";
          let selectTag = `[${tagName}]`;
          if (parts.length > 0) {
            selectTag = `[${tagName}: ${parts.join(", ")}]`;
          }
          out.push(selectTag);

          const options = Array.isArray(blk.options) ? blk.options : [];

          // NEW: order-agnostic grouping based on a normalized ruleSignature so identical
          // dependency rules merge even when options are not adjacent.
          const groupMap = new Map();

          options.forEach((opt, idx) => {
            // Collect dependency rules from supported structures
            const depRulesGroups = Array.isArray(opt.depRulesGroups)
              ? opt.depRulesGroups
              : [];
            let extractedRules = [];

            // 1️⃣ depRulesGroups with logical op (AND / OR)
            depRulesGroups.forEach((grp) => {
              if (Array.isArray(grp?.rules)) extractedRules.push(...grp.rules);
            });

            // 2️⃣ Fallback to flat depRules array
            if (extractedRules.length === 0) {
              const directRules = Array.isArray(opt.depRules)
                ? opt.depRules
                : [];
              if (directRules.length) extractedRules.push(...directRules);
            }

            const firstRule = extractedRules[0] || null;

            // Build a stable signature for *the first* rule (enough to decide grouping).
            // Any / One normalisation for single-ID rule so logically identical rules group.
            let ruleSignature = null;
            if (firstRule) {
              const {
                action = "",
                match = "any",
                optionIds = [],
                controllerSectionIndex,
              } = firstRule;
              const sortedIds = [...optionIds].sort();
              const ctrl =
                controllerSectionIndex == null
                  ? "null"
                  : String(controllerSectionIndex);
              ruleSignature = `${action}_${match}_${ctrl}_${sortedIds.join(",")}`;
            }

            // Bucket by signature (or __no_rule__) and remember original order via firstIdx.
            const key = ruleSignature ?? "__no_rule__";
            if (!groupMap.has(key)) {
              groupMap.set(key, {
                ruleSignature,
                rule: firstRule,
                options: [],
                firstIdx: idx,
                allRules: extractedRules,
              });
            }
            groupMap.get(key).options.push(opt);
          });

          // Convert map to array preserving original order of first appearance
          const groupedOptions = Array.from(groupMap.values()).sort(
            (a, b) => a.firstIdx - b.firstIdx,
          );

          // Serialize grouped options: multi-option groups share dependency
          // wrappers derived from all of their rules. This allows multiple
          // SHOW_OPTIONS_IF_ALL wrappers to stack when multiple AND rules
          // exist for the same SELECT_ONE block.
          groupedOptions.forEach((group) => {
            if (group.ruleSignature && group.options.length > 1 && group.rule) {
              // Serialize options without their own wrappers
              const serializedOptions = group.options.map((opt) =>
                serializeOptionBlock(opt, null, true),
              );

              const baseContent = serializedOptions.join("\n");
              const allRules = Array.isArray(group.allRules)
                ? group.allRules
                : [group.rule];

              const wrapped = wrapContentWithDeps(baseContent, allRules);
              out.push(wrapped);
            } else {
              // Single option or no shared dependency rule: serialize each option
              group.options.forEach((opt) => {
                out.push(serializeOptionBlock(opt, null, false));
              });
            }
          });

          const closingTag = isSelectMultiple
            ? "[/SELECT_MULTIPLE]"
            : "[/SELECT_ONE]";
          out.push(closingTag);
          return out.join("\n");
        })();
        // Handle block-level dependencies: wrap the SELECT_ONE/SELECT_MULTIPLE block
        // with block-level dependency rules. Block-level and option-level dependencies
        // are independent - block-level wraps the entire block, option-level wraps individual options.
        // IMPORTANT: Always apply block-level dependencies if they exist, regardless of option-level rules.
        const hasBlockLevelDeps =
          (blk.depRulesGroups &&
            Array.isArray(blk.depRulesGroups) &&
            blk.depRulesGroups.length > 0) ||
          (blk.depRules &&
            Array.isArray(blk.depRules) &&
            blk.depRules.length > 0);

        if (hasBlockLevelDeps) {
          // Wrap the entire block with block-level dependencies
          lines.push(wrapBlockWithDeps(blk, inner));
        } else {
          // No block-level dependencies, just add the inner content
          lines.push(inner);
        }
      } else if (blk.type === "option") {
        // Standalone OPTION block - may participate in cross-block grouping.
        const groupKey = optionBlockGroupKeyByIndex.get(index);

        if (groupKey && !renderedOptionGroups.has(groupKey)) {
          const group = optionGroupMap.get(groupKey);
          if (
            !group ||
            !group.rules ||
            group.rules.length === 0 ||
            group.blocks.length <= 1
          ) {
            // Fallback to individual handling
            const optionContent = serializeOptionBlock(blk, blk.groupLabel);
            lines.push(optionContent);
          } else {
            // ==== REPLACE THIS SECTION WITH YOUR NEW CODE ====
            // Check if this is a simple case (single rule) vs complex case (multiple AND groups)
            if (group.rules.length === 1) {
              // Simple case: single dependency rule - use shared wrapper
              const rule = group.rules[0];
              const actionUpper = rule.action === "show" ? "SHOW" : "HIDE";
              const match = rule.match || "any";
              const ids = Array.isArray(rule.optionIds) ? rule.optionIds : [];

              if (!ids.length) {
                // No valid controller IDs, render each option individually without grouping
                group.blocks.forEach((b) => {
                  const optionContent = serializeOptionBlock(b, b.groupLabel);
                  lines.push(optionContent);
                });
              } else {
                let tag;
                let tagValue;

                // Handle all supported option types
                if (match === "one" && ids.length === 1) {
                  tag = `${actionUpper}_OPTIONS_IF_OPTION`;
                  tagValue = `"${ids[0]}"`;
                } else if (match === "all") {
                  tag = `${actionUpper}_OPTIONS_IF_ALL`;
                  tagValue = ids.map((v) => `"${v}"`).join(", ");
                } else {
                  tag = `${actionUpper}_OPTIONS_IF_ANY`;
                  tagValue = ids.map((v) => `"${v}"`).join(", ");
                }

                // Serialize options WITHOUT individual wrappers (skipDependencyWrappers = true)
                const serializedOptions = group.blocks.map((b) =>
                  serializeOptionBlock(b, b.groupLabel, true),
                );

                // Apply shared wrapper around all grouped options
                lines.push(
                  `[${tag}: ${tagValue}]` +
                    "\n" +
                    serializedOptions.join("\n") +
                    "\n" +
                    `[/${tag}]`,
                );
              }
            } else {
              // Complex case: multiple dependency rules - apply sequential shared wrappers
              let wrappedContent = group.blocks
                .map(
                  (b) => serializeOptionBlock(b, b.groupLabel, true), // Skip individual wrappers
                )
                .join("\n");

              // Apply ALL dependency rules as sequential outer wrappers
              // Process in reverse order for proper nesting (innermost rule first)
              const reversedRules = [...group.rules].reverse();

              reversedRules.forEach((rule) => {
                const actionUpper = rule.action === "show" ? "SHOW" : "HIDE";
                const match = rule.match || "any";
                const ids = Array.isArray(rule.optionIds) ? rule.optionIds : [];

                if (ids.length > 0) {
                  let tag;
                  let tagValue;

                  // Handle all supported option types
                  if (match === "one" && ids.length === 1) {
                    tag = `${actionUpper}_OPTIONS_IF_OPTION`;
                    tagValue = `"${ids[0]}"`;
                  } else if (match === "all") {
                    tag = `${actionUpper}_OPTIONS_IF_ALL`;
                    tagValue = ids.map((v) => `"${v}"`).join(", ");
                  } else {
                    tag = `${actionUpper}_OPTIONS_IF_ANY`;
                    tagValue = ids.map((v) => `"${v}"`).join(", ");
                  }

                  // Wrap the content with this dependency rule
                  wrappedContent = `[${tag}: ${tagValue}]\n${wrappedContent}\n[/${tag}]`;
                }
              });

              lines.push(wrappedContent);
            }
            // ==== END OF REPLACEMENT SECTION ====

            renderedOptionGroups.add(groupKey);
          }
        } else if (blk.type === "optionsIf") {
          // Serialize grouped checkbox blocks into [OPTIONS] tags
          const out = [];
          const parts = [];
          if (blk.columns && Number(blk.columns) > 1) {
            parts.push(`COLUMNS="${Number(blk.columns)}"`);
          }
          if (blk.flow && blk.flow === "TOP_TO_BOTTOM") {
            parts.push(`FLOW="TOP_TO_BOTTOM"`);
          }
          if (blk.label && blk.label.trim().length > 0) {
            parts.push(`"${blk.label.trim()}"`);
          }

          let optionsTag = "[OPTIONS]";
          if (parts.length > 0) {
            optionsTag = `[OPTIONS: ${parts.join(", ")}]`;
          }
          out.push(optionsTag);

          const options = Array.isArray(blk.options) ? blk.options : [];
          options.forEach((opt) => {
            out.push(serializeOptionBlock(opt, null, false));
          });

          out.push("[/OPTIONS]");
          lines.push(out.join("\n"));
        } else if (!groupKey) {
          // Not part of a group: behave as before.
          const optionContent = serializeOptionBlock(blk, blk.groupLabel);
          lines.push(optionContent);
        }
      } else if (blk.type === "text") {
        if (blk.value) lines.push(blk.value.toString());
      } else if (blk.type === "toothChart") {
        // Legacy tooth chart block
        const title = (blk.title || "").toString().trim();
        const content = (blk.content || "").toString();
        if (title) lines.push(title);
        if (content.trim().length) lines.push(prefixBodyBulletLines(content));
        if (blk.dsl && blk.dsl.trim().length) {
          lines.push(blk.dsl);
        }
      } else if (blk.type === "dentalChart") {
        // New dental chart block
        if (blk.dsl && blk.dsl.trim().length) {
          lines.push(blk.dsl);
        }
      }
    });
  }

  return lines.join("\n");
};

// Helper function to get the first option name from a group block for display purposes
export const getFirstOptionName = (block) => {
  if (
    !block ||
    (block.type !== "selectOne" &&
      block.type !== "selectMultiple" &&
      block.type !== "optionsIf")
  )
    return "";
  const options = Array.isArray(block.options) ? block.options : [];
  if (options.length === 0) return "";
  const firstOption = options[0];
  return firstOption?.keyword || "";
};

// Helper function to get a display name for a group block (SELECT_ONE or OPTIONS)
export const getSelectOneBlockDisplayName = (block, index) => {
  if (
    !block ||
    (block.type !== "selectOne" &&
      block.type !== "selectMultiple" &&
      block.type !== "optionsIf")
  ) {
    return `Block #${index + 1}`;
  }

  const prefix =
    block.type === "selectOne"
      ? "SELECT_ONE"
      : block.type === "selectMultiple"
        ? "SELECT_MULTIPLE"
        : "OPTIONS";

  // Priority 1: Use block label if it exists (most descriptive)
  if (block.label && block.label.trim().length > 0) {
    return `${prefix}: ${block.label.trim()}`;
  }

  // Priority 2: Show first 2-3 option names for better context
  const options = Array.isArray(block.options) ? block.options : [];
  if (options.length === 0) {
    return `${prefix} Block #${index + 1}`;
  }

  const optionNames = options
    .slice(0, 3)
    .map((opt) => opt?.keyword || opt?.id || "")
    .filter(Boolean);

  if (optionNames.length === 0) {
    return `${prefix} Block #${index + 1}`;
  }

  if (optionNames.length === 1) {
    return `${prefix}: ${optionNames[0]}`;
  } else if (optionNames.length === 2) {
    return `${prefix}: ${optionNames[0]}, ${optionNames[1]}`;
  } else {
    // Show 2 options + "..."
    return `${prefix}: ${optionNames[0]}, ${optionNames[1]}...`;
  }
};

export const serializeSectionsToDSL = (sections) => {
  if (!Array.isArray(sections)) return "";

  // Detect deep nesting patterns in the entire template
  const fullContent = sections
    .map((sec) => {
      const sectionContent = serializeSectionInner(sec);
      return `[SECTION_NAME: "${sec.id || "section"}"]\n[SECTION]\n${sectionContent}\n[/SECTION]\n[/SECTION_NAME]`;
    })
    .join("\n\n");

  const nestingAnalysis = detectDeepNesting(fullContent);
  if (nestingAnalysis.hasDeepNesting && import.meta.env?.DEV) {
    console.info(
      "Template Wizard: Complex dependency structure detected - automatically optimized for better performance",
    );
  }

  const serializedSections = sections
    .map((sec) => {
      // Special-case: INCLUDE_IF_OPTION wraps a minimal section (no [SECTION] tags)
      if (
        typeof sec.includeIfOption === "string" &&
        sec.includeIfOption.trim().length
      ) {
        const id = sec.id || slugifyTitleToId(sec.title);
        const title = (sec.title || "").toString().trim();
        const bodyRaw = (sec.content || "").toString();
        const body = bodyRaw.trim().length ? bodyRaw : "";
        const parts = [
          `[INCLUDE_IF_OPTION: "${sec.includeIfOption}"]`,
          `[SECTION_NAME: "${id}"]`,
          title,
        ];
        if (body) parts.push(body);
        parts.push(`[/SECTION_NAME]`);
        parts.push(`[/INCLUDE_IF_OPTION]`);
        return parts.join("\n");
      }

      const id = sec.id || slugifyTitleToId(sec.title);
      const isMandatory = !!sec.mandatory;
      const isTooltipOnly = !!sec.isTooltipOnly;

      // Build opening tag with attributes
      let openTagBase = isMandatory ? "SECTION_MANDATORY" : "SECTION";
      const attrs = [];
      if (sec.columns && Number(sec.columns) > 1) {
        attrs.push(`COLUMNS="${sec.columns}"`);
      }
      if (sec.flow && sec.flow === "TOP_TO_BOTTOM") {
        attrs.push(`FLOW="${sec.flow}"`);
      }

      let open = `[${openTagBase}]`;
      if (attrs.length > 0) {
        open = `[${openTagBase}: ${attrs.join(", ")}]`;
      }

      const close = isMandatory ? "[/SECTION_MANDATORY]" : "[/SECTION]";

      // Build section block with optional [TOOLTIP_ONLY] tag
      const sectionParts = [
        `[SECTION_NAME: "${id}"]`,
        isTooltipOnly ? `${open} [TOOLTIP_ONLY]` : open,
        serializeSectionInner(sec),
        close,
        "[/SECTION_NAME]",
      ];

      const sectionBlock = sectionParts.join("\n");

      // Backward compatible: INCLUDE_IF_ANY on the section
      const includeIds = Array.isArray(sec.includeIfAny)
        ? sec.includeIfAny
            .map((s) => s)
            .filter((s) => typeof s === "string" && s.trim().length)
        : [];

      if (includeIds.length > 0) {
        const wrappedSection = [
          `[INCLUDE_IF_ANY: ${includeIds.map((v) => `"${v}"`).join(", ")}]`,
          sectionBlock,
          `[/INCLUDE_IF_ANY]`,
        ].join("\n");
        return cleanupTemplateSpacing(wrappedSection);
      }

      // New: depRulesGroups (grouped rules with AND/OR logic) or depRules (flat rules)
      const groups = Array.isArray(sec.depRulesGroups)
        ? sec.depRulesGroups
        : null;
      const rules = Array.isArray(sec.depRules) ? sec.depRules : [];

      if (!groups && rules.length === 0) return sectionBlock;

      let wrapped = sectionBlock;

      if (groups && groups.length > 0) {
        // Check if we have multiple AND groups that should be OR'd together
        // This happens when we have multiple groups, each with one rule of type "include:all" or "exclude:all"
        const andGroups = groups.filter((group) => {
          const groupRules = Array.isArray(group?.rules) ? group.rules : [];
          return (
            groupRules.length === 1 &&
            groupRules[0]?.action === "include" &&
            groupRules[0]?.match === "all"
          );
        });

        if (andGroups.length > 1) {
          // Multiple AND groups with OR logic: output sequential [INCLUDE_IF_ALL] tags
          // Pattern: Multiple opening tags, single closing tag
          // [INCLUDE_IF_ALL: "A"] [INCLUDE_IF_ALL: "B", "C"] [SECTION_NAME: ...] ... [/SECTION_NAME] [/INCLUDE_IF_ALL]
          const openingTags = [];
          andGroups.forEach((group) => {
            const rule = group.rules[0];
            const ids = Array.isArray(rule?.optionIds)
              ? rule.optionIds.filter(
                  (s) => typeof s === "string" && s.trim().length,
                )
              : [];
            if (ids.length > 0) {
              openingTags.push(
                `[INCLUDE_IF_ALL: ${ids.map((v) => `"${v}"`).join(", ")}]`,
              );
            }
          });

          if (openingTags.length > 0) {
            // Insert opening tags before section, add single closing tag after
            const sectionParts = sectionBlock.split("\n");
            // Find where [SECTION_NAME] starts
            const sectionNameIndex = sectionParts.findIndex((line) =>
              line.includes("[SECTION_NAME:"),
            );

            if (sectionNameIndex >= 0) {
              // Insert opening tags before [SECTION_NAME]
              sectionParts.splice(sectionNameIndex, 0, ...openingTags);

              // Find the last [/SECTION_NAME] and add closing tag after it
              let lastSectionNameCloseIndex = -1;
              for (let i = sectionParts.length - 1; i >= 0; i--) {
                if (sectionParts[i].includes("[/SECTION_NAME]")) {
                  lastSectionNameCloseIndex = i;
                  break;
                }
              }

              if (lastSectionNameCloseIndex >= 0) {
                sectionParts.splice(
                  lastSectionNameCloseIndex + 1,
                  0,
                  "[/INCLUDE_IF_ALL]",
                );
              }

              return cleanupTemplateSpacing(sectionParts.join("\n"));
            }
          }

          // Fallback: wrap normally if we can't find section boundaries
          let result = sectionBlock;
          andGroups.forEach((group) => {
            const rule = group.rules[0];
            const ids = Array.isArray(rule?.optionIds)
              ? rule.optionIds.filter(
                  (s) => typeof s === "string" && s.trim().length,
                )
              : [];
            if (ids.length > 0) {
              result = [
                `[INCLUDE_IF_ALL: ${ids.map((v) => `"${v}"`).join(", ")}]`,
                result,
                `[/INCLUDE_IF_ALL]`,
              ].join("\n");
            }
          });
          return cleanupTemplateSpacing(result);
        } else {
          // Handle other grouped rules - nest wrappers for each group
          groups.forEach((group) => {
            const groupRules = Array.isArray(group?.rules) ? group.rules : [];
            groupRules.forEach((r) => {
              wrapped = wrapSectionWithRule(wrapped, r);
            });
          });
        }
      } else {
        // Handle flat rules
        rules.forEach((r) => {
          wrapped = wrapSectionWithRule(wrapped, r);
        });
      }

      return wrapped;
    })
    .join("\n\n");

  // Apply final cleanup to the entire template
  return cleanupTemplateSpacing(serializedSections);
};
