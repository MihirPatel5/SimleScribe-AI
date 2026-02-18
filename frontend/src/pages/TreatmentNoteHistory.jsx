import React, { useState, useEffect } from "react";

import { useParams, useNavigate } from "react-router-dom";
import {
  retrieveWorkplacePatient,
  getPatientNoteHistory,
  deleteNoteHistory,
} from "../api";
import { useProfile } from "../context/ProfileContext";

const getTreatmentTitle = (entry) => {
  // Use template names if available (new format)
  if (
    entry.template_names &&
    Array.isArray(entry.template_names) &&
    entry.template_names.length > 0
  ) {
    // Filter out any null/undefined/empty template names
    const validTemplateNames = entry.template_names.filter(
      (name) => name && name.trim(),
    );

    if (validTemplateNames.length > 0) {
      if (validTemplateNames.length === 1) {
        return validTemplateNames[0];
      } else if (validTemplateNames.length === 2) {
        return validTemplateNames.join(" + ");
      } else {
        return `${validTemplateNames[0]} + ${validTemplateNames.length - 1} more`;
      }
    }
  }

  const note = entry.treatment_note;
  if (!note) return "Treatment Note";

  // Remove common prefixes and get a meaningful title
  let title = note;
  if (title.startsWith("TREATMENT: ")) {
    title = title.substring("TREATMENT: ".length);
  }

  // Get the first line and clean it up
  const firstLine = title.split("\n")[0].trim();

  // If the first line looks like a section header (all caps), use it
  if (firstLine.length > 0) {
    // Convert to title case for better readability
    if (firstLine === firstLine.toUpperCase() && firstLine.length > 3) {
      return firstLine
        .toLowerCase()
        .split(" ")
        .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
        .join(" ");
    }
    return firstLine;
  }

  return "Treatment Note";
};

