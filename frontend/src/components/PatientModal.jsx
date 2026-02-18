import React, { useState, useEffect } from "react";
import { Upload, AlertCircle, CheckCircle, X, Calendar } from "lucide-react";
import { findPatient, bulkUploadPatients } from "../api";
import AlertModal from "./AlertModal";
import DatePicker from "react-datepicker";
import "react-datepicker/dist/react-datepicker.css";
import "../styles/datepicker.css";

const PatientModal = ({
  isOpen,
  mode, // 'add' or 'edit'
  patient,
  currentWorkplaceId,
  actualWorkplaceId = null,
  tenantSchema = null,
  onClose,
  onSuccess,
  onDelete, // callback provided by Dashboard to delete a patient
  initialData = null, // For pre-filling data when switching from find to add
}) => {
  const [patientData, setPatientData] = useState({
    patient_name: "",
    email: "",
    patient_id: "",
    date_of_birth: "",
    year_of_birth: "",
    age: "",
    gender: "MALE",
  });
  const [modalError, setModalError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [csvFile, setCsvFile] = useState(null);
  const [isUploading, setIsUploading] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const [uploadResults, setUploadResults] = useState(null);
  const [showUploadResults, setShowUploadResults] = useState(false);
  const [isGenderDropdownOpen, setIsGenderDropdownOpen] = useState(false);
  const [searchResults, setSearchResults] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [showSearchResults, setShowSearchResults] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  const formatDateToYMD = (date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`; // YYYY-MM-DD
  };

  useEffect(() => {
    if (mode === "edit" && patient) {
      setPatientData({
        patient_name: patient.patient_name || "",
        email: patient.email || "",
        patient_id: patient.patient_id || "",
        date_of_birth: patient.date_of_birth || "",
        year_of_birth: patient.year_of_birth || "",
        age: patient.age || "",
        gender: patient.gender || "MALE",
      });
      // Clear search state in edit mode
      setSearchTerm("");
      setSearchResults([]);
      setShowSearchResults(false);
    } else if (mode === "add" && initialData) {
      setPatientData({
        patient_name: initialData.patient_name || "",
        email: initialData.email || "",
        patient_id: initialData.patient_id || "",
        date_of_birth: initialData.date_of_birth || "",
        year_of_birth: initialData.year_of_birth || "",
        age: initialData.age || "",
        gender: initialData.gender || "MALE",
      });
    } else if (mode === "add") {
      setPatientData({
        patient_name: "",
        email: "",
        patient_id: "",
        date_of_birth: "",
        year_of_birth: "",
        age: "",
        gender: "MALE",
      });
    }
  }, [mode, patient, initialData]);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (isGenderDropdownOpen && !event.target.closest(".gender-dropdown")) {
        setIsGenderDropdownOpen(false);
      }
      if (showSearchResults && !event.target.closest(".search-container")) {
        setShowSearchResults(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isGenderDropdownOpen, showSearchResults]);

  // Search functionality with debouncing
  useEffect(() => {
    const searchPatients = async () => {
      if (!searchTerm.trim() || !currentWorkplaceId) {
        setSearchResults([]);
        setShowSearchResults(false);
        return;
      }

      setIsSearching(true);
      try {
        // Use actualWorkplaceId if provided (for admin composite IDs), otherwise use currentWorkplaceId
        const workplaceIdToUse = actualWorkplaceId || currentWorkplaceId;
        const response = await findPatient(
          workplaceIdToUse,
          searchTerm,
          tenantSchema,
        );
        setSearchResults(response.data.results || []);
        setShowSearchResults(true);
      } catch (error) {
        console.error("Search error:", error);
        setSearchResults([]);
      } finally {
        setIsSearching(false);
      }
    };

    const debounceTimer = setTimeout(searchPatients, 300);
    return () => clearTimeout(debounceTimer);
  }, [searchTerm, currentWorkplaceId]);

  // Auto-dismiss upload results after 10 seconds
  useEffect(() => {
    if (showUploadResults && uploadResults) {
      const timer = setTimeout(() => {
        setShowUploadResults(false);
        setUploadResults(null);
      }, 10000);
      return () => clearTimeout(timer);
    }
  }, [showUploadResults, uploadResults]);

  // Auto-dismiss error banner after 10 seconds
  useEffect(() => {
    if (modalError) {
      const timer = setTimeout(() => {
        setModalError("");
      }, 10000);
      return () => clearTimeout(timer);
    }
  }, [modalError]);

  const handleSelectPatient = (selectedPatient) => {
    setPatientData({
      patient_name: selectedPatient.patient_name || "",
      email: selectedPatient.email || "",
      patient_id: selectedPatient.patient_id || "",
      date_of_birth: selectedPatient.date_of_birth || "",
      year_of_birth: selectedPatient.year_of_birth || "",
      age: selectedPatient.age || "",
      gender: selectedPatient.gender || "MALE",
    });
    setSearchTerm(""); // Clear search term to prevent showing results
    setSearchResults([]);
    setShowSearchResults(false);
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setPatientData((prev) => {
      const updated = { ...prev, [name]: value };
      if (name === "year_of_birth") {
        const year = parseInt(value, 10);
        if (String(value).length === 4 && !isNaN(year)) {
          updated.age = new Date().getFullYear() - year;
        } else {
          updated.age = "";
        }
      }
      return updated;
    });
  };

  const handleDateChange = (date) => {
    if (date) {
      // Calculate age from full date of birth
      const today = new Date();
      let age = today.getFullYear() - date.getFullYear();
      const monthDiff = today.getMonth() - date.getMonth();
      if (
        monthDiff < 0 ||
        (monthDiff === 0 && today.getDate() < date.getDate())
      ) {
        age--;
      }

      setPatientData((prev) => ({
        ...prev,
        date_of_birth: formatDateToYMD(date), // Store as YYYY-MM-DD without timezone shift
        year_of_birth: date.getFullYear(),
        age: age,
      }));
    } else {
      setPatientData((prev) => ({
        ...prev,
        date_of_birth: "",
        year_of_birth: "",
        age: "",
      }));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!currentWorkplaceId) return;

    setModalError("");
    setIsSubmitting(true);

    try {
      // Validate required fields for add/edit
      if (
        (mode === "add" || mode === "edit") &&
        !patientData.patient_name.trim()
      ) {
        throw new Error("Patient name is required");
      }

      // Call onSuccess with the data
      onSuccess({
        ...patientData,
        mode: mode,
      });
      onClose();
    } catch (error) {
      setModalError(error.message || `Failed to ${mode} patient`);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleFileUpload = (files) => {
    const file = files[0];
    if (file && file.type === "text/csv") {
      setCsvFile(file);
      setModalError("");
    } else {
      setModalError("Please upload a valid CSV file");
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    setIsDragOver(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    setIsDragOver(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragOver(false);
    const files = Array.from(e.dataTransfer.files);
    handleFileUpload(files);
  };

  const handleFileInputChange = (e) => {
    const files = Array.from(e.target.files);
    handleFileUpload(files);
  };

  const handleUploadAndCreate = async () => {
    if (!csvFile || !currentWorkplaceId) {
      setModalError("Please select a CSV file to upload");
      return;
    }

    setIsUploading(true);
    setModalError("");
    setUploadResults(null);

    try {
      const response = await bulkUploadPatients(currentWorkplaceId, csvFile);
      const results = response.data;

      setUploadResults(results);
      setShowUploadResults(true);

      // If there were successful uploads, refresh the patient list
      if (results.successful > 0) {
        onSuccess({
          mode: "bulk-upload",
          results: results,
        });
      }

      // Clear the file after successful upload
      setCsvFile(null);
    } catch (error) {
      console.error("CSV upload error:", error);
      setModalError(
        error.response?.data?.error ||
          error.response?.data?.file?.[0] ||
          "Failed to upload CSV file. Please check the file format and try again.",
      );
    } finally {
      setIsUploading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="modal-overlay">
      <div
        className={`modal-content ${mode === "add" ? "modal-large" : "modal-medium"}`}
      >
        <button className="modal-close-button" onClick={onClose}>
          &times;
        </button>

        <div className="modal-body">
          <h2 className="text-xl font-semibold mb-4 text-gray-800">
            {mode === "edit" ? "Edit Patient" : "Add Patient"}
          </h2>

          {modalError && (
            <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-md">
              <p className="text-red-600 text-sm font-medium">{modalError}</p>
            </div>
          )}

          {/* Upload Results - Moved to top for better visibility */}
          {showUploadResults && uploadResults && (
            <div className="mb-4 p-4 border rounded-lg bg-gray-50">
              <div className="flex items-center mb-2">
                {uploadResults.successful > 0 ? (
                  <CheckCircle className="w-5 h-5 text-green-500 mr-2" />
                ) : (
                  <AlertCircle className="w-5 h-5 text-yellow-500 mr-2" />
                )}
                <h4 className="font-medium text-gray-900">Upload Results</h4>
              </div>

              <div className="text-sm text-gray-600 space-y-1">
                <p>Total rows processed: {uploadResults.total_rows}</p>
                <p className="text-green-600">
                  Successfully created: {uploadResults.successful}
                </p>
                {uploadResults.failed > 0 && (
                  <p className="text-red-600">Failed: {uploadResults.failed}</p>
                )}
              </div>

              {uploadResults.errors && uploadResults.errors.length > 0 && (
                <div className="mt-3">
                  <p className="text-sm font-medium text-red-600 mb-2">
                    Errors:
                  </p>
                  <div className="max-h-32 overflow-y-auto text-xs text-red-600 space-y-1">
                    {uploadResults.errors.map((error, index) => (
                      <div key={index} className="p-2 bg-red-50 rounded border">
                        <p>
                          <strong>Row {error.row}:</strong>{" "}
                          {error.patient_name || error.patient_id}
                        </p>
                        <ul className="list-disc list-inside ml-2">
                          {error.errors.map((err, errIndex) => (
                            <li key={errIndex}>{err}</li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={() => setShowUploadResults(false)}
                className="mt-3 text-xs text-gray-500 hover:text-gray-700"
              >
                <X className="w-3 h-3 inline mr-1" />
                Close Results
              </button>
            </div>
          )}

          <div
            className={`grid gap-8 ${mode === "add" ? "grid-cols-2" : "grid-cols-1"}`}
          >
            {/* Left Column - Individual Patient Form */}
            <div>
              {/* Find Patient Section - Only show in Add mode */}
              {mode === "add" && (
                <div className="mb-6 search-container">
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Find Patient
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:ring-teal-500 focus:border-teal-500"
                      placeholder="Start typing a name to find..."
                    />
                    {isSearching && (
                      <div className="absolute right-3 top-2">
                        <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-teal-500"></div>
                      </div>
                    )}

                    {/* Search Results Dropdown */}
                    {showSearchResults && searchResults.length > 0 && (
                      <div className="absolute z-20 w-full mt-1 bg-white border border-gray-300 rounded-md shadow-lg max-h-60 overflow-y-auto">
                        {searchResults.map((patient) => (
                          <div
                            key={patient.id}
                            onClick={() => handleSelectPatient(patient)}
                            className="px-3 py-2 hover:bg-teal-50 cursor-pointer border-b border-gray-100 last:border-b-0"
                          >
                            <div className="flex justify-between items-center">
                              <div>
                                <p className="text-sm font-medium text-gray-900">
                                  {patient.patient_name}
                                </p>
                                <p className="text-xs text-gray-500">
                                  ID: {patient.patient_id}
                                </p>
                              </div>
                              <div className="text-xs text-gray-400">
                                {patient.email && <p>{patient.email}</p>}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* No Results Message */}
                    {showSearchResults &&
                      searchResults.length === 0 &&
                      searchTerm.trim() &&
                      !isSearching && (
                        <div className="absolute z-20 w-full mt-1 bg-white border border-gray-300 rounded-md shadow-lg p-3">
                          <p className="text-sm text-gray-500 text-center">
                            No patients found matching "{searchTerm}"
                          </p>
                        </div>
                      )}
                  </div>
                </div>
              )}

              {/* Individual Patient Form */}
              <form onSubmit={handleSubmit}>
                <div className="space-y-4">
                  <div>
                    <label
                      htmlFor="patient_id"
                      className="block text-sm font-medium text-gray-700 mb-1"
                    >
                      Patient ID
                    </label>
                    <input
                      type="text"
                      name="patient_id"
                      id="patient_id"
                      value={patientData.patient_id}
                      onChange={handleInputChange}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:ring-teal-500 focus:border-teal-500"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="patient_name"
                      className="block text-sm font-medium text-gray-700 mb-1"
                    >
                      Patient Name
                    </label>
                    <input
                      type="text"
                      name="patient_name"
                      id="patient_name"
                      value={patientData.patient_name}
                      onChange={handleInputChange}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:ring-teal-500 focus:border-teal-500"
                      required
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="email"
                      className="block text-sm font-medium text-gray-700 mb-1"
                    >
                      Email Address
                    </label>
                    <input
                      type="email"
                      name="email"
                      id="email"
                      value={patientData.email}
                      onChange={handleInputChange}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:ring-teal-500 focus:border-teal-500"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="gender"
                      className="block text-sm font-medium text-gray-700 mb-1"
                    >
                      Gender
                    </label>
                    <div className="relative gender-dropdown">
                      <button
                        type="button"
                        onClick={() =>
                          setIsGenderDropdownOpen(!isGenderDropdownOpen)
                        }
                        className={`w-full px-3 py-2 border border-gray-300 text-sm focus:ring-teal-500 focus:border-teal-500 bg-white text-left flex justify-between items-center ${
                          isGenderDropdownOpen
                            ? "rounded-t-xl border-b-0"
                            : "rounded-xl"
                        }`}
                      >
                        <span>
                          {patientData.gender === "MALE"
                            ? "Male"
                            : patientData.gender === "FEMALE"
                              ? "Female"
                              : patientData.gender === "OTHER"
                                ? "Other"
                                : patientData.gender === "PREFER_NOT_TO_SAY"
                                  ? "Prefer not to say"
                                  : "Select Gender"}
                        </span>
                        <svg
                          className="w-4 h-4 text-gray-400"
                          fill="none"
                          stroke="currentColor"
                          viewBox="0 0 24 24"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M19 9l-7 7-7-7"
                          />
                        </svg>
                      </button>

                      {isGenderDropdownOpen && (
                        <div className="absolute z-10 w-full bg-white border border-gray-300 border-t-0 rounded-b-xl shadow-lg">
                          <div
                            className="px-3 py-2 text-sm cursor-pointer hover:bg-teal-600 hover:text-white"
                            onClick={() => {
                              handleInputChange({
                                target: { name: "gender", value: "MALE" },
                              });
                              setIsGenderDropdownOpen(false);
                            }}
                          >
                            Male
                          </div>
                          <div
                            className="px-3 py-2 text-sm cursor-pointer hover:bg-teal-600 hover:text-white"
                            onClick={() => {
                              handleInputChange({
                                target: { name: "gender", value: "FEMALE" },
                              });
                              setIsGenderDropdownOpen(false);
                            }}
                          >
                            Female
                          </div>
                          <div
                            className="px-3 py-2 text-sm cursor-pointer hover:bg-teal-600 hover:text-white"
                            onClick={() => {
                              handleInputChange({
                                target: { name: "gender", value: "OTHER" },
                              });
                              setIsGenderDropdownOpen(false);
                            }}
                          >
                            Other
                          </div>
                          <div
                            className="px-3 py-2 text-sm cursor-pointer hover:bg-teal-600 hover:text-white rounded-b-xl"
                            onClick={() => {
                              handleInputChange({
                                target: {
                                  name: "gender",
                                  value: "PREFER_NOT_TO_SAY",
                                },
                              });
                              setIsGenderDropdownOpen(false);
                            }}
                          >
                            Prefer not to say
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="date_of_birth"
                      className="block text-sm font-medium text-gray-700 mb-1"
                    >
                      Date of Birth
                    </label>
                    <div className="relative">
                      <DatePicker
                        selected={
                          patientData.date_of_birth
                            ? new Date(patientData.date_of_birth)
                            : null
                        }
                        onChange={handleDateChange}
                        dateFormat="dd/MM/yyyy"
                        placeholderText="DD/MM/YYYY "
                        maxDate={new Date()}
                        showYearDropdown
                        showMonthDropdown
                        yearDropdownItemNumber={100}
                        scrollableYearDropdown
                        className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500 hover:border-gray-400 transition-colors"
                        calendarClassName="modern-datepicker"
                        popperClassName="datepicker-popper"
                        wrapperClassName="w-full"
                      />
                      <Calendar className="absolute right-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400 pointer-events-none" />
                    </div>
                  </div>
                </div>
              </form>
            </div>

            {/* Right Column - Bulk Upload - Only show in Add mode */}
            {mode === "add" && (
              <div>
                <h3 className="text-lg font-medium text-gray-800 mb-4">
                  Or Upload a List
                </h3>

                <div className="mb-4">
                  <p className="text-sm text-gray-600 mb-2">
                    Upload a CSV file with patient information. Required fields:
                    patient_name, patient_id. Optional: email, date_of_birth,
                    gender
                  </p>
                  <p className="text-xs text-gray-500">
                    CSV format: patient_id, patient_name, email, date_of_birth
                    (DD/MM/YYYY), gender, year_of_birth
                  </p>
                </div>

                {/* File Upload Area */}
                <div
                  className={`border-2 border-dashed rounded-lg p-8 text-center transition-colors ${
                    isDragOver
                      ? "border-teal-500 bg-teal-50"
                      : "border-gray-300 bg-gray-50"
                  }`}
                  onDragOver={handleDragOver}
                  onDragLeave={handleDragLeave}
                  onDrop={handleDrop}
                >
                  <Upload className="mx-auto h-12 w-12 text-gray-400 mb-4" />
                  <p className="text-sm text-gray-600 mb-2">
                    <span className="text-blue-600 cursor-pointer hover:underline">
                      Upload
                    </span>{" "}
                    or drag & drop
                  </p>
                  <input
                    type="file"
                    accept=".csv"
                    onChange={handleFileInputChange}
                    className="hidden"
                    id="csv-upload"
                  />
                  <label
                    htmlFor="csv-upload"
                    className="text-blue-600 cursor-pointer hover:underline"
                  >
                    Choose file
                  </label>
                  {csvFile && (
                    <p className="text-sm text-green-600 mt-2">
                      Selected: {csvFile.name}
                    </p>
                  )}
                </div>

                {/* Upload Button */}
                <button
                  type="button"
                  onClick={handleUploadAndCreate}
                  disabled={!csvFile || isUploading}
                  className="w-full mt-4 px-4 py-2 text-sm font-medium text-white bg-teal-600 rounded-md hover:bg-teal-700 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isUploading ? "Uploading..." : "Upload Patients"}
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="modal-footer flex justify-between items-center gap-3 pt-4 border-t border-gray-200">
          {mode === "edit" && (
            <button
              type="button"
              onClick={() => setShowDeleteConfirm(true)}
              className="px-4 py-2 text-sm font-medium text-white bg-red-600 border border-transparent rounded-md hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-red-500 disabled:opacity-50"
              disabled={isSubmitting}
            >
              Delete Patient
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-teal-500"
            disabled={isSubmitting}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            className="px-4 py-2 text-sm font-medium text-white bg-teal-600 border border-transparent rounded-md hover:bg-teal-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-teal-500 disabled:opacity-50"
            disabled={isSubmitting}
          >
            {isSubmitting
              ? mode === "add"
                ? "Adding..."
                : "Updating..."
              : mode === "add"
                ? "Add Patient"
                : "Update Patient"}
          </button>
        </div>
        {/* Confirm Delete Modal */}
        <AlertModal
          isOpen={showDeleteConfirm}
          onClose={() => setShowDeleteConfirm(false)}
          title="Delete Patient"
          message="Are you sure you want to permanently delete this patient from the workplace? This action cannot be undone."
          type="error"
          confirmText={isSubmitting ? "Deleting..." : "Delete"}
          cancelText="Cancel"
          onConfirm={async () => {
            if (!patient || !patient.id) return;
            try {
              setIsSubmitting(true);
              if (typeof onDelete === "function") {
                const workplaceId =
                  patient?.workplace && typeof patient.workplace === "object"
                    ? patient.workplace.id
                    : patient?.workplace;
                await onDelete({ id: patient.id, workplace: workplaceId });
              }
            } catch {
              // Dashboard handles toast
            } finally {
              setIsSubmitting(false);
              setShowDeleteConfirm(false);
            }
          }}
        />
      </div>
    </div>
  );
};

export default PatientModal;
