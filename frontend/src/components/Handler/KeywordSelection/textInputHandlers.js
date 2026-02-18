// Utilities for text input handling in KeywordSelectionModalComponent.
// Kept free of React hooks so they can be reused or tested easily.

export function handleTextInputChangeImpl({
  inputKey,
  value,
  setTempTextInputValues,
  setTextInputValues,
  validationErrors,
  setValidationErrors,
}) {
  // Update temporary state immediately for UI responsiveness
  setTempTextInputValues((prev) => ({
    ...prev,
    [inputKey]: value,
  }));

  // For product selections, immediately save to textInputValues
  setTextInputValues((prev) => {
    const updated = { ...prev, [inputKey]: value };
    return updated;
  });

  // Clear validation errors for this field when user starts typing
  if (validationErrors && validationErrors.length > 0 && setValidationErrors) {
    setValidationErrors((prev) =>
      prev.filter(
        (error) =>
          error.optionKey !== inputKey && error.placeholderName !== inputKey,
      ),
    );
  }
}

export function validateRequiredInputsImpl({
  parsedSyntax,
  keywordSelections,
  textInputValues,
  tempTextInputValues,
  shouldShowSection,
  shouldShowOption,
  selectedInfoSheets = [],
}) {
  const errors = [];

  if (!Array.isArray(parsedSyntax)) return errors;

  parsedSyntax.forEach((section) => {
    // Skip validation for sections that shouldn't be shown
    if (!shouldShowSection || !shouldShowSection(section, keywordSelections)) {
      return;
    }
    const visibleOptions = (section.options || []).filter((opt) =>
      shouldShowOption ? shouldShowOption(opt, keywordSelections) : true,
    );

    const isToothChart = !!section.is_tooth_chart;
    const toothSelection =
      keywordSelections[`_tooth_surfaces_${section.section_key}`];
    const hasToothSelection =
      toothSelection && Object.keys(toothSelection).length > 0;

    const hasSelectionInSection =
      visibleOptions.some((option) => {
        const optionId = option.option_id;
        const optionKey = option.option_key;
        return (
          (optionId && keywordSelections[optionId]) ||
          (optionKey && keywordSelections[optionKey])
        );
      }) ||
      (isToothChart && hasToothSelection);

    if ((visibleOptions.length > 0 || isToothChart) && !hasSelectionInSection) {
      errors.push({
        type: "section_empty",
        sectionKey: section.section_key,
        sectionName:
          section.heading || section.section_name || section.section_key,
        displayText: "No selection made",
        isSectionLevel: true,
        isMandatory: !!(section.mandatory ?? section.is_mandatory),
      });
    }

    section.options?.forEach((option) => {
      const isSelected = !!(
        keywordSelections[option.option_key] ||
        keywordSelections[option.option_id]
      );

      if (!isSelected) return;

      // Skip validation for options that shouldn't be shown due to conditional logic
      if (shouldShowOption && !shouldShowOption(option, keywordSelections)) {
        return;
      }

      // Required product selection
      if (option.placeholder_type === "product" && option.placeholder_name) {
        const productValue = textInputValues[option.placeholder_name];
        if (!productValue || !productValue.trim()) {
          errors.push({
            type: "product",
            optionKey: option.option_key,
            sectionKey: section.section_key,
            displayText: option.display_text || option.option_key,
            placeholderName: option.placeholder_name,
            sectionName: section.heading,
          });
        }
      }

      // Required text input or required_input flag
      if (option.placeholder_type === "text" || option.requires_input) {
        let textValue;
        if (option.placeholder_name) {
          textValue =
            textInputValues[option.placeholder_name] ||
            tempTextInputValues[option.placeholder_name];
        } else {
          textValue =
            textInputValues[option.option_key] ||
            tempTextInputValues[option.option_key];
        }

        if (!textValue || !textValue.trim()) {
          errors.push({
            type: "text",
            optionKey: option.option_key,
            sectionKey: section.section_key,
            displayText: option.display_text || option.option_key,
            placeholderName: option.placeholder_name || option.option_key,
            sectionName: section.heading,
          });
        }
      }
    });
  });

  return errors;
}
