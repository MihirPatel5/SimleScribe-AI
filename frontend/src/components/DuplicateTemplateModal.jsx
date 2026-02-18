import React from "react";

const DuplicateTemplateModal = ({
  isOpen,
  templateTitle,
  newName,
  onNameChange,
  onCancel,
  onConfirm,
  isSubmitting,
}) => {
  if (!isOpen) return null;

  const displayTitle = templateTitle || "this template";

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex justify-center items-center z-50">
      <div className="bg-white rounded-lg p-6 shadow-xl w-full max-w-md">
        <h2 className="text-xl font-bold mb-4">Duplicate Template</h2>
        <p className="mb-4 text-sm text-gray-700">
          Please enter a name for the new template based on{" "}
          <strong>{displayTitle}</strong>.
        </p>
        <div className="mb-6">
          <label className="block text-sm font-medium text-gray-700 mb-1">
            New template name
          </label>
          <input
            type="text"
            value={newName}
            onChange={(e) => onNameChange(e.target.value)}
            className="mt-1 block w-full px-3 py-2 bg-white border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-teal-500 focus:border-teal-500 sm:text-sm"
            placeholder="Enter template name"
          />
        </div>
        <div className="flex justify-end gap-4">
          <button
            onClick={onCancel}
            className="bg-gray-200 text-gray-800 px-4 py-2 rounded-md hover:bg-gray-300"
            disabled={isSubmitting}
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            className="bg-teal-600 text-white px-4 py-2 rounded-md hover:bg-teal-700 disabled:opacity-50"
            disabled={isSubmitting || !newName || !newName.trim()}
          >
            {isSubmitting ? "Duplicating..." : "Duplicate"}
          </button>
        </div>
      </div>
    </div>
  );
};

export default DuplicateTemplateModal;