const TreatmentNoteHistory = () => {
  const { patientId } = useParams();
  const workplaceId = localStorage.getItem("currentWorkplaceId");
  const navigate = useNavigate();
  const { profile } = useProfile();
  const [patient, setPatient] = useState(null);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [noteToDelete, setNoteToDelete] = useState(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const pageSize = 10;

  useEffect(() => {
    const fetchData = async () => {
      try {
        setLoading(true);
        let currentPatient = patient;
        if (!currentPatient) {
          const patientRes = await retrieveWorkplacePatient(
            workplaceId,
            patientId,
          );
          currentPatient = patientRes.data;
          setPatient(currentPatient);
        }

        if (currentPatient) {
          const historyRes = await getPatientNoteHistory(
            currentPatient.id,
            currentPage,
            pageSize,
          );
          const responseData = historyRes.data;

          if (responseData.results) {
            // Paginated response
            setHistory(responseData.results);
            setTotalCount(responseData.count);
            setTotalPages(Math.ceil(responseData.count / pageSize));
          } else {
            // Non-paginated response (fallback)
            setHistory(responseData);
            setTotalCount(responseData.length);
            setTotalPages(1);
          }
        }
      } catch (err) {
        setError("Failed to load patient data or history.");
        console.error(err);
      } finally {
        setLoading(false);
      }
    };

    if (workplaceId && patientId) {
      fetchData();
    }
  }, [workplaceId, patientId, currentPage]);

  if (loading) {
    return <div className="p-8">Loading...</div>;
  }

  if (error) {
    return <div className="p-8 text-red-500">Error: {error}</div>;
  }

  if (!patient) {
    return <div className="p-8">Patient not found.</div>;
  }

  const handleStartNewNote = () => {
    // The ReviewNote page expects a patient object in location state
    navigate("/dashboard/new-note", { state: { patient } });
  };

  const handleDelete = (noteId) => {
    setNoteToDelete(noteId);
    setIsModalOpen(true);
  };

  const confirmDelete = async () => {
    if (!noteToDelete) return;

    try {
      await deleteNoteHistory(noteToDelete);
      setHistory((prevHistory) =>
        prevHistory.filter((note) => note.id !== noteToDelete),
      );
      // Update total count after deletion
      setTotalCount((prev) => prev - 1);
      setTotalPages(Math.ceil((totalCount - 1) / pageSize));

      // If current page becomes empty and it's not the first page, go to previous page
      if (history.length === 1 && currentPage > 1) {
        setCurrentPage(currentPage - 1);
      }
    } catch (err) {
      setError("Failed to delete note history. Please try again.");
      console.error(err);
    } finally {
      setIsModalOpen(false);
      setNoteToDelete(null);
    }
  };

  const handlePageChange = (newPage) => {
    if (newPage >= 1 && newPage <= totalPages) {
      setCurrentPage(newPage);
    }
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div>
        <button
          onClick={() => navigate("/dashboard/patients")}
          className="text-sm text-gray-600 hover:underline mb-4 flex items-center gap-2"
        >
          <i className="fa-solid fa-arrow-left"></i>
          Back to Patient List
        </button>
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-4xl font-bold text-gray-800">
              {patient.patient_name}
            </h1>
            <p className="text-gray-500 mt-1">
              Patient ID: {patient.patient_id} &bull; {patient.email}
            </p>
          </div>
          <button
            onClick={handleStartNewNote}
            className="bg-teal-600 text-white font-bold py-2 px-4 rounded-lg hover:bg-teal-700 transition duration-300 flex items-center gap-2"
          >
            <i className="fa-solid fa-plus"></i>
            <span>Start New Note</span>
          </button>
        </div>
      </div>

      {/* Treatment Note History Card */}
      <div className="bg-white p-6 sm:p-8 rounded-xl shadow-sm border">
        <h2 className="text-xl font-semibold text-gray-700 mb-1">
          Treatment Note History
        </h2>
        <hr className="my-4" />
        <div>
          {history.length > 0 ? (
            history.map((entry, index) => (
              <React.Fragment key={entry.id}>
                <div className="flex justify-between items-center py-6">
                  <div>
                    <p className="text-xl font-bold text-gray-800">
                      {getTreatmentTitle(entry)}
                    </p>
                    <p className="text-gray-500 mt-2 text-sm">
                      Created by {profile?.preferred_salutation}{" "}
                      {profile?.full_name} on{" "}
                      {new Date(entry.sent_at).toLocaleDateString("en-US", {
                        year: "numeric",
                        month: "long",
                        day: "numeric",
                      })}
                    </p>
                  </div>
                  <div className="flex items-center gap-4">
                    <button
                      onClick={() => window.open(entry.download_url, "_blank")}
                      disabled={!entry.download_url}
                      className="bg-white border border-gray-300 text-gray-700 font-semibold py-2 px-4 rounded-lg hover:bg-gray-50 transition duration-300 disabled:bg-gray-200 disabled:cursor-not-allowed"
                    >
                      View PDF
                    </button>
                    <button
                      onClick={() => handleDelete(entry.id)}
                      className="bg-white border border-gray-300 text-gray-700 font-semibold py-2 px-4 rounded-lg hover:bg-gray-50 transition duration-300 disabled:bg-gray-200 disabled:cursor-not-allowed gap-2 flex items-center"
                    >
                      <i className="fa-solid fa-trash"></i>
                      <span>Delete</span>
                    </button>
                  </div>
                </div>
                {index < history.length - 1 && <hr />}
              </React.Fragment>
            ))
          ) : (
            <p className="text-center text-gray-500 py-8">
              No treatment history found.
            </p>
          )}
        </div>

        {/* Pagination Controls */}
        {totalPages > 1 && (
          <div className="flex justify-between items-center mt-6 pt-4 border-t">
            <div className="text-sm text-gray-600">
              Showing {(currentPage - 1) * pageSize + 1} to{" "}
              {Math.min(currentPage * pageSize, totalCount)} of {totalCount}{" "}
              notes
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => handlePageChange(currentPage - 1)}
                disabled={currentPage === 1}
                className="px-3 py-2 text-sm font-medium text-gray-500 bg-white border border-gray-300 rounded-md hover:bg-gray-50 disabled:bg-gray-100 disabled:text-gray-400 disabled:cursor-not-allowed"
              >
                Previous
              </button>

              <div className="flex items-center gap-1">
                {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                  let pageNum;
                  if (totalPages <= 5) {
                    pageNum = i + 1;
                  } else if (currentPage <= 3) {
                    pageNum = i + 1;
                  } else if (currentPage >= totalPages - 2) {
                    pageNum = totalPages - 4 + i;
                  } else {
                    pageNum = currentPage - 2 + i;
                  }

                  return (
                    <button
                      key={pageNum}
                      onClick={() => handlePageChange(pageNum)}
                      className={`px-3 py-2 text-sm font-medium rounded-md ${
                        currentPage === pageNum
                          ? "bg-teal-600 text-white"
                          : "text-gray-500 bg-white border border-gray-300 hover:bg-gray-50"
                      }`}
                    >
                      {pageNum}
                    </button>
                  );
                })}
              </div>

              <button
                onClick={() => handlePageChange(currentPage + 1)}
                disabled={currentPage === totalPages}
                className="px-3 py-2 text-sm font-medium text-gray-500 bg-white border border-gray-300 rounded-md hover:bg-gray-50 disabled:bg-gray-100 disabled:text-gray-400 disabled:cursor-not-allowed"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      <AlertModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onConfirm={confirmDelete}
        title="Delete Note"
        message="Are you sure you want to delete this note? This action cannot be undone."
      />
    </div>
  );
};

const AlertModal = ({ isOpen, onClose, onConfirm, title, message }) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex justify-center items-center">
      <div className="bg-white rounded-lg shadow-xl p-6 w-full max-w-md m-4">
        <h3 className="text-lg font-bold text-gray-900">{title}</h3>
        <div className="mt-2">
          <p className="text-sm text-gray-600">{message}</p>
        </div>
        <div className="mt-6 flex justify-end gap-3">
          <button
            onClick={onClose}
            type="button"
            className="bg-white py-2 px-4 border border-gray-300 rounded-md shadow-sm text-sm font-medium text-gray-700 hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500"
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            type="button"
            className="bg-red-600 py-2 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-white hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-red-500"
          >
            Delete
          </button>
        </div>
      </div>
    </div>
  );
};

export default TreatmentNoteHistory;
