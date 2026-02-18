import React, { useState } from "react";
import { X, Plus, Save } from "lucide-react";
import InteractiveToothChart from "../../tooth-chart/InteractiveToothChart";
import {
  getAllPermanentTeeth,
  getAllDeciduousTeeth,
  getToothOptionId,
  getDefaultSurfacesForTooth,
} from "../../../utils/dentalChartMapping";
import {
  slugifyTitleToId,
  ensureUniqueId,
} from "../../../utils/templateWizard";

const ToothChartBuilderModal = ({
  isOpen,
  onClose,
  sections,
  setSections,
  mode = "multi-select", // 'multi-select' or 'single-select'
}) => {
  const [chartConfig, setChartConfig] = useState({
    selectedTeeth: [],
    sectionName: "",
    title:
      mode === "multi-select"
        ? "MULTI-SELECT DENTAL CHART"
        : "SINGLE-SELECT DENTAL CHART",
  });
  const [activeTab, setActiveTab] = useState("permanent");
  const [permanentSelectedTeeth, setPermanentSelectedTeeth] = useState([]);
  const [deciduousSelectedTeeth, setDeciduousSelectedTeeth] = useState([]);

  // Only relevant in single-select mode: whether this chart should enable
  // tooth surface selection via SURFACES metadata in the DSL.
  const [enableSurfaceSelection, setEnableSurfaceSelection] = useState(false);

  const [error, setError] = useState("");

  // Get combined selected teeth from both modes
  const getAllSelectedTeeth = () => {
    return [...permanentSelectedTeeth, ...deciduousSelectedTeeth];
  };

  // Handle tooth selection change from InteractiveToothChart
  const handleToothSelectionChange = (teeth) => {
    if (activeTab === "permanent") {
      setPermanentSelectedTeeth(teeth);
    } else {
      setDeciduousSelectedTeeth(teeth);
    }

    // Update chartConfig with combined selection
    const combinedTeeth =
      activeTab === "permanent"
        ? [...teeth, ...deciduousSelectedTeeth]
        : [...permanentSelectedTeeth, ...teeth];

    setChartConfig({
      ...chartConfig,
      selectedTeeth: combinedTeeth,
    });
  };

  // Handle select/deselect all for current active tab
  const handleToggleAllForCurrentTab = () => {
    const allTeeth =
      activeTab === "permanent"
        ? getAllPermanentTeeth()
        : getAllDeciduousTeeth();

    const currentTabTeeth =
      activeTab === "permanent"
        ? permanentSelectedTeeth
        : deciduousSelectedTeeth;

    const hasSelectedTeeth = currentTabTeeth.length > 0;

    if (hasSelectedTeeth) {
      // Deselect all for current tab
      if (activeTab === "permanent") {
        setPermanentSelectedTeeth([]);
        setChartConfig({
          ...chartConfig,
          selectedTeeth: deciduousSelectedTeeth,
        });
      } else {
        setDeciduousSelectedTeeth([]);
        setChartConfig({
          ...chartConfig,
          selectedTeeth: permanentSelectedTeeth,
        });
      }
    } else {
      // Select all for current tab
      if (activeTab === "permanent") {
        setPermanentSelectedTeeth(allTeeth);
        setChartConfig({
          ...chartConfig,
          selectedTeeth: [...allTeeth, ...deciduousSelectedTeeth],
        });
      } else {
        setDeciduousSelectedTeeth(allTeeth);
        setChartConfig({
          ...chartConfig,
          selectedTeeth: [...permanentSelectedTeeth, ...allTeeth],
        });
      }
    }
  };

  const handleSave = () => {
    if (!chartConfig.title.trim()) {
      setError("Please provide a title for the tooth chart section.");
      return;
    }

    // Validate selection based on mode
    const combinedTeeth = getAllSelectedTeeth();
    if (combinedTeeth.length === 0) {
      setError(
        `Please select at least one tooth for ${mode === "multi-select" ? "multi-select" : "single-select"} mode.`,
      );
      return;
    }

    try {
      // Create a new section with the dental chart
      const existingIds = sections.map((s) => s.id);
      const baseId = slugifyTitleToId(chartConfig.title);
      const uniqueId = ensureUniqueId(baseId, existingIds);

      const newSection = {
        id: uniqueId,
        title: chartConfig.title,
        content: "", // Let Template Wizard generate DSL from blocks
        mandatory: false,
        blocks:
          mode === "multi-select"
            ? combinedTeeth.map((toothNumber) => ({
                type: "option",
                keyword: `Tooth #${toothNumber}`,
                id: `${uniqueId}_${getToothOptionId(toothNumber)}`,
                prompts: "",
                body: `- Tooth ${toothNumber}`,
                default: false,
              }))
            : [
                {
                  type: "selectOne",
                  // Mark this block so serializer can treat it as surface tooth chart
                  isSurfaceToothChart: enableSurfaceSelection,
                  options: combinedTeeth.map((toothNumber) => ({
                    keyword: `Tooth #${toothNumber}`,
                    id: `${uniqueId}_${getToothOptionId(toothNumber)}`,
                    prompts: "",
                    body: `- Tooth ${toothNumber}`,
                    default: false,
                    // When surface selection is enabled, attach default
                    // surfaces for this tooth so DSL emits [SURFACES: [...]]
                    metadata: enableSurfaceSelection
                      ? { surfaces: getDefaultSurfacesForTooth(toothNumber) }
                      : undefined,
                  })),
                },
              ],
      };

      // Add the new section to the sections array
      const updatedSections = [...sections, newSection];
      setSections(updatedSections);

      // Reset form and close modal
      setChartConfig({
        title:
          mode === "multi-select"
            ? "MULTI-SELECT DENTAL CHART"
            : "SINGLE-SELECT DENTAL CHART",
        sectionName: "",
        selectedTeeth: [],
      });
      setPermanentSelectedTeeth([]);
      setDeciduousSelectedTeeth([]);
      setError("");
      setEnableSurfaceSelection(false);

      onClose();
    } catch (err) {
      setError("Failed to create tooth chart section. Please try again.");
      console.error("Tooth chart save error:", err);
    }
  };

  // This function is no longer needed as we use the utility functions
  // keeping it for backward compatibility but it won't be used

  // Legacy function - replaced by utility functions

  // Legacy function - replaced by utility functions

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-2 z-50">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-6xl h-[90vh] overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between p-3 border-b">
          <h2 className="text-lg font-semibold text-gray-800">
            {mode === "multi-select"
              ? "Multi-Select Dental Chart Builder"
              : "Single-Select Dental Chart Builder"}
          </h2>
          <button
            onClick={onClose}
            className="text-gray-500 hover:text-gray-700 transition-colors"
          >
            <X size={24} />
          </button>
        </div>

        {/* Scrollable Content Area */}
        <div className="flex-1 overflow-y-auto">
          <div className="p-3">
            <div className="space-y-2">
              {/* Section Name Input */}
              <div>
                <label className="block text-sm font-medium text-gray-700">
                  Section Name *
                </label>
                <input
                  type="text"
                  value={chartConfig.title || ""}
                  onChange={(e) =>
                    setChartConfig({
                      ...chartConfig,
                      title: e.target.value.toUpperCase(),
                    })
                  }
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder={
                    mode === "multi-select"
                      ? "e.g., TEETH REQUIRING TREATMENT"
                      : "e.g., PRIMARY TOOTH FOR PROCEDURE"
                  }
                />
              </div>

              {/* Mode Description */}
              <div className="bg-blue-50 border border-blue-200 rounded-md p-3">
                <p className="text-sm text-blue-800">
                  <strong>
                    {mode === "multi-select"
                      ? "Multi-Select Mode:"
                      : "Single-Select Mode:"}
                  </strong>
                  {mode === "multi-select"
                    ? " Select multiple teeth. Each selected tooth will generate a separate OPTION_IF block."
                    : " All teeth will be available as options in a SELECT_ONE block for single selection."}
                </p>
              </div>

              {mode === "single-select" && (
                <div className="mt-4 p-4 bg-blue-500 rounded-lg border border-blue-100">
                  <label className="inline-flex items-start gap-3 w-full">
                    <div className="mt-0.5 relative">
                      <input
                        type="checkbox"
                        className="h-4 w-4 appearance-none rounded bg-gray-200 checked:bg-emerald-400"
                        checked={enableSurfaceSelection}
                        onChange={(e) =>
                          setEnableSurfaceSelection(e.target.checked)
                        }
                      />
                      {enableSurfaceSelection && (
                        <svg
                          className="absolute top-0.5 left-0.5 w-3 h-4 text-white pointer-events-none"
                          viewBox="0 0 20 20"
                          fill="currentColor"
                        >
                          <path
                            fillRule="evenodd"
                            d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                            clipRule="evenodd"
                          />
                        </svg>
                      )}
                    </div>
                    <span className="flex-1">
                      <span className="font-semibold text-white">
                        Enable Surface Selection
                      </span>
                      <span className="block text-xs text-white mt-1">
                        When enabled, dentists can select specific tooth
                        surfaces. This adds SURFACES metadata to the template.
                      </span>
                    </span>
                  </label>
                </div>
              )}

              {/* Error Display */}
              {error && (
                <div className="bg-red-50 border border-red-200 rounded-md p-3">
                  <p className="text-sm text-red-800">{error}</p>
                </div>
              )}
            </div>

            {/* Chart Display Mode */}
            <div className="mt-4">
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Chart Display Mode
              </label>
              <div className="bg-white rounded-lg border border-gray-200 p-2 min-h-[300px]">
                <div
                  className="tooth-chart-wrapper"
                  style={{ position: "relative" }}
                >
                  <InteractiveToothChart
                    selectedTeeth={
                      activeTab === "permanent"
                        ? permanentSelectedTeeth
                        : deciduousSelectedTeeth
                    }
                    onToothSelectionChange={handleToothSelectionChange}
                    onActiveTabChange={setActiveTab}
                    disabled={false}
                    showSelectedDisplay={mode === "multi-select"}
                  />

                  {/* Single Toggle Button */}
                  <button
                    onClick={handleToggleAllForCurrentTab}
                    className={`px-3 py-1 text-xs rounded transition-colors ${
                      (activeTab === "permanent"
                        ? permanentSelectedTeeth
                        : deciduousSelectedTeeth
                      ).length > 0
                        ? "bg-blue-500 text-white hover:bg-blue-600"
                        : "bg-blue-500 text-white hover:bg-blue-600"
                    }`}
                    style={{
                      position: "absolute",
                      top: "85px",
                      right: "10px",
                      zIndex: 10,
                    }}
                  >
                    {(activeTab === "permanent"
                      ? permanentSelectedTeeth
                      : deciduousSelectedTeeth
                    ).length > 0
                      ? "Deselect All"
                      : "Select All"}
                  </button>
                </div>
              </div>
            </div>

            {/* Selection Summary */}
            <div className="my-4 p-3 bg-gray-50 rounded-md">
              {mode === "multi-select" ? (
                <div className="text-sm text-gray-700">
                  <p>
                    <strong>Selected Teeth:</strong>{" "}
                    {getAllSelectedTeeth().length > 0
                      ? getAllSelectedTeeth().join(", ")
                      : "None selected"}
                  </p>
                </div>
              ) : (
                <div className="text-sm text-gray-700">
                  {getAllSelectedTeeth().length > 0 ? (
                    <div className="mt-2">
                      <p>
                        <strong>
                          Selected Teeth ({getAllSelectedTeeth().length}):
                        </strong>{" "}
                        {getAllSelectedTeeth().join(", ")}
                      </p>
                    </div>
                  ) : (
                    <p>
                      <strong>Selected Teeth:</strong> None selected
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap gap-y-2 items-center justify-between p-3 border-t bg-gray-50 flex-shrink-0">
          <button
            onClick={onClose}
            className="px-4 py-2 text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50 transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 transition-colors flex items-center gap-2"
          >
            <Plus size={16} />
            {mode === "multi-select"
              ? "Add Multi-Select Chart"
              : "Add Single-Select Chart"}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ToothChartBuilderModal;
