export function getMissingMandatorySectionsImpl({
  parsedSyntax,
  currentSelections,
  shouldShowSectionFn,
  shouldShowOptionFn,
}) {
  if (!Array.isArray(parsedSyntax)) return [];

  const missing = [];

  parsedSyntax.forEach((section) => {
    const isMandatory = !!(section.mandatory ?? section.is_mandatory);
    if (!isMandatory) return;

    // Skip sections that are not currently visible
    if (
      shouldShowSectionFn &&
      !shouldShowSectionFn(section, currentSelections)
    ) {
      return;
    }

    const visibleOptions = (section.options || []).filter((option) =>
      shouldShowOptionFn ? shouldShowOptionFn(option, currentSelections) : true,
    );

    // If there are no visible options for a mandatory section, skip it
    if (visibleOptions.length === 0) return;

    const hasSelection = visibleOptions.some((option) => {
      const optionId = option.option_id;
      const optionKey = option.option_key;
      return (
        (optionId && currentSelections[optionId]) ||
        (optionKey && currentSelections[optionKey])
      );
    });

    if (!hasSelection) {
      const elementId = `section-${section.section_key}`;
      missing.push(elementId);
    }
  });

  return missing;
}

export function handleGenerateNoteWithMandatoryFlowImpl({
  keywordSelections,
  getMissingMandatorySections,
  setHasAttemptedGenerate,
  setCurrentGuidedSectionId,
  performGenerateNoteWithFieldValidation,
  scrollToSection,
}) {
  const missing = getMissingMandatorySections(keywordSelections);

  if (missing.length === 0) {
    setCurrentGuidedSectionId(null);
    // All mandatory sections satisfied – proceed with existing validation
    performGenerateNoteWithFieldValidation();
    return;
  }

  // Start guided flow with the first missing mandatory section
  const firstMissingId = missing[0];
  setCurrentGuidedSectionId(firstMissingId);
  scrollToSection(firstMissingId);
}
