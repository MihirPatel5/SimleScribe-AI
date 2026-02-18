import React, { useState } from "react";
import ToothChartButton from "./ToothChartButton";

const ToothChartUsageExample = () => {
  const [selectedTeeth, setSelectedTeeth] = useState([]);
  const [lastSelection, setLastSelection] = useState(null);

  const handleSelectionComplete = (teeth) => {
    setSelectedTeeth(teeth);
    setLastSelection(new Date().toLocaleString());
  };

  return (
    <div className="max-w-2xl mx-auto p-6 bg-white rounded-lg shadow-lg">
      <h2 className="text-2xl font-bold text-gray-800 mb-6 text-center">
        🦷 Tooth Chart Modal Usage Example
      </h2>

      {/* Simple Usage */}
      <div className="mb-6">
        <h3 className="text-lg font-semibold text-gray-700 mb-3">
          Simple Usage:
        </h3>
        <div className="p-4 bg-gray-50 rounded-lg mb-3">
          <code className="text-sm">
            {`<ToothChartButton
  onSelectionComplete={handleSelectionComplete}
/>`}
          </code>
        </div>

        <ToothChartButton
          buttonText="🦷 Select Teeth"
          onSelectionComplete={handleSelectionComplete}
        />
      </div>

      {/* Advanced Usage */}
      <div className="mb-6">
        <h3 className="text-lg font-semibold text-gray-700 mb-3">
          Advanced Usage:
        </h3>
        <div className="p-4 bg-gray-50 rounded-lg mb-3">
          <code className="text-sm">
            {`<ToothChartButton
  buttonText="🦷 Open Tooth Chart"
  buttonClass="custom-button-class"
  initialSelection={[11, 21]}
  onSelectionComplete={handleSelectionComplete}
  modalTitle="Select Teeth for Procedure"
  disabled={false}
/>`}
          </code>
        </div>

        <ToothChartButton
          buttonText="🦷 Advanced Tooth Selection"
          buttonClass="px-6 py-3 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors font-medium flex items-center gap-2"
          initialSelection={[11, 21, 31, 41]}
          onSelectionComplete={handleSelectionComplete}
          modalTitle="Advanced Dental Treatment Selection"
        />
      </div>

      {/* Results Display */}
      <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
        <h3 className="font-semibold text-blue-800 mb-3">
          📊 Selection Results:
        </h3>
        {selectedTeeth.length > 0 ? (
          <div>
            <p className="text-blue-700 mb-2">
              <strong>{selectedTeeth.length}</strong> teeth selected:{" "}
              <span className="font-mono text-sm bg-blue-100 px-2 py-1 rounded">
                {selectedTeeth.sort((a, b) => a - b).join(", ")}
              </span>
            </p>
            {lastSelection && (
              <p className="text-blue-600 text-sm">
                Last updated: {lastSelection}
              </p>
            )}
          </div>
        ) : (
          <p className="text-blue-600">
            No teeth selected yet. Click a button above!
          </p>
        )}
      </div>

      {/* Integration Notes */}
      <div className="mt-6 bg-yellow-50 border border-yellow-200 rounded-lg p-4">
        <h3 className="font-semibold text-yellow-800 mb-2">
          💡 Integration Notes:
        </h3>
        <ul className="text-sm text-yellow-700 space-y-1">
          <li>
            • Import{" "}
            <code className="bg-yellow-100 px-1 rounded">ToothChartButton</code>{" "}
            into your component
          </li>
          <li>
            • Add state to track selected teeth:{" "}
            <code className="bg-yellow-100 px-1 rounded">useState([])</code>
          </li>
          <li>
            • Handle selection with{" "}
            <code className="bg-yellow-100 px-1 rounded">
              onSelectionComplete
            </code>{" "}
            callback
          </li>
          <li>• Use selected teeth for API calls, form submissions, etc.</li>
          <li>• Modal automatically handles all UI interactions</li>
        </ul>
      </div>
    </div>
  );
};

export default ToothChartUsageExample;
