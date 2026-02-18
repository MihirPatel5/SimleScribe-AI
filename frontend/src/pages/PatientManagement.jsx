import React, { useState, useEffect, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
  getWorkplacePatients,
  createPatient,
  findPatient,
  updatePatient,
  getUserProfile,
  bulkUploadPatients,
} from "../api";
import api from "../api";
import { ArrowLeft, Search, Upload, Calendar } from "lucide-react";
import DatePicker from "react-datepicker";
import "react-datepicker/dist/react-datepicker.css";
import "../styles/datepicker.css";

export default function PatientManagement() {
  const { workplaceId } = useParams();
  const navigate = useNavigate();

  // Data state
  const [workplace, setWorkplace] = useState(null);
  const [patients, setPatients] = useState([]);
  const [allPatients, setAllPatients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // UI state
  const [isFindModalOpen, setFindModalOpen] = useState(false);
  const [isAddModalOpen, setAddModalOpen] = useState(false);
  const [isEditModalOpen, setEditModalOpen] = useState(false);
  const [editingPatient, setEditingPatient] = useState(null);
  const [user, setUser] = useState(null);

  // Form state
  const [findForm, setFindForm] = useState({ searchTerm: "" });
  const [addForm, setAddForm] = useState({
    patient_name: "",
    patient_id: "",
    email: "",
    date_of_birth: "",
    year_of_birth: "",
    gender: "MALE",
  });
  const [searchResults, setSearchResults] = useState(null); // Used only to signal if a search was attempted
  const [addPatientError, setAddPatientError] = useState("");

  // CSV Upload state
  const [csvFile, setCsvFile] = useState(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadResults, setUploadResults] = useState(null);
  const [showUploadResults, setShowUploadResults] = useState(false);

  const fetchWorkplaceAndPatients = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError("");
    try {
      const [workplaceRes, patientsRes] = await Promise.all([
        api.get(`/api/workplaces/${workplaceId}/`),
        getWorkplacePatients(workplaceId),
      ]);
      setWorkplace(workplaceRes.data);
      setPatients(patientsRes.data.results || patientsRes.data);
      setAllPatients(patientsRes.data.results || patientsRes.data);
    } catch (err) {
      console.error("Failed to fetch data:", err);
      if (
        err.response &&
        err.response.data &&
        err.response.data.detail &&
        err.response.data.detail.includes(
          "Workplace access requires security verification",
        )
      ) {
        if (user && user.is_staff) {
          setError("Admin access denied. Please check backend permissions.");
        } else {
          setError("please verify the workplace to access the data");
        }
      } else {
        setError(
          "Failed to load patient data. You might not have access to this workplace.",
        );
        if (
          err.response &&
          (err.response.status === 401 || err.response.status === 403)
        ) {
          navigate("/dashboard");
        }
      }
    } finally {
      setLoading(false);
    }
  }, [workplaceId, navigate, user]);

  // Separate function to refresh only patient data without loading state
  const refreshPatientList = useCallback(async () => {
    if (!user || !workplaceId) return;
    try {
      const patientsRes = await getWorkplacePatients(workplaceId);
      const newPatients = patientsRes.data.results || patientsRes.data;
      setPatients(newPatients);
      setAllPatients(newPatients);
    } catch (err) {
      console.error("Failed to refresh patient list:", err);
      // Don't set error state here to avoid disrupting the UI
    }
  }, [workplaceId, user]);

  useEffect(() => {
    const fetchUser = async () => {
      try {
        const res = await getUserProfile();
        setUser(res.data);
      } catch (error) {
        console.error("Failed to fetch user profile:", error);
        setLoading(false);
        setError("Failed to load user profile. Please try logging in again.");
      }
    };
    fetchUser();
  }, []);

  useEffect(() => {
    if (user) {
      fetchWorkplaceAndPatients();
    }
  }, [user, fetchWorkplaceAndPatients]);

  // --- Modal Controls ---
  const openFindModal = () => setFindModalOpen(true);
  const closeFindModal = () => {
    setFindModalOpen(false);
    setSearchResults(null);
    setFindForm({ searchTerm: "" });
  };
  ``;
  const openAddModal = () => setAddModalOpen(true);
  const closeAddModal = () => {
    setAddModalOpen(false);
    setAddForm({
      patient_name: "",
      patient_id: "",
      email: "",
      year_of_birth: "",
      gender: "MALE",
    });
    setAddPatientError("");
    setCsvFile(null);
    setUploadResults(null);
    setShowUploadResults(false);
  };

  const openEditModal = (patient) => {
    setEditingPatient(patient);
    setEditModalOpen(true);
  };

  const closeEditModal = () => {
    setEditModalOpen(false);
    setEditingPatient(null);
  };

  // --- Form Handlers ---
  const handleFindPatient = async (e) => {
    e.preventDefault();
    const searchTerm = findForm.searchTerm.trim();
    if (!searchTerm) return;

    try {
      // Extract actual workplace_id from composite ID if needed (e.g., "33_1" -> 1)
      let actualWorkplaceId = workplaceId;
      if (typeof workplaceId === "string" && workplaceId.includes("_")) {
        const parts = workplaceId.split("_");
        if (parts.length >= 2) {
          actualWorkplaceId = parseInt(parts[parts.length - 1], 10);
        }
      }
      const response = await findPatient(actualWorkplaceId, searchTerm);
      if (response.data.length > 0) {
        setPatients(response.data);
        closeFindModal();
      } else {
        setSearchResults([]); // Set to empty array to signify 'not found'
      }
    } catch (error) {
      console.error("Failed to find patient:", error);
      setSearchResults([]);
    }
  };

  const handleOpenAddFormFromFind = () => {
    const searchTerm = findForm.searchTerm;
    closeFindModal();
    openAddModal();
    setAddForm({ patient_name: searchTerm, patient_id: "", email: "" });
  };

  const handleEditFormChange = (e) => {
    const { name, value } = e.target;
    setEditingPatient({ ...editingPatient, [name]: value });
  };

  const handleAddDateChange = (date) => {
    if (date) {
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, "0");
      const day = String(date.getDate()).padStart(2, "0");
      const formatted = `${year}-${month}-${day}`; // YYYY-MM-DD in local time

      const today = new Date();
      let age = today.getFullYear() - date.getFullYear();
      const monthDiff = today.getMonth() - date.getMonth();
      if (
        monthDiff < 0 ||
        (monthDiff === 0 && today.getDate() < date.getDate())
      ) {
        age--;
      }

      setAddForm({
        ...addForm,
        date_of_birth: formatted,
        year_of_birth: year,
        age: age,
      });
    } else {
      setAddForm({
        ...addForm,
        date_of_birth: "",
        year_of_birth: "",
        age: "",
      });
    }
  };

  const handleEditDateChange = (date) => {
    if (date) {
      const today = new Date();
      let age = today.getFullYear() - date.getFullYear();
      const monthDiff = today.getMonth() - date.getMonth();
      if (
        monthDiff < 0 ||
        (monthDiff === 0 && today.getDate() < date.getDate())
      ) {
        age--;
      }

      setEditingPatient({
        ...editingPatient,
        date_of_birth: date.toISOString().split("T")[0],
        year_of_birth: date.getFullYear(),
        age: age,
      });
    } else {
      setEditingPatient({
        ...editingPatient,
        date_of_birth: "",
        year_of_birth: "",
        age: "",
      });
    }
  };

  const handleUpdatePatient = async (e) => {
    e.preventDefault();
    if (!editingPatient) return;

    try {
      // Extract actual workplace_id from composite ID if needed (e.g., "4_5" -> 5)
      let actualWorkplaceId = workplaceId;
      if (typeof workplaceId === "string" && workplaceId.includes("_")) {
        const parts = workplaceId.split("_");
        if (parts.length >= 2) {
          actualWorkplaceId = parseInt(parts[parts.length - 1], 10);
        }
      }
      const response = await updatePatient(
        actualWorkplaceId,
        editingPatient.id,
        editingPatient,
      );
      // Refresh the patient list to ensure we have the latest data
      await refreshPatientList();
      closeEditModal();
    } catch (err) {
      console.error("Failed to update patient:", err);
    }
  };

  const handleAddPatient = async (e) => {
    e.preventDefault();
    setAddPatientError("");
    try {
      // Extract actual workplace_id from composite ID if needed (e.g., "4_5" -> 5)
      let actualWorkplaceId = workplaceId;
      if (typeof workplaceId === "string" && workplaceId.includes("_")) {
        const parts = workplaceId.split("_");
        if (parts.length >= 2) {
          actualWorkplaceId = parseInt(parts[parts.length - 1], 10);
        }
      }
      const newPatientData = { ...addForm };
      const response = await createPatient(actualWorkplaceId, newPatientData);
      const newPatient = response.data;

      // Refresh the patient list to ensure we have the latest data
      await refreshPatientList();
      closeAddModal();
    } catch (err) {
      console.error("Failed to add patient:", err);
      if (err.response && err.response.data) {
        // Handle duplicate patient ID error
        if (
          err.response.data.patient_id &&
          err.response.data.patient_id.includes("already exists")
        ) {
          setAddPatientError(
            "This Patient ID already exists. Please use a different ID.",
          );
        } else if (
          err.response.data.detail &&
          err.response.data.detail.includes("UNIQUE constraint failed")
        ) {
          setAddPatientError(
            "This Patient ID already exists. Please use a different ID.",
          );
        } else if (err.response.data.non_field_errors) {
          setAddPatientError(err.response.data.non_field_errors[0]);
        } else {
          setAddPatientError(
            "Failed to add patient. Please check your input and try again.",
          );
        }
      } else {
        setAddPatientError("Failed to add patient. Please try again.");
      }
    }
  };

  // CSV Upload handlers
  const handleFileInputChange = (e) => {
    const file = e.target.files[0];
    if (file && file.type === "text/csv") {
      setCsvFile(file);
      setAddPatientError("");
    } else {
      setAddPatientError("Please upload a valid CSV file");
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDragEnter = (e) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    const files = e.dataTransfer.files;
    if (files.length > 0) {
      handleFileUpload(files);
    }
  };

  const handleFileUpload = (files) => {
    const file = files[0];
    if (file && file.type === "text/csv") {
      setCsvFile(file);
      setAddPatientError("");
    } else {
      setAddPatientError("Please upload a valid CSV file");
    }
  };

  const handleUploadAndCreate = async () => {
    if (!csvFile || !workplaceId) {
      setAddPatientError("Please select a CSV file to upload");
      return;
    }

    setIsUploading(true);
    setAddPatientError("");
    setUploadResults(null);

    try {
      // Extract actual workplace_id from composite ID if needed (e.g., "4_5" -> 5)
      let actualWorkplaceId = workplaceId;
      if (typeof workplaceId === "string" && workplaceId.includes("_")) {
        const parts = workplaceId.split("_");
        if (parts.length >= 2) {
          actualWorkplaceId = parseInt(parts[parts.length - 1], 10);
        }
      }
      const response = await bulkUploadPatients(actualWorkplaceId, csvFile);
      const results = response.data;

      setUploadResults(results);
      setShowUploadResults(true);

      // If there were successful uploads, refresh the patient list
      if (results.successful > 0) {
        // Refresh only the patient list without loading state to avoid UI disruption
        await refreshPatientList();
      }

      // Clear the file after successful upload
      setCsvFile(null);
    } catch (error) {
      console.error("CSV upload error:", error);
      setAddPatientError(
        error.response?.data?.error ||
          error.response?.data?.file?.[0] ||
          "Failed to upload CSV file. Please check the file format and try again.",
      );
    } finally {
      setIsUploading(false);
    }
  };

  if (loading)
    return (
      <div className="flex justify-center items-center min-h-screen bg-gray-100">
        <div className="text-lg font-semibold text-gray-600">Loading...</div>
      </div>
    );

  return (
    <div className="bg-gray-50 min-h-screen p-4 sm:p-6 lg:p-8">
      <h1 className="text-3xl font-bold text-center text-gray-800 mb-8">
        Patient Dashboard
      </h1>
      <div className="bg-white rounded-lg shadow-lg p-6 max-w-7xl mx-auto">
        {/* Breadcrumb Navigation */}
        <nav className="mb-6">
          <ul className="flex items-center gap-4 text-sm text-gray-500">
            <li>
              <a href="/dashboard" className="text-teal-600 hover:underline">
                Dashboard
              </a>
            </li>
            <li className="select-none">•</li>
            <li>
              <span className="font-semibold text-teal-600">Patients</span>
            </li>
            <li className="select-none">•</li>
            <li>
              <a href="#" className="text-teal-600 hover:underline">
                Settings
              </a>
            </li>
          </ul>
        </nav>

        {/* Header */}
        <header className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-6">
          <div>
            <h2 className="text-2xl font-bold text-gray-800">
              Patients at {workplace?.name}
            </h2>
            <p className="text-sm text-gray-500 mt-1">
              View and manage patient records.
            </p>
          </div>
          <div className="flex items-center gap-2 mt-4 sm:mt-0">
            <button
              onClick={() => navigate(-1)}
              className="flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-700 shadow-sm hover:bg-gray-50"
            >
              <ArrowLeft className="h-4 w-4" />
              Back
            </button>
            {allPatients.length > patients.length && (
              <button
                onClick={() => setPatients(allPatients)}
                className="flex items-center gap-x-2 rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-700 shadow-sm hover:bg-gray-50"
              >
                Clear Search
              </button>
            )}
            <button
              onClick={openFindModal}
              className="flex items-center gap-1.5 rounded-md bg-teal-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-teal-700"
            >
              <Search className="h-4 w-4" />
              Find or Add Patient
            </button>
          </div>
        </header>

        {/* Patient Table */}
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th
                  scope="col"
                  className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider"
                >
                  Patient Name
                </th>
                <th
                  scope="col"
                  className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider"
                >
                  Patient ID
                </th>
                <th
                  scope="col"
                  className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider"
                >
                  Age
                </th>
                <th
                  scope="col"
                  className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider"
                >
                  Gender
                </th>
                <th
                  scope="col"
                  className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider"
                >
                  Email
                </th>
                <th
                  scope="col"
                  className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider"
                >
                  Last Visit
                </th>
                <th
                  scope="col"
                  className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider"
                >
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {error ? (
                <tr>
                  <td colSpan="7" className="text-center py-16">
                    <p className="text-red-600 font-semibold">{error}</p>
                  </td>
                </tr>
              ) : patients.length > 0 ? (
                patients.map((patient) => (
                  <tr key={patient.id}>
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                      {patient.patient_name}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {patient.patient_id}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {patient.age}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {patient.gender}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {patient.email}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {patient.last_visit}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium space-x-4">
                      <button
                        onClick={() =>
                          navigate(
                            `/workplace/${workplaceId}/patient/${patient.id}/new-note`,
                          )
                        }
                        className="text-teal-600 hover:text-teal-800 font-semibold"
                      >
                        Start New Note
                      </button>
                      <button
                        onClick={() => openEditModal(patient)}
                        className="text-blue-600 hover:text-blue-800 font-semibold"
                      >
                        Edit
                      </button>
                      <a
                        href="#"
                        className="text-blue-600 hover:text-blue-800 font-semibold"
                      >
                        View History
                      </a>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="7" className="text-center py-16 text-gray-500">
                    <h3 className="text-lg font-semibold">No Patients Found</h3>
                    <p className="mt-1">
                      Click "Find or Add Patient" to begin.
                    </p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modals remain unchanged below this line */}
      {isFindModalOpen && (
        <div
          className="fixed inset-0 bg-gray-900 bg-opacity-70 flex items-center justify-center p-4 z-50"
          onClick={closeFindModal}
        >
          <div
            className="bg-white rounded-xl shadow-2xl p-8 sm:p-10 max-w-lg w-full relative"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={closeFindModal}
              className="absolute top-4 right-4 text-gray-400 hover:text-gray-600"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="h-6 w-6"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  d="M6 18L18 6M6 6l12 12"
                />
              </svg>
            </button>
            <h2 className="text-2xl sm:text-3xl font-bold text-gray-800">
              Find a Patient
            </h2>
            <p className="text-gray-500 mt-1 mb-8">
              Search for an existing patient record.
            </p>
            <form onSubmit={handleFindPatient}>
              <div>
                <label
                  htmlFor="search-term"
                  className="block text-sm font-semibold text-gray-700 mb-1"
                >
                  Search by Name or ID
                </label>
                <input
                  type="text"
                  id="search-term"
                  value={findForm.searchTerm}
                  onChange={(e) => setFindForm({ searchTerm: e.target.value })}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
                  placeholder="Enter patient name or ID"
                  required
                />
              </div>
              <div className="mt-8">
                <button
                  onClick={handleFindPatient}
                  type="submit"
                  className="w-full bg-teal-500 hover:bg-teal-600 text-white font-semibold py-3 px-6 rounded-lg shadow-sm"
                >
                  Find Patient
                </button>
              </div>
            </form>

            {loading ? (
              <div className="text-center py-10">
                <p className="text-gray-500">Loading patients...</p>
              </div>
            ) : error ? (
              <div className="text-center py-10">
                <p className="text-red-500 font-semibold">{error}</p>
              </div>
            ) : (
              searchResults &&
              searchResults.length === 0 && (
                <div className="mt-6 text-center">
                  <p className="text-red-600 font-semibold">
                    Patient not found.
                  </p>
                  <button
                    onClick={handleOpenAddFormFromFind}
                    className="mt-4 bg-gray-800 hover:bg-gray-900 text-white font-semibold py-3 px-6 rounded-lg"
                  >
                    Add as New Patient
                  </button>
                </div>
              )
            )}
          </div>
        </div>
      )}

      {isAddModalOpen && (
        <div
          className="fixed inset-0 bg-gray-900 bg-opacity-70 flex items-center justify-center p-4 z-50"
          onClick={closeAddModal}
        >
          <div
            className="bg-white rounded-xl shadow-2xl p-8 sm:p-10 max-w-lg w-full relative"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={closeAddModal}
              className="absolute top-4 right-4 text-gray-400 hover:text-gray-600"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="h-6 w-6"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  d="M6 18L18 6M6 6l12 12"
                />
              </svg>
            </button>
            <h2 className="text-2xl sm:text-3xl font-bold text-gray-800">
              Add Patient
            </h2>
            <p className="text-gray-500 mt-1 mb-8">
              Enter the patient's details below or upload a CSV file.
            </p>

            {/* Upload Results */}
            {showUploadResults && uploadResults && (
              <div className="mb-6 p-4 bg-green-50 border border-green-200 rounded-lg">
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-lg font-semibold text-green-800">
                    Upload Results
                  </h3>
                  <button
                    onClick={() => setShowUploadResults(false)}
                    className="text-green-600 hover:text-green-800"
                  >
                    × Close Results
                  </button>
                </div>
                <div className="text-sm text-green-700">
                  <p>Total rows processed: {uploadResults.total || 0}</p>
                  <p className="text-green-600 font-medium">
                    Successfully created: {uploadResults.successful || 0}
                  </p>
                  {uploadResults.failed > 0 && (
                    <p className="text-red-600">
                      Failed: {uploadResults.failed || 0}
                    </p>
                  )}
                </div>
              </div>
            )}
            <form onSubmit={handleAddPatient}>
              {addPatientError && (
                <div className="mb-4 p-3 bg-red-100 border border-red-400 text-red-700 rounded-lg">
                  <p className="text-sm font-medium">{addPatientError}</p>
                </div>
              )}
              <div className="space-y-6">
                <div>
                  <label
                    htmlFor="patient_name"
                    className="block text-sm font-semibold text-gray-700 mb-1"
                  >
                    Patient Name
                  </label>
                  <input
                    type="text"
                    id="patient_name"
                    value={addForm.patient_name}
                    onChange={(e) =>
                      setAddForm({ ...addForm, patient_name: e.target.value })
                    }
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
                    placeholder="First name only to de-identify coms emails"
                    required
                  />
                </div>
                <div>
                  <label
                    htmlFor="patient_id"
                    className="block text-sm font-semibold text-gray-700 mb-1"
                  >
                    Patient ID
                  </label>
                  <input
                    type="text"
                    id="patient_id"
                    value={addForm.patient_id}
                    onChange={(e) =>
                      setAddForm({ ...addForm, patient_id: e.target.value })
                    }
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
                    placeholder="Patient file number in practice management software"
                    required
                  />
                </div>
                <div>
                  <label
                    htmlFor="email"
                    className="block text-sm font-semibold text-gray-700 mb-1"
                  >
                    Email
                  </label>
                  <input
                    type="email"
                    id="email"
                    value={addForm.email}
                    onChange={(e) =>
                      setAddForm({ ...addForm, email: e.target.value })
                    }
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
                    placeholder="patient@example.com"
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="date_of_birth"
                      className="block text-sm font-semibold text-gray-700 mb-1"
                    >
                      Date of Birth
                    </label>
                    <div className="relative">
                      <DatePicker
                        selected={
                          addForm.date_of_birth
                            ? new Date(addForm.date_of_birth)
                            : null
                        }
                        onChange={handleAddDateChange}
                        dateFormat="dd/MM/yyyy"
                        placeholderText="DD/MM/YYYY "
                        maxDate={new Date()}
                        showYearDropdown
                        showMonthDropdown
                        yearDropdownItemNumber={100}
                        scrollableYearDropdown
                        className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500 hover:border-gray-400 transition-colors"
                        calendarClassName="modern-datepicker"
                        popperClassName="datepicker-popper"
                        wrapperClassName="w-full"
                      />
                      <Calendar className="absolute right-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400 pointer-events-none" />
                    </div>
                  </div>
                  <div>
                    <label
                      htmlFor="age"
                      className="block text-sm font-semibold text-gray-700 mb-1"
                    >
                      Age
                    </label>
                    <input
                      type="number"
                      id="age"
                      value={
                        addForm.date_of_birth
                          ? (() => {
                              const birthDate = new Date(addForm.date_of_birth);
                              const today = new Date();
                              let age =
                                today.getFullYear() - birthDate.getFullYear();
                              const monthDiff =
                                today.getMonth() - birthDate.getMonth();
                              if (
                                monthDiff < 0 ||
                                (monthDiff === 0 &&
                                  today.getDate() < birthDate.getDate())
                              ) {
                                age--;
                              }
                              return age;
                            })()
                          : addForm.year_of_birth
                            ? new Date().getFullYear() - addForm.year_of_birth
                            : ""
                      }
                      className="w-full px-4 py-3 border border-gray-300 rounded-lg bg-gray-100 cursor-not-allowed"
                      disabled
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">
                    Gender
                  </label>
                  <div className="flex items-center space-x-6">
                    <label className="flex items-center cursor-pointer">
                      <input
                        type="radio"
                        name="gender"
                        value="MALE"
                        checked={addForm.gender === "MALE"}
                        onChange={(e) =>
                          setAddForm({ ...addForm, gender: e.target.value })
                        }
                        className="h-4 w-4 text-teal-600 border-gray-300 focus:ring-teal-500"
                      />
                      <span className="ml-2 text-gray-700">Male</span>
                    </label>
                    <label className="flex items-center cursor-pointer">
                      <input
                        type="radio"
                        name="gender"
                        value="FEMALE"
                        checked={addForm.gender === "FEMALE"}
                        onChange={(e) =>
                          setAddForm({ ...addForm, gender: e.target.value })
                        }
                        className="h-4 w-4 text-teal-600 border-gray-300 focus:ring-teal-500"
                      />
                      <span className="ml-2 text-gray-700">Female</span>
                    </label>
                  </div>
                </div>
              </div>
              <div className="mt-8">
                <button
                  type="submit"
                  className="w-full bg-teal-500 hover:bg-teal-600 text-white font-semibold py-3 px-6 rounded-lg shadow-sm"
                >
                  Add Patient
                </button>
              </div>
            </form>

            {/* CSV Upload Section */}
            <div className="mt-8 pt-6 border-t border-gray-200">
              <h3 className="text-lg font-semibold text-gray-800 mb-4">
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
              <div
                className="border-2 border-dashed border-gray-300 rounded-lg p-6 text-center cursor-pointer hover:border-teal-500 transition-colors"
                onDragOver={handleDragOver}
                onDragEnter={handleDragEnter}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                onClick={() => document.getElementById("csv-upload").click()}
              >
                <Upload className="mx-auto h-8 w-8 text-gray-400 mb-2" />
                <p className="text-sm text-gray-600">
                  {csvFile ? csvFile.name : "Upload or drag & drop"}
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
              <button
                type="button"
                onClick={handleUploadAndCreate}
                disabled={!csvFile || isUploading}
                className="w-full mt-4 px-4 py-2 text-sm font-medium text-white bg-teal-600 rounded-md hover:bg-teal-700 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isUploading ? "Uploading..." : "Upload Patients"}
              </button>
            </div>
          </div>
        </div>
      )}

      {isEditModalOpen && editingPatient && (
        <div
          className="fixed inset-0 bg-gray-900 bg-opacity-70 flex items-center justify-center p-4 z-50"
          onClick={closeEditModal}
        >
          <div
            className="bg-white rounded-xl shadow-2xl p-8 sm:p-10 max-w-lg w-full relative"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={closeEditModal}
              className="absolute top-4 right-4 text-gray-400 hover:text-gray-600"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="h-6 w-6"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  d="M6 18L18 6M6 6l12 12"
                />
              </svg>
            </button>
            <h2 className="text-2xl sm:text-3xl font-bold text-gray-800">
              Edit Patient
            </h2>
            <p className="text-gray-500 mt-1 mb-8">
              Update the patient's details below.
            </p>
            <form onSubmit={handleUpdatePatient}>
              <div className="space-y-6">
                <div>
                  <label
                    htmlFor="edit_patient_name"
                    className="block text-sm font-semibold text-gray-700 mb-1"
                  >
                    Patient Name
                  </label>
                  <input
                    type="text"
                    id="edit_patient_name"
                    name="patient_name"
                    value={editingPatient.patient_name}
                    onChange={handleEditFormChange}
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
                    required
                  />
                </div>
                <div>
                  <label
                    htmlFor="edit_patient_id"
                    className="block text-sm font-semibold text-gray-700 mb-1"
                  >
                    Patient ID
                  </label>
                  <input
                    type="text"
                    id="edit_patient_id"
                    name="patient_id"
                    value={editingPatient.patient_id}
                    onChange={handleEditFormChange}
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
                    required
                  />
                </div>
                <div>
                  <label
                    htmlFor="edit_email"
                    className="block text-sm font-semibold text-gray-700 mb-1"
                  >
                    Email
                  </label>
                  <input
                    type="email"
                    id="edit_email"
                    name="email"
                    value={editingPatient.email || ""}
                    onChange={handleEditFormChange}
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
                    placeholder="patient@example.com"
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="edit_date_of_birth"
                      className="block text-sm font-semibold text-gray-700 mb-1"
                    >
                      Date of Birth
                    </label>
                    <div className="relative">
                      <DatePicker
                        selected={
                          editingPatient.date_of_birth
                            ? new Date(editingPatient.date_of_birth)
                            : null
                        }
                        onChange={handleEditDateChange}
                        dateFormat="dd/MM/yyyy"
                        placeholderText="DD/MM/YYYY "
                        maxDate={new Date()}
                        showYearDropdown
                        showMonthDropdown
                        yearDropdownItemNumber={100}
                        scrollableYearDropdown
                        className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500 hover:border-gray-400 transition-colors"
                        calendarClassName="modern-datepicker"
                        popperClassName="datepicker-popper"
                        wrapperClassName="w-full"
                      />
                      <Calendar className="absolute right-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400 pointer-events-none" />
                    </div>
                  </div>
                  <div>
                    <label
                      htmlFor="edit_age"
                      className="block text-sm font-semibold text-gray-700 mb-1"
                    >
                      Age
                    </label>
                    <input
                      type="number"
                      id="edit_age"
                      value={
                        editingPatient.year_of_birth
                          ? new Date().getFullYear() -
                            editingPatient.year_of_birth
                          : ""
                      }
                      className="w-full px-4 py-3 border border-gray-300 rounded-lg bg-gray-100 cursor-not-allowed"
                      disabled
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">
                    Gender
                  </label>
                  <div className="flex items-center space-x-6">
                    <label className="flex items-center cursor-pointer">
                      <input
                        type="radio"
                        name="gender"
                        value="MALE"
                        checked={editingPatient.gender === "MALE"}
                        onChange={handleEditFormChange}
                        className="h-4 w-4 text-teal-600 border-gray-300 focus:ring-teal-500"
                      />
                      <span className="ml-2 text-gray-700">Male</span>
                    </label>
                    <label className="flex items-center cursor-pointer">
                      <input
                        type="radio"
                        name="gender"
                        value="FEMALE"
                        checked={editingPatient.gender === "FEMALE"}
                        onChange={handleEditFormChange}
                        className="h-4 w-4 text-teal-600 border-gray-300 focus:ring-teal-500"
                      />
                      <span className="ml-2 text-gray-700">Female</span>
                    </label>
                  </div>
                </div>
              </div>
              <div className="mt-8">
                <button
                  type="submit"
                  className="w-full bg-teal-500 hover:bg-teal-600 text-white font-semibold py-3 px-6 rounded-lg shadow-sm"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
