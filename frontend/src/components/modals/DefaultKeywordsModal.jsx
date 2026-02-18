import React, { useEffect, useState, useMemo, useCallback } from "react";
import { X, Check, Info, Mail, Printer } from "lucide-react";
import {
  shouldShowSectionImpl,
  shouldShowOptionImpl,
} from "../Handler/KeywordSelection/useKeywordSelectionLogic";
import { applyOptionSelectionChange } from "../Handler/KeywordSelection/keywordOptionSelectionUtils";
import KeywordOptionsModal from "./KeywordOptionsModal";
import ProductSelectorComponent from "./ProductSelectorComponent";
import InfoSheetSearchModal from "./InfoSheetSearchModal";

const DefaultKeywordsModal = ({
  isOpen,
  onClose,
  templateId,
  keywordSelections,
  setKeywordSelections,
  parsedSyntax,
  userDisabledDefaultsRef,
  onAcceptAll,
  templateName,
  workplaceId,
  patientId,
  onInfoSheetAdd,
  onInfoSheetRemove,
  textInputValues,
  setTextInputValues,
  selectedInfoSheets = [],
}) => {
  const [isLoading, setIsLoading] = useState(false);
  const [tempKeywordState, setTempKeywordState] = useState({});
  const [tempTextInputState, setTempTextInputState] = useState({});
  const [selectedSectionForEdit, setSelectedSectionForEdit] = useState(null);
  const [isInfoSheetModalOpen, setIsInfoSheetModalOpen] = useState(false);
  const [infoSheetMode, setInfoSheetMode] = useState("emailed"); // 'emailed' | 'hardcopy'

  // Capture initial selections when modal opens to prevent re-initialization
  const initialSelectionsRef = React.useRef({});

  const shouldShowSection = useCallback(
    (section, currentSelections) => {
      return shouldShowSectionImpl(section, currentSelections, parsedSyntax, 0);
    },
    [parsedSyntax],
  );

  const shouldShowOption = useCallback((option, currentSelections) => {
    return shouldShowOptionImpl(option, currentSelections, 0);
  }, []);

  const getSectionHeadingWithSelections = useCallback(
    (section, currentSelections) => {
      return section.heading || section.section_name || section.section_key;
    },
    [],
  );

  const syncSelectionsWithDependencies = useCallback(
    (currentSelections) => {
      if (!Array.isArray(parsedSyntax)) return currentSelections;

      const newSelections = { ...currentSelections };
      let iteration = 0;
      const maxIterations = 5;

      while (iteration < maxIterations) {
        iteration++;
        let hasChanges = false;

        for (const section of parsedSyntax) {
          const isSectionVisible = shouldShowSection(section, newSelections);

          if (!isSectionVisible) {
            if (section.options) {
              section.options.forEach((opt) => {
                const isSelected = !!(
                  newSelections[opt.option_key] || newSelections[opt.option_id]
                );
                if (isSelected) {
                  delete newSelections[opt.option_key];
                  if (opt.option_id) delete newSelections[opt.option_id];
                  if (opt.keywords)
                    opt.keywords.forEach((kw) => delete newSelections[kw]);
                  hasChanges = true;
                }
              });
            }
            continue;
          }

          if (section.options) {
            section.options.forEach((opt) => {
              const isSelected = !!(
                newSelections[opt.option_key] || newSelections[opt.option_id]
              );
              if (isSelected && !shouldShowOption(opt, newSelections)) {
                delete newSelections[opt.option_key];
                if (opt.option_id) delete newSelections[opt.option_id];
                if (opt.keywords)
                  opt.keywords.forEach((kw) => delete newSelections[kw]);
                hasChanges = true;
              }
            });

            const hasSelection = section.options.some(
              (opt) =>
                newSelections[opt.option_key] || newSelections[opt.option_id],
            );

            if (!hasSelection) {
              const defaultsToApply = section.options.filter(
                (opt) =>
                  (opt.isDefault === true || opt.is_default === true) &&
                  !userDisabledDefaultsRef.current.has(opt.option_key) &&
                  shouldShowOption(opt, newSelections),
              );

              if (defaultsToApply.length > 0) {
                defaultsToApply.forEach((opt) => {
                  newSelections[opt.option_key] = true;
                  if (opt.option_id) newSelections[opt.option_id] = true;
                  if (opt.keywords)
                    opt.keywords.forEach((kw) => (newSelections[kw] = true));

                  if (
                    section.type === "select_one" ||
                    section.input_type === "radio"
                  ) {
                    newSelections[section.section_key] = opt.option_key;
                  }
                });
                hasChanges = true;
              }
            }
          }
        }

        if (!hasChanges) break;
      }

      return newSelections;
    },
    [
      parsedSyntax,
      shouldShowSection,
      shouldShowOption,
      userDisabledDefaultsRef,
    ],
  );

  useEffect(() => {
    setTempKeywordState({});
    setTempTextInputState({});
  }, [templateId]);

  useEffect(() => {
    if (isOpen && parsedSyntax && Array.isArray(parsedSyntax)) {
      if (Object.keys(tempKeywordState).length === 0) {
        setIsLoading(true);

        let clonedState = { ...keywordSelections };
        let clonedTextInputs = { ...textInputValues };

        parsedSyntax.forEach((section) => {
          if (!section.options || !Array.isArray(section.options)) return;

          section.options.forEach((option) => {
            const isDefault =
              option.isDefault === true || option.is_default === true;
            const isAlreadySelected =
              clonedState[option.option_key] || clonedState[option.option_id];

            if (isDefault && !isAlreadySelected) {
              clonedState[option.option_key] = true;
              if (option.option_id) {
                clonedState[option.option_id] = true;
              }
              if (option.keywords && Array.isArray(option.keywords)) {
                option.keywords.forEach((kw) => {
                  clonedState[kw] = true;
                });
              }
              if (
                section.type === "select_one" ||
                section.input_type === "radio"
              ) {
                clonedState[section.section_key] = option.option_key;
              }
            }
          });
        });

        clonedState = syncSelectionsWithDependencies(clonedState);
        setTempKeywordState(clonedState);
        setTempTextInputState(clonedTextInputs);
        setIsLoading(false);
      }
    }
  }, [
    isOpen,
    parsedSyntax,
    templateId,
    keywordSelections,
    textInputValues,
    syncSelectionsWithDependencies,
    tempKeywordState,
  ]);

  const handleToggleDefaultOption = useCallback(
    (optionKey) => {
      setTempKeywordState((prev) => {
        return applyOptionSelectionChange({
          optionKey,
          parsedSyntax,
          keywordSelections: prev,
          prevSelections: prev,
          userDisabledDefaultsRef: userDisabledDefaultsRef,
          autoDeselectHiddenOptions: syncSelectionsWithDependencies,
        });
      });
    },
    [parsedSyntax, syncSelectionsWithDependencies, userDisabledDefaultsRef],
  );

  const handleSaveOptionChange = (
    newSelectionsSnapshot,
    newTextInputSnapshot,
  ) => {
    setTempKeywordState(newSelectionsSnapshot);
    if (newTextInputSnapshot) {
      setTempTextInputState(newTextInputSnapshot);
    }
  };

  const visibleSectionsForReview = useMemo(() => {
    if (!parsedSyntax) return [];

    return parsedSyntax
      .filter((section) => shouldShowSection(section, tempKeywordState))
      .map((section) => {
        // Find ALL default options
        const defaultOptions = (section.options || []).filter((option) => {
          const isDefault =
            option.isDefault === true || option.is_default === true;
          return isDefault && shouldShowOption(option, tempKeywordState);
        });

        // Find ALL currently selected options (including non-defaults)
        const selectedOptions = (section.options || []).filter((option) => {
          const isSelected = !!(
            tempKeywordState[option.option_key] ||
            tempKeywordState[option.option_id]
          );
          return isSelected && shouldShowOption(option, tempKeywordState);
        });

        // Check if any option in this section (even if not default/selected) has info sheet mode
        const hasInfoSheets = (section.options || []).some(
          (opt) => opt.info_sheet_mode,
        );

        const rawSectionTooltip =
          section.content || section.template_content || "";
        const cleanSectionTooltip = rawSectionTooltip
          .replace(/\[\/?[^\]]+\]/g, "")
          .split("\n")
          .map((l) =>
            l
              .trim()
              .replace(/^[•\-\*]\s*/, "")
              .trim(),
          )
          .filter((l) => l.length > 0)
          .join("\n");

        const currentHasDeselectedDefault = (section.options || []).some(
          (opt) =>
            (opt.isDefault === true || opt.is_default === true) &&
            userDisabledDefaultsRef.current.has(opt.option_key),
        );

        return {
          ...section,
          section_heading: getSectionHeadingWithSelections(
            section,
            tempKeywordState,
          ),
          section_tooltip: cleanSectionTooltip || null,
          hasDeselectedDefault: currentHasDeselectedDefault,
          defaultOptions,
          selectedOptions,
          hasPotentialInputs:
            (section.options || []).some((opt) => opt.placeholder_name) ||
            hasInfoSheets,
        };
      });
  }, [
    parsedSyntax,
    tempKeywordState,
    shouldShowSection,
    shouldShowOption,
    getSectionHeadingWithSelections,
  ]);

  const handleSyncAndClose = useCallback(() => {
    setKeywordSelections(tempKeywordState);
    if (setTextInputValues) {
      setTextInputValues(tempTextInputState);
    }
    onClose();
  }, [
    tempKeywordState,
    tempTextInputState,
    setKeywordSelections,
    setTextInputValues,
    onClose,
  ]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex justify-center items-center z-[60] animate-in fade-in duration-200">
      <div className="bg-white rounded-xl shadow-2xl p-6 w-full max-w-6xl max-h-[92vh] flex flex-col transform transition-all">
        <div className="flex justify-between items-center mb-6 border-b pb-4">
          <div className="flex items-center gap-2">
            <div className="bg-blue-100 p-2 rounded-lg">
              <Check className="w-5 h-5 text-blue-600" />
            </div>
            <h2 className="text-xl font-bold text-gray-800">
              Default Keywords for {templateName || "this Template"}
            </h2>
          </div>
          <button
            onClick={handleSyncAndClose}
            className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-full transition-colors"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto mb-6 pr-2">
          {isLoading ? (
            <div className="flex flex-col items-center justify-center py-20 text-gray-500">
              <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-blue-600 mb-4"></div>
              <p>Loading default keywords...</p>
            </div>
          ) : visibleSectionsForReview.length > 0 ? (
            <div className="space-y-2">
              {visibleSectionsForReview.map((section) => {
                const selectedOpts = section.selectedOptions || [];
                const relevantInfoSheets = selectedInfoSheets.filter((sheet) =>
                  section.options?.some(
                    (opt) =>
                      opt.info_sheet_mode &&
                      (tempKeywordState[opt.option_key] ||
                        tempKeywordState[opt.option_id]),
                  ),
                );

                const hasSelections =
                  selectedOpts.length > 0 || relevantInfoSheets.length > 0;

                return (
                  <div
                    key={section.section_key}
                    className="flex flex-col py-2.5 px-3 hover:bg-gray-50 rounded-md transition-colors border-b border-gray-100 last:border-0"
                  >
                    <div className="flex items-center gap-4">
                      <button
                        onClick={() => setSelectedSectionForEdit(section)}
                        className="flex-shrink-0 px-3 py-1.5 text-xs font-semibold bg-white border border-blue-500 text-blue-600 rounded-md hover:bg-blue-600 hover:text-white transition-all shadow-sm"
                      >
                        Show All Options
                      </button>

                      <div className="flex-1 min-w-0 text-sm">
                        <span className="font-bold text-gray-900 uppercase tracking-tight">
                          {section.section_tooltip ? (
                            <span
                              title={section.section_tooltip}
                              className="cursor-auto hover:text-blue-600 transition-colors"
                            >
                              {section.section_heading}:
                            </span>
                          ) : (
                            `${section.section_heading}:`
                          )}
                        </span>{" "}
                        <span
                          className={`${!hasSelections ? "text-gray-400" : "text-gray-700"}`}
                        >
                          {hasSelections ? (
                            <>
                              {selectedOpts.map((opt, idx) => {
                                const baseText =
                                  opt.display_text ||
                                  opt.header_text ||
                                  opt.option_key;

                                const inputKey =
                                  opt.placeholder_name || opt.option_key;
                                const inputValue = tempTextInputState[inputKey];

                                const displayText = inputValue
                                  ? `${baseText} - ${inputValue}`
                                  : baseText;

                                return (
                                  <React.Fragment key={opt.option_key}>
                                    <span
                                      className="cursor-auto hover:text-blue-600 transition-colors border-b border-transparent hover:border-blue-200"
                                      title={
                                        (
                                          opt.content ||
                                          opt.template_content ||
                                          ""
                                        )
                                          .replace(/\[\/?[^\]]+\]/g, "")
                                          .trim() ||
                                        (opt.keywords &&
                                          opt.keywords.join(", ")) ||
                                        "Clinical content for this selection"
                                      }
                                    >
                                      {displayText}
                                    </span>
                                    {(idx < selectedOpts.length - 1 ||
                                      relevantInfoSheets.length > 0) &&
                                      ", "}
                                  </React.Fragment>
                                );
                              })}
                              {relevantInfoSheets.map((sheet, idx) => (
                                <React.Fragment key={sheet.id || idx}>
                                  <span
                                    className="text-blue-700 font-medium"
                                    title={`Info Sheet: ${sheet.title}`}
                                  >
                                    {sheet.title}
                                  </span>
                                  {idx < relevantInfoSheets.length - 1 && ", "}
                                </React.Fragment>
                              ))}
                            </>
                          ) : section.hasDeselectedDefault ? (
                            "No Selection"
                          ) : (
                            "No Default Set"
                          )}
                        </span>
                      </div>
                    </div>

                    {/* Show interactive input selector for selected options or info sheets */}
                    {section.hasPotentialInputs && (
                      <div className="flex flex-col gap-2 mt-3 ml-14 max-w-[950px]">
                        {/* 1. Selected options with placeholders (ProductSelector) */}
                        {selectedOpts
                          .filter((opt) => opt.placeholder_name)
                          .map((opt) => (
                            <div
                              key={`input-${opt.option_key}`}
                              className="ml-20 mb-2 p-3 bg-blue-50/80 rounded-lg border border-blue-200 shadow-sm"
                            >
                              <div className="text-[10px] uppercase tracking-wider font-bold text-blue-600 mb-2">
                                {opt.placeholder_type === "product"
                                  ? "Product Selection"
                                  : "Info Selection"}
                                : {opt.display_text || opt.option_key}
                              </div>
                              <ProductSelectorComponent
                                placeholderName={opt.placeholder_name}
                                placeholderType={opt.placeholder_type}
                                workplaceId={workplaceId}
                                optionKey={opt.option_key}
                                currentValue={
                                  tempTextInputState[opt.placeholder_name] || ""
                                }
                                onProductSelect={(optionKey, value) => {
                                  setTempTextInputState((prev) => ({
                                    ...prev,
                                    [opt.placeholder_name]: value,
                                  }));
                                }}
                                showNotAvailableMessage={
                                  opt.show_not_available_message
                                }
                              />
                            </div>
                          ))}

                        {/* 2. Options with info sheets (buttons) */}
                        {section.options
                          ?.filter((opt) => opt.info_sheet_mode)
                          .map((opt) => {
                            const isSelected = !!(
                              tempKeywordState[opt.option_key] ||
                              tempKeywordState[opt.option_id]
                            );
                            return (
                              <div
                                key={`infosheet-${opt.option_key}`}
                                className="ml-20 mb-2 p-3 bg-blue-50/50 rounded-lg border border-blue-100 flex items-center justify-between"
                              >
                                <div className="text-xs font-medium text-gray-700">
                                  {opt.display_text ||
                                    opt.header_text ||
                                    opt.option_key}
                                </div>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    const isEmailed =
                                      opt.info_sheet_mode === "emailed";
                                    if (!isSelected) {
                                      handleToggleDefaultOption(opt.option_key);
                                    }
                                    setInfoSheetMode(
                                      isEmailed ? "emailed" : "hardcopy",
                                    );
                                    setIsInfoSheetModalOpen(true);
                                  }}
                                  className={`px-3 py-1.5 text-xs font-semibold rounded-md border transition-all flex items-center gap-2 shadow-sm ${
                                    isSelected
                                      ? "bg-blue-600 text-white border-blue-700 hover:bg-blue-700"
                                      : "bg-white text-blue-700 border-blue-200 hover:bg-blue-50"
                                  }`}
                                >
                                  {opt.info_sheet_mode === "emailed" ? (
                                    <Mail className="w-3.5 h-3.5" />
                                  ) : (
                                    <Printer className="w-3.5 h-3.5" />
                                  )}
                                  Add Info Sheets
                                </button>
                              </div>
                            );
                          })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="text-center py-20 text-gray-500 bg-gray-50 rounded-xl border-2 border-dashed border-gray-200">
              <Info className="w-12 h-12 mx-auto mb-4 opacity-20" />
              <p className="text-lg">
                No sections available for this template.
              </p>
            </div>
          )}
        </div>

        <div className="flex justify-between items-center pt-5 border-t">
          <p className="text-xs text-gray-500">
            Review default keywords. Click "Show All Options" to modify
            selections, then "Continue" to proceed.
          </p>
          <div className="flex gap-3">
            <button
              onClick={handleSyncAndClose}
              className="px-5 py-2.5 border border-gray-300 rounded-lg text-gray-700 font-medium hover:bg-gray-50"
            >
              Cancel
            </button>
            <button
              onClick={() => {
                setKeywordSelections(tempKeywordState);
                if (setTextInputValues) {
                  setTextInputValues(tempTextInputState);
                }
                onAcceptAll();
              }}
              disabled={isLoading || visibleSectionsForReview.length === 0}
              className="px-7 py-2.5 bg-blue-600 text-white rounded-lg font-bold hover:bg-blue-700 shadow-lg shadow-blue-200 transition-all"
            >
              Continue
            </button>
          </div>
        </div>
      </div>

      <KeywordOptionsModal
        isOpen={!!selectedSectionForEdit}
        onClose={() => setSelectedSectionForEdit(null)}
        section={selectedSectionForEdit}
        currentSelections={tempKeywordState}
        onSave={handleSaveOptionChange}
        parsedSyntax={parsedSyntax}
        userDisabledDefaultsRef={userDisabledDefaultsRef}
        autoDeselectHiddenOptions={syncSelectionsWithDependencies}
        shouldShowOption={shouldShowOption}
        workplaceId={workplaceId}
        patientId={patientId}
        onInfoSheetAdd={onInfoSheetAdd}
        onInfoSheetRemove={onInfoSheetRemove}
        textInputValues={tempTextInputState}
        setTextInputValues={setTempTextInputState}
      />

      <InfoSheetSearchModal
        isOpen={isInfoSheetModalOpen}
        mode={infoSheetMode}
        workplaceId={workplaceId}
        patientId={patientId}
        onClose={() => setIsInfoSheetModalOpen(false)}
        onAddSheet={(addedSheets) => {
          if (onInfoSheetAdd) onInfoSheetAdd(addedSheets);
        }}
        onRemoveSheet={(sheetId) => {
          if (onInfoSheetRemove) onInfoSheetRemove(sheetId);
        }}
      />
    </div>
  );
};

export default DefaultKeywordsModal;
