import React, { useState } from "react";
import ToothChartModal from "./modals/TemplateWizard/ToothChartModal";

const ToothChartButton = ({
  buttonText = "🦷 Open Tooth Chart",
  buttonClass = "",
  initialSelection = [],
  onSelectionComplete = null,
  modalTitle = "Interactive Tooth Chart",
  disabled = false,
}) => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedCount, setSelectedCount] = useState(initialSelection.length);

  const handleButtonClick = () => {
    setIsModalOpen(true);
  };

  const handleModalClose = (selection) => {
    setIsModalOpen(false);

    if (selection !== null) {
      // New payload shape from ToothChartModal: { teeth, surfacesByTooth }
      const teethArray = Array.isArray(selection)
        ? selection
        : Array.isArray(selection?.teeth)
          ? selection.teeth
          : [];

      setSelectedCount(teethArray.length);
      if (onSelectionComplete) {
        onSelectionComplete(teethArray);
      }
    }
  };

  const defaultButtonClass = `px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 transition-colors font-medium flex items-center gap-2`;

  return (
    <>
      <button
        onClick={handleButtonClick}
        disabled={disabled}
        className={buttonClass || defaultButtonClass}
      >
        <span>{buttonText}</span>
        {selectedCount > 0 && (
          <span className="bg-blue-800 text-blue-100 px-2 py-1 rounded-full text-xs font-bold">
            {selectedCount}
          </span>
        )}
      </button>

      <ToothChartModal
        isOpen={isModalOpen}
        onClose={handleModalClose}
        initialSelection={initialSelection}
        title={modalTitle}
      />
    </>
  );
};

export default ToothChartButton;
