import React, { useState, useEffect } from "react";
import { X } from "lucide-react";

const MissedDataModal = ({ isOpen, missedData = [], onClose, onSave }) => {
  const [formData, setFormData] = useState({});

  // Initialize form data when modal opens
  useEffect(() => {
    if (isOpen && missedData.length > 0) {
      const initialData = {};
      missedData.forEach((item) => {
        const fieldName = typeof item === "string" ? item : item.field;
        initialData[fieldName] = "";
      });
      setFormData(initialData);
    }
  }, [isOpen, missedData]);

  const handleInputChange = (fieldName, value) => {
    setFormData((prev) => ({
      ...prev,
      [fieldName]: value,
    }));
  };

  const handleSubmit = () => {
    // Filter out empty values
    const filledData = Object.entries(formData)
      .filter(([_, value]) => value && value.trim())
      .reduce((acc, [key, value]) => {
        acc[key] = value;
        return acc;
      }, {});

    if (Object.keys(filledData).length === 0) {
      alert("Please fill in at least one field");
      return;
    }

    onSave(filledData);
    onClose();
  };

  const handleCancel = () => {
    setFormData({});
    onClose();
  };

  // Get field display info
  const getFieldInfo = (item) => {
    if (typeof item === "string") {
      return {
        field: item, // Keep exact field name as received
        displayName: item
          .replace(/_/g, " ")
          .replace(/\b\w/g, (c) => c.toUpperCase()),
      };
    }
    return {
      field: item.field || item.placeholder || item.key || "Unknown",
      displayName:
        item.displayName ||
        item.display ||
        item.label ||
        (item.field || "")
          .replace(/_/g, " ")
          .replace(/\b\w/g, (c) => c.toUpperCase()),
    };
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex justify-center items-center z-50">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-lg max-h-[70vh] overflow-hidden">
        {/* Header */}
        <div className="bg-teal-600 text-white px-6 py-4 flex justify-between items-center">
          <h2 className="text-xl font-semibold">Record Missed Data</h2>
          <button
            onClick={handleCancel}
            className="text-white hover:text-gray-200 transition-colors"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        {/* Content */}
        <div className="p-4 overflow-y-auto max-h-[calc(70vh-160px)] min-h-[200px]">
          <p className="text-sm text-gray-600 mb-4">
            Please fill in the missing fields below. These values will be added
            to your clinical note.
          </p>

          <div className="space-y-3 pr-2">
            {missedData.map((item, index) => {
              const { field, displayName } = getFieldInfo(item);

              return (
                <div
                  key={index}
                  className="border border-gray-200 rounded-lg p-3 bg-gray-50"
                >
                  <div className="mb-2">
                    <label className="block text-sm font-semibold text-gray-900 mb-1">
                      {index + 1}. {displayName}
                    </label>
                    <p className="text-xs text-gray-500 font-mono">
                      Field:{" "}
                      <span className="text-blue-600">{`{${field}}`}</span>
                    </p>
                  </div>

                  <textarea
                    value={formData[field] || ""}
                    onChange={(e) => handleInputChange(field, e.target.value)}
                    placeholder={`Enter ${displayName.toLowerCase()}...`}
                    rows={2}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-500 text-sm resize-none"
                  />
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer */}
        <div className="bg-gray-50 px-6 py-4 flex justify-end gap-3 border-t border-gray-200">
          <button
            onClick={handleCancel}
            className="px-4 py-2 border border-gray-300 text-gray-700 rounded-md hover:bg-gray-100 transition-colors font-medium"
          >
            Cancel
          </button>
          <button
            onClick={handleSubmit}
            className="px-6 py-2 bg-teal-600 text-white rounded-md hover:bg-teal-700 transition-colors font-medium"
          >
            Add Data
          </button>
        </div>
      </div>
    </div>
  );
};

export default MissedDataModal;
