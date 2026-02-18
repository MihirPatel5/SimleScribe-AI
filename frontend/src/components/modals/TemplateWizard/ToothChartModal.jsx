import React, { useState, useEffect } from "react";
import InteractiveToothChart from "../../tooth-chart/InteractiveToothChart";
import AnteriorSurfaceSelector from "../../tooth-chart/AnteriorSurfaceSelector";
import PremolarSurfaceSelector from "../../tooth-chart/PremolarSurfaceSelector";
import MolarSurfaceSelector from "../../tooth-chart/MolarSurfaceSelector";

const ToothChartModal = ({
  isOpen,
  onClose,
  initialSelection = [],
  onSelectionChange = null,
  title = "Interactive Tooth Chart",
}) => {
  const [selectedTeeth, setSelectedTeeth] = useState(initialSelection);
  const [activeTab, setActiveTab] = useState("permanent");
  const [activeTooth, setActiveTooth] = useState(null);
  const [toothSurfaces, setToothSurfaces] = useState({});

  const activeToothIsSelected =
    activeTooth != null && selectedTeeth.includes(activeTooth);

  // Update local state when props change
  useEffect(() => {
    setSelectedTeeth(initialSelection);
  }, [initialSelection]);

  // Handle tooth selection changes
  const handleTeethChange = (teeth) => {
    setSelectedTeeth(teeth);
    // If the previously active tooth is no longer selected, clear it
    setActiveTooth((prev) => (prev && teeth.includes(prev) ? prev : null));
    if (onSelectionChange) {
      onSelectionChange(teeth);
    }
  };

  const handleActiveToothChange = (toothNumber) => {
    setActiveTooth(toothNumber);
  };

  const getToothType = (toothNumber) => {
    if (!toothNumber) return null;

    const anteriorPermanent = [11, 12, 13, 21, 22, 23, 31, 32, 33, 41, 42, 43];
    const anteriorDeciduous = [51, 52, 53, 61, 62, 63, 71, 72, 73, 81, 82, 83];
    if (
      anteriorPermanent.includes(toothNumber) ||
      anteriorDeciduous.includes(toothNumber)
    ) {
      return "anterior";
    }

    const premolars = [14, 15, 24, 25, 34, 35, 44, 45];
    if (premolars.includes(toothNumber)) {
      return "premolar";
    }

    return "molar";
  };

  const handleSurfaceChange = (newSurfaces) => {
    if (!activeTooth) return;

    setToothSurfaces((prev) => ({
      ...prev,
      [activeTooth]: newSurfaces,
    }));
  };

  // Remove a single tooth from the selection and its surfaces
  const handleRemoveTooth = (toothNumber) => {
    setSelectedTeeth((prev) => {
      const next = prev.filter((t) => t !== toothNumber);
      if (onSelectionChange) {
        onSelectionChange(next);
      }
      return next;
    });

    setToothSurfaces((prev) => {
      const { [toothNumber]: _removed, ...rest } = prev;
      return rest;
    });

    setActiveTooth((prev) => (prev === toothNumber ? null : prev));
  };

  // Handle toggle all for current active tab
  const handleToggleAllForCurrentTab = () => {
    const allTeeth =
      activeTab === "permanent"
        ? [
            // Upper Right (Q1)
            11, 12, 13, 14, 15, 16, 17, 18,
            // Upper Left (Q2)
            21, 22, 23, 24, 25, 26, 27, 28,
            // Lower Right (Q4)
            41, 42, 43, 44, 45, 46, 47, 48,
            // Lower Left (Q3)
            31, 32, 33, 34, 35, 36, 37, 38,
          ]
        : [
            // Upper Right (Q5)
            51, 52, 53, 54, 55,
            // Upper Left (Q6)
            61, 62, 63, 64, 65,
            // Lower Right (Q8)
            81, 82, 83, 84, 85,
            // Lower Left (Q7)
            71, 72, 73, 74, 75,
          ];

    const currentTabTeeth = selectedTeeth.filter((tooth) =>
      activeTab === "permanent"
        ? tooth >= 11 && tooth <= 48
        : tooth >= 51 && tooth <= 85,
    );

    const hasSelectedTeeth = currentTabTeeth.length > 0;

    if (hasSelectedTeeth) {
      // Deselect all for current tab
      const otherTabTeeth = selectedTeeth.filter((tooth) =>
        activeTab === "permanent"
          ? tooth >= 51 && tooth <= 85
          : tooth >= 11 && tooth <= 48,
      );
      setSelectedTeeth(otherTabTeeth);
      if (onSelectionChange) {
        onSelectionChange(otherTabTeeth);
      }
    } else {
      // Select all for current tab
      const otherTabTeeth = selectedTeeth.filter((tooth) =>
        activeTab === "permanent"
          ? tooth >= 51 && tooth <= 85
          : tooth >= 11 && tooth <= 48,
      );
      const newSelection = [...otherTabTeeth, ...allTeeth];
      setSelectedTeeth(newSelection);
      if (onSelectionChange) {
        onSelectionChange(newSelection);
      }
    }
  };

  // Save and close
  const handleSave = () => {
    onClose({
      teeth: selectedTeeth,
      surfacesByTooth: toothSurfaces,
    });
  };

  // Cancel and close
  const handleCancel = () => {
    onClose(null);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-6xl max-h-[90vh] flex flex-col">
        {/* Modal Header */}
        <div className="flex items-center justify-between p-6 border-b border-gray-200">
          <div>
            <h2 className="text-xl font-semibold text-gray-900">{title}</h2>
            <p className="text-sm text-gray-600 mt-1">
              Click teeth to select/deselect them. Changes are applied
              immediately.
            </p>
          </div>
          <button
            onClick={handleCancel}
            className="text-gray-400 hover:text-gray-600 p-2"
          >
            <svg
              className="w-6 h-6"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M6 18L18 6M6 6l12 12"
              />
            </svg>
          </button>
        </div>

        {/* Modal Body - Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-6">
          <div className="grid grid-cols-1 xl:grid-cols-1 gap-6">
            {/* Right Side - Interactive Chart (full width) */}
            <div className="bg-white border border-gray-200 rounded-lg p-4 relative min-h-[400px]">
              {/* Single Toggle Button */}
              <button
                onClick={handleToggleAllForCurrentTab}
                className={`px-3 py-1 text-xs rounded transition-colors absolute top-2 right-2 z-10 ${
                  selectedTeeth.filter((tooth) =>
                    activeTab === "permanent"
                      ? tooth >= 11 && tooth <= 48
                      : tooth >= 51 && tooth <= 85,
                  ).length > 0
                    ? "bg-red-500 text-white hover:bg-red-600"
                    : "bg-blue-500 text-white hover:bg-blue-600"
                }`}
              >
                {selectedTeeth.filter((tooth) =>
                  activeTab === "permanent"
                    ? tooth >= 11 && tooth <= 48
                    : tooth >= 51 && tooth <= 85,
                ).length > 0
                  ? "Deselect All"
                  : "Select All"}
              </button>

              <InteractiveToothChart
                selectedTeeth={selectedTeeth}
                onToothSelectionChange={handleTeethChange}
                onActiveTabChange={setActiveTab}
                onActiveToothChange={handleActiveToothChange}
                disabled={false}
              />

              <div className="mt-4 border-t border-gray-200 pt-4">
                {!activeToothIsSelected ? (
                  <p className="text-xs text-gray-500">
                    Click a tooth in the chart to select its surfaces.
                  </p>
                ) : (
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-gray-700">
                      Selected tooth: {activeTooth}
                    </p>
                    {getToothType(activeTooth) === "anterior" && (
                      <AnteriorSurfaceSelector
                        value={toothSurfaces[activeTooth] || []}
                        onChange={handleSurfaceChange}
                      />
                    )}
                    {getToothType(activeTooth) === "premolar" && (
                      <PremolarSurfaceSelector
                        value={toothSurfaces[activeTooth] || []}
                        onChange={handleSurfaceChange}
                      />
                    )}
                    {getToothType(activeTooth) === "molar" && (
                      <MolarSurfaceSelector
                        value={toothSurfaces[activeTooth] || []}
                        onChange={handleSurfaceChange}
                      />
                    )}
                  </div>
                )}
              </div>

              {/* Selection Summary */}
              <div className="mt-6 border border-gray-200 rounded-lg bg-gray-50 p-3">
                <div className="flex items-center justify-between mb-2">
                  <h4 className="text-sm font-semibold text-gray-700">
                    Selection Summary
                  </h4>
                  <span className="text-xs text-gray-500">
                    {selectedTeeth.length}{" "}
                    {selectedTeeth.length === 1 ? "tooth" : "teeth"}
                  </span>
                </div>

                {selectedTeeth.length === 0 ? (
                  <p className="text-xs text-gray-500">
                    No teeth selected yet.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                    {selectedTeeth
                      .slice()
                      .sort((a, b) => a - b)
                      .map((toothNumber) => {
                        const surfaces = toothSurfaces[toothNumber] || [];
                        return (
                          <div
                            key={toothNumber}
                            className="flex items-center justify-between rounded-md border border-emerald-100 bg-white px-3 py-2"
                          >
                            <div className="mr-2">
                              <div className="text-xs font-medium text-gray-800">
                                Tooth {toothNumber}
                              </div>
                              <div className="mt-1 flex flex-wrap gap-1">
                                {surfaces.length === 0 ? (
                                  <span className="text-[11px] italic text-gray-400">
                                    No surfaces selected
                                  </span>
                                ) : (
                                  surfaces.map((surface) => (
                                    <span
                                      key={surface}
                                      className="inline-flex items-center rounded-full border border-emerald-100 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700"
                                    >
                                      {surface}
                                    </span>
                                  ))
                                )}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleRemoveTooth(toothNumber)}
                              className="ml-2 inline-flex h-5 w-5 items-center justify-center rounded-full border border-gray-300 text-[11px] text-gray-500 hover:bg-gray-100 hover:text-gray-700"
                            >
                              ×
                            </button>
                          </div>
                        );
                      })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="flex items-center justify-between p-6 border-t border-gray-200 bg-gray-50">
          <div className="text-sm text-gray-600">
            {selectedTeeth.length}{" "}
            {selectedTeeth.length === 1 ? "tooth" : "teeth"} selected
          </div>
          <div className="flex gap-3">
            <button
              onClick={handleCancel}
              className="px-4 py-2 text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50 transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={handleSave}
              className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 transition-colors"
            >
              ✅ Apply Selection ({selectedTeeth.length})
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ToothChartModal;
