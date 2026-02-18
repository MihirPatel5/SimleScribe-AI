import React from "react";
import CustomDropdown from "../../../common/CustomDropdown";
import { getOptionsForSection } from "../../../Handler/TemplateWizard/ruleUtils";

const ControllingOptionsEditor = ({
  match, // "any", "all", "one"
  controllingOptions, // [{ sectionIndex, optionIds }]
  andGroups, // [{ controllingOptions: [...] }]
  sections,
  search,
  onUpdateOptions, // generic updater for singular lists (any/one or single group)
  onUpdateAndGroup, // updater for specific AND group
  onAddAndGroup, // handler to add new AND group
  onRemoveAndGroup, // handler to remove AND group
  onSearchChange,
}) => {
  const renderControllingOptionGroup = (
    options,
    groupIndex = null,
    isAndGroup = false,
  ) => {
    // Safety check: ensure options is never null/undefined when passed to map
    const safeOptions = Array.isArray(options) ? options : [];

    // Log if options were empty but we expected something (debugging UI invisibility)
    if (!options) {
      console.warn(
        "renderControllingOptionGroup: options prop is null/undefined",
      );
    }

    return (
      <div className="space-y-3">
        {safeOptions.map((controllingOption, optionIndex) => (
          <div key={optionIndex} className="p-3 border rounded-md bg-gray-50">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium">
                Controlling Option {optionIndex + 1}
              </span>
              <button
                type="button"
                className="text-red-600 hover:text-red-800 text-sm"
                onClick={() => {
                  if (groupIndex !== null) {
                    onUpdateAndGroup(groupIndex, (opts) =>
                      opts.filter((_, i) => i !== optionIndex),
                    );
                  } else {
                    onUpdateOptions((opts) =>
                      opts.filter((_, i) => i !== optionIndex),
                    );
                  }
                }}
              >
                Remove
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-gray-600">Section</label>
                <CustomDropdown
                  className="text-sm"
                  value={controllingOption.sectionIndex}
                  onChange={(value) => {
                    const updater = (opts) =>
                      opts.map((co, i) =>
                        i === optionIndex
                          ? { ...co, sectionIndex: value, optionIds: [] }
                          : co,
                      );
                    if (groupIndex !== null) {
                      onUpdateAndGroup(groupIndex, updater);
                    } else {
                      onUpdateOptions(updater);
                    }
                  }}
                  options={sections.map((s, i) => ({
                    value: i,
                    label: `${s.title || "Untitled"} (${s.id || ""})`,
                  }))}
                  placeholder="Select section..."
                  showMaxItems={5}
                  showSearch={true}
                />
              </div>
              <div>
                <label className="block text-xs text-gray-600">Options</label>
                <div className="text-xs text-gray-500">
                  {controllingOption.optionIds?.length || 0} selected
                </div>
              </div>
            </div>
            {controllingOption.sectionIndex !== null && (
              <div className="mt-2">
                <div className="text-xs text-gray-600 mb-1">
                  Search and select options:
                </div>
                <input
                  className="w-full text-xs border rounded px-2 py-1 mb-2"
                  placeholder="Search options..."
                  value={search}
                  onChange={(e) => onSearchChange(e.target.value)}
                />
                <div className="max-h-32 overflow-auto border rounded p-2 bg-white">
                  {(() => {
                    const availableOptions = getOptionsForSection(
                      sections[controllingOption.sectionIndex],
                      search,
                    );
                    return availableOptions.length === 0 ? (
                      <div className="text-xs text-gray-400">
                        No options available
                      </div>
                    ) : (
                      <div className="space-y-1">
                        {availableOptions.map((o) => {
                          const selected =
                            controllingOption.optionIds?.includes(o.id) ||
                            false;
                          return (
                            <label
                              key={o.id}
                              className="flex items-center gap-2 text-xs"
                            >
                              <input
                                type="checkbox"
                                checked={selected}
                                onChange={(e) => {
                                  const updater = (opts) =>
                                    opts.map((co, i) => {
                                      if (i === optionIndex) {
                                        const currentIds = co.optionIds || [];
                                        let newIds;
                                        if (
                                          match === "one" &&
                                          e.target.checked
                                        ) {
                                          // OPTION logic: exact one option total
                                          // Handled by parent or just here?
                                          // The user code had special logic here.
                                          newIds = [o.id];
                                        } else {
                                          newIds = e.target.checked
                                            ? [...currentIds, o.id]
                                            : currentIds.filter(
                                                (id) => id !== o.id,
                                              );
                                        }
                                        return { ...co, optionIds: newIds };
                                      }
                                      // If match="one", clear other options?
                                      // The original logic cleared others if this one was selected.
                                      if (match === "one" && e.target.checked) {
                                        return { ...co, optionIds: [] };
                                      }
                                      return co;
                                    });

                                  if (groupIndex !== null) {
                                    onUpdateAndGroup(groupIndex, updater);
                                  } else {
                                    onUpdateOptions(updater);
                                  }
                                }}
                              />
                              <span>
                                {o.label} ({o.id})
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    );
                  })()}
                </div>
              </div>
            )}
          </div>
        ))}
        <button
          type="button"
          className="inline-flex items-center text-teal-600 hover:text-teal-700 text-sm font-medium px-0 py-2"
          onClick={() => {
            const newItem = { sectionIndex: null, optionIds: [] };
            if (groupIndex !== null) {
              onUpdateAndGroup(groupIndex, (opts) => [...opts, newItem]);
            } else {
              onUpdateOptions((opts) => [...opts, newItem]);
            }
          }}
        >
          + Add Another Option
        </button>
      </div>
    );
  };

  if (match === "all") {
    // Render AND Groups
    return (
      <div className="mt-2 space-y-4">
        {(andGroups || []).map((group, groupIndex) => (
          <div
            key={groupIndex}
            className="border-2 border-teal-200 rounded-lg p-4 bg-teal-50/30"
          >
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm font-semibold text-teal-900">
                Rule {groupIndex + 1} (AND Group)
              </span>
              {(andGroups.length > 1 || true) && // Always allow removing (user code specific check was length > 1)
                // User Logic check: {getAllAndGroups().length > 1 && ...}
                // I will respect that if passed down or check local prop
                andGroups.length > 1 && (
                  <button
                    type="button"
                    className="text-red-600 hover:text-red-800 text-sm font-medium"
                    onClick={() => onRemoveAndGroup(groupIndex)}
                  >
                    Remove Rule
                  </button>
                )}
            </div>
            {renderControllingOptionGroup(
              group.controllingOptions,
              groupIndex,
              true,
            )}
          </div>
        ))}

        <button
          type="button"
          className="inline-flex items-center px-4 py-2 rounded-md bg-teal-600 text-white hover:bg-teal-700 text-sm font-medium"
          onClick={onAddAndGroup}
        >
          + Add Another Rule (AND Group)
        </button>
      </div>
    );
  }

  // Render Flat Options (ANY / ONE)
  return (
    <div className="mt-2 space-y-4">
      {renderControllingOptionGroup(controllingOptions, null, false)}
      {match === "one" && (
        <div className="text-xs text-amber-600 italic">
          OPTION type allows only one controlling option. Remove extra options
          if needed.
        </div>
      )}
    </div>
  );
};

export default ControllingOptionsEditor;
