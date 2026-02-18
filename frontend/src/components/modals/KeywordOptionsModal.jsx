import React, { useState } from "react";
import { X, Check, Save, Mail, Printer } from "lucide-react";
import { applyOptionSelectionChange } from "../Handler/KeywordSelection/keywordOptionSelectionUtils";
import InfoSheetSearchModal from "./InfoSheetSearchModal";
import ProductSelectorComponent from "./ProductSelectorComponent";

const KeywordOptionsModal = ({
  isOpen,
  onClose,
  section,
  currentSelections,
  onSave,
  parsedSyntax,
  userDisabledDefaultsRef,
  autoDeselectHiddenOptions,
  shouldShowOption,
  workplaceId,
  patientId,
  onInfoSheetAdd,
  onInfoSheetRemove,
  textInputValues = {},
  setTextInputValues,
}) => {
  const [localSelections, setLocalSelections] = useState({});
  const [localTextInputs, setLocalTextInputs] = useState({});
  const [isInfoSheetModalOpen, setIsInfoSheetModalOpen] = useState(false);
  const [infoSheetMode, setInfoSheetMode] = useState("emailed"); // 'emailed' | 'hardcopy'
  const [selectedInfoSheets, setSelectedInfoSheets] = useState([]);

  React.useEffect(() => {
    if (isOpen && section) {
      setLocalSelections({ ...currentSelections });
      setLocalTextInputs({ ...textInputValues });
    }
  }, [isOpen, section, currentSelections, textInputValues]);

  const autoSelectVisibleDefaults = React.useCallback(
    (currentSelections) => {
      if (!Array.isArray(parsedSyntax)) return currentSelections;

      const newSelections = { ...currentSelections };
      let iteration = 0;
      const maxIterations = 5;

      while (iteration < maxIterations) {
        iteration++;
        let hasChanges = false;

        if (section && section.options) {
          section.options.forEach((opt) => {
            const isDefault = opt.isDefault === true || opt.is_default === true;
            if (!isDefault) return;
            if (userDisabledDefaultsRef?.current?.has(opt.option_key)) return;

            const isAlreadySelected = !!(
              newSelections[opt.option_key] || newSelections[opt.option_id]
            );
            if (!isAlreadySelected && shouldShowOption(opt, newSelections)) {
              // Auto-select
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
              hasChanges = true;
            }
          });
        }

        if (!hasChanges) break;
      }

      return newSelections;
    },
    [parsedSyntax, section, shouldShowOption, userDisabledDefaultsRef],
  );

  const handleSave = () => {
    onSave(localSelections, localTextInputs);
    onClose();
  };

  const groups = React.useMemo(() => {
    if (!section || !section.options) return [];

    const result = [];
    section.options.forEach((option) => {
      if (!shouldShowOption(option, localSelections)) {
        return;
      }

      const isRadio =
        option.select_one_group !== undefined &&
        option.select_one_group !== null;
      const label =
        option.select_one_label || option.select_multiple_label || null;
      const type = isRadio ? "radio" : "checkbox";
      const selectOneGroup = isRadio ? option.select_one_group : null;

      const lastGroup = result[result.length - 1];
      const shouldMergeWithLast =
        lastGroup &&
        lastGroup.type === type &&
        lastGroup.label === label &&
        lastGroup.selectOneGroup === selectOneGroup;

      if (shouldMergeWithLast) {
        lastGroup.options.push(option);
      } else {
        result.push({
          key: `${label || "ungrouped"}-${type}-${result.length}`,
          type,
          label,
          selectOneGroup,
          options: [option],
        });
      }
    });
    return result;
  }, [section, shouldShowOption, localSelections]);

  if (!isOpen || !section) return null;

  const handleOptionClick = (optionKey) => {
    let newState = applyOptionSelectionChange({
      optionKey,
      parsedSyntax,
      keywordSelections: localSelections,
      prevSelections: localSelections,
      userDisabledDefaultsRef,
      autoDeselectHiddenOptions,
    });

    newState = autoSelectVisibleDefaults(newState);

    setLocalSelections(newState);
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-60 flex justify-center items-center z-[70] animate-in fade-in duration-200">
      <div className="bg-white rounded-xl shadow-2xl p-6 w-full max-w-6xl max-h-[92vh] flex flex-col transform transition-all border border-gray-200">
        <div className="flex justify-between items-center mb-6 border-b pb-4">
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-bold text-gray-800">
              Select Option:{" "}
              {section.heading ||
                section.section_heading ||
                section.section_name ||
                section.section_key}
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-full transition-colors"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto mb-6 pr-2 max-h-[75vh]">
          <div className="space-y-4">
            {groups.map((group) => (
              <div
                key={group.key}
                className="border rounded-md p-3 bg-gray-50/50"
              >
                {group.label && (
                  <div className="mb-2">
                    <div className="text-xs font-semibold text-gray-700">
                      {group.label}
                    </div>
                  </div>
                )}
                <div className="space-y-2">
                  {group.options.map((option) => {
                    const isSelected = !!(
                      localSelections[option.option_key] ||
                      localSelections[option.option_id]
                    );
                    const isRadio = group.type === "radio";

                    return (
                      <div key={option.option_key} className="space-y-2">
                        <div
                          className={`flex items-center justify-between p-4 rounded-lg border transition-all cursor-pointer ${
                            isSelected
                              ? "bg-blue-50 border-blue-400 shadow-sm"
                              : "bg-white border-gray-200 hover:bg-gray-50"
                          }`}
                          onClick={() => handleOptionClick(option.option_key)}
                          title={
                            option.content ||
                            option.template_content ||
                            "Select this keyword option"
                          }
                        >
                          <div className="flex items-center gap-3">
                            <input
                              type={isRadio ? "radio" : "checkbox"}
                              checked={isSelected}
                              readOnly
                              className="w-4 h-4 text-blue-600 cursor-pointer"
                            />
                            <div>
                              <div
                                className={`text-sm font-medium ${isSelected ? "text-blue-900" : "text-gray-800"}`}
                              >
                                {option.display_text ||
                                  option.header_text ||
                                  option.option_key}
                              </div>
                            </div>
                          </div>

                          {option.info_sheet_mode && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                const isEmailed =
                                  option.info_sheet_mode === "emailed";
                                if (!isSelected) {
                                  handleOptionClick(option.option_key);
                                }
                                setInfoSheetMode(
                                  isEmailed ? "emailed" : "hardcopy",
                                );
                                setIsInfoSheetModalOpen(true);
                              }}
                              className="px-3 py-1.5 text-xs font-semibold bg-blue-100 text-blue-700 rounded-md hover:bg-blue-200 border border-blue-200 transition-all flex items-center gap-1.5"
                              title={
                                option.info_sheet_mode === "emailed"
                                  ? "Search emailed info sheets"
                                  : "Search hardcopy info sheets"
                              }
                            >
                              {option.info_sheet_mode === "emailed" ? (
                                <Mail className="w-3.5 h-3.5" />
                              ) : (
                                <Printer className="w-3.5 h-3.5" />
                              )}
                              Add Patient Info Sheets
                            </button>
                          )}
                        </div>

                        {isSelected &&
                          (option.placeholder_name ||
                            option.requires_input) && (
                            <div className="ml-10 mt-2 mb-4">
                              {option.placeholder_type === "product" &&
                              option.placeholder_name ? (
                                <ProductSelectorComponent
                                  placeholderName={option.placeholder_name}
                                  placeholderType={option.placeholder_type}
                                  workplaceId={workplaceId}
                                  optionKey={option.option_key}
                                  currentValue={
                                    localTextInputs[option.placeholder_name] ||
                                    ""
                                  }
                                  onProductSelect={(optionKey, value) => {
                                    setLocalTextInputs((prev) => ({
                                      ...prev,
                                      [option.placeholder_name]: value,
                                    }));
                                  }}
                                  showNotAvailableMessage={
                                    option.show_not_available_message
                                  }
                                />
                              ) : (
                                <div className="space-y-1">
                                  <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">
                                    Required Information:
                                  </label>
                                  <input
                                    type="text"
                                    placeholder={
                                      option.input_placeholder ||
                                      `Enter ${option.display_text || "details"}...`
                                    }
                                    value={
                                      localTextInputs[
                                        option.placeholder_name ||
                                          option.option_key
                                      ] || ""
                                    }
                                    onChange={(e) => {
                                      setLocalTextInputs((prev) => ({
                                        ...prev,
                                        [option.placeholder_name ||
                                        option.option_key]: e.target.value,
                                      }));
                                    }}
                                    className="w-full px-4 py-2 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-blue-500 outline-none bg-white shadow-sm"
                                    autoFocus
                                  />
                                </div>
                              )}
                            </div>
                          )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="flex justify-end gap-3 pt-5 border-t">
          <button
            onClick={onClose}
            className="px-5 py-2.5 border border-gray-300 rounded-lg text-gray-700 font-medium hover:bg-gray-50 transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            className="px-7 py-2.5 bg-blue-600 text-white rounded-lg font-bold hover:bg-blue-700 shadow-lg shadow-blue-200 transition-all flex items-center gap-2"
          >
            <Save className="w-4 h-4" />
            Save Change
          </button>
        </div>
      </div>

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

export default KeywordOptionsModal;
