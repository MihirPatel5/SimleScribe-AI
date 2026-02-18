import React, { useState } from "react";
import InteractiveToothChart from "./tooth-chart/InteractiveToothChart";
import ToothChartPreviewButton from "./ToothChartPreviewButton";
import ToothChartButton from "./ToothChartButton";
import ToothChartUsageExample from "./ToothChartUsageExample";

const ToothChartDemo = () => {
  const [selectedTeeth, setSelectedTeeth] = useState([11, 21, 31, 41]);

  const handleTeethChange = (teeth) => {
    setSelectedTeeth(teeth);
  };

  return (
    <div className="min-h-screen bg-gray-50 p-8">
      <div className="max-w-6xl mx-auto">
        <h1 className="text-3xl font-bold text-gray-800 mb-8 text-center">
          Teeth Chart Integration Demo
        </h1>

        {/* Modal Button Section */}
        <div className="mb-8 bg-gradient-to-r from-blue-50 to-indigo-50 rounded-lg p-6 shadow-sm border border-blue-200">
          <h2 className="text-xl font-semibold text-gray-700 mb-4 text-center">
            🦷 Interactive Tooth Chart Modal
          </h2>
          <div className="flex justify-center gap-4 mb-4">
            <ToothChartButton
              buttonText="📱 Open Tooth Chart Modal"
              initialSelection={selectedTeeth}
              onSelectionComplete={setSelectedTeeth}
              modalTitle="Select Teeth for Treatment"
            />
            <ToothChartButton
              buttonText="👶 Child Dental Selection"
              buttonClass="px-4 py-2 bg-purple-600 text-white rounded-md hover:bg-purple-700 transition-colors font-medium flex items-center gap-2"
              initialSelection={[]}
              modalTitle="Child Dental Chart Selection"
            />
          </div>
          <p className="text-center text-sm text-gray-600">
            Click the buttons above to open the interactive tooth chart modal
          </p>
        </div>

        {/* Preview Button Section */}
        <div className="mb-8 bg-gradient-to-r from-green-50 to-emerald-50 rounded-lg p-6 shadow-sm border border-green-200">
          <h2 className="text-xl font-semibold text-gray-700 mb-4 text-center">
            🦷 Interactive Preview Button
          </h2>
          <ToothChartPreviewButton />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <div className="bg-white rounded-lg shadow-lg p-6">
            <h2 className="text-xl font-semibold text-gray-700 mb-4">
              Default Interactive Tooth Chart
            </h2>
            <InteractiveToothChart
              selectedTeeth={selectedTeeth}
              onTeothSelectionChange={handleTeethChange}
              disabled={false}
              showSelectedDisplay={true}
            />
          </div>

          <div className="lg:col-span-1">
            <div className="bg-white rounded-lg shadow-lg p-6">
              <h2 className="text-xl font-semibold text-gray-700 mb-4">
                Integration Status
              </h2>
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <span className="text-green-600">✓</span>
                  <span>Core InteractiveToothChart Component</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-green-600">✓</span>
                  <span>Template Wizard Integration</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-green-600">✓</span>
                  <span>Keyword Selector Integration</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-green-600">✓</span>
                  <span>Backend DSL Generation</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-green-600">✓</span>
                  <span>Tooth ID Mapping</span>
                </div>
              </div>

              <div className="mt-6 p-4 bg-blue-50 rounded-lg">
                <h3 className="font-semibold text-blue-800 mb-2">
                  Selected Teeth Output
                </h3>
                <p className="text-sm text-blue-600">
                  Selected Teeth: {selectedTeeth.join(", ")}
                </p>
                <p className="text-xs text-gray-600 mt-2">
                  ✅ Beautiful curved arch dental chart design implemented!
                </p>
                <div className="mt-2 text-xs text-green-600">
                  🎯 Chart Display Mode with toggle buttons
                  <br />
                  🌙 Natural curved arch layout (parabolic curve)
                  <br />
                  ⭕ Larger interactive tooth buttons (48px)
                  <br />
                  📐 Realistic dental arch positioning
                  <br />
                  🎨 Smooth hover and selection animations
                </div>
                <p className="text-xs text-gray-600">
                  These numbers correspond to the tooth OPTION_IDs that will be
                  sent to the backend.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Usage Example Section */}
        <div className="mt-8">
          <ToothChartUsageExample />
        </div>

        <div className="mt-8 bg-white rounded-lg shadow-lg p-6">
          <h2 className="text-xl font-semibold text-gray-700 mb-4">
            Generated DSL Example
          </h2>
          <pre className="bg-gray-100 p-4 rounded text-sm overflow-x-auto">
            {`[SELECT_ONE - Permanent Teeth Selection]
[OPTION_IF: "Central Incisor UR", [OPTION_ID: "PermanentCentralIncisorUR"], [DEFAULT]] - Tooth 11 selected [/OPTION_IF]
[OPTION_IF: "Lateral Incisor UR", [OPTION_ID: "PermanentLateralIncisorUR"]] - Tooth 12 selected [/OPTION_IF]
...

[SELECT_ONE - Deciduous Teeth Selection]
[OPTION_IF: "Central Incisor UR", [OPTION_ID: "DeciduousCentralIncisorURA"], [DEFAULT]] - Tooth 51 selected [/OPTION_IF]
...`}
          </pre>
        </div>
      </div>
    </div>
  );
};

export default ToothChartDemo;
