import React from "react";
import InteractiveToothChart from "./InteractiveToothChart";
import KeywordSurfaceOnlyModal from "../modals/KeywordSurfaceOnlyModal";

const ToothChartSectionComponent = ({
  section,
  keywordSelections,
  setKeywordSelections,
  shouldShowSection,
  getSectionHeadingWithSelections,
  validationErrors = [],
  hasAttemptedGenerate = false,
}) => {
  const hasErrorInSection = validationErrors.some(
    (err) => err.sectionKey === section.section_key,
  );

  const sectionBgClass =
    hasErrorInSection && hasAttemptedGenerate
      ? "bg-[#FFF0F0] border-red-200"
      : "bg-white border-gray-200";

  // Check if this is a single-select tooth chart
  const isSingleSelect =
    section.is_single_select_tooth_chart || section.type === "select_one";

  // Surface-aware tooth chart flag from backend
  const isSurfaceToothChart = !!section.is_surface_tooth_chart;

  const usesToothSurfaceIds =
    isSurfaceToothChart &&
    Array.isArray(section.options) &&
    section.options.length > 0 &&
    section.options.every(
      (opt) =>
        typeof opt.option_id === "string" &&
        opt.option_id.startsWith("ToothSurface_") &&
        !opt.option_id.includes("UR") &&
        !opt.option_id.includes("UL") &&
        !opt.option_id.includes("LL") &&
        !opt.option_id.includes("LR"),
    );

  // Build mapping of tooth option IDs from the section's options
  const availableToothIds = new Set();
  if (section.options && Array.isArray(section.options)) {
    section.options.forEach((option) => {
      if (option.option_id) {
        // Handle both old format (UR8) and new format (permanent-dentition_UR8)
        const cleanOptionId = option.option_id.includes("_")
          ? option.option_id.split("_").pop() // Extract UR8 from "permanent-dentition_UR8"
          : option.option_id; // Keep original format for backward compatibility
        availableToothIds.add(cleanOptionId);
      }
    });
  }

  // Tooth ID to Number mapping
  const toothIdToNumber = {
    // Permanent teeth - Upper Right (Q1)
    UR8: 18,
    UR7: 17,
    UR6: 16,
    UR5: 15,
    UR4: 14,
    UR3: 13,
    UR2: 12,
    UR1: 11,
    // Permanent teeth - Upper Left (Q2)
    UL1: 21,
    UL2: 22,
    UL3: 23,
    UL4: 24,
    UL5: 25,
    UL6: 26,
    UL7: 27,
    UL8: 28,
    // Permanent teeth - Lower Left (Q3)
    LL1: 31,
    LL2: 32,
    LL3: 33,
    LL4: 34,
    LL5: 35,
    LL6: 36,
    LL7: 37,
    LL8: 38,
    // Permanent teeth - Lower Right (Q4)
    LR1: 41,
    LR2: 42,
    LR3: 43,
    LR4: 44,
    LR5: 45,
    LR6: 46,
    LR7: 47,
    LR8: 48,
    // Deciduous teeth - Upper Right (Q5)
    URA: 51,
    URB: 52,
    URC: 53,
    URD: 54,
    URE: 55,
    // Deciduous teeth - Upper Left (Q6)
    ULA: 61,
    ULB: 62,
    ULC: 63,
    ULD: 64,
    ULE: 65,
    // Deciduous teeth - Lower Left (Q7)
    LLA: 71,
    LLB: 72,
    LLC: 73,
    LLD: 74,
    LLE: 75,
    // Deciduous teeth - Lower Right (Q8)
    LRA: 81,
    LRB: 82,
    LRC: 83,
    LRD: 84,
    LRE: 85,
  };

  const [activeTooth, setActiveTooth] = React.useState(null);
  const [toothSurfaces, setToothSurfaces] = React.useState({});
  const [showSurfaceModal, setShowSurfaceModal] = React.useState(false);

  const getToothType = (toothNumber) => {
    if (!toothNumber) return null;
    const position = toothNumber % 10;
    if (position >= 1 && position <= 3) return "anterior";
    if (position >= 4 && position <= 5) return "premolar";
    return "molar";
  };

  const handleSurfaceChange = (surfaces) => {
    if (!activeTooth) return;

    setToothSurfaces((prev) => ({
      ...prev,
      [activeTooth]: surfaces,
    }));

    // Persist surfaces into keywordSelections under a dedicated metadata key
    const key = `_tooth_surfaces_${section.section_key}`;
    setKeywordSelections((prev) => ({
      ...prev,
      [key]: {
        ...(prev[key] || {}),
        [activeTooth]: surfaces,
      },
    }));
  };

  // Tooth Number to ID mapping (reverse of above)
  const toothNumberToId = {
    // Permanent teeth - Upper Right (Q1)
    18: "UR8",
    17: "UR7",
    16: "UR6",
    15: "UR5",
    14: "UR4",
    13: "UR3",
    12: "UR2",
    11: "UR1",
    // Permanent teeth - Upper Left (Q2)
    21: "UL1",
    22: "UL2",
    23: "UL3",
    24: "UL4",
    25: "UL5",
    26: "UL6",
    27: "UL7",
    28: "UL8",
    // Permanent teeth - Lower Left (Q3)
    31: "LL1",
    32: "LL2",
    33: "LL3",
    34: "LL4",
    35: "LL5",
    36: "LL6",
    37: "LL7",
    38: "LL8",
    // Permanent teeth - Lower Right (Q4)
    41: "LR1",
    42: "LR2",
    43: "LR3",
    44: "LR4",
    45: "LR5",
    46: "LR6",
    47: "LR7",
    48: "LR8",
    // Deciduous teeth - Upper Right (Q5)
    51: "URA",
    52: "URB",
    53: "URC",
    54: "URD",
    55: "URE",
    // Deciduous teeth - Upper Left (Q6)
    61: "ULA",
    62: "ULB",
    63: "ULC",
    64: "ULD",
    65: "ULE",
    // Deciduous teeth - Lower Left (Q7)
    71: "LLA",
    72: "LLB",
    73: "LLC",
    74: "LLD",
    75: "LLE",
    // Deciduous teeth - Lower Right (Q8)
    81: "LRA",
    82: "LRB",
    83: "LRC",
    84: "LRD",
    85: "LRE",
  };

  // Extract selected teeth from keyword selections (ONLY for this specific section)
  const getSelectedTeethFromKeywords = () => {
    const selectedTeeth = [];

    if (usesToothSurfaceIds && isSingleSelect) {
      const selectedOptionId = keywordSelections[section.section_key];
      if (!selectedOptionId) return selectedTeeth;

      const opt = section.options.find(
        (o) =>
          o.option_id === selectedOptionId || o.option_key === selectedOptionId,
      );
      if (!opt) return selectedTeeth;

      const numStr = opt.option_id.split("_").pop();
      const num = parseInt(numStr, 10);
      if (!Number.isNaN(num)) {
        selectedTeeth.push(num);
      }
      return selectedTeeth;
    }

    section.options.forEach((option) => {
      if (option.option_id && keywordSelections[option.option_id]) {
        // Extract clean option ID (UR8 from "permanent-dentition_UR8")
        const cleanOptionId = option.option_id.includes("_")
          ? option.option_id.split("_").pop()
          : option.option_id;

        if (toothIdToNumber[cleanOptionId]) {
          selectedTeeth.push(toothIdToNumber[cleanOptionId]);
        }
      }
    });

    return selectedTeeth;
  };

  // Handle tooth selection changes (with proper section isolation)
  const handleToothSelectionChange = (teeth) => {
    const newSelections = { ...keywordSelections };

    section.options.forEach((option) => {
      if (option.option_id) {
        // Clear the original option_id (new format)
        delete newSelections[option.option_id];

        // Also clear the clean format for backward compatibility
        const cleanOptionId = option.option_id.includes("_")
          ? option.option_id.split("_").pop()
          : option.option_id;
        delete newSelections[cleanOptionId];
      }
    });

    // STEP 2: For single-select, also clear the section key itself
    if (isSingleSelect) {
      delete newSelections[section.section_key];
    }

    // Special handling for surface tooth charts using ToothSurface_<number> IDs
    if (usesToothSurfaceIds && isSingleSelect) {
      const toothNumber = teeth[0];
      if (toothNumber) {
        const matchedOption = section.options.find((opt) => {
          if (!opt.option_id) return false;
          const numStr = opt.option_id.split("_").pop();
          const num = parseInt(numStr, 10);
          return !Number.isNaN(num) && num === toothNumber;
        });

        if (matchedOption) {
          newSelections[matchedOption.option_id] = true;
          newSelections[section.section_key] = matchedOption.option_id;
        }
      }

      // If no tooth selected, ensure section key is removed (already done above)
    } else {
      // STEP 3: Add new tooth selections (only if they're valid for this section)
      teeth.forEach((toothNumber) => {
        const cleanOptionId = toothNumberToId[toothNumber];
        if (cleanOptionId && availableToothIds.has(cleanOptionId)) {
          // Find the original option_id format from the section options
          const originalOption = section.options.find((opt) => {
            const cleanId = opt.option_id.includes("_")
              ? opt.option_id.split("_").pop()
              : opt.option_id;
            return cleanId === cleanOptionId;
          });

          if (originalOption) {
            // Use the original option_id format from the API response
            newSelections[originalOption.option_id] = true;

            // For single-select, set the section key to the selected tooth option ID
            if (isSingleSelect) {
              newSelections[section.section_key] = originalOption.option_id;
            }
          }
        }
      });

      // STEP 4: If no teeth selected in single-select mode, ensure section key is removed
      if (isSingleSelect && teeth.length === 0) {
        delete newSelections[section.section_key];
      }
    }

    // If the currently active tooth was deselected (or no teeth left), clear it
    setActiveTooth((prev) => (prev && teeth.includes(prev) ? prev : null));

    setKeywordSelections(newSelections);
  };

  // Don't render if section shouldn't be shown
  if (!shouldShowSection(section, keywordSelections)) {
    return null;
  }

  // Convert available tooth IDs to tooth numbers for the InteractiveToothChart
  const availableToothNumbers = [];

  if (usesToothSurfaceIds) {
    // For ToothSurface_<number> IDs, map directly to FDI numbers
    section.options.forEach((opt) => {
      if (!opt.option_id) return;
      const numStr = opt.option_id.split("_").pop();
      const num = parseInt(numStr, 10);
      if (!Number.isNaN(num)) {
        availableToothNumbers.push(num);
      }
    });
  } else {
    availableToothIds.forEach((optionKey) => {
      if (toothIdToNumber[optionKey]) {
        availableToothNumbers.push(toothIdToNumber[optionKey]);
      }
    });
  }

  const selectedTeethForSection = getSelectedTeethFromKeywords();
  const activeToothIsSelected =
    activeTooth != null && selectedTeethForSection.includes(activeTooth);

  // Determine which dentition types are available
  const hasDeciduous = Array.from(availableToothIds).some((id) =>
    [
      "URA",
      "URB",
      "URC",
      "URD",
      "URE",
      "ULA",
      "ULB",
      "ULC",
      "ULD",
      "ULE",
      "LLA",
      "LLB",
      "LLC",
      "LLD",
      "LLE",
      "LRA",
      "LRB",
      "LRC",
      "LRD",
      "LRE",
    ].includes(id),
  );
  const hasPermanent = Array.from(availableToothIds).some((id) =>
    id.match(/^(UR|UL|LL|LR)[1-8]$/),
  );

  // Determine display mode based on available teeth types:
  // - Only Permanent: Show Permanent tab only
  // - Only Deciduous: Show Deciduous tab only
  // - Both types: Show Permanent, Deciduous, and Mixed Dentition tabs
  const showPermanentTab = hasPermanent;
  const showDeciduousTab = hasDeciduous;
  const showMixedDentition = hasDeciduous && hasPermanent;

  const toothType = getToothType(activeTooth);

  return (
    <div
      key={section.section_key}
      className={`rounded-lg p-4 border transition-colors duration-300 ${sectionBgClass}`}
    >
      <h3 className="font-semibold text-gray-800 mb-3">
        {getSectionHeadingWithSelections(section, keywordSelections)}
        {isSingleSelect && (
          <span className="ml-2 text-xs text-gray-500 font-normal">
            (Select one tooth)
          </span>
        )}
      </h3>

      <div className="bg-gray-50 rounded-lg p-4 space-y-4">
        <InteractiveToothChart
          key={section.section_key} // Force re-render when section changes
          selectedTeeth={selectedTeethForSection}
          onToothSelectionChange={handleToothSelectionChange}
          onActiveToothChange={setActiveTooth}
          disabled={false}
          showSelectedDisplay={true}
          singleSelect={isSingleSelect}
          showMixedDentition={showMixedDentition}
          showPermanentTab={showPermanentTab}
          showDeciduousTab={showDeciduousTab}
          availableTeeth={availableToothNumbers}
          showChartDisplayMode={false}
        />

        {isSurfaceToothChart && (
          <div className="border-t border-gray-200 pt-3 space-y-2">
            {!activeToothIsSelected ? (
              <p className="text-xs text-gray-500">
                Click a tooth in the chart to select its surfaces.
              </p>
            ) : (
              <>
                <p className="text-xs font-medium text-gray-700">
                  Selected tooth: {activeTooth}
                </p>
                <button
                  type="button"
                  onClick={() => setShowSurfaceModal(true)}
                  className="inline-flex items-center px-3 py-1.5 text-xs font-medium rounded-md bg-blue-600 text-white hover:bg-blue-700"
                >
                  Select Surfaces for this Tooth
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {isSurfaceToothChart && (
        <KeywordSurfaceOnlyModal
          isOpen={showSurfaceModal && activeToothIsSelected}
          toothType={toothType}
          onCancel={() => setShowSurfaceModal(false)}
          onSave={(surfaces) => {
            handleSurfaceChange(surfaces || []);
            setShowSurfaceModal(false);
          }}
        />
      )}
    </div>
  );
};

export default ToothChartSectionComponent;
