import React from "react";
import { X } from "lucide-react";

function MultiColumnLayoutOptionsModal({
  isOpen,
  onClose,
  onSave,
  columns = 3,
  onColumnsChange,
  flow,
  onFlowChange,
  layoutPreset,
  onLayoutPresetChange,
}) {
  const [activeCellsByPreset, setActiveCellsByPreset] = React.useState({
    left_to_right_sequential: 1,
    top_to_bottom_grouped: 1,
  });

  // Initialize active cell based on current columns when modal opens
  React.useEffect(() => {
    if (isOpen) {
      setActiveCellsByPreset((prev) => ({
        ...prev,
        left_to_right_sequential: columns,
        top_to_bottom_grouped: columns,
      }));
    }
  }, [isOpen, columns]);

  if (!isOpen) return null;

  const selectPreset = (presetId, presetFlow) => {
    onLayoutPresetChange(presetId);
    if (presetFlow && presetFlow !== flow) {
      onFlowChange(presetFlow);
    }
  };

  const renderPresetGrid = (presetId, orderDescription, flowDirection) => {
    const numbers = Array.from({ length: 15 }, (_, i) => i + 1);

    let arrangedNumbers;
    let numColumns, numRows;

    if (flowDirection === "left_to_right") {
      // Left to right: fill row by row (natural order)
      // The "columns" prop controls the number of columns
      numColumns = columns;
      arrangedNumbers = numbers;
      numRows = Math.ceil(numbers.length / numColumns);
    } else {
      // Top to bottom: fill column by column
      // IMPORTANT: For top-to-bottom, the "columns" prop actually represents the number of ROWS
      // Numbers fill down each column first, so we calculate how many columns we need
      numRows = columns; // The "columns" prop is actually rows for top-to-bottom
      numColumns = Math.ceil(numbers.length / numRows);
      arrangedNumbers = [];

      // For top-to-bottom: numbers fill down each column first
      // Example with 5 rows: Column 1: 1,2,3,4,5; Column 2: 6,7,8,9,10; Column 3: 11,12,13,14,15
      // When displayed row-by-row: Row 1: 1,6,11; Row 2: 2,7,12; Row 3: 3,8,13; Row 4: 4,9,14; Row 5: 5,10,15
      // Formula: for position (row, col), the number index is: row + col * numRows
      // We need to create a full grid (numRows * numColumns) to ensure proper alignment
      for (let row = 0; row < numRows; row++) {
        for (let col = 0; col < numColumns; col++) {
          // Calculate the index in the original sequential array
          // For column-first: each column gets 'numRows' items, so column 'col' starts at index col * numRows
          // Within that column, row 'row' is at offset 'row'
          const index = row + col * numRows;
          if (index < numbers.length) {
            arrangedNumbers.push(numbers[index]);
          } else {
            // Add null placeholder for empty cells to maintain grid structure
            arrangedNumbers.push(null);
          }
        }
      }
    }

    return (
      <div
        className={`flex-1 border rounded-lg p-4 bg-white transition-colors ${
          layoutPreset === presetId
            ? "border-teal-500 shadow-sm"
            : "border-gray-200"
        }`}
      >
        <div className="text-xs text-gray-600 mb-3 font-medium">
          {orderDescription}
        </div>
        <div
          className="grid gap-2"
          style={{
            gridTemplateColumns: `repeat(${numColumns}, minmax(0, 1fr))`,
            gridAutoFlow: "row",
          }}
        >
          {arrangedNumbers.map((n, idx) => {
            // Render invisible placeholder for empty cells to maintain grid structure
            if (n === null) {
              return (
                <div
                  key={`${presetId}-empty-${idx}`}
                  className="p-2 invisible"
                  aria-hidden="true"
                />
              );
            }

            const isSelected =
              layoutPreset === presetId && activeCellsByPreset[presetId] === n;
            return (
              <label
                key={`${presetId}-${n}`}
                className={`flex items-center justify-center cursor-pointer select-none p-2 rounded border-2 transition-all ${
                  numColumns > 10
                    ? "text-xs"
                    : numColumns > 6
                      ? "text-sm"
                      : "text-base"
                } ${
                  isSelected
                    ? "bg-teal-600 text-white border-teal-600 shadow-md"
                    : "bg-white text-gray-800 border-gray-300 hover:bg-gray-50 hover:border-gray-400"
                }`}
              >
                <input
                  type="radio"
                  name={presetId}
                  className="sr-only"
                  checked={isSelected}
                  onChange={() => {
                    // Select the preset and visually highlight this specific cell
                    selectPreset(
                      presetId,
                      presetId.includes("top")
                        ? "top_to_bottom"
                        : "left_to_right",
                    );
                    setActiveCellsByPreset((prev) => ({
                      ...prev,
                      [presetId]: n,
                    }));
                    // Update columns based on the selected number (clamp between 1 and 15)
                    if (onColumnsChange) {
                      const newColumns = Math.min(Math.max(1, n), 15);
                      onColumnsChange(newColumns);
                    }
                  }}
                />
                <span
                  className={`font-semibold ${
                    numColumns > 10
                      ? "text-xs"
                      : numColumns > 6
                        ? "text-sm"
                        : "text-base"
                  }`}
                >
                  {n}
                </span>
              </label>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50 p-4">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-5xl max-h-[90vh] overflow-y-auto">
        {/* Header with tabs + close */}
        <div className="flex items-center justify-between border-b px-6 py-4">
          <div className="flex gap-2">
            <button
              type="button"
              className="px-3 py-1 text-sm rounded-md bg-teal-100 text-teal-700 font-semibold cursor-default"
            >
              Keyword Selector View
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="px-6 py-5 space-y-5">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <h2 className="text-lg font-semibold text-gray-800">
              Multi-Column Layout Options
            </h2>
            <div className="flex flex-wrap items-center gap-4 text-sm">
              <div className="flex items-center gap-2">
                <span className="text-gray-600 font-medium">Columns:</span>
                <select
                  value={columns}
                  onChange={(e) => {
                    const value = parseInt(e.target.value, 10) || 1;
                    if (onColumnsChange) {
                      onColumnsChange(value);
                    }
                  }}
                  className="border rounded-md px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
                >
                  {Array.from({ length: 15 }, (_, i) => i + 1).map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-gray-600 font-medium">Flow:</span>
                <select
                  value={flow}
                  onChange={(e) => {
                    if (onFlowChange) {
                      onFlowChange(e.target.value);
                    }
                  }}
                  className="border rounded-md px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
                >
                  <option value="left_to_right">Left to Right →</option>
                  <option value="top_to_bottom">Top to Bottom ↓</option>
                </select>
              </div>
            </div>
          </div>

          {/* Preset toggles */}
          <div className="flex flex-wrap gap-3 text-sm">
            <button
              type="button"
              onClick={() =>
                selectPreset("left_to_right_sequential", "left_to_right")
              }
              className={`px-3 py-1 rounded-full border text-xs font-semibold flex items-center gap-2 ${
                layoutPreset === "left_to_right_sequential"
                  ? "bg-teal-600 text-white border-teal-600"
                  : "bg-white text-gray-700 border-gray-300 hover:bg-gray-50"
              }`}
            >
              <span>LEFT TO RIGHT →</span>
              {layoutPreset === "left_to_right_sequential" && (
                <span className="text-xs">✓ Selected</span>
              )}
            </button>
            <button
              type="button"
              onClick={() =>
                selectPreset("top_to_bottom_grouped", "top_to_bottom")
              }
              className={`px-3 py-1 rounded-full border text-xs font-semibold flex items-center gap-2 ${
                layoutPreset === "top_to_bottom_grouped"
                  ? "bg-teal-600 text-white border-teal-600"
                  : "bg-white text-gray-700 border-gray-300 hover:bg-gray-50"
              }`}
            >
              <span>TOP TO BOTTOM ↓</span>
              {layoutPreset === "top_to_bottom_grouped" && (
                <span className="text-xs">✓ Selected</span>
              )}
            </button>
          </div>

          {/* Preset grids */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mt-2">
            {renderPresetGrid(
              "left_to_right_sequential",
              "Reading order: 1→2→3, then 4→5→6...",
              "left_to_right",
            )}
            {renderPresetGrid(
              "top_to_bottom_grouped",
              "Reading order: 1,2,3 | 4,5,6 | 7,8,9...",
              "top_to_bottom",
            )}
          </div>

          {/* Explanatory panel */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4 text-sm">
            <div className="bg-teal-50 border border-teal-100 rounded-lg p-4">
              <h3 className="font-semibold text-teal-800 mb-1">
                Left to Right →
              </h3>
              <p className="text-teal-900">
                Numbers increase across each row first. Best for sequential
                selections (1, 2, 3...).
              </p>
            </div>
            <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
              <h3 className="font-semibold text-gray-800 mb-1">
                Top to Bottom ↓
              </h3>
              <p className="text-gray-700">
                Numbers increase down each column first. Best for grouped or
                categorised options.
              </p>
            </div>
          </div>
        </div>

        {/* Footer actions */}
        <div className="flex justify-end gap-3 px-6 py-4 border-t bg-gray-50">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm rounded-md border border-gray-300 text-gray-700 hover:bg-gray-100"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onSave || onClose}
            className="px-4 py-2 text-sm rounded-md bg-teal-600 text-white hover:bg-teal-700 shadow-sm"
          >
            Save Layout
          </button>
        </div>
      </div>
    </div>
  );
}

export default MultiColumnLayoutOptionsModal;
