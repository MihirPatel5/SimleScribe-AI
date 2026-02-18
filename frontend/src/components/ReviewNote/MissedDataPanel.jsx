import React, { useState } from "react";
import { AlertCircle } from "lucide-react";
import MissedDataModal from "./MissedDataModal";

const MissedDataPanel = ({
  missedData = [],
  onRecordMissedData,
  treatmentNote = "",
}) => {
  const [showModal, setShowModal] = useState(false);
  // Fixed: Removed showTable state and toggle functionality

  // Parse missed data to extract field names
  const getMissedFields = () => {
    if (!Array.isArray(missedData) || missedData.length === 0) {
      return [];
    }

    // Get the actual note content to find real placeholders
    const noteContent =
      typeof treatmentNote === "string"
        ? treatmentNote
        : treatmentNote?.treatment_note || "";

    return missedData
      .map((item) => {
        // Handle different formats: string or object
        const fieldFromBackend =
          typeof item === "string"
            ? item
            : item.field || item.placeholder || item.key || "Unknown";

        // Try to find the ACTUAL placeholder in the note (might have underscores)
        let actualField = fieldFromBackend;

        // Create variations to search for
        const variations = [
          fieldFromBackend,
          fieldFromBackend.replace(/ /g, "_"),
          fieldFromBackend.replace(/_/g, " "),
        ];

        // Search for the actual field in the note
        for (const variant of variations) {
          const escapedVariant = variant.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

          // Check for {variant} pattern
          const braceRegex = new RegExp(`\\{(${escapedVariant})\\}`, "i");
          const braceMatch = noteContent.match(braceRegex);
          if (braceMatch) {
            actualField = braceMatch[1];
            break;
          }

          // Check for [missing: variant] or incomplete [missing: variant
          const missingRegex = new RegExp(
            `\\[missing:\\s*(${escapedVariant})\\]?`,
            "i",
          );
          const missingMatch = noteContent.match(missingRegex);
          if (missingMatch) {
            actualField = missingMatch[1];
            break;
          }
        }

        // Create display name from the actual field
        const displayName = actualField
          .replace(/_/g, " ")
          .replace(/\b\w/g, (c) => c.toUpperCase());

        return {
          field: actualField, // Use the actual field found in the note
          displayName: displayName,
        };
      })
      .filter(Boolean);
  };

  const missedFields = getMissedFields();

  // Don't render if no missed data
  if (missedFields.length === 0) {
    return null;
  }

  return (
    <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-4">
      <div className="flex items-start gap-3">
        <div className="flex-shrink-0">
          <AlertCircle className="w-5 h-5 text-red-600" />
        </div>

        <div className="flex-1">
          {/* Heading */}
          <h3 className="text-sm font-bold text-red-800 mb-1">
            Missed required data
          </h3>

          {/* Examples text */}
          <p className="text-xs text-gray-600 mb-3">
            Examples: LA volume, number and type of sutures...
          </p>

          {/* Missing Fields Table - Always Visible */}
          <div className="mt-3 bg-white border border-red-300 rounded-md overflow-hidden max-h-32 overflow-y-auto">
            <table className="min-w-full divide-y divide-red-200">
              <thead className="bg-red-100 sticky top-0">
                <tr>
                  <th className="px-4 py-2 text-left text-xs font-semibold text-red-900">
                    #
                  </th>
                  <th className="px-4 py-2 text-left text-xs font-semibold text-red-900">
                    Missing Field
                  </th>
                  <th className="px-4 py-2 text-left text-xs font-semibold text-red-900">
                    Field Name
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-red-100">
                {missedFields.map((item, index) => (
                  <tr key={index} className="hover:bg-red-50">
                    <td className="px-4 py-2 text-xs text-gray-700">
                      {index + 1}
                    </td>
                    <td className="px-4 py-2 text-xs font-medium text-red-800">
                      {item.displayName}
                    </td>
                    <td className="px-4 py-2 text-xs text-gray-600 font-mono">
                      {`{${item.field}}`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Record Missed Data Button */}
          <button
            onClick={() => setShowModal(true)}
            className="mt-3 bg-red-600 hover:bg-red-700 text-white font-medium py-2 px-6 rounded-md text-sm transition-colors inline-block"
          >
            Record Missed Data
          </button>
        </div>
      </div>

      {/* Missed Data Modal */}
      <MissedDataModal
        isOpen={showModal}
        missedData={missedData}
        onClose={() => setShowModal(false)}
        onSave={(filledData) => {
          onRecordMissedData(filledData);
          setShowModal(false);
        }}
      />
    </div>
  );
};

export default MissedDataPanel;
