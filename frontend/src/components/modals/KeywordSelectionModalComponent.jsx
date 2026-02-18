import React from "react";
import { X, Info, Mail, Printer } from "lucide-react";
import ProductSelectorComponent from "./ProductSelectorComponent";
import ToothChartSectionComponent from "../tooth-chart/ToothChartSectionComponent";
import InfoSheetSearchModal from "./InfoSheetSearchModal";
import KeywordToothSurfaceModal from "./KeywordToothSurfaceModal";
import DefaultKeywordsModal from "./DefaultKeywordsModal";
import ContentTooltip from "../Handler/KeywordSelection/ContentTooltip";
import {
  optionHasConditionalLogic,
  checkOptionVisibility,
  shouldShowOptionImpl,
  shouldShowSectionImpl,
} from "../Handler/KeywordSelection/useKeywordSelectionLogic";
import { useToothSurfaceLogic } from "../Handler/KeywordSelection/useToothSurfaceLogic";
import { useKeywordTooltipAndScroll } from "../Handler/KeywordSelection/useKeywordTooltipAndScroll";
import { applyOptionSelectionChange } from "../Handler/KeywordSelection/keywordOptionSelectionUtils";
import {
  handleTextInputChangeImpl,
  validateRequiredInputsImpl,
} from "../Handler/KeywordSelection/textInputHandlers";
import {
  getMissingMandatorySectionsImpl,
  handleGenerateNoteWithMandatoryFlowImpl,
} from "../Handler/KeywordSelection/guidedMandatoryUtils";

