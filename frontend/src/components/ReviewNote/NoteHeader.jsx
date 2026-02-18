import React from "react";
import KeywordDisplay from "./KeywordDisplay";

const NoteHeader = ({
  keywords = [],
  patient = null,
  isUnassigned = false,
}) => {
  const getPatientDisplayName = () => {
    if (isUnassigned) {
      return ""; // For unassigned notes, display nothing after the header
    }

    const name =
      patient?.patient_name ||
      patient?.name ||
      `${patient?.first_name || ""} ${patient?.last_name || ""}`.trim();

    const id = patient?.patient_id || "";

    // Combine name and ID (if both exist)
    return [name, id].filter(Boolean).join(" ").trim();
  };

  return (
    <div className="mb-8">
      <h1 className="text-2xl font-bold text-gray-900 mb-6">
        {(() => {
          const display = getPatientDisplayName();
          return `Review Generated Note${display ? `: ${display}` : ""}`;
        })()}
      </h1>

      {/* Dictated Note Section */}
      <div className="bg-gray-50 border border-gray-200 rounded-lg">
        <div className="p-4">
          <p className="text-lg font-semibold text-gray-900 mb-3">
            Generated from keyword selections:
          </p>
          <KeywordDisplay keywords={keywords} showScrollbar={true} />
        </div>
      </div>
    </div>
  );
};

export default NoteHeader;
