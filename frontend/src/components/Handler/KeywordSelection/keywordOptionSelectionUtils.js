export function applyOptionSelectionChange({
  optionKey,
  parsedSyntax,
  keywordSelections,
  prevSelections,
  userDisabledDefaultsRef,
  autoDeselectHiddenOptions,
}) {
  let targetSection = null;
  let targetOption = null;

  if (Array.isArray(parsedSyntax)) {
    for (const section of parsedSyntax) {
      if (section.options) {
        const option = section.options.find((o) => o.option_key === optionKey);
        if (option) {
          targetSection = section;
          targetOption = option;
          break;
        }
      }
    }
  }

  if (!targetSection || !targetOption) {
    return prevSelections;
  }

  const isSectionMandatory = !!(
    targetSection.mandatory ?? targetSection.is_mandatory
  );

  // --- Mandatory select_one group pre-check ---
  if (
    targetOption.select_one_group !== undefined &&
    targetOption.select_one_group !== null
  ) {
    const targetGroupIndex = targetOption.select_one_group;
    const groupOptions = Array.isArray(targetSection.options)
      ? targetSection.options.filter(
          (opt) => opt.select_one_group === targetGroupIndex,
        )
      : [];
    const groupHasDeps = groupOptions.some(
      (opt) => opt && opt.conditional_logic,
    );
    const isMandatorySelectOneGroup = isSectionMandatory && !groupHasDeps;
    const isCurrentlySelected = !!keywordSelections[optionKey];

    if (isMandatorySelectOneGroup && isCurrentlySelected) {
      return prevSelections;
    }
  }

  const newSelections = { ...prevSelections };

  // === Handle RADIO button behavior ===
  if (
    targetOption.select_one_group !== undefined &&
    targetOption.select_one_group !== null
  ) {
    const targetGroupIndex = targetOption.select_one_group;
    const isCurrentlySelected = !!newSelections[optionKey];

    // If this radio is already selected, toggle it off first (non-mandatory groups)
    if (isCurrentlySelected) {
      // Remove current option from selections
      if (targetOption.keywords?.length) {
        targetOption.keywords.forEach((kw) => delete newSelections[kw]);
      }
      if (targetOption.option_id) delete newSelections[targetOption.option_id];
      delete newSelections[targetOption.option_key];

      if (targetOption.is_default) {
        // User explicitly disabled the default – remember this choice
        userDisabledDefaultsRef.current.add(targetOption.option_key);
      } else {
        // A non-default option was toggled off – revert to the group default if allowed
        const fallbackDefault = targetSection.options.find(
          (opt) =>
            opt.is_default &&
            (opt.select_one_group ?? null) === targetGroupIndex &&
            !userDisabledDefaultsRef.current.has(opt.option_key),
        );
        if (fallbackDefault) {
          // Apply fallback default
          if (fallbackDefault.keywords?.length) {
            fallbackDefault.keywords.forEach(
              (kw) => (newSelections[kw] = true),
            );
          }
          if (fallbackDefault.option_id)
            newSelections[fallbackDefault.option_id] = true;
          newSelections[fallbackDefault.option_key] = true;

          if (
            targetSection.type === "select_one" ||
            targetSection.input_type === "radio"
          ) {
            newSelections[targetSection.section_key] =
              fallbackDefault.option_key;
          }
        }
      }
      return autoDeselectHiddenOptions(newSelections);
    }

    targetSection.options
      .filter((option) => option.select_one_group === targetGroupIndex)
      .forEach((option) => {
        if (option.keywords && option.keywords.length > 0) {
          option.keywords.forEach((keyword) => {
            delete newSelections[keyword];
          });
        }
        if (option.option_id) {
          delete newSelections[option.option_id];
        }
        delete newSelections[option.option_key];

        if (option.is_default) {
          userDisabledDefaultsRef.current.add(option.option_key);
        }
      });
  } else {
    // === Handle CHECKBOX behavior ===
    const isCurrentlySelected = !!newSelections[optionKey];
    if (isCurrentlySelected) {
      if (targetOption.keywords && targetOption.keywords.length > 0) {
        targetOption.keywords.forEach((keyword) => {
          delete newSelections[keyword];
        });
      }
      if (targetOption.option_id) {
        delete newSelections[targetOption.option_id];
      }
      delete newSelections[optionKey];
      if (targetOption.is_default) {
        userDisabledDefaultsRef.current.add(targetOption.option_key);
      }
      return autoDeselectHiddenOptions(newSelections);
    }
  }

  // === Add the selected option's keywords and IDs ===
  if (targetOption.keywords && targetOption.keywords.length > 0) {
    targetOption.keywords.forEach((keyword) => {
      newSelections[keyword] = true;
    });
  }

  if (targetOption.option_id) {
    newSelections[targetOption.option_id] = true;
  }

  // Mark this option as selected
  newSelections[optionKey] = true;
  if (targetOption.is_default) {
    userDisabledDefaultsRef.current.delete(targetOption.option_key);
  }

  // For select_one sections, track the section selection
  if (
    targetSection.type === "select_one" ||
    targetSection.input_type === "radio"
  ) {
    // Store the selected option_key for this section so any logic that
    // inspects section.section_key can see which choice is active.
    newSelections[targetSection.section_key] = targetOption.option_key;
  }

  return autoDeselectHiddenOptions(newSelections);
}
