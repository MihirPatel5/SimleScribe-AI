export const hasConditionalRules = (logic) => {
  if (!logic) return false;

  const keysToCheck = [
    "show_if_any",
    "show_if_all",
    "show_if_all_groups", // multiple AND groups with OR logic
    "hide_if_any",
    "hide_if_all",
    "hide_if_all_groups", // multiple AND groups with OR logic
    "show_if_option",
    "hide_if_option",
  ];

  return keysToCheck.some((key) => {
    const value = logic[key];
    if (!value) return false;

    if (Array.isArray(value)) {
      return value.length > 0;
    }

    if (typeof value === "string") {
      return value.trim().length > 0;
    }

    return true;
  });
};

/**
 * Convenience helper: determine if a given option has any conditional logic.
 */
export const optionHasConditionalLogic = (option) =>
  !!option && hasConditionalRules(option.conditional_logic);

// Check whether a single condition matches any current selection key.
// This is a pure helper without React dependencies so it can be reused
// in components and other utilities.
export const checkConditionMatch = (condition, currentSelections) => {
  return Object.keys(currentSelections).some((selectionKey) => {
    const isSelected = currentSelections[selectionKey];
    if (!isSelected) return false;

    if (selectionKey === condition) {
      return true;
    }

    if (selectionKey.includes(condition)) {
      const isWordBoundary =
        selectionKey === condition ||
        selectionKey.startsWith(condition + "_") ||
        selectionKey.startsWith(condition + "-") ||
        selectionKey.endsWith("_" + condition) ||
        selectionKey.endsWith("-" + condition);
      return isWordBoundary;
    }

    return false;
  });
};

// Simplified option visibility evaluation that respects conditional logic.
// This mirrors the logic previously implemented inside the modal component
// but is exported as a pure function for reuse.
export const checkOptionVisibility = (option, currentSelections) => {
  if (!optionHasConditionalLogic(option)) {
    return true;
  }

  const {
    show_if_any,
    hide_if_any,
    show_if_all,
    show_if_all_groups,
    hide_if_all,
    hide_if_all_groups,
  } = option.conditional_logic;

  // Priority 1: hide_if_any
  if (hide_if_any && hide_if_any.length > 0) {
    const shouldHide = hide_if_any.some((condition) =>
      checkConditionMatch(condition, currentSelections),
    );
    if (shouldHide) return false;
  }

  // hide_if_all_groups (multiple AND groups with OR logic)
  if (
    hide_if_all_groups &&
    Array.isArray(hide_if_all_groups) &&
    hide_if_all_groups.length > 0
  ) {
    const anyGroupMatches = hide_if_all_groups.some((group) => {
      if (!Array.isArray(group) || group.length === 0) return false;
      const allConditionsInGroupMet = group.every((condition) =>
        checkConditionMatch(condition, currentSelections),
      );
      return allConditionsInGroupMet;
    });
    if (anyGroupMatches) return false;
  }

  // hide_if_all
  if (hide_if_all && hide_if_all.length > 0) {
    const allHideConditionsMet = hide_if_all.every((condition) =>
      checkConditionMatch(condition, currentSelections),
    );
    if (allHideConditionsMet) return false;
  }

  // show_if_all_groups
  if (
    show_if_all_groups &&
    Array.isArray(show_if_all_groups) &&
    show_if_all_groups.length > 0
  ) {
    const anyGroupMatches = show_if_all_groups.some((group) => {
      if (!Array.isArray(group) || group.length === 0) return false;
      const allConditionsInGroupMet = group.every((condition) =>
        checkConditionMatch(condition, currentSelections),
      );
      return allConditionsInGroupMet;
    });
    if (!anyGroupMatches) return false;
  }

  // show_if_all
  if (show_if_all && show_if_all.length > 0) {
    const allShowConditionsMet = show_if_all.every((condition) =>
      checkConditionMatch(condition, currentSelections),
    );
    if (!allShowConditionsMet) return false;
  }

  // show_if_any
  if (show_if_any && show_if_any.length > 0) {
    const anyShowConditionMet = show_if_any.some((condition) =>
      checkConditionMatch(condition, currentSelections),
    );
    if (!anyShowConditionMet) return false;
  }

  return true;
};

