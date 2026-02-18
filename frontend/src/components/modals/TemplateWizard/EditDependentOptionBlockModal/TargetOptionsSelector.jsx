import React from "react";

const TargetOptionsSelector = ({
  selBlockIndex,
  targetOptions,
  selectedOptionIds,
  onToggleOption,
}) => {
  return (
    <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
      <div>
        <label className="block text-sm font-medium text-gray-700">
          6. Target options (affected by this rule)
        </label>
        <div className="mt-1 w-full border rounded-md min-h-[120px] max-h-56 overflow-auto bg-white">
          {selBlockIndex === null && (
            <div className="text-sm text-gray-500 p-3">
              Please select a block above to choose target options.
            </div>
          )}
          {selBlockIndex !== null && targetOptions.length === 0 && (
            <div className="text-sm text-gray-500 p-3">
              No options available in selected block.
            </div>
          )}
          <div className="py-1">
            {targetOptions.map((o) => {
              const selected = selectedOptionIds.includes(o.id);
              return (
                <button
                  key={o.id}
                  type="button"
                  className={`w-full text-left px-3 py-1.5 text-sm rounded mb-0.5 ${
                    selected
                      ? "bg-teal-600 text-white"
                      : "hover:bg-gray-50 text-gray-800"
                  }`}
                  onClick={() => onToggleOption(o.id)}
                  disabled={selBlockIndex === null}
                >
                  {o.label}
                  {o.id ? (
                    <span className="ml-2 text-xs opacity-80">({o.id})</span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

export default TargetOptionsSelector;
