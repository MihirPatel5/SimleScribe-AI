import React, { useEffect, useState } from "react";
import { findPatient } from "../api";

const FindPatientModal = ({
  isOpen,
  currentWorkplaceId,
  actualWorkplaceId = null,
  tenantSchema = null,
  onClose,
  onSuccess,
}) => {
  // Persist modal state per workplace in sessionStorage so previous data shows when reopening
  const storageKey = `findPatientModal_${currentWorkplaceId || "global"}`;
  const [searchTerm, setSearchTerm] = useState("");
  const [modalError, setModalError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [patientNotFound, setPatientNotFound] = useState(false);

  // Load previous state when modal opens
  useEffect(() => {
    if (isOpen) {
      try {
        const saved = sessionStorage.getItem(storageKey);
        if (saved) {
          const {
            searchTerm: s = "",
            modalError: me = "",
            patientNotFound: pnf = false,
          } = JSON.parse(saved);
          setSearchTerm(s);
          setModalError(me);
          setPatientNotFound(pnf);
        }
      } catch {
        // ignore
      }
    }
  }, [isOpen, storageKey]);

  // Save state on change
  useEffect(() => {
    try {
      sessionStorage.setItem(
        storageKey,
        JSON.stringify({ searchTerm, modalError, patientNotFound }),
      );
    } catch {
      // ignore
    }
  }, [storageKey, searchTerm, modalError, patientNotFound]);

  // Auto-dismiss error after 10 seconds
  useEffect(() => {
    if (modalError) {
      const t = setTimeout(() => setModalError(""), 10000);
      return () => clearTimeout(t);
    }
  }, [modalError]);

  const handleSearchChange = (e) => {
    setSearchTerm(e.target.value);
    setPatientNotFound(false);
    setModalError("");
    // Clear previous search results when user starts typing
    if (e.target.value === "") {
      // If search term is cleared, reset all states
      setPatientNotFound(false);
      setModalError("");
    }
  };

  const handleFindPatient = async (e) => {
    e.preventDefault();
    if (!currentWorkplaceId || !searchTerm.trim()) return;

    // Clear all previous search states at the start of new search
    setModalError("");
    setPatientNotFound(false);
    setIsSubmitting(true);

    try {
      // Use actualWorkplaceId if provided (for admin composite IDs), otherwise use currentWorkplaceId
      const workplaceIdToUse = actualWorkplaceId || currentWorkplaceId;
      const response = await findPatient(
        workplaceIdToUse,
        searchTerm.trim(),
        tenantSchema,
      );
      const searchData = response.data.results || response.data; // Handle both paginated and non-paginated responses

      if (searchData && searchData.length > 0) {
        // Pass search results back to Dashboard to display in main table
        if (onSuccess) {
          onSuccess({
            mode: "search-results",
            patients: searchData,
            searchTerm: searchTerm.trim(),
          });
        }
        onClose();
      } else {
        // No patients found
        setPatientNotFound(true);
      }
    } catch (error) {
      console.error("Find patient error:", error);

      // Extract meaningful error message
      let errorMessage = "An error occurred while searching for the patient.";
      if (error.response && error.response.data) {
        if (error.response.data.detail) {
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

  const handleAddNewPatient = () => {
    if (onSuccess) {
      onSuccess({
        mode: "switch-to-add",
        searchTerm: searchTerm.trim(),
      });
    }
  };

  const handleClose = () => {
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="modal-overlay" onClick={handleClose}>
      <div className="modal-content" onClick={(e) => e.stopPropagation()}>
        <button className="modal-close-button" onClick={handleClose}>
          &times;
        </button>

        <div className="modal-body">
          <h2 className="text-2xl font-bold mb-2 text-gray-800">
            Find Patient
          </h2>
          <p className="text-gray-500 mb-6">
            Search for an existing patient record by name or ID.
          </p>

          <form onSubmit={handleFindPatient}>
            <div className="mb-4">
              <label
                htmlFor="search_term"
                className="block text-sm font-medium text-gray-700 mb-2"
              >
                Search by Name or ID
              </label>
              <input
                type="text"
                name="search_term"
                id="search_term"
                value={searchTerm}
                onChange={handleSearchChange}
                className="block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:ring-teal-500 focus:border-teal-500"
                placeholder="Enter patient name or ID"
                autoFocus
              />
            </div>

            <div className="mb-6">
              <button
                type="submit"
                className="w-full bg-teal-500 hover:bg-teal-600 text-white font-bold py-3 px-6 rounded-lg shadow-sm transition-colors"
                disabled={isSubmitting || !searchTerm.trim()}
              >
                {isSubmitting ? "Searching..." : "Search Patient"}
              </button>
            </div>
          </form>

          {/* Patient Not Found */}
          {patientNotFound && (
            <div className="text-center mb-4">
              <p className="text-red-600 font-semibold mb-4">
                No patient found.
              </p>
              <button
                type="button"
                onClick={handleAddNewPatient}
                className="w-full bg-gray-800 hover:bg-gray-700 text-white font-bold py-3 px-6 rounded-lg shadow-sm transition-colors"
              >
                Add as New Patient
              </button>
            </div>
          )}

          {/* Error Message */}
          {modalError && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-4">
              <p className="text-red-800 font-semibold">Error</p>
              <p className="text-red-700 text-sm">{modalError}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default FindPatientModal;
