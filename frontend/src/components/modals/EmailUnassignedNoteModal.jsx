import React, { useState } from "react";
import { X } from "lucide-react";
import { toast } from "react-toastify";

const EmailUnassignedNoteModal = ({
  isOpen,
  onClose,
  onSendEmail,
  isLoading = false,
  // When true, this modal is being used to email only
  // Patient Information & Care Guides (no clinical note).
  // In this mode we show a different title and only ask for
  // patient's first name (optional) and email (required).
  isInfoSheetsOnly = false,
  // When true, the Clinical Note checkbox is selected (with or
  // without Info Sheets). In this mode we show the
  // "Email Clinical Note/Care Guides" title, keep Year of Birth
  // required, but make Patient ID optional.
  isClinicalNoteSelected = false,
}) => {
  const [patientFirstName, setPatientFirstName] = useState("");
  const [patientIdNumber, setPatientIdNumber] = useState("");
  const [patientEmail, setPatientEmail] = useState("");
  const [patientYob, setPatientYob] = useState("");

  const handleSubmit = (e) => {
    e.preventDefault();

    // Validation
    if (isInfoSheetsOnly) {
      // Info Sheets/Care Guide only: require email but not ID or YOB
      if (!patientEmail.trim()) {
        toast.error("Patient Email Address is required.");
        return;
      }
    } else if (isClinicalNoteSelected) {
      // Clinical Note (with or without Info Sheets):
      // - Email required
      // - Year of birth required
      // - Patient ID OPTIONAL
      if (!patientEmail.trim()) {
        toast.error("Patient Email Address is required.");
        return;
      }

      if (!patientYob.match(/^\d{4}$/)) {
        toast.error("Year of Birth must be 4 digits (e.g., 1985).");
        return;
      }

      const yobNumber = parseInt(patientYob, 10);
      const currentYear = new Date().getFullYear();
      if (yobNumber > currentYear) {
        toast.error("Year of Birth cannot be in the future.");
        return;
      }
    } else {
      // Legacy "Email Unassigned Note" behavior when neither flag is set
      if (!patientIdNumber.trim()) {
        toast.error("Patient ID Number is required.");
        return;
      }

      if (!patientEmail.trim()) {
        toast.error("Patient Email Address is required.");
        return;
      }

      if (!patientYob.match(/^\d{4}$/)) {
        toast.error("Year of Birth must be 4 digits (e.g., 1985).");
        return;
      }

      const yobNumber = parseInt(patientYob, 10);
      const currentYear = new Date().getFullYear();
      if (yobNumber > currentYear) {
        toast.error("Year of Birth cannot be in the future.");
        return;
      }
    }

    // Basic email validation (applies in both modes)
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(patientEmail)) {
      toast.error("Please enter a valid email address.");
      return;
    }

    // Call the parent function with the data
    // Patient name is optional - use provided name or default to "Patient"
    onSendEmail({
      manualPatientName: patientFirstName.trim() || "Patient",
      // When emailing only Info Sheets/Care Guides, ID/YOB are blank.
      // When Clinical Note is selected, ID may be blank but YOB is
      // required and validated above.
      manualPatientId: isInfoSheetsOnly ? "" : patientIdNumber.trim(),
      manualPatientEmail: patientEmail.trim(),
      manualPatientYearOfBirth: isInfoSheetsOnly ? "" : patientYob.trim(),
    });
  };

  const handleClose = () => {
    // Reset form when closing
    setPatientFirstName("");
    setPatientIdNumber("");
    setPatientEmail("");
    setPatientYob("");
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg shadow-xl max-w-md w-full max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-gray-200">
          <h2 className="text-xl font-semibold text-gray-900">
            {isInfoSheetsOnly
              ? "Email Info Sheets/Care Guide"
              : isClinicalNoteSelected
                ? "Email Clinical Note/Care Guides"
                : "Email Unassigned Note"}
          </h2>
          <button
            onClick={handleClose}
            className="text-gray-400 hover:text-gray-600 transition-colors"
            disabled={isLoading}
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        {/* Content */}
        <form onSubmit={handleSubmit} className="p-6">
          <p className="text-gray-600 mb-6">
            {isInfoSheetsOnly
              ? "Enter patient details to email Info Sheets/Care Guide."
              : isClinicalNoteSelected
                ? "Enter patient details to email the clinical note and any selected care guides."
                : "Enter patient details to send this note."}
          </p>

          <div className="space-y-4">
            {/* Patient's First Name */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Patient's First Name{" "}
                <span className="text-gray-500">(optional)</span>
              </label>
              <input
                type="text"
                value={patientFirstName}
                onChange={(e) => setPatientFirstName(e.target.value)}
                placeholder="e.g., John"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm"
                disabled={isLoading}
              />
            </div>

            {!isInfoSheetsOnly && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  {isClinicalNoteSelected ? (
                    <>
                      Patient ID in PMS{" "}
                      <span className="text-gray-500">(optional)</span>
                    </>
                  ) : (
                    <>
                      Patient ID Number <span className="text-red-500">*</span>
                    </>
                  )}
                </label>
                <input
                  type="text"
                  value={patientIdNumber}
                  onChange={(e) => setPatientIdNumber(e.target.value)}
                  placeholder={
                    isClinicalNoteSelected
                      ? "Enter Patient ID in PMS (optional)"
                      : "Enter Patient ID"
                  }
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm"
                  // Only enforce required in the legacy unassigned-note-only mode
                  required={!isClinicalNoteSelected}
                  disabled={isLoading}
                />
              </div>
            )}

            {/* Patient Email Address */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Patient Email Address <span className="text-red-500">*</span>
              </label>
              <input
                type="email"
                value={patientEmail}
                onChange={(e) => setPatientEmail(e.target.value)}
                placeholder="patient@example.com"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm"
                required
                disabled={isLoading}
              />
            </div>

            {!isInfoSheetsOnly && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Patient Year of Birth (for PDF Password)
                  <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={patientYob}
                  onChange={(e) => setPatientYob(e.target.value)}
                  placeholder="e.g., 1985"
                  maxLength={4}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm"
                  required
                  disabled={isLoading}
                />
              </div>
            )}
          </div>

          {/* Action Buttons */}
          <div className="flex gap-3 mt-6">
            <button
              type="button"
              onClick={handleClose}
              className="flex-1 px-4 py-2 text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors font-medium"
              disabled={isLoading}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex-1 px-4 py-2 bg-blue-500 hover:bg-blue-600 text-white rounded-lg transition-colors font-medium disabled:opacity-50 disabled:cursor-not-allowed"
              disabled={isLoading}
            >
              {isLoading ? "Sending..." : "Send Email"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default EmailUnassignedNoteModal;
