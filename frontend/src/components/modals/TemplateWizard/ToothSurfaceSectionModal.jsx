import React, { useState } from "react";
import { X, Plus } from "lucide-react";

const ToothSurfaceSectionModal = ({ isOpen, onClose, onCreate }) => {
  const [sectionId, setSectionId] = useState("tooth-filling");
  const [sectionTitle, setSectionTitle] = useState("TOOTH FILLING");
  const [error, setError] = useState("");

  if (!isOpen) return null;

  const handleCancel = () => {
    setError("");
    onClose();
  };

  const handleCreate = () => {
    const id = (sectionId || "tooth-filling").toString().trim();
    const title = (sectionTitle || "TOOTH FILLING").toString().trim();

    if (!id) {
      setError("Please enter a section ID.");
      return;
    }

    onCreate({
      sectionId: id,
      title,
    });

    setError("");
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-3">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b">
          <h2 className="text-lg font-semibold text-gray-800">
            Configure Single-Tooth Filling Section
          </h2>
          <button
            onClick={handleCancel}
            className="text-gray-500 hover:text-gray-700 transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          <div className="bg-gray-50 rounded-lg p-3 space-y-3">
            <p className="text-sm text-gray-700 font-medium">
              1. Configure the section metadata
            </p>
            <div className="space-y-3">
              <div>
                <label className="block text-sm font-medium text-gray-700">
                  Section ID
                </label>
                <input
                  className="mt-1 w-full border rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-teal-500"
                  value={sectionId}
                  onChange={(e) => setSectionId(e.target.value)}
                  placeholder="e.g. tooth-filling"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700">
                  Section Title
                </label>
                <input
                  className="mt-1 w-full border rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-teal-500 uppercase"
                  value={sectionTitle}
                  onChange={(e) =>
                    setSectionTitle(e.target.value.toUpperCase())
                  }
                  placeholder="e.g. TOOTH FILLING"
                />
              </div>
              <p className="text-xs text-gray-500">
                All standard tooth surface options (labial, lingual, mesial,
                distal, roots, cusps, etc.) will be added automatically to this
                section.
              </p>
            </div>
          </div>

          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-md px-3 py-2">
              {error}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap gap-y-2 items-center justify-between px-4 py-3 border-t bg-gray-50">
          <div className="text-xs text-gray-500">
            This tool will create a generic single-tooth filling section with
            all standard tooth surfaces as selectable options.
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={handleCancel}
              className="px-4 py-2 text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50 transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={handleCreate}
              className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 transition-colors flex items-center gap-x-2"
            >
              <Plus size={16} /> Add Tooth Surface Section
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ToothSurfaceSectionModal;