const KeywordSelectionModalComponent = ({
  isOpen,
  selectedProcedureForKeywords,
  parsedSyntax,
  proceduresForKeywords,
  currentKeywordProcedureIndex,
  previousKeywordProcedure,
  nextKeywordProcedure,
  closeKeywordSelectionModal,
  handleGenerateNoteFromKeywords,
  keywordSelections,
  setKeywordSelections,
  textInputValues,
  setTextInputValues,
  tempTextInputValues,
  setTempTextInputValues,
  isGenerating,
  workplaceId, // Add this prop
  patientId,
  layoutColumns = 1, // Default to 1 column - template-level settings will override
  layoutFlow = "left_to_right",
}) => {
  const userDisabledDefaultsRef = React.useRef(new Set());

  const {
    modalContentRef,
    isUpdatingStateRef,
    tooltip,
    setTooltip,
    saveScrollPosition,
    handleMouseMove,
    handleMouseEnter,
    handleMouseLeave,
    handleScrollWithTooltip,
  } = useKeywordTooltipAndScroll();

  const [isInfoSheetModalOpen, setIsInfoSheetModalOpen] = React.useState(false);
  const [isDefaultKeywordsModalOpen, setIsDefaultKeywordsModalOpen] =
    React.useState(false);
  const [infoSheetMode, setInfoSheetMode] = React.useState("emailed"); // 'emailed' | 'hardcopy'
  const [selectedInfoSheets, setSelectedInfoSheets] = React.useState([]);

  const handleInfoSheetAdd = React.useCallback(
    (sheets) => {
      try {
        const key = `reviewNote_infoSheets_emailed_${patientId || "unassigned"}`;
        let existing = [];
        if (typeof window !== "undefined") {
          const raw = window.sessionStorage.getItem(key);
          if (raw) {
            try {
              existing = JSON.parse(raw) || [];
            } catch {
              existing = [];
            }
          }

          const existingIds = new Set(
            existing
              .filter((item) => item && typeof item.id === "number")
              .map((item) => item.id),
          );

          const toAdd = [];
          sheets.forEach((sheet) => {
            if (!sheet || typeof sheet.id !== "number") return;
            if (existingIds.has(sheet.id)) return;
            existingIds.add(sheet.id);
            toAdd.push(sheet);
          });

          if (toAdd.length > 0) {
            const updated = [...existing, ...toAdd];
            window.sessionStorage.setItem(key, JSON.stringify(updated));
            setSelectedInfoSheets(
              updated.filter((item) => item && typeof item.id === "number"),
            );
          }
        }
      } catch (err) {
        console.error("Failed to add info sheet:", err);
      }
    },
    [patientId],
  );

  const handleInfoSheetRemove = React.useCallback(
    (sheetId) => {
      try {
        const key = `reviewNote_infoSheets_emailed_${patientId || "unassigned"}`;
        let existing = [];
        if (typeof window !== "undefined") {
          const raw = window.sessionStorage.getItem(key);
          if (raw) {
            try {
              existing = JSON.parse(raw) || [];
            } catch {
              existing = [];
            }
          }

          const updated = existing.filter(
            (item) =>
              !(item && typeof item.id === "number" && item.id === sheetId),
          );

          window.sessionStorage.setItem(key, JSON.stringify(updated));
          setSelectedInfoSheets(
            updated.filter((item) => item && typeof item.id === "number"),
          );
        }
      } catch (err) {
        console.error("Failed to remove info sheet:", err);
      }
    },
    [patientId],
  );

  const {
    surfaceFlowContext,
    setSurfaceFlowContext,
    excludedSurfaceOptionsBySection,
    setExcludedSurfaceOptionsBySection,
    handleToothSurfaceComplete,
  } = useToothSurfaceLogic({ parsedSyntax, setKeywordSelections });

  React.useEffect(() => {
    if (!isOpen) {
      userDisabledDefaultsRef.current.clear();
      setSelectedInfoSheets([]);
    }
  }, [isOpen, parsedSyntax]);

  React.useEffect(() => {
    if (!isOpen || !parsedSyntax || !Array.isArray(parsedSyntax)) return;

    const defaultKeywordSelections = {};

    parsedSyntax.forEach((section) => {
      if (!section.options) return;

      section.options
        .filter((option) => {
          const isManuallyAddedNone =
            option.option_key?.match(/^[A-Za-z]+_none$/);
          return !isManuallyAddedNone;
        })
        .forEach((option) => {
          const sectionIsConditional = !!section.is_conditional;
          const optionIsConditional = optionHasConditionalLogic(option);

          if (
            option.is_default &&
            !sectionIsConditional &&
            !optionIsConditional &&
            !userDisabledDefaultsRef.current.has(option.option_key)
          ) {
            // Add option key
            defaultKeywordSelections[option.option_key] = true;

            // Add option_id if present
            if (option.option_id) {
              defaultKeywordSelections[option.option_id] = true;
            }

            // Add keywords if present
            if (option.keywords && option.keywords.length > 0) {
              option.keywords.forEach((keyword) => {
                defaultKeywordSelections[keyword] = true;
              });
            }

            // For select_one sections, track section selection
            if (
              section.type === "select_one" ||
              section.input_type === "radio"
            ) {
              defaultKeywordSelections[section.section_key] = option.option_key;
            }
          }
        });
    });

    if (Object.keys(defaultKeywordSelections).length === 0) {
      return;
    }

    // Update keyword selections with non-conditional defaults
    setKeywordSelections((prev) => {
      const updated = { ...prev };
      let hasChanges = false;

      Object.entries(defaultKeywordSelections).forEach(([key, value]) => {
        if (updated[key]) return; // don't override existing explicit selections
        updated[key] = value;
        hasChanges = true;
      });

      return hasChanges ? updated : prev;
    });
  }, [isOpen, parsedSyntax, setKeywordSelections]);

  React.useEffect(() => {
    if (!isOpen || !parsedSyntax || !Array.isArray(parsedSyntax)) return;

    const dependentDefaults = {};

    parsedSyntax.forEach((section) => {
      if (!section.options) return;

      if (!shouldShowSection(section, keywordSelections)) {
        return;
      }

      section.options
        .filter((option) => {
          const isManuallyAddedNone =
            option.option_key?.match(/^[A-Za-z]+_none$/);
          return !isManuallyAddedNone;
        })
        .forEach((option) => {
          if (!option.is_default) return;

          const sectionIsConditional = !!section.is_conditional;
          const optionIsConditional = optionHasConditionalLogic(option);

          if (!sectionIsConditional && !optionIsConditional) return;

          if (!shouldShowOption(option, keywordSelections)) return;

          if (userDisabledDefaultsRef.current.has(option.option_key)) return;

          if (keywordSelections[option.option_key]) return;

          dependentDefaults[option.option_key] = true;

          if (option.option_id) {
            dependentDefaults[option.option_id] = true;
          }

          if (option.keywords && option.keywords.length > 0) {
            option.keywords.forEach((keyword) => {
              dependentDefaults[keyword] = true;
            });
          }

          if (section.type === "select_one" || section.input_type === "radio") {
            dependentDefaults[section.section_key] = option.option_key;
          }
        });
    });

    if (Object.keys(dependentDefaults).length === 0) {
      return;
    }

    setKeywordSelections((prev) => {
      const updated = { ...prev };
      let hasChanges = false;

      Object.entries(dependentDefaults).forEach(([key, value]) => {
        if (updated[key]) return; // don't override existing explicit selections
        updated[key] = value;
        hasChanges = true;
      });

      return hasChanges ? updated : prev;
    });
  }, [isOpen, parsedSyntax, keywordSelections, setKeywordSelections]);

  // checkConditionMatch and checkOptionVisibility now come from
  // useKeywordSelectionLogic utilities as pure helpers.

  const autoDeselectHiddenOptions = React.useCallback(
    (currentSelections) => {
      if (!Array.isArray(parsedSyntax)) return currentSelections;

      const newSelections = { ...currentSelections };
      let hasChanges = false;
      let maxIterations = 10; // Prevent infinite loops
      let iteration = 0;

      while (iteration < maxIterations) {
        iteration++;
        let currentIterationChanges = false;

        // Check all sections and their options
        for (const section of parsedSyntax) {
          if (section.options) {
            for (const option of section.options) {
              // Skip manually added "None" options
              const isManuallyAddedNone =
                option.option_key?.match(/^[A-Za-z]+_none$/);
              if (isManuallyAddedNone) continue;

              // Check if this option is currently selected
              const isCurrentlySelected =
                newSelections[option.option_key] || false;
              if (!isCurrentlySelected) continue;

              // Check if this option should be shown based on current selections
              const shouldShow = checkOptionVisibility(option, newSelections);

              // CRITICAL FIX: Also check if the parent section is hidden
              const isParentSectionVisible = shouldShowSection(
                section,
                newSelections,
              );

              if (!shouldShow || !isParentSectionVisible) {
                // Remove this option's selections
                if (option.keywords && option.keywords.length > 0) {
                  option.keywords.forEach((keyword) => {
                    delete newSelections[keyword];
                  });
                }
                if (option.option_id) {
                  delete newSelections[option.option_id];
                }
                delete newSelections[option.option_key];

                currentIterationChanges = true;
                hasChanges = true;
              }
            }
          }
        }

        // If no changes in this iteration, break to prevent infinite loop
        if (!currentIterationChanges) {
          break;
        }
      }

      return hasChanges ? newSelections : currentSelections;
    },
    [parsedSyntax, checkOptionVisibility],
  );

  const handleOptionChange = React.useCallback(
    (optionKey) => {
      saveScrollPosition();
      isUpdatingStateRef.current = true;

      setKeywordSelections((prevSelections) =>
        applyOptionSelectionChange({
          optionKey,
          parsedSyntax,
          keywordSelections,
          prevSelections,
          userDisabledDefaultsRef,
          autoDeselectHiddenOptions,
        }),
      );
    },
    [
      parsedSyntax,
      saveScrollPosition,
      setKeywordSelections,
      autoDeselectHiddenOptions,
      keywordSelections,
    ],
  );

  const [validationErrors, setValidationErrors] = React.useState([]);

  const [currentGuidedSectionId, setCurrentGuidedSectionId] =
    React.useState(null);
  const [hasAttemptedGenerate, setHasAttemptedGenerate] = React.useState(false);
  const [hasAttemptedToContinue, setHasAttemptedToContinue] =
    React.useState(false);
  const [hasAcceptedDefaults, setHasAcceptedDefaults] = React.useState(false);
  React.useEffect(() => {
    if (isOpen) {
      setHasAttemptedGenerate(false);
      setHasAttemptedToContinue(false);
      setHasAcceptedDefaults(false);
      setCurrentGuidedSectionId(null);
    }
  }, [
    isOpen,
    selectedProcedureForKeywords?.template_id,
    selectedProcedureForKeywords?.id,
  ]);

  const shouldShowSectionRef = React.useRef(null);
  const shouldShowOptionRef = React.useRef(null);

  const handleTextInputChange = React.useCallback(
    (inputKey, value) => {
      handleTextInputChangeImpl({
        inputKey,
        value,
        setTempTextInputValues,
        setTextInputValues,
        validationErrors,
        setValidationErrors,
      });
    },
    [
      setTempTextInputValues,
      setTextInputValues,
      validationErrors,
      setValidationErrors,
    ],
  );

  const validateRequiredInputs = React.useCallback(
    () =>
      validateRequiredInputsImpl({
        parsedSyntax,
        keywordSelections,
        textInputValues,
        tempTextInputValues,
        selectedInfoSheets,
        shouldShowSection: (section, currentSelections) => {
          const fn = shouldShowSectionRef.current;
          return fn ? fn(section, currentSelections) : true;
        },
        shouldShowOption: (option, currentSelections) => {
          const fn = shouldShowOptionRef.current;
          return fn ? fn(option, currentSelections) : true;
        },
      }),
    [
      parsedSyntax,
      keywordSelections,
      textInputValues,
      tempTextInputValues,
      selectedInfoSheets,
      shouldShowSectionRef,
      shouldShowOptionRef,
    ],
  );

  React.useEffect(() => {
    const errors = validateRequiredInputs();
    setValidationErrors((prev) => {
      if (JSON.stringify(prev) !== JSON.stringify(errors)) return errors;
      return prev;
    });
  }, [
    keywordSelections,
    textInputValues,
    tempTextInputValues,
    selectedInfoSheets,
    validateRequiredInputs,
  ]);

  // Internal helper: run existing field-level validation then generate
  const performGenerateNoteWithFieldValidation = React.useCallback(() => {
    const errors = validateRequiredInputs();

    // Filter errors that should actually block generation
    const blockingErrors = errors.filter((err) => {
      if (err.type === "text" || err.type === "product") return true;
      if (err.type === "section_empty" && err.isMandatory) return true;
      return false;
    });

    if (blockingErrors.length > 0) {
      setValidationErrors(errors);
      return;
    }

    // Clear any previous errors (or keep non-blocking ones if needed, but for now specific requirement implies proceed)
    // Actually, we might want to keep the validationErrors state populated so that highlights persist if we wanted them to,
    // but the instruction implies generation should proceed.
    setValidationErrors(errors);
    handleGenerateNoteFromKeywords();
  }, [validateRequiredInputs, handleGenerateNoteFromKeywords]);

  // Helper: compute which mandatory sections are currently missing selections
  const getMissingMandatorySections = React.useCallback(
    (currentSelections) =>
      getMissingMandatorySectionsImpl({
        parsedSyntax,
        currentSelections,
        shouldShowSectionFn: shouldShowSectionRef.current,
        shouldShowOptionFn: shouldShowOptionRef.current,
      }),
    [parsedSyntax],
  );

  const scrollToSection = React.useCallback((elementId) => {
    if (!elementId) return;
    const el = document.getElementById(elementId);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, []);

  // Main handler for Generate Note with guided mandatory flow
  const handleGenerateNoteWithMandatoryFlow = React.useCallback(
    () =>
      handleGenerateNoteWithMandatoryFlowImpl({
        keywordSelections,
        getMissingMandatorySections,
        setHasAttemptedGenerate,
        setCurrentGuidedSectionId,
        performGenerateNoteWithFieldValidation,
        scrollToSection,
      }),
    [
      keywordSelections,
      getMissingMandatorySections,
      setHasAttemptedGenerate,
      setCurrentGuidedSectionId,
      performGenerateNoteWithFieldValidation,
      scrollToSection,
    ],
  );

  // Handler for moving to the next procedure while still enforcing mandatory sections
  const handleNextProcedureWithMandatoryFlow = React.useCallback(() => {
    const missing = getMissingMandatorySections(keywordSelections);

    if (missing.length > 0) {
      // Stay on this template and guide the user to the first missing mandatory section
      const firstMissingId = missing[0];
      setCurrentGuidedSectionId(firstMissingId);
      scrollToSection(firstMissingId);
      return;
    }

    // All mandatory sections for this template are satisfied – safe to move to next procedure
    setCurrentGuidedSectionId(null);
    nextKeywordProcedure();
  }, [
    keywordSelections,
    getMissingMandatorySections,
    setHasAttemptedGenerate,
    setCurrentGuidedSectionId,
    scrollToSection,
    nextKeywordProcedure,
  ]);

  // Handler for the "Next" button inside a mandatory section header
  const handleNextMandatorySection = React.useCallback(() => {
    const missing = getMissingMandatorySections(keywordSelections);

    if (missing.length === 0) {
      // All mandatory sections in this procedure are complete
      setCurrentGuidedSectionId(null);

      // If there are more procedures, move to the next one with mandatory enforcement
      if (currentKeywordProcedureIndex < proceduresForKeywords.length - 1) {
        handleNextProcedureWithMandatoryFlow();
        return;
      }

      // Otherwise, we're on the last procedure – finish validation and generate
      performGenerateNoteWithFieldValidation();
      return;
    }

    const currentId = currentGuidedSectionId;
    const currentIndex = currentId ? missing.indexOf(currentId) : -1;
    const nextId =
      currentIndex >= 0 && currentIndex < missing.length - 1
        ? missing[currentIndex + 1]
        : missing[0];

    setCurrentGuidedSectionId(nextId);
    scrollToSection(nextId);
  }, [
    getMissingMandatorySections,
    keywordSelections,
    currentGuidedSectionId,
    performGenerateNoteWithFieldValidation,
    scrollToSection,
  ]);

  const shouldShowOption = React.useCallback(
    (option, currentSelections, depth = 0) =>
      shouldShowOptionImpl(option, currentSelections, depth),
    [],
  );

  const shouldShowSection = React.useCallback(
    (section, currentSelections, depth = 0) =>
      shouldShowSectionImpl(section, currentSelections, parsedSyntax, depth),
    [parsedSyntax],
  );

  // Keep refs in sync with the latest visibility helpers for use in getMissingMandatorySections
  React.useEffect(() => {
    shouldShowOptionRef.current = shouldShowOption;
  }, [shouldShowOption]);

  React.useEffect(() => {
    shouldShowSectionRef.current = shouldShowSection;
  }, [shouldShowSection]);

  React.useEffect(() => {
    if (!parsedSyntax || !Array.isArray(parsedSyntax)) return;

    const hasUserSelections = Object.keys(keywordSelections).some(
      (key) => keywordSelections[key],
    );

    // If no user selections yet, don't auto-select conditional section defaults
    if (!hasUserSelections) {
      return;
    }

    const defaultKeywordSelections = {};
    let hasNewDefaults = false;

    parsedSyntax.forEach((section) => {
      if (section.options) {
        section.options
          .filter((option) => {
            // Filter out manually added "None" options
            const isManuallyAddedNone =
              option.option_key?.match(/^[A-Za-z]+_none$/);
            return !isManuallyAddedNone;
          })
          .forEach((option) => {
            // Check if this is a default option that should be auto-selected.
            // Skip defaults on conditional sections/options entirely so that
            // conditional flows are always driven by explicit user actions.
            const sectionIsConditional = !!section.is_conditional;
            const optionIsConditional = optionHasConditionalLogic(option);

            if (
              option.is_default &&
              !sectionIsConditional &&
              !optionIsConditional
            ) {
              // Check if the section and option are currently visible
              const isSectionVisible = shouldShowSection(
                section,
                keywordSelections,
              );
              const isOptionVisible = shouldShowOption(
                option,
                keywordSelections,
              );

              // CRITICAL FIX: Also check if this is a conditional section that depends on other sections
              // If the parent sections are hidden, don't auto-select defaults even if this section appears visible
              let shouldAutoSelect = isSectionVisible && isOptionVisible;

              if (
                userDisabledDefaultsRef.current.has(option.option_key) &&
                !keywordSelections[option.option_key]
              ) {
                shouldAutoSelect = false;
              }

              if (
                shouldAutoSelect &&
                section.is_conditional &&
                section.conditional_logic?.show_if_any &&
                Array.isArray(parsedSyntax)
              ) {
                for (const condition of section.conditional_logic.show_if_any) {
                  // Find if this condition is an option ID from another conditional section
                  const parentSection = parsedSyntax.find(
                    (sec) =>
                      sec.is_conditional &&
                      sec.options?.some((opt) => opt.option_id === condition),
                  );

                  if (parentSection) {
                    const isParentVisible = shouldShowSection(
                      parentSection,
                      keywordSelections,
                    );
                    if (!isParentVisible) {
                      shouldAutoSelect = false;
                      break;
                    }
                  }
                }
              }

              if (shouldAutoSelect) {
                // Check if this default option is not already selected
                const isAlreadySelected =
                  keywordSelections[option.option_key] || false;

                const isSelectOneGroup =
                  section.type === "select_one" ||
                  section.input_type === "radio" ||
                  (option.select_one_group !== null &&
                    option.select_one_group !== undefined);

                let hasOtherSelectionInGroup = false;

                if (isSelectOneGroup) {
                  const currentGroup = option.select_one_group ?? null;
                  hasOtherSelectionInGroup = section.options?.some(
                    (otherOption) => {
                      if (otherOption.option_key === option.option_key)
                        return false;
                      // Only consider options that belong to the same SELECT_ONE block
                      const sameGroup =
                        (otherOption.select_one_group ?? null) === currentGroup;
                      if (!sameGroup) return false;
                      return (
                        keywordSelections[otherOption.option_key] ||
                        keywordSelections[otherOption.option_id]
                      );
                    },
                  );
                }

                if (!isAlreadySelected && !hasOtherSelectionInGroup) {
                  // Add option key
                  defaultKeywordSelections[option.option_key] = true;

                  // Add option_id if present
                  if (option.option_id) {
                    defaultKeywordSelections[option.option_id] = true;
                  }

                  // Add keywords if present
                  if (option.keywords && option.keywords.length > 0) {
                    option.keywords.forEach((keyword) => {
                      defaultKeywordSelections[keyword] = true;
                    });
                  }

                  // For select_one sections, track section selection
                  if (
                    section.type === "select_one" ||
                    section.input_type === "radio"
                  ) {
                    defaultKeywordSelections[section.section_key] =
                      option.option_key;
                  }

                  hasNewDefaults = true;
                }
              }
            }
          });
      }
    });

    // Update keyword selections with new defaults
    if (hasNewDefaults && Object.keys(defaultKeywordSelections).length > 0) {
      setKeywordSelections((prev) => {
        const updated = { ...prev };
        let hasChanges = false;

        Object.entries(defaultKeywordSelections).forEach(([key, value]) => {
          if (!updated[key]) {
            updated[key] = value;
            hasChanges = true;
          }
        });

        return hasChanges ? updated : prev;
      });
    }
  }, [parsedSyntax, keywordSelections, shouldShowSection, shouldShowOption]);

  React.useEffect(() => {
    if (!parsedSyntax || !Array.isArray(parsedSyntax)) return;

    let hasChanges = false;
    const updatedSelections = { ...keywordSelections };

    parsedSyntax.forEach((section) => {
      if (!section.options) return;

      // Check if this section is currently hidden
      const isSectionHidden = !shouldShowSection(section, updatedSelections);

      if (isSectionHidden) {
        // Remove the section-level tracking key so defaults can reapply later
        if (updatedSelections[section.section_key])
          delete updatedSelections[section.section_key];
        // Clear ALL options from hidden sections and reset their default-disabled flags
        section.options.forEach((option) => {
          // Remove any selected tokens for this option
          if (updatedSelections[option.option_key]) {
            delete updatedSelections[option.option_key];
            if (option.option_id) delete updatedSelections[option.option_id];
            if (option.keywords?.length)
              option.keywords.forEach((kw) => delete updatedSelections[kw]);
            hasChanges = true;
          }
          // ALWAYS clear disabled-default flag so defaults can return later
          if (option.is_default) {
            userDisabledDefaultsRef.current.delete(option.option_key);
          }
        });
      }
    });

    // Update selections if changes were made
    if (hasChanges) {
      setKeywordSelections(updatedSelections);
    }
  }, [
    parsedSyntax,
    keywordSelections,
    shouldShowSection,
    setKeywordSelections,
  ]);

  React.useEffect(() => {
    if (!parsedSyntax || !Array.isArray(parsedSyntax)) return;
    const extra = {};
    parsedSyntax.forEach((section) => {
      const isSelectOne =
        section.type === "select_one" || section.input_type === "radio";
      if (!isSelectOne) return;
      if (section.is_conditional) return;
      if (!shouldShowSection(section, keywordSelections)) return;
      const alreadySelected = section.options?.some(
        (opt) => keywordSelections[opt.option_key],
      );
      if (alreadySelected) return;
      const dOpt = section.options?.find(
        (opt) =>
          opt.is_default &&
          !optionHasConditionalLogic(opt) &&
          !userDisabledDefaultsRef.current.has(opt.option_key),
      );
      if (!dOpt) return;
      extra[dOpt.option_key] = true;
      if (dOpt.option_id) extra[dOpt.option_id] = true;
      if (dOpt.keywords?.length)
        dOpt.keywords.forEach((k) => (extra[k] = true));
      extra[section.section_key] = dOpt.option_key;
    });
    if (Object.keys(extra).length)
      setKeywordSelections((prev) => ({ ...prev, ...extra }));
  }, [parsedSyntax, keywordSelections, shouldShowSection]);

  // Check if section has a tooth-surface selection
  const getToothSurfaceSelection = React.useCallback(
    (sectionKey) => {
      const metaKey = `_tooth_surfaces_${sectionKey}`;
      const selection = keywordSelections[metaKey];
      if (selection && typeof selection === "object") {
        const toothNumbers = Object.keys(selection);
        if (toothNumbers.length > 0) {
          const toothNum = parseInt(toothNumbers[0], 10);
          const surfaces = selection[toothNum];
          return {
            tooth: toothNum,
            surfaces: Array.isArray(surfaces) ? surfaces : [],
          };
        }
      }
      return null;
    },
    [keywordSelections],
  );

  // Helper to normalize flow direction from API format to component format
  const normalizeFlow = React.useCallback((flow) => {
    if (!flow) return "left_to_right";
    // API returns "TOP_TO_BOTTOM" or "LEFT_TO_RIGHT", convert to lowercase with underscores
    const normalized = flow.toLowerCase();
    return normalized === "top_to_bottom" ? "top_to_bottom" : "left_to_right";
  }, []);

  const arrangeOptionsInGrid = React.useCallback(
    (options, cols, flow) => {
      if (!Array.isArray(options) || options.length === 0) return [];
      if (cols <= 1) return options;

      const normalizedFlow = normalizeFlow(flow);
      const rows = Math.ceil(options.length / cols);
      const arranged = [];

      if (normalizedFlow === "left_to_right") {
        // Standard row-major order for CSS grid
        for (let i = 0; i < options.length; i++) {
          arranged.push(options[i]);
        }
      } else {
        // Build a 2D grid: grid[row][col] = option
        const maxRows = Math.ceil(options.length / cols);
        const grid = Array(maxRows)
          .fill(null)
          .map(() => []);

        // Fill the grid column by column (top to bottom)
        // Each column gets its fair share of items, distributed evenly
        let optionIndex = 0;
        for (let col = 0; col < cols && optionIndex < options.length; col++) {
          const remainingItems = options.length - optionIndex;
          const remainingCols = cols - col;
          const itemsPerCol = Math.ceil(remainingItems / remainingCols);

          for (
            let row = 0;
            row < itemsPerCol && optionIndex < options.length;
            row++
          ) {
            grid[row][col] = options[optionIndex];
            optionIndex++;
          }
        }

        // Flatten the grid row by row for CSS grid display
        for (let row = 0; row < maxRows; row++) {
          for (let col = 0; col < cols; col++) {
            if (grid[row][col] !== undefined) {
              arranged.push(grid[row][col]);
            }
          }
        }
      }

      return arranged;
    },
    [normalizeFlow],
  );

  // Determine if section should use grid layout
  const shouldUseGridLayout = React.useCallback(
    (section) => {
      // Use grid if section has multiple options and columns > 1
      const optionCount =
        section.options?.filter((opt) => {
          const isManuallyAddedNone = opt.option_key?.match(/^[A-Za-z]+_none$/);
          return !isManuallyAddedNone;
        }).length || 0;

      // Check for section-level columns or option-level columns
      const sectionColumns = section.columns || null;
      const hasOptionColumns = section.options?.some(
        (opt) =>
          (opt.select_one_columns && opt.select_one_columns > 1) ||
          (opt.select_multiple_columns && opt.select_multiple_columns > 1),
      );

      // Use section columns if available, otherwise check option columns, then fall back to prop
      const optionWithColumns = section.options?.find(
        (opt) => opt.select_one_columns || opt.select_multiple_columns,
      );
      const effectiveColumns =
        sectionColumns ||
        (optionWithColumns
          ? optionWithColumns.select_multiple_columns ||
            optionWithColumns.select_one_columns
          : null) ||
        layoutColumns;

      return optionCount > 1 && effectiveColumns > 1;
    },
    [layoutColumns],
  );

  // Helper to convert tooth number to notation (e.g., 15 -> "UR5")
  const getToothNotation = React.useCallback((toothNumber) => {
    const toothNumberToId = {
      // Permanent teeth - Upper Right (Q1)
      18: "UR8",
      17: "UR7",
      16: "UR6",
      15: "UR5",
      14: "UR4",
      13: "UR3",
      12: "UR2",
      11: "UR1",
      // Permanent teeth - Upper Left (Q2)
      21: "UL1",
      22: "UL2",
      23: "UL3",
      24: "UL4",
      25: "UL5",
      26: "UL6",
      27: "UL7",
      28: "UL8",
      // Permanent teeth - Lower Left (Q3)
      31: "LL1",
      32: "LL2",
      33: "LL3",
      34: "LL4",
      35: "LL5",
      36: "LL6",
      37: "LL7",
      38: "LL8",
      // Permanent teeth - Lower Right (Q4)
      41: "LR1",
      42: "LR2",
      43: "LR3",
      44: "LR4",
      45: "LR5",
      46: "LR6",
      47: "LR7",
      48: "LR8",
      // Deciduous teeth
      51: "URA",
      52: "URB",
      53: "URC",
      54: "URD",
      55: "URE",
      61: "ULA",
      62: "ULB",
      63: "ULC",
      64: "ULD",
      65: "ULE",
      71: "LLA",
      72: "LLB",
      73: "LLC",
      74: "LLD",
      75: "LLE",
      81: "LRA",
      82: "LRB",
      83: "LRC",
      84: "LRD",
      85: "LRE",
    };
    return toothNumberToId[toothNumber] || null;
  }, []);

  // Get layout hint for section (Custom or Auto)
  const getLayoutHint = React.useCallback(
    (section) => {
      // Check if section has custom layout metadata from API (columns/flow)
      const hasCustomLayout = section.columns || section.flow;
      if (hasCustomLayout) {
        const cols = section.columns || layoutColumns;
        return { type: "custom", columns: cols, flow: section.flow };
      }
      return { type: "auto", columns: layoutColumns, flow: layoutFlow };
    },
    [layoutColumns, layoutFlow],
  );

  // Get layout for a specific group of options
  const getGroupLayout = React.useCallback(
    (group, section) => {
      // Check if any option in the group has select_one_columns/flow or select_multiple_columns/flow
      const optionWithLayout = group.options.find(
        (opt) =>
          opt.select_one_columns ||
          opt.select_one_flow ||
          opt.select_multiple_columns ||
          opt.select_multiple_flow,
      );

      if (optionWithLayout) {
        // Prefer SELECT_MULTIPLE attributes for checkbox groups, SELECT_ONE for radio groups
        const columns =
          optionWithLayout.select_multiple_columns ||
          optionWithLayout.select_one_columns ||
          section.columns ||
          layoutColumns;
        const flow =
          optionWithLayout.select_multiple_flow ||
          optionWithLayout.select_one_flow ||
          section.flow ||
          layoutFlow;
        return {
          columns,
          flow,
        };
      }

      // Fall back to section layout or props
      const sectionHint = getLayoutHint(section);
      return {
        columns: sectionHint.columns,
        flow: sectionHint.flow || layoutFlow,
      };
    },
    [layoutColumns, layoutFlow, getLayoutHint],
  );

  if (!isOpen || !selectedProcedureForKeywords || !parsedSyntax) return null;

  const getSectionHeadingWithSelections = (section, currentSelections) => {
    const selectedOptions = [];

    section.options.forEach((option) => {
      if (currentSelections[option.option_key]) {
        selectedOptions.push(option.display_text || option.option_key);
      }
    });

    return section.heading;
  };

  // Render tooth chart section using the dedicated component
  const renderToothChartSection = (section) => {
    return (
      <ToothChartSectionComponent
        section={section}
        keywordSelections={keywordSelections}
        setKeywordSelections={setKeywordSelections}
        shouldShowSection={shouldShowSection}
        getSectionHeadingWithSelections={getSectionHeadingWithSelections}
        validationErrors={validationErrors}
        hasAttemptedGenerate={hasAttemptedGenerate}
      />
    );
  };

  const renderSection = (section) => {
    if (!shouldShowSection(section, keywordSelections)) {
      return null;
    }

    // Check if this is a tooth chart section
    if (section.is_tooth_chart) {
      // Check if this tooth chart section is being shown as a dependent section
      // If it has conditional logic and is being triggered by a tooth selection,
      // render its actual content instead of the tooth chart
      if (section.is_conditional && section.conditional_logic) {
        const { show_if_any, show_if_all, show_if_option } =
          section.conditional_logic;

        // Check if this section is triggered by a tooth selection
        const isTriggeredByTooth = (
          show_if_any ||
          show_if_all ||
          show_if_option
        )?.some((condition) => {
          // Check if the condition matches a tooth option ID pattern
          return (
            condition.match(/^(UR|UL|LL|LR)[0-9A-E]$/) &&
            keywordSelections[condition]
          );
        });

        // If triggered by a tooth selection, render as regular section with its content
        if (isTriggeredByTooth) {
          return renderRegularSection(section);
        }
      }

      // Otherwise, render as tooth chart
      return renderToothChartSection(section);
    }

    // Regular section rendering
    return renderRegularSection(section);
  };

  const renderRegularSection = (section) => {
    const hasMultipleRadioGroups =
      section.has_multiple_select_one_groups || false;

    // Per-section excluded surface options (determined by tooth selection)
    const excludedKeysForSection = new Set(
      excludedSurfaceOptionsBySection[section.section_key] || [],
    );

    // Check if this section has a tooth-surface selection
    const toothSurfaceSelection = getToothSurfaceSelection(section.section_key);

    // Get layout hint
    const layoutHint = getLayoutHint(section);
    const useGrid = shouldUseGridLayout(section);

    // Build grouped view of options by SELECT_ONE label or GROUP_LABEL
    const visibleOptions = (section.options || [])
      .filter((option) => {
        const isManuallyAddedNone =
          option.option_key?.match(/^[A-Za-z]+_none$/);
        return !isManuallyAddedNone;
      })
      .filter((option) => {
        // Hide any options that have been marked excluded for this section
        if (!option || !option.option_key) return true;
        return !excludedKeysForSection.has(option.option_key);
      })
      .filter((option) => shouldShowOption(option, keywordSelections));

    // Hide sections that have no visible options
    if (visibleOptions.length === 0) {
      return null;
    }

    const getGroupMeta = (option) => {
      const isRadio =
        option.select_one_group !== undefined &&
        option.select_one_group !== null;
      // Unify grouping by visible label so radio and checkbox options with the same label appear together
      // FIX BUG-011: Include select_multiple_label for SELECT_MULTIPLE blocks
      const label =
        option.group_label ||
        option.select_one_label ||
        option.select_multiple_label ||
        null;
      return {
        type: isRadio ? "radio" : "checkbox",
        label,
        selectOneGroup: isRadio ? option.select_one_group : null,
      };
    };

    const isMandatory = !!(section.mandatory ?? section.is_mandatory);
    const elementId = `section-${section.section_key}`;
    const isActiveGuidedSection = currentGuidedSectionId === elementId;

    const mandatorySectionElementIds = Array.isArray(parsedSyntax)
      ? parsedSyntax
          .filter((sec) => !!(sec.mandatory ?? sec.is_mandatory))
          .filter((sec) => shouldShowSection(sec, keywordSelections))
          .filter((sec) => {
            const visibleOptsForSec = (sec.options || [])
              .filter((opt) => {
                const isManuallyAddedNone =
                  opt.option_key?.match(/^[A-Za-z]+_none$/);
                return !isManuallyAddedNone;
              })
              .filter((opt) => shouldShowOption(opt, keywordSelections));
            return visibleOptsForSec.length > 0;
          })
          .map((sec) => `section-${sec.section_key}`)
      : [];

    const isLastMandatorySection =
      mandatorySectionElementIds.length > 0 &&
      mandatorySectionElementIds[mandatorySectionElementIds.length - 1] ===
        elementId;

    const groups = [];
    visibleOptions.forEach((option) => {
      const meta = getGroupMeta(option);
      const lastGroup = groups[groups.length - 1];

      const shouldMergeWithLast =
        lastGroup &&
        lastGroup.type === meta.type &&
        lastGroup.label === meta.label &&
        lastGroup.selectOneGroup === meta.selectOneGroup;

      if (shouldMergeWithLast) {
        lastGroup.options.push(option);
      } else {
        groups.push({
          key:
            (meta.label
              ? `label:${meta.label}`
              : meta.selectOneGroup !== null
                ? `radio-group:${meta.selectOneGroup}`
                : "ungrouped") + `#${groups.length}`,
          type: meta.type,
          label: meta.label,
          selectOneGroup: meta.selectOneGroup,
          options: [option],
        });
      }
    });

    const headerBaseClasses =
      "font-semibold mb-3 flex items-center gap-2 cursor-pointer";

    const shouldHighlightSection =
      hasAttemptedGenerate && isActiveGuidedSection;

    const headerColorClasses = shouldHighlightSection
      ? "text-red-600 font-bold"
      : "text-gray-800";

    const hasSelectionInSection = visibleOptions.some((option) => {
      const optionId = option.option_id;
      const optionKey = option.option_key;
      return (
        (optionId && keywordSelections[optionId]) ||
        (optionKey && keywordSelections[optionKey])
      );
    });

    const showNextButton =
      isMandatory && isActiveGuidedSection && !isLastMandatorySection;
    const nextButtonDisabled = !hasSelectionInSection;

    const sectionError = validationErrors.find(
      (err) => err.sectionKey === section.section_key,
    );
    const hasErrorInSection = !!sectionError;

    let shouldHighlightError = false;
    if (sectionError) {
      if (sectionError.type === "section_empty" && !sectionError.isMandatory) {
        // For non-mandatory empty sections, only show red if user came via Default Modal Continue
        shouldHighlightError = hasAcceptedDefaults;
      } else {
        // For mandatory empty sections OR product/text errors, show if gen attempted
        shouldHighlightError = hasAttemptedGenerate;
      }
    }

    const sectionBgClass = shouldHighlightError
      ? "bg-[#FFF0F0] border-red-200"
      : "bg-white border-gray-200";

    return (
      <div
        key={section.section_key}
        id={elementId}
        className={`rounded-lg p-4 border transition-colors duration-300 ${sectionBgClass}`}
      >
        <div className="section-header-wrapper flex items-center justify-between">
          <div className="flex items-center gap-2">
            <h3
              id={`header-${section.section_key}`}
              className={`${headerBaseClasses} ${headerColorClasses}`}
              onMouseEnter={(e) => {
                if (section.content && section.content.trim()) {
                  const rect = e.currentTarget.getBoundingClientRect();
                  setTooltip({
                    show: true,
                    content: section.content,
                    position: {
                      x: rect.left,
                      y: rect.bottom + 8,
                    },
                  });
                }
              }}
              onMouseLeave={() => {
                setTooltip({
                  show: false,
                  content: "",
                  position: { x: 0, y: 0 },
                });
              }}
            >
              {getSectionHeadingWithSelections(section, keywordSelections)}
            </h3>
          </div>

          {showNextButton && (
            <button
              type="button"
              onClick={handleNextMandatorySection}
              className={`next-mandatory-btn text-sm font-semibold p-1 rounded-md transition-colors duration-200 ml-2
                ${
                  nextButtonDisabled
                    ? "text-gray-400 bg-gray-100 cursor-not-allowed"
                    : "text-white bg-blue-600 cursor-pointer hover:bg-blue-700"
                }
              `}
              disabled={nextButtonDisabled}
            >
              Next
              <span className="ml-1">&#8594;</span>
            </button>
          )}
        </div>

        {groups.length > 0 && (
          <div className="space-y-4">
            {groups.map((group) => (
              <div
                key={group.key}
                className={`border rounded-md p-3 transition-colors duration-300 ${!hasSelectionInSection && hasAttemptedGenerate ? "bg-white" : "bg-gray-50"}`}
              >
                {group.label && (
                  <div className="mb-2">
                    <div className="text-xs font-semibold text-gray-700">
                      {group.label}
                    </div>
                  </div>
                )}

                {selectedInfoSheets.length > 0 &&
                  group.options.some(
                    (opt) =>
                      opt.info_sheet_mode === "emailed" ||
                      opt.info_sheet_mode === "hardcopy",
                  ) && (
                    <div className="mb-2 text-sm text-gray-600">
                      <span className="font-semibold">
                        Selected Info Sheets:
                      </span>{" "}
                      {selectedInfoSheets.map((sheet, index) => (
                        <span key={sheet.id}>
                          {index > 0 && ", "}
                          {sheet.title || sheet.name || "(Untitled Info Sheet)"}
                        </span>
                      ))}
                    </div>
                  )}

                {toothSurfaceSelection &&
                  group.options.some((opt) => {
                    const label = (opt.display_text || opt.option_key)
                      ?.toString()
                      .toLowerCase();
                    return (
                      label === "open tooth chart" ||
                      label === "select one" ||
                      (opt.option_key &&
                        opt.option_key.startsWith("SurfacesFilled"))
                    );
                  }) && (
                    <div className="mb-2 text-sm text-gray-600">
                      <span className="font-semibold">Selected Tooth:</span>{" "}
                      {getToothNotation(toothSurfaceSelection.tooth)}
                    </div>
                  )}

                {/* Render options in grid or list layout */}
                {useGrid && group.options.length > 1 ? (
                  (() => {
                    // Get group-specific layout (from options, section, or props)
                    const groupLayout = getGroupLayout(group, section);
                    const groupColumns = groupLayout.columns || layoutColumns;
                    const groupFlow = groupLayout.flow || layoutFlow;

                    return (
                      <div
                        className="grid gap-2"
                        style={{
                          gridTemplateColumns: `repeat(${groupColumns}, minmax(0, 1fr))`,
                        }}
                      >
                        {arrangeOptionsInGrid(
                          group.options,
                          groupColumns,
                          groupFlow,
                        ).map((option) => {
                          const isInfoSheetOption =
                            option.info_sheet_mode === "emailed" ||
                            option.info_sheet_mode === "hardcopy";

                          const isSelected =
                            !!keywordSelections[option.option_key];
                          const isRadio =
                            option.select_one_group !== undefined &&
                            option.select_one_group !== null;
                          const inputName = isRadio
                            ? hasMultipleRadioGroups
                              ? `section_${section.section_key}_group_${option.select_one_group}`
                              : `section_${section.section_key}`
                            : `option_${option.option_key}`;
                          const rawLabel =
                            option.display_text || option.option_key;
                          const label =
                            typeof rawLabel === "string" && rawLabel.length > 0
                              ? rawLabel.charAt(0).toUpperCase() +
                                rawLabel.slice(1)
                              : rawLabel;

                          const isSurfaceSelectorOption =
                            label === "Open Tooth Chart" ||
                            (option.option_key &&
                              option.option_key.startsWith("SurfacesFilled")) ||
                            label?.toLowerCase() === "select one";

                          // Treat both "Select one" and "Open Tooth Chart" as triggers that
                          // should reset any previous tooth/surface selection when clicked again.
                          const isToothSurfaceTrigger =
                            label?.toLowerCase() === "select one" ||
                            label === "Open Tooth Chart";
                          const hasExistingSelection =
                            toothSurfaceSelection !== null;

                          return (
                            <div key={option.option_key}>
                              <div className="flex items-center justify-between gap-2">
                                <label className="flex items-center gap-2 cursor-pointer flex-1">
                                  <input
                                    type={isRadio ? "radio" : "checkbox"}
                                    name={inputName}
                                    value={option.option_key}
                                    checked={isSelected}
                                    onClick={() => {
                                      // If clicking the tooth-surface trigger with an existing selection,
                                      // clear previous tooth/surface metadata and exclusions first so the
                                      // new selection starts from a clean state.
                                      if (
                                        isToothSurfaceTrigger &&
                                        hasExistingSelection
                                      ) {
                                        // Clear previous selection
                                        const metaKey = `_tooth_surfaces_${section.section_key}`;
                                        const prevSelection =
                                          keywordSelections[metaKey];
                                        if (
                                          prevSelection &&
                                          typeof prevSelection === "object"
                                        ) {
                                          const toothNum =
                                            Object.keys(prevSelection)[0];
                                          const prevSurfaces =
                                            prevSelection[toothNum] || [];

                                          // Clear all previous surface selections
                                          setKeywordSelections((prev) => {
                                            const next = { ...prev };
                                            delete next[metaKey];

                                            // Clear individual surface option keys
                                            section.options.forEach((opt) => {
                                              if (
                                                opt.option_key &&
                                                opt.option_key !==
                                                  option.option_key
                                              ) {
                                                const optLabel = (
                                                  opt.display_text ||
                                                  opt.option_key
                                                )
                                                  .toString()
                                                  .toLowerCase();
                                                // Check if this option matches any of the previous surfaces
                                                if (
                                                  prevSurfaces.some(
                                                    (s) =>
                                                      s.toLowerCase() ===
                                                      optLabel,
                                                  )
                                                ) {
                                                  delete next[opt.option_key];
                                                }
                                              }
                                            });

                                            return next;
                                          });

                                          // Clear excluded options
                                          setExcludedSurfaceOptionsBySection(
                                            (prev) => {
                                              const updated = { ...prev };
                                              delete updated[
                                                section.section_key
                                              ];
                                              return updated;
                                            },
                                          );
                                        }
                                      }

                                      handleOptionChange(option.option_key);
                                      if (isSurfaceSelectorOption) {
                                        setSurfaceFlowContext({
                                          sectionKey: section.section_key,
                                          surfaceOptionKey: option.option_key,
                                        });
                                      }
                                    }}
                                    onMouseEnter={(e) =>
                                      handleMouseEnter(option, e)
                                    }
                                    onMouseMove={(e) =>
                                      handleMouseMove(option, e)
                                    }
                                    onMouseLeave={handleMouseLeave}
                                    className="text-blue-600 cursor-pointer"
                                  />

                                  <span className="text-sm flex items-center gap-1">
                                    {isInfoSheetOption && (
                                      <>
                                        {option.info_sheet_mode ===
                                        "emailed" ? (
                                          <Mail className="w-3 h-3" />
                                        ) : (
                                          <Printer className="w-3 h-3" />
                                        )}
                                      </>
                                    )}
                                    <span>{label}</span>
                                  </span>
                                </label>

                                {isInfoSheetOption && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const isEmailed =
                                        option.info_sheet_mode === "emailed";
                                      // Ensure the mode selection is in keywordSelections
                                      handleOptionChange(option.option_key);
                                      setInfoSheetMode(
                                        isEmailed ? "emailed" : "hardcopy",
                                      );
                                      setIsInfoSheetModalOpen(true);
                                    }}
                                    className={`p-1 rounded-full border transition-all ${
                                      validationErrors.some(
                                        (err) =>
                                          err.optionKey === option.option_key,
                                      )
                                        ? "border-red-400 bg-red-100 text-red-700 hover:bg-red-200"
                                        : "border-blue-300 bg-blue-100 text-blue-700 hover:bg-blue-200"
                                    }`}
                                    title={
                                      option.info_sheet_mode === "emailed"
                                        ? "Search emailed info sheets"
                                        : "Search hardcopy info sheets"
                                    }
                                  >
                                    Add Patient Info Sheets
                                  </button>
                                )}
                              </div>

                              {isSelected && (
                                <div className="ml-6">
                                  {option.placeholder_type === "product" &&
                                    option.placeholder_name && (
                                      <ProductSelectorComponent
                                        placeholderName={
                                          option.placeholder_name
                                        }
                                        workplaceId={workplaceId}
                                        optionKey={option.option_key}
                                        currentValue={
                                          textInputValues[
                                            option.placeholder_name
                                          ] || ""
                                        }
                                        onProductSelect={(optionKey, value) =>
                                          handleTextInputChange(
                                            option.placeholder_name,
                                            value,
                                          )
                                        }
                                        showNotAvailableMessage={
                                          option.show_not_available_message
                                        }
                                        notAvailableMessage={
                                          option.not_available_message
                                        }
                                      />
                                    )}

                                  {option.placeholder_type !== "product" &&
                                    option.placeholder_name && (
                                      <div className="mt-2">
                                        <input
                                          type="text"
                                          placeholder={
                                            option.input_placeholder || ""
                                          }
                                          value={
                                            textInputValues[
                                              option.placeholder_name
                                            ] || ""
                                          }
                                          onChange={(e) =>
                                            handleTextInputChange(
                                              option.placeholder_name,
                                              e.target.value,
                                            )
                                          }
                                          className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 ${
                                            validationErrors.some(
                                              (err) =>
                                                err.optionKey ===
                                                  option.option_key ||
                                                err.placeholderName ===
                                                  option.placeholder_name,
                                            )
                                              ? "border-red-300 bg-red-50 focus:ring-red-400 font-medium"
                                              : "border-gray-300 focus:ring-blue-500"
                                          }`}
                                        />
                                      </div>
                                    )}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    );
                  })()
                ) : (
                  <div className="space-y-2">
                    {group.options.map((option) => {
                      const isInfoSheetOption =
                        option.info_sheet_mode === "emailed" ||
                        option.info_sheet_mode === "hardcopy";

                      const isSelected = !!keywordSelections[option.option_key];
                      const isRadio =
                        option.select_one_group !== undefined &&
                        option.select_one_group !== null;
                      const inputName = isRadio
                        ? hasMultipleRadioGroups
                          ? `section_${section.section_key}_group_${option.select_one_group}`
                          : `section_${section.section_key}`
                        : `option_${option.option_key}`;
                      const rawLabel = option.display_text || option.option_key;
                      const label =
                        typeof rawLabel === "string" && rawLabel.length > 0
                          ? rawLabel.charAt(0).toUpperCase() + rawLabel.slice(1)
                          : rawLabel;

                      const isSurfaceSelectorOption =
                        label === "Open Tooth Chart" ||
                        (option.option_key &&
                          option.option_key.startsWith("SurfacesFilled")) ||
                        label?.toLowerCase() === "select one";

                      // Treat both "Select one" and "Open Tooth Chart" as triggers that
                      // should reset any previous tooth/surface selection when clicked again.
                      const isToothSurfaceTrigger =
                        label?.toLowerCase() === "select one" ||
                        label === "Open Tooth Chart";
                      const hasExistingSelection =
                        toothSurfaceSelection !== null;

                      return (
                        <div key={option.option_key}>
                          <div className="flex items-center justify-between gap-2">
                            <label className="flex items-center gap-2 cursor-pointer flex-1">
                              <input
                                type={isRadio ? "radio" : "checkbox"}
                                name={inputName}
                                value={option.option_key}
                                checked={isSelected}
                                onClick={() => {
                                  // If clicking the tooth-surface trigger with an existing selection,
                                  // clear previous tooth/surface metadata and exclusions first so the
                                  // new selection starts from a clean state.
                                  if (
                                    isToothSurfaceTrigger &&
                                    hasExistingSelection
                                  ) {
                                    // Clear previous selection
                                    const metaKey = `_tooth_surfaces_${section.section_key}`;
                                    const prevSelection =
                                      keywordSelections[metaKey];
                                    if (
                                      prevSelection &&
                                      typeof prevSelection === "object"
                                    ) {
                                      const toothNum =
                                        Object.keys(prevSelection)[0];
                                      const prevSurfaces =
                                        prevSelection[toothNum] || [];

                                      // Clear all previous surface selections
                                      setKeywordSelections((prev) => {
                                        const next = { ...prev };
                                        delete next[metaKey];

                                        // Clear individual surface option keys
                                        section.options.forEach((opt) => {
                                          if (
                                            opt.option_key &&
                                            opt.option_key !== option.option_key
                                          ) {
                                            const optLabel = (
                                              opt.display_text || opt.option_key
                                            )
                                              .toString()
                                              .toLowerCase();
                                            // Check if this option matches any of the previous surfaces
                                            if (
                                              prevSurfaces.some(
                                                (s) =>
                                                  s.toLowerCase() === optLabel,
                                              )
                                            ) {
                                              delete next[opt.option_key];
                                            }
                                          }
                                        });

                                        return next;
                                      });

                                      // Clear excluded options
                                      setExcludedSurfaceOptionsBySection(
                                        (prev) => {
                                          const updated = { ...prev };
                                          delete updated[section.section_key];
                                          return updated;
                                        },
                                      );
                                    }
                                  }

                                  handleOptionChange(option.option_key);
                                  if (isSurfaceSelectorOption) {
                                    setSurfaceFlowContext({
                                      sectionKey: section.section_key,
                                      surfaceOptionKey: option.option_key,
                                    });
                                  }
                                }}
                                onMouseEnter={(e) =>
                                  handleMouseEnter(option, e)
                                }
                                onMouseMove={(e) => handleMouseMove(option, e)}
                                onMouseLeave={handleMouseLeave}
                                className="text-blue-600 cursor-pointer"
                              />

                              <span className="text-sm flex items-center gap-1">
                                {isInfoSheetOption && (
                                  <>
                                    {option.info_sheet_mode === "emailed" ? (
                                      <Mail className="w-3 h-3" />
                                    ) : (
                                      <Printer className="w-3 h-3" />
                                    )}
                                  </>
                                )}
                                <span>{label}</span>
                              </span>
                            </label>

                            {isInfoSheetOption && (
                              <button
                                type="button"
                                onClick={() => {
                                  const isEmailed =
                                    option.info_sheet_mode === "emailed";
                                  // Ensure the mode selection is in keywordSelections
                                  handleOptionChange(option.option_key);
                                  setInfoSheetMode(
                                    isEmailed ? "emailed" : "hardcopy",
                                  );
                                  setIsInfoSheetModalOpen(true);
                                }}
                                className="p-1 rounded-full border border-blue-300 bg-blue-100 text-blue-700 hover:bg-blue-200"
                                title={
                                  option.info_sheet_mode === "emailed"
                                    ? "Search emailed info sheets"
                                    : "Search hardcopy info sheets"
                                }
                              >
                                Add Patient Info Sheets
                              </button>
                            )}
                          </div>

                          {isSelected && (
                            <div className="ml-6">
                              {option.placeholder_type === "product" &&
                                option.placeholder_name && (
                                  <ProductSelectorComponent
                                    placeholderName={option.placeholder_name}
                                    workplaceId={workplaceId}
                                    optionKey={option.option_key}
                                    currentValue={
                                      textInputValues[
                                        option.placeholder_name
                                      ] || ""
                                    }
                                    onProductSelect={(optionKey, value) =>
                                      handleTextInputChange(
                                        option.placeholder_name,
                                        value,
                                      )
                                    }
                                    showNotAvailableMessage={
                                      option.show_not_available_message
                                    }
                                    notAvailableMessage={
                                      option.not_available_message
                                    }
                                    hasError={validationErrors.some(
                                      (err) =>
                                        err.optionKey === option.option_key ||
                                        err.placeholderName ===
                                          option.placeholder_name,
                                    )}
                                  />
                                )}

                              {option.placeholder_type !== "product" &&
                                option.placeholder_name && (
                                  <div className="mt-2">
                                    <input
                                      type="text"
                                      placeholder={
                                        option.input_placeholder || ""
                                      }
                                      value={
                                        textInputValues[
                                          option.placeholder_name
                                        ] || ""
                                      }
                                      onChange={(e) =>
                                        handleTextInputChange(
                                          option.placeholder_name,
                                          e.target.value,
                                        )
                                      }
                                      className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 ${
                                        validationErrors.some(
                                          (err) =>
                                            err.optionKey ===
                                              option.option_key ||
                                            err.placeholderName ===
                                              option.placeholder_name,
                                        )
                                          ? "border-red-300 bg-red-50 focus:ring-red-400 font-medium"
                                          : "border-gray-300 focus:ring-blue-500"
                                      }`}
                                    />
                                  </div>
                                )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  if (!isOpen || !selectedProcedureForKeywords || !parsedSyntax) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex justify-center items-center z-50">
      <div
        className="bg-white rounded-lg shadow-2xl p-6 w-full max-w-4xl max-h-[90vh] overflow-y-auto relative"
        ref={modalContentRef}
        onScroll={handleScrollWithTooltip}
      >
        {/* Tooltip for options and sections */}
        <ContentTooltip
          content={tooltip.content}
          show={tooltip.show}
          position={tooltip.position}
        />
        <div className="flex justify-between items-center mb-4">
          <div className="flex items-center gap-2">
            <button
              onClick={previousKeywordProcedure}
              disabled={currentKeywordProcedureIndex === 0}
              id="kw-prev-proc-btn"
              className="p-2 rounded-full hover:bg-gray-100 disabled:opacity-30 disabled:cursor-not-allowed"
            >
              <svg
                className="w-5 h-5 text-gray-600"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M15 19l-7-7 7-7"
                />
              </svg>
            </button>
            <button
              onClick={() => setIsDefaultKeywordsModalOpen(true)}
              className="text-xs font-semibold px-3 py-1.5 border border-gray-300 rounded-md hover:bg-gray-50 flex items-center gap-1 text-gray-700 shadow-sm transition-colors duration-200"
              title="View standard defaults for this template"
            >
              Show Default Keywords
            </button>
          </div>

          <div className="text-center">
            <h2 className="text-xl font-bold text-gray-800">
              Keyword Selection: {selectedProcedureForKeywords.name}
            </h2>
            <span className="text-sm text-gray-500">
              Procedure {currentKeywordProcedureIndex + 1} of{" "}
              {proceduresForKeywords.length}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleNextProcedureWithMandatoryFlow}
              disabled={
                currentKeywordProcedureIndex >= proceduresForKeywords.length - 1
              }
              className="p-2 rounded-full hover:bg-gray-100 disabled:opacity-30 disabled:cursor-not-allowed"
            >
              <svg
                className="w-5 h-5 text-gray-600"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M9 5l7 7-7 7"
                />
              </svg>
            </button>
            <button
              onClick={closeKeywordSelectionModal}
              className="text-gray-400 hover:text-gray-600"
              type="button"
            >
              <X className="w-6 h-6" />
            </button>
          </div>
        </div>

        <div className="mb-6">
          <div className="w-full bg-gray-200 rounded-full h-2">
            <div
              className="bg-blue-500 h-2 rounded-full transition-all duration-300"
              style={{
                width: `${((currentKeywordProcedureIndex + 1) / proceduresForKeywords.length) * 100}%`,
              }}
            ></div>
          </div>
        </div>

        <div className="space-y-6">
          {Array.isArray(parsedSyntax)
            ? parsedSyntax.map((section) => renderSection(section))
            : null}
        </div>

        {/* Validation Errors Display */}
        {validationErrors.filter(
          (e) => e.type === "text" || e.type === "product",
        ).length > 0 &&
          (hasAttemptedToContinue || hasAttemptedGenerate) && (
            <div className="mt-4 p-4 bg-red-50 border border-red-200 rounded-lg">
              <div className="flex items-start">
                <div className="flex-shrink-0">
                  <svg
                    className="h-5 w-5 text-red-400"
                    viewBox="0 0 20 20"
                    fill="currentColor"
                  >
                    <path
                      fillRule="evenodd"
                      d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z"
                      clipRule="evenodd"
                    />
                  </svg>
                </div>
                <div className="ml-3">
                  <h3 className="text-sm font-medium text-red-800">
                    Please complete the following required fields:
                  </h3>
                  <div className="mt-2 text-sm text-red-700">
                    <ul className="list-disc pl-5 space-y-1">
                      {validationErrors
                        .filter(
                          (e) => e.type === "text" || e.type === "product",
                        )
                        .map((error, index) => (
                          <li key={index}>
                            <strong>{error.sectionName}</strong>
                            {error.type === "product" ? (
                              <span>
                                {" "}
                                - {error.displayText}: Please select a product
                              </span>
                            ) : (
                              <span>
                                {" "}
                                - {error.displayText}: Please enter required
                                text
                              </span>
                            )}
                          </li>
                        ))}
                    </ul>
                  </div>
                </div>
              </div>
            </div>
          )}

        <div className="flex justify-between mt-6">
          <button
            onClick={closeKeywordSelectionModal}
            className="px-4 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-50"
            type="button"
          >
            Cancel
          </button>

          <div className="flex space-x-4">
            {currentKeywordProcedureIndex < proceduresForKeywords.length - 1 ? (
              <button
                onClick={() => {
                  setHasAttemptedToContinue(true);
                  setHasAttemptedGenerate(true);
                  handleNextProcedureWithMandatoryFlow();
                }}
                className="px-4 py-2 text-white rounded-md bg-blue-600 hover:bg-blue-700"
                type="button"
              >
                Next Procedure
              </button>
            ) : (
              <button
                onClick={() => {
                  setHasAttemptedToContinue(true);
                  setHasAttemptedGenerate(true);
                  handleGenerateNoteWithMandatoryFlow();
                }}
                className={`px-4 py-2 text-white rounded-md ${
                  isGenerating
                    ? "bg-green-300 cursor-not-allowed"
                    : "bg-green-600 hover:bg-green-700"
                }`}
                type="button"
                disabled={isGenerating}
              >
                {isGenerating ? "Generating..." : "Generate Note"}
              </button>
            )}
          </div>
        </div>
      </div>
      <InfoSheetSearchModal
        isOpen={isInfoSheetModalOpen}
        mode={infoSheetMode}
        workplaceId={workplaceId}
        patientId={patientId}
        onClose={() => setIsInfoSheetModalOpen(false)}
        onAddSheet={handleInfoSheetAdd}
        onRemoveSheet={handleInfoSheetRemove}
      />

      {/* Runtime tooth + surface selection flow for keyword sections */}
      <KeywordToothSurfaceModal
        isOpen={!!surfaceFlowContext}
        onClose={() => setSurfaceFlowContext(null)}
        onComplete={handleToothSurfaceComplete}
      />

      {/* Default keywords quick-reference/apply modal */}
      <DefaultKeywordsModal
        isOpen={isDefaultKeywordsModalOpen}
        onClose={() => setIsDefaultKeywordsModalOpen(false)}
        templateId={selectedProcedureForKeywords?.template_id}
        keywordSelections={keywordSelections}
        setKeywordSelections={setKeywordSelections}
        textInputValues={textInputValues}
        setTextInputValues={setTextInputValues}
        selectedInfoSheets={selectedInfoSheets}
        parsedSyntax={parsedSyntax}
        userDisabledDefaultsRef={userDisabledDefaultsRef}
        templateName={
          selectedProcedureForKeywords?.template_name ||
          selectedProcedureForKeywords?.name ||
          selectedProcedureForKeywords?.templateName
        }
        workplaceId={workplaceId}
        patientId={patientId}
        onInfoSheetAdd={handleInfoSheetAdd}
        onInfoSheetRemove={handleInfoSheetRemove}
        onAcceptAll={() => {
          setIsDefaultKeywordsModalOpen(false);
          setHasAttemptedGenerate(true);
          setHasAcceptedDefaults(true);
        }}
      />
    </div>
  );
};

export default KeywordSelectionModalComponent;
