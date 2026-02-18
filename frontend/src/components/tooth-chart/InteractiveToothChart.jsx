import React, { useState, useEffect, useCallback } from "react";
import { toothToOptionIdMap } from "../../utils/dentalChartMapping";

const InteractiveToothChart = ({
  selectedTeeth = [],
  onToothSelectionChange = null,
  disabled = false,
  showSelectedDisplay = true,
  onActiveTabChange = null,
  onActiveToothChange = null,
  singleSelect = false,
  showMixedDentition = false,
  showPermanentTab = true, // Default to true for backward compatibility
  showDeciduousTab = true, // Default to true for backward compatibility
  availableTeeth = null, // Array of tooth numbers that should be available for selection
  showChartDisplayMode = true, // Control visibility of the Chart Display Mode tabs
}) => {
  // Determine initial active tab based on what tabs are available
  const getInitialTab = () => {
    if (showMixedDentition) return "mixed";
    if (showPermanentTab && !showDeciduousTab) return "permanent";
    if (showDeciduousTab && !showPermanentTab) return "deciduous";
    return "permanent"; // Default fallback
  };

  const [activeTab, setActiveTab] = useState(getInitialTab());
  const [localSelectedTeeth, setLocalSelectedTeeth] = useState(selectedTeeth);

  // Update local state when props change (only if different)
  useEffect(() => {
    if (JSON.stringify(selectedTeeth) !== JSON.stringify(localSelectedTeeth)) {
      setLocalSelectedTeeth(selectedTeeth);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedTeeth]); // Intentionally exclude localSelectedTeeth to prevent infinite loop

  // Update active tab when available tabs change
  useEffect(() => {
    const validTab = getInitialTab();
    // Only change tab if current tab is not valid anymore
    if (
      (activeTab === "permanent" && !showPermanentTab) ||
      (activeTab === "deciduous" && !showDeciduousTab) ||
      (activeTab === "mixed" && !showMixedDentition)
    ) {
      setActiveTab(validTab);
      if (onActiveTabChange) {
        onActiveTabChange(validTab);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showPermanentTab, showDeciduousTab, showMixedDentition]);

  // Memoized callback to notify parent of changes
  const notifyParent = useCallback(
    (newTeeth) => {
      if (onToothSelectionChange) {
        onToothSelectionChange(newTeeth);
      }
    },
    [onToothSelectionChange],
  );

  const handleTabChange = useCallback(
    (newTab) => {
      setActiveTab(newTab);
      if (onActiveTabChange) {
        onActiveTabChange(newTab);
      }
    },
    [onActiveTabChange],
  );

  // Curved tooth layout data - Perfect curved arch design
  const teethLayout = {
    permanent: {
      upperRight: [18, 17, 16, 15, 14, 13, 12, 11],
      upperLeft: [21, 22, 23, 24, 25, 26, 27, 28],
      lowerRight: [48, 47, 46, 45, 44, 43, 42, 41],
      lowerLeft: [31, 32, 33, 34, 35, 36, 37, 38],
    },
    deciduous: {
      upperRight: [55, 54, 53, 52, 51],
      upperLeft: [61, 62, 63, 64, 65],
      lowerRight: [85, 84, 83, 82, 81],
      lowerLeft: [71, 72, 73, 74, 75],
    },
    mixed: {
      upperRight: [18, 17, 16, 15, 14, 13, 12, 11, 55, 54, 53, 52, 51],
      upperLeft: [21, 22, 23, 24, 25, 26, 27, 28, 61, 62, 63, 64, 65],
      lowerRight: [48, 47, 46, 45, 44, 43, 42, 41, 85, 84, 83, 82, 81],
      lowerLeft: [31, 32, 33, 34, 35, 36, 37, 38, 71, 72, 73, 74, 75],
    },
  };

  const handleToothClick = useCallback(
    (toothNumber) => {
      if (disabled) return;

      let newSelection;

      if (singleSelect) {
        // For single-select mode: if clicking the same tooth, deselect it; otherwise, replace selection
        if (localSelectedTeeth.includes(toothNumber)) {
          newSelection = []; // Deselect the tooth
        } else {
          newSelection = [toothNumber]; // Replace with new selection
        }
      } else {
        // For multi-select mode: toggle tooth selection
        newSelection = localSelectedTeeth.includes(toothNumber)
          ? localSelectedTeeth.filter((num) => num !== toothNumber)
          : [...localSelectedTeeth, toothNumber];
      }

      setLocalSelectedTeeth(newSelection);
      notifyParent(newSelection);

      // Notify parent which tooth is currently active (for surface selection UIs)
      if (onActiveToothChange) {
        if (singleSelect) {
          const active = newSelection.length > 0 ? newSelection[0] : null;
          onActiveToothChange(active);
        } else {
          const isStillSelected = newSelection.includes(toothNumber);
          onActiveToothChange(isStillSelected ? toothNumber : null);
        }
      }
    },
    [
      disabled,
      localSelectedTeeth,
      notifyParent,
      onActiveToothChange,
      singleSelect,
    ],
  );

  const ToothButton = ({ number }) => {
    const isSelected = localSelectedTeeth.includes(number);
    const hasSelection = localSelectedTeeth.length > 0;

    // In single-select mode, disable other teeth when one is selected
    const isDisabled =
      disabled || (singleSelect && hasSelection && !isSelected);

    return (
      <button
        onClick={() => handleToothClick(number)}
        className={`w-10 h-10 rounded-full border-2 font-medium text-xs transition-all ${
          isSelected
            ? "bg-blue-500 text-white border-blue-600"
            : isDisabled
              ? "bg-gray-100 text-gray-400 border-gray-300 cursor-not-allowed opacity-50"
              : "bg-gray-200 text-gray-600 border-gray-400 hover:bg-gray-300"
        }`}
        disabled={isDisabled}
      >
        {number}
      </button>
    );
  };

  const CurvedTeethRow = ({ teeth }) => {
    // Straight row layout to match the provided design
    return (
      <div className="flex flex-wrap justify-center gap-2 w-full">
        {teeth.map((tooth) => (
          <div key={tooth} className="flex-shrink-0">
            <ToothButton number={tooth} />
          </div>
        ))}
      </div>
    );
  };

  // Filter teeth layout based on available teeth if specified
  const getFilteredLayout = (layout) => {
    if (!availableTeeth || availableTeeth.length === 0) {
      return layout;
    }

    const availableSet = new Set(availableTeeth);
    return {
      upperRight: layout.upperRight.filter((tooth) => availableSet.has(tooth)),
      upperLeft: layout.upperLeft.filter((tooth) => availableSet.has(tooth)),
      lowerRight: layout.lowerRight.filter((tooth) => availableSet.has(tooth)),
      lowerLeft: layout.lowerLeft.filter((tooth) => availableSet.has(tooth)),
    };
  };

  const currentLayout = getFilteredLayout(teethLayout[activeTab]);

  const formatToothLabel = (toothNumber) => {
    const code = toothToOptionIdMap[toothNumber];
    if (code) {
      return `Tooth ${toothNumber} (${code})`;
    }
    return `Tooth ${toothNumber}`;
  };

  return (
    <div className="w-full max-w-full bg-white overflow-hidden">
      {/* Chart Display Mode Header - Only show if enabled and multiple tabs are available */}
      {showChartDisplayMode && showPermanentTab && showDeciduousTab && (
        <div className="mb-4">
          <div className="text-sm font-medium text-gray-700 mb-3">
            Chart Display Mode
          </div>
          <div className="flex border border-gray-300 rounded-md overflow-hidden">
            {showPermanentTab && (
              <button
                onClick={() => handleTabChange("permanent")}
                className={`flex-1 px-3 py-2 text-sm font-medium transition-colors ${
                  activeTab === "permanent"
                    ? "text-white bg-blue-500"
                    : "text-gray-700 bg-white hover:bg-gray-50"
                }`}
              >
                Permanent Dentition
              </button>
            )}
            {showDeciduousTab && (
              <button
                onClick={() => handleTabChange("deciduous")}
                className={`flex-1 px-3 py-2 text-sm font-medium transition-colors ${
                  activeTab === "deciduous"
                    ? "text-white bg-blue-500"
                    : "text-gray-700 bg-white hover:bg-gray-50"
                }`}
              >
                Deciduous Dentition
              </button>
            )}
            {showMixedDentition && (
              <button
                onClick={() => handleTabChange("mixed")}
                className={`flex-1 px-3 py-2 text-sm font-medium transition-colors ${
                  activeTab === "mixed"
                    ? "text-white bg-blue-500"
                    : "text-gray-700 bg-white hover:bg-gray-50"
                }`}
              >
                Mixed Dentition
              </button>
            )}
          </div>
        </div>
      )}

      {/* Teeth Chart Title - Show when only one tab is available or when tab is selected */}
      {(!showPermanentTab || !showDeciduousTab || activeTab !== "mixed") && (
        <div className="mb-4">
          <h2 className="text-sm font-medium text-gray-700">
            {activeTab === "permanent"
              ? "Permanent Dentition"
              : activeTab === "deciduous"
                ? "Deciduous Dentition"
                : "Mixed Dentition"}
          </h2>
        </div>
      )}

      {/* Teeth Chart Content */}
      <div className="mb-4 flex-1 w-full overflow-hidden">
        {activeTab === "mixed" ? (
          // Mixed Dentition Layout - match design: four rows with quadrant labels
          <div className="space-y-6">
            {/* Upper rows: Permanent then Deciduous with labels inline */}
            <div className="space-y-3">
              {/* Permanent Upper */}
              <div className="flex justify-between items-start gap-2">
                <div className="flex-1 min-w-0">
                  <div className="w-full overflow-hidden">
                    <CurvedTeethRow
                      teeth={
                        getFilteredLayout(teethLayout.permanent).upperRight
                      }
                    />
                  </div>
                </div>
                <div className="flex-1 min-w-0">
                  <div className="w-full overflow-hidden">
                    <CurvedTeethRow
                      teeth={getFilteredLayout(teethLayout.permanent).upperLeft}
                    />
                  </div>
                </div>
              </div>

              {/* Deciduous Upper with quadrant labels on the same row */}
              <div className="flex justify-between items-center gap-2 text-sm font-medium text-blue-600">
                {/* Upper Right label + teeth */}
                <div className="flex-1 min-w-0 flex items-center gap-3">
                  <span className="whitespace-nowrap">Upper Right</span>
                  <div className="w-full overflow-hidden">
                    <CurvedTeethRow
                      teeth={
                        getFilteredLayout(teethLayout.deciduous).upperRight
                      }
                    />
                  </div>
                </div>

                {/* Upper Left teeth + label */}
                <div className="flex-1 min-w-0 flex items-center gap-3 justify-end">
                  <div className="w-full overflow-hidden">
                    <CurvedTeethRow
                      teeth={getFilteredLayout(teethLayout.deciduous).upperLeft}
                    />
                  </div>
                  <span className="whitespace-nowrap text-right">
                    Upper Left
                  </span>
                </div>
              </div>
            </div>

            <hr className="border-gray-200" />

            {/* Lower rows: Deciduous then Permanent with labels inline */}
            <div className="space-y-3">
              {/* Deciduous Lower with quadrant labels on the same row */}
              <div className="flex justify-between items-center gap-2 text-sm font-medium text-blue-600">
                {/* Lower Right label + teeth */}
                <div className="flex-1 min-w-0 flex items-center gap-3">
                  <span className="whitespace-nowrap">Lower Right</span>
                  <div className="w-full overflow-hidden">
                    <CurvedTeethRow
                      teeth={
                        getFilteredLayout(teethLayout.deciduous).lowerRight
                      }
                    />
                  </div>
                </div>

                {/* Lower Left teeth + label */}
                <div className="flex-1 min-w-0 flex items-center gap-3 justify-end">
                  <div className="w-full overflow-hidden">
                    <CurvedTeethRow
                      teeth={getFilteredLayout(teethLayout.deciduous).lowerLeft}
                    />
                  </div>
                  <span className="whitespace-nowrap text-right">
                    Lower Left
                  </span>
                </div>
              </div>

              {/* Permanent Lower */}
              <div className="flex justify-between items-start gap-2">
                <div className="flex-1 min-w-0">
                  <div className="w-full overflow-hidden">
                    <CurvedTeethRow
                      teeth={
                        getFilteredLayout(teethLayout.permanent).lowerRight
                      }
                    />
                  </div>
                </div>
                <div className="flex-1 min-w-0">
                  <div className="w-full overflow-hidden">
                    <CurvedTeethRow
                      teeth={getFilteredLayout(teethLayout.permanent).lowerLeft}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : (
          // Standard Layout for Permanent or Deciduous only
          <>
            {/* Upper Teeth - Straight rows */}
            <div className="mb-8 w-full overflow-hidden">
              <div className="flex justify-between items-start gap-2">
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-blue-600 mb-4">
                    Upper Right
                  </p>
                  <div className="w-full overflow-hidden">
                    <CurvedTeethRow teeth={currentLayout.upperRight} />
                  </div>
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-blue-600 mb-4 text-right">
                    Upper Left
                  </p>
                  <div className="w-full overflow-hidden">
                    <CurvedTeethRow teeth={currentLayout.upperLeft} />
                  </div>
                </div>
              </div>
            </div>

            {/* Lower Teeth - Straight rows */}
            <div className="mb-8 w-full overflow-hidden">
              <div className="flex justify-between items-start gap-2">
                <div className="flex-1 min-w-0">
                  <div className="w-full overflow-hidden">
                    <CurvedTeethRow
                      teeth={currentLayout.lowerRight}
                      reverse={true}
                    />
                  </div>
                  <p className="text-sm font-medium text-blue-600 mt-4">
                    Lower Right
                  </p>
                </div>
                <div className="flex-1 min-w-0">
                  <div className="w-full overflow-hidden">
                    <CurvedTeethRow
                      teeth={currentLayout.lowerLeft}
                      reverse={true}
                    />
                  </div>
                  <p className="text-sm font-medium text-blue-600 mt-4 text-right">
                    Lower Left
                  </p>
                </div>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Current Selection Panel (matches design) */}
      {showSelectedDisplay && (
        <div className="border border-gray-200 rounded-lg bg-gray-50 p-3 mt-1">
          <div className="text-sm font-semibold text-gray-700 mb-1">
            Current Selection
          </div>
          {localSelectedTeeth.length === 0 ? (
            <p className="text-xs text-gray-500">No teeth selected.</p>
          ) : (
            <div className="text-xs text-gray-700 flex flex-wrap gap-2">
              {localSelectedTeeth
                .slice()
                .sort((a, b) => a - b)
                .map((tooth) => (
                  <span
                    key={tooth}
                    className="inline-flex items-center rounded-full border border-blue-100 bg-white px-2 py-1"
                  >
                    {formatToothLabel(tooth)}
                  </span>
                ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default InteractiveToothChart;
