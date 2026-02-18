import React, { useState } from "react";
import InteractiveToothChart from "./tooth-chart/InteractiveToothChart";

const ToothChartPreviewButton = () => {
  const [showPreview, setShowPreview] = useState(false);
  const [selectedTeeth, setSelectedTeeth] = useState([11, 21, 31, 41]);

  const togglePreview = () => {
    setShowPreview(!showPreview);
  };

  const resetSelection = () => {
    setSelectedTeeth([]);
  };

  const selectAllPermanent = () => {
    setSelectedTeeth([
      // Upper Right (Q1)
      11, 12, 13, 14, 15, 16, 17, 18,
      // Lower Right (Q4)
      41, 42, 43, 44, 45, 46, 47, 48,
      // Upper Left (Q2)
      21, 22, 23, 24, 25, 26, 27, 28,
      // Lower Left (Q3)
      31, 32, 33, 34, 35, 36, 37, 38,
    ]);
  };

  return (
    <div className="w-full">
      {/* Preview Button */}
      <div className="mb-6">
        <button
          onClick={togglePreview}
          className={`w-full px-6 py-4 rounded-lg font-semibold transition-all ${
            showPreview
              ? "bg-red-500 text-white hover:bg-red-600"
              : "bg-blue-500 text-white hover:bg-blue-600"
          }`}
        >
          {showPreview
            ? "🔒 Close Interactive Preview"
            : "🦷 Open Interactive Tooth Chart Preview"}
        </button>

        <p className="text-sm text-gray-600 mt-2 text-center">
          {showPreview
            ? "Click teeth to select/deselect them in the interactive chart below"
            : "Click to see the beauty of the curved dental chart in action"}
        </p>
      </div>

      {/* Preview Panel */}
      {showPreview && (
        <div className="border border-gray-200 rounded-lg bg-white shadow-lg">
          {/* Preview Header */}
          <div className="flex items-center justify-between p-4 border-b bg-gray-50 rounded-t-lg">
            <div>
              <h3 className="font-semibold text-gray-800">
                🦷 Interactive Tooth Chart Preview
              </h3>
              <p className="text-sm text-gray-600">
                Beautiful curved arch dental chart
              </p>
            </div>
            <div className="flex gap-2">
              <button
                onClick={resetSelection}
                className="px-3 py-1 text-xs bg-gray-500 text-white rounded hover:bg-gray-600"
              >
                Clear All
              </button>
              <button
                onClick={selectAllPermanent}
                className="px-3 py-1 text-xs bg-green-500 text-white rounded hover:bg-green-600"
              >
                Select All Permanent
              </button>
            </div>
          </div>

          {/* Interactive Chart */}
          <div className="p-6">
            <InteractiveToothChart
              selectedTeeth={selectedTeeth}
              onTeothSelectionChange={setSelectedTeeth}
              disabled={false}
              showSelectedDisplay={true}
            />

            {/* Quick Stats */}
            <div className="mt-4 p-3 bg-blue-50 border border-blue-200 rounded-lg">
              <div className="text-sm text-blue-700">
                <strong>Preview Stats:</strong> {selectedTeeth.length} teeth
                selected (
                {selectedTeeth.length > 0
                  ? selectedTeeth.join(", ")
                  : "None selected"}
                )
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ToothChartPreviewButton;
