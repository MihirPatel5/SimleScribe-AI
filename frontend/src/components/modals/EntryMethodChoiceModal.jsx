import React from "react";
import { X } from "lucide-react";

const EntryMethodChoiceModal = ({
  isOpen,
  hasTemplatedProcedures,
  procedures,
  onClose,
  onSelectKeywords,
  // onDictateWithVoice, // disabled: voice entry hidden
}) => {
  if (!isOpen) return null;

  // Generate dynamic title based on procedures
  const getModalTitle = () => {
    if (!procedures || procedures.length === 0) {
      return "Select Entry Method";
    }

    if (procedures.length === 1) {
      return procedures[0].name || procedures[0].templateName || "Procedure";
    }

    // Multiple procedures
    return `${procedures.length} Procedures`;
  };

  const getModalSubtitle = () => {
    if (!procedures || procedures.length === 0) {
      return "Choose your entry method.";
    }

    if (procedures.length === 1) {
      return "Choose your entry method for this procedure.";
    }

    // Multiple procedures
    return "Choose your entry method for these procedures.";
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex justify-center items-center z-50">
      <div className="bg-white rounded-lg shadow-2xl p-6 w-full max-w-md">
        {/* Header with close button */}
        <div className="flex justify-between items-center mb-6">
          <div className="flex-1">
            <h2 className="text-xl font-bold text-gray-800 mb-2 text-center">
              {getModalTitle()}
            </h2>
            <p className="text-gray-600 text-sm text-center">
              {getModalSubtitle()}
            </p>
          </div>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 ml-4"
            type="button"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        <div className="flex gap-3">
          {/** Voice dictation disabled per request. Keeping the block commented for future use. **/}
          {/**
          <button
            onClick={onDictateWithVoice}
            disabled={true}
            className="relative flex-1 py-4 px-6 rounded-lg font-medium text-gray-500 bg-gray-200 cursor-not-allowed transition-all duration-200 overflow-visible"
            type="button"
          >
            <span className="relative block">Dictate with Voice</span>
            <span className="absolute -top-2 -right-2 bg-orange-500 text-white text-[9px] font-bold px-1 py-0.5 rounded-full transform rotate-12 whitespace-nowrap">
              Coming Soon
            </span>
          </button>
          **/}

          <button
            onClick={onSelectKeywords}
            disabled={!hasTemplatedProcedures}
            className={`flex-1 py-4 px-6 rounded-lg font-medium text-white transition-all duration-200 ${
              hasTemplatedProcedures
                ? "bg-blue-600 hover:bg-blue-700 shadow-md hover:shadow-lg"
                : "bg-gray-400 cursor-not-allowed"
            }`}
            type="button"
          >
            Select Keywords
          </button>
        </div>
      </div>
    </div>
  );
};

export default EntryMethodChoiceModal;