// Section-level conditional visibility used by the keyword selection modal.
// Mirrors the previous shouldShowSection React callback but as a pure helper.
export const shouldShowSectionImpl = (
  section,
  currentSelections,
  parsedSyntax,
  depth = 0,
) => {
  if (depth > 5) {
    return true;
  }

  // Non-conditional sections are always visible
  if (!section.is_conditional || !section.conditional_logic) {
    return true;
  }

  const {
    show_if_any,
    show_if_all,
    show_if_all_groups,
    show_if_option,
    hide_if_any,
    hide_if_all,
    hide_if_option,
  } = section.conditional_logic;

  // NOTE: We do NOT check parent section visibility for show_if_any conditions.
  // The conditions should be evaluated directly against current selections.
  // Checking parent visibility creates a chicken-and-egg problem where peer sections
  // that depend on the same conditions can never show because their "parents" are also hidden.

  // hide_if_option
  // FIX BUG-013: Check both direct match and use checkConditionMatch for better SELECT_MULTIPLE support
  if (hide_if_option) {
    const isOptionSelected =
      currentSelections[hide_if_option] === true ||
      checkConditionMatch(hide_if_option, currentSelections);
    if (isOptionSelected) {
      return false;
    }
  }

  // hide_if_any
  if (hide_if_any && hide_if_any.length > 0) {
    const shouldHide = hide_if_any.some((condition) => {
      return Object.keys(currentSelections).some((selectionKey) => {
        const isSelected = currentSelections[selectionKey];
        if (!isSelected) return false;

        if (selectionKey === condition) return true;

        if (selectionKey.includes(condition)) {
          const isWordBoundary =
            selectionKey === condition ||
            selectionKey.startsWith(condition + "_") ||
            selectionKey.startsWith(condition + "-") ||
            selectionKey.endsWith("_" + condition) ||
            selectionKey.endsWith("-" + condition);
          return isWordBoundary;
        }

        return false;
      });
    });

    if (shouldHide) {
      return false;
    }
  }

  // show_if_option
  // FIX BUG-013: Use checkConditionMatch to properly handle SELECT_MULTIPLE selections
  // This handles cases where condition might be option_id but selection is stored as option_key
  if (show_if_option) {
    const isOptionSelected =
      currentSelections[show_if_option] === true ||
      checkConditionMatch(show_if_option, currentSelections);
    return isOptionSelected;
  }

  // hide_if_all
  if (hide_if_all && hide_if_all.length > 0) {
    const allConditionsMet = hide_if_all.every((condition) => {
      return Object.keys(currentSelections).some((selectionKey) => {
        const isSelected = currentSelections[selectionKey];
        if (!isSelected) return false;

        if (selectionKey === condition) return true;

        if (selectionKey.includes(condition)) {
          const isWordBoundary =
            selectionKey === condition ||
            selectionKey.startsWith(condition + "_") ||
            selectionKey.startsWith(condition + "-") ||
            selectionKey.endsWith("_" + condition) ||
            selectionKey.endsWith("-" + condition);
          return isWordBoundary;
        }

        return false;
      });
    });

    if (allConditionsMet) {
      return false;
    }
  }

  // show_if_all_groups
  if (
    show_if_all_groups &&
    Array.isArray(show_if_all_groups) &&
    show_if_all_groups.length > 0
  ) {
    const anyGroupMatches = show_if_all_groups.some((group) => {
      if (!Array.isArray(group) || group.length === 0) return false;

      const allConditionsInGroupMet = group.every((condition) => {
        return Object.keys(currentSelections).some((selectionKey) => {
          const isSelected = currentSelections[selectionKey];
          if (!isSelected) return false;

          if (selectionKey === condition) return true;

          if (selectionKey.includes(condition)) {
            const isWordBoundary =
              selectionKey === condition ||
              selectionKey.startsWith(condition + "_") ||
              selectionKey.startsWith(condition + "-") ||
              selectionKey.endsWith("_" + condition) ||
              selectionKey.endsWith("-" + condition);
            return isWordBoundary;
          }

          return false;
        });
      });

      return allConditionsInGroupMet;
    });

    return anyGroupMatches;
  }

  // show_if_all
  if (show_if_all && show_if_all.length > 0) {
    const allConditionsMet = show_if_all.every((condition) => {
      return Object.keys(currentSelections).some((selectionKey) => {
        const isSelected = currentSelections[selectionKey];
        if (!isSelected) return false;

        if (selectionKey === condition) return true;

        if (selectionKey.includes(condition)) {
          const isWordBoundary =
            selectionKey === condition ||
            selectionKey.startsWith(condition + "_") ||
            selectionKey.startsWith(condition + "-") ||
            selectionKey.endsWith("_" + condition) ||
            selectionKey.endsWith("-" + condition);
          return isWordBoundary;
        }

        return false;
      });
    });

    return allConditionsMet;
  }

  // show_if_any (section-level INCLUDE_IF_ANY blocks)
  if (!show_if_any || show_if_any.length === 0) {
    // No INCLUDE_IF_ANY conditions -> behaves like EXCLUDE_IF_* only
    return true;
  }

  const shouldShow = show_if_any.some((condition) => {
    const hasMatch = Object.keys(currentSelections).some((selectionKey) => {
      const isSelected = currentSelections[selectionKey];

      if (!isSelected || isSelected === false) return false;

      // Exact match
      if (selectionKey === condition) {
        return true;
      }

      // Use word-boundary substring matching to handle prefixed/suffixed option IDs
      // This matches the behavior of option-level show_if_any logic
      if (selectionKey.includes(condition)) {
        const isWordBoundary =
          selectionKey === condition ||
          selectionKey.startsWith(condition + "_") ||
          selectionKey.startsWith(condition + "-") ||
          selectionKey.endsWith("_" + condition) ||
          selectionKey.endsWith("-" + condition);

        return isWordBoundary;
      }

      return false;
    });

    return hasMatch;
  });
  return shouldShow;
};

