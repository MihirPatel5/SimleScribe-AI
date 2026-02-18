import React, { useState, useEffect } from "react";
import ConfirmationModal from "./ConfirmationModal";
import FileUploader from "./FileUploader";

const WorkplaceModal = ({
  isOpen,
  mode, // 'add' or 'edit'
  workplace,
  onClose,
  onSuccess,
}) => {
  const [workplaceData, setWorkplaceData] = useState({
    name: "",
    notification_email: "",
    assistant_names: [""],
    send_confirmation: false,
  });
  const [patientDatabaseFile, setPatientDatabaseFile] = useState(null);
  const [modalError, setModalError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);

  useEffect(() => {
    if (mode === "edit" && workplace) {
      setWorkplaceData({
        name: workplace.name || "",
        notification_email: workplace.notification_email || "",
        assistant_names: (workplace.assistants || []).map(
          (assistant) => assistant.name || "",
        ),
        send_confirmation: workplace.send_confirmation || false,
      });
    } else if (mode === "add") {
      setWorkplaceData({
        name: "",
        notification_email: "",
        assistant_names: [""],
        send_confirmation: false,
      });
      setPatientDatabaseFile(null);
    }
  }, [mode, workplace]);

  const handleInputChange = (e) => {
    const { name, value, type, checked } = e.target;
    setWorkplaceData((prev) => ({
      ...prev,
      [name]: type === "checkbox" ? checked : value,
    }));
  };

  const handleAssistantChange = (index, value) => {
    setWorkplaceData((prev) => {
      const updated = [...prev.assistant_names];
      updated[index] = value;
      return { ...prev, assistant_names: updated };
    });
  };

  const addAssistant = () => {
    setWorkplaceData((prev) => ({
      ...prev,
      assistant_names: [...prev.assistant_names, ""],
    }));
  };

  const removeAssistant = (index) => {
    setWorkplaceData((prev) => ({
      ...prev,
      assistant_names: prev.assistant_names.filter((_, i) => i !== index),
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setModalError("");
    setIsSubmitting(true);

    try {
      // Validate required fields
      if (!workplaceData.name.trim()) {
        throw new Error("Workplace name is required");
      }

      // Prepare data for submission
      const submissionData = {
        ...workplaceData,
        assistant_names: workplaceData.assistant_names.filter(
          (name) => name.trim() !== "",
        ),
        patient_database: patientDatabaseFile,
      };

      // Call onSuccess with the data (this is async and may throw)
      await onSuccess(submissionData);
      onClose();
    } catch (error) {
      // Handle different types of errors
      let errorMessage = "Failed to save workplace";

      if (error.response && error.response.data) {
        // Check for specific validation errors from Django REST Framework
        if (error.response.data.name) {
          errorMessage = error.response.data.name[0];
        } else if (error.response.data.detail) {
          errorMessage = error.response.data.detail;
        } else if (typeof error.response.data === "string") {
          errorMessage = error.response.data;
        } else if (error.response.data.message) {
          errorMessage = error.response.data.message;
        }
      } else if (error.message) {
        errorMessage = error.message;
      }

      setModalError(errorMessage);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteConfirm = () => {
    setShowConfirmation(false);
    // Call onSuccess with delete action
    onSuccess({ action: "delete", workplaceId: workplace?.id });
    onClose();
  };

  if (!isOpen) return null;

  return (
    <>
      <div className="modal-overlay" onClick={onClose}>
        <div className="modal-content" onClick={(e) => e.stopPropagation()}>
          <button className="modal-close-button" onClick={onClose}>
            &times;
          </button>

          <form onSubmit={handleSubmit} className="h-full flex flex-col">
            <div className="modal-body p-4 sm:p-6">
              <h2 className="text-2xl font-bold mb-2 text-gray-800">
                {mode === "add" ? "Add New Workplace" : "Edit Workplace"}
              </h2>
              <p className="text-gray-500 mb-6">
                {mode === "add"
                  ? "Enter the workplace details below."
                  : "Modify the workplace details below."}
              </p>

              {modalError && (
                <p className="text-red-600 text-sm mb-4">{modalError}</p>
              )}

              <div className="space-y-4">
                {/* Workplace Name */}
                <div>
                  <label
                    htmlFor="workplace_name"
                    className="block text-sm font-medium text-gray-700"
                  >
                    Workplace Name *
                  </label>
                  <input
                    type="text"
                    name="name"
                    id="workplace_name"
                    value={workplaceData.name}
                    onChange={handleInputChange}
                    className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:ring-teal-500 focus:border-teal-500"
                    placeholder="Enter workplace name"
                    required
                  />
                </div>

                {/* Notification Email */}
                <div>
                  <label
                    htmlFor="notification_email"
                    className="block text-sm font-medium text-gray-700"
                  >
                    Notification Email
                  </label>
                  <input
                    type="email"
                    name="notification_email"
                    id="notification_email"
                    value={workplaceData.notification_email}
                    onChange={handleInputChange}
                    className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:ring-teal-500 focus:border-teal-500"
                    placeholder="Enter notification email"
                  />
                </div>

                {/* Send Confirmation Checkbox */}
                <div className="flex items-center">
                  <input
                    type="checkbox"
                    name="send_confirmation"
                    id="send_confirmation"
                    checked={workplaceData.send_confirmation}
                    onChange={handleInputChange}
                    className="h-4 w-4 text-teal-600 focus:ring-teal-500 border-gray-300 rounded"
                  />
                  <label
                    htmlFor="send_confirmation"
                    className="ml-2 block text-sm text-gray-700"
                  >
                    Send confirmation email to notification address
                  </label>
                </div>

                {/* Dental Assistants */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-3">
                    Dental Assistants
                  </label>
                  <div className="space-y-2">
                    {workplaceData.assistant_names.map(
                      (assistantName, index) => (
                        <div key={index} className="flex items-center gap-2">
                          <div className="flex items-center">
                            <input
                              type="radio"
                              name="primary_assistant"
                              value={index}
                              defaultChecked={index === 0}
                              className="h-4 w-4 text-teal-600 focus:ring-teal-500 border-gray-300"
                            />
                          </div>
                          <input
                            type="text"
                            value={assistantName}
                            onChange={(e) =>
                              handleAssistantChange(index, e.target.value)
                            }
                            placeholder="Assistant Name"
                            className="flex-1 px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:ring-2 focus:ring-teal-500 focus:border-teal-500"
                          />
                          {workplaceData.assistant_names.length > 1 && (
                            <button
                              type="button"
                              onClick={() => removeAssistant(index)}
                              className="p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-full"
                              title="Remove assistant"
                            >
                              <svg
                                className="w-4 h-4"
                                fill="none"
                                stroke="currentColor"
                                viewBox="0 0 24 24"
                              >
                                <path
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  strokeWidth={2}
                                  d="M6 18L18 6M6 6l12 12"
                                />
                              </svg>
                            </button>
                          )}
                        </div>
                      ),
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={addAssistant}
                    className="mt-2 text-teal-600 hover:text-teal-700 text-sm font-medium flex items-center gap-1"
                  >
                    <svg
                      className="w-4 h-4"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M12 6v6m0 0v6m0-6h6m-6 0H6"
                      />
                    </svg>
                    Add Assistant
                  </button>
                </div>

                {/* Upload Patient Database - Only show for Add mode */}
                {mode === "add" && (
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Upload Patient Database (Optional)
                    </label>
                    <FileUploader onFileSelect={setPatientDatabaseFile} />
                    <p className="text-xs text-gray-500 mt-2">
                      Required format:{" "}
                      <span className="font-mono bg-gray-100 px-1 rounded">
                        Patient Name, Email, Date of Birth (DD/MM/YYYY), Patient
                        ID
                      </span>
                    </p>
                  </div>
                )}
              </div>
            </div>

            <div className="modal-footer flex flex-wrap gap-y-2 justify-between">
              {mode === "edit" && (
                <button
                  type="button"
                  onClick={() => setShowConfirmation(true)}
                  className="bg-red-500 hover:bg-red-600 text-white font-semibold py-1.5 px-3 rounded-lg transition-colors text-sm"
                  disabled={isSubmitting}
                >
                  Delete Workplace
                </button>
              )}
              <div
                className={`flex gap-3 ${mode === "add" ? "w-full justify-end" : ""}`}
              >
                <button
                  type="button"
                  onClick={onClose}
                  className="bg-gray-200 hover:bg-gray-300 text-gray-800 font-semibold py-1.5 px-4 rounded-lg transition-colors text-sm"
                  disabled={isSubmitting}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="bg-teal-500 hover:bg-teal-600 text-white font-bold py-1.5 px-4 rounded-lg shadow-sm transition-colors text-sm disabled:opacity-50"
                  disabled={isSubmitting}
                >
                  {isSubmitting
                    ? "Saving..."
                    : mode === "add"
                      ? "Submit"
                      : "Save Changes"}
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>

      {/* Confirmation Modal */}
      <ConfirmationModal
        isOpen={showConfirmation}
        onClose={() => setShowConfirmation(false)}
        onConfirm={handleDeleteConfirm}
        title="localhost:5173 says"
        message={`Are you sure you want to delete "${workplaceData.name}"? This action cannot be undone.`}
      />
    </>
  );
};

export default WorkplaceModal;