export const shouldShowOptionImpl = (option, currentSelections, depth = 0) => {
  if (depth > 5) {
    return true;
  }

  if (!optionHasConditionalLogic(option)) {
    return true;
  }

  const {
    show_if_any,
    hide_if_any,
    show_if_all,
    show_if_all_groups,
    hide_if_all,
    hide_if_all_groups,
  } = option.conditional_logic;

  // hide_if_any (highest priority)
  if (hide_if_any && hide_if_any.length > 0) {
    const shouldHide = hide_if_any.some((condition) => {
      const hasMatch = Object.keys(currentSelections).some((selectionKey) => {
        const isSelected = currentSelections[selectionKey];
        if (!isSelected) return false;

        if (selectionKey === condition) {
          return true;
        }

        if (selectionKey.includes(condition)) {
          const isWordBoundary =
            selectionKey === condition ||
            selectionKey.startsWith(condition + "_") ||
            selectionKey.startsWith(condition + "-") ||
            selectionKey.endsWith("_" + condition) ||
            selectionKey.endsWith("-" + condition);
          return isWordBoundary;
        }

        return false;
      });

      return hasMatch;
    });

    if (shouldHide) return false;
  }

  // hide_if_all_groups
  if (
    hide_if_all_groups &&
    Array.isArray(hide_if_all_groups) &&
    hide_if_all_groups.length > 0
  ) {
    const anyGroupMatches = hide_if_all_groups.some((group) => {
      if (!Array.isArray(group) || group.length === 0) return false;
      const allConditionsInGroupMet = group.every((condition) => {
        const hasMatch = Object.keys(currentSelections).some((selectionKey) => {
          const isSelected = currentSelections[selectionKey];
          if (!isSelected) return false;
          if (selectionKey === condition) return true;
          if (selectionKey.includes(condition)) {
            const isWordBoundary =
              selectionKey === condition ||
              selectionKey.startsWith(condition + "_") ||
              selectionKey.startsWith(condition + "-") ||
              selectionKey.endsWith("_" + condition) ||
              selectionKey.endsWith("-" + condition);
            return isWordBoundary;
          }
          return false;
        });
        return hasMatch;
      });
      return allConditionsInGroupMet;
    });
    if (anyGroupMatches) return false;
  }

  // hide_if_all
  if (hide_if_all && hide_if_all.length > 0) {
    const shouldHide = hide_if_all.every((condition) => {
      const hasMatch = Object.keys(currentSelections).some((selectionKey) => {
        const isSelected = currentSelections[selectionKey];
        if (!isSelected) return false;

        if (selectionKey === condition) return true;

        if (selectionKey.includes(condition)) {
          const isWordBoundary =
            selectionKey === condition ||
            selectionKey.startsWith(condition + "_") ||
            selectionKey.startsWith(condition + "-") ||
            selectionKey.endsWith("_" + condition) ||
            selectionKey.endsWith("-" + condition);
          return isWordBoundary;
        }

        return false;
      });
      return hasMatch;
    });

    if (shouldHide) return false;
  }

  // show_if_any
  if (show_if_any && show_if_any.length > 0) {
    const shouldShow = show_if_any.some((condition) => {
      const isConditionSelected = Object.keys(currentSelections).some(
        (selectionKey) => {
          const isSelected = currentSelections[selectionKey];
          if (!isSelected) return false;

          if (selectionKey === condition) return true;

          if (selectionKey.includes(condition)) {
            const isWordBoundary =
              selectionKey === condition ||
              selectionKey.startsWith(condition + "_") ||
              selectionKey.startsWith(condition + "-") ||
              selectionKey.endsWith("_" + condition) ||
              selectionKey.endsWith("-" + condition);
            return isWordBoundary;
          }

          return false;
        },
      );

      return isConditionSelected;
    });

    if (!shouldShow) return false;
  }

  // show_if_all_groups
  if (
    show_if_all_groups &&
    Array.isArray(show_if_all_groups) &&
    show_if_all_groups.length > 0
  ) {
    const anyGroupMatches = show_if_all_groups.some((group) => {
      if (!Array.isArray(group) || group.length === 0) return false;
      const allConditionsInGroupMet = group.every((condition) => {
        const hasMatch = Object.keys(currentSelections).some((selectionKey) => {
          const isSelected = currentSelections[selectionKey];
          if (!isSelected) return false;
          if (selectionKey === condition) return true;
          if (selectionKey.includes(condition)) {
            const isWordBoundary =
              selectionKey === condition ||
              selectionKey.startsWith(condition + "_") ||
              selectionKey.startsWith(condition + "-") ||
              selectionKey.endsWith("_" + condition) ||
              selectionKey.endsWith("-" + condition);
            return isWordBoundary;
          }
          return false;
        });
        return hasMatch;
      });
      return allConditionsInGroupMet;
    });
    if (!anyGroupMatches) return false;
  }

  // show_if_all
  if (show_if_all && show_if_all.length > 0) {
    const allConditionsMet = show_if_all.every((condition) => {
      const hasMatch = Object.keys(currentSelections).some((selectionKey) => {
        const isSelected = currentSelections[selectionKey];
        if (!isSelected) return false;

        if (selectionKey === condition) return true;

        if (selectionKey.includes(condition)) {
          const isWordBoundary =
            selectionKey === condition ||
            selectionKey.startsWith(condition + "_") ||
            selectionKey.startsWith(condition + "-") ||
            selectionKey.endsWith("_" + condition) ||
            selectionKey.endsWith("-" + condition);
          return isWordBoundary;
        }

        return false;
      });
      return hasMatch;
    });

    if (!allConditionsMet) return false;
  }

  return true;
};
