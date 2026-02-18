import React from "react";
import { useOutletContext } from "react-router-dom";
import { ChevronLeft, ChevronRight } from "lucide-react";

const Patient = () => {
  const {
    patients,
    currentWorkplace,
    isWorkplaceVerified,
    currentUser,
    onFindPatientClick,
    onGenerateUnassignedNote,
    isSearchResults,
    onClearSearch,
    onEditClick,
    onStartNewNote,
    onViewHistory,
    // Pagination props
    currentPage,
    totalPages,
    totalPatients,
    onPageChange,
  } = useOutletContext();

  // Check if user is admin
  const isAdmin = currentUser?.is_staff || currentUser?.is_superuser;

  const renderPatientRows = () => {
    if (!currentWorkplace) {
      return (
        <tr>
          <td colSpan="5" className="text-center py-10 text-xl text-red-500">
            Create a workplace to see patients.
          </td>
        </tr>
      );
    }

    if (!isWorkplaceVerified && !isAdmin) {
      return (
        <tr>
          <td colSpan="5" className="text-center py-10 text-xl text-red-500">
            Please verify the workplace to see patients.
          </td>
        </tr>
      );
    }

    if (!patients || patients.length === 0) {
      // For admins, show a different message
      if (isAdmin) {
        return (
          <tr>
            <td colSpan="5" className="text-center py-10 text-xl text-gray-500">
              No patients found in this workplace. Click "Find or Add Patient"
              to add a new patient.
            </td>
          </tr>
        );
      }
      // For regular users, show verification message
      return (
        <tr>
          <td colSpan="5" className="text-center py-10 text-xl text-red-500">
            To select or add a patient, click on your workplace and verify with
            OTP
          </td>
        </tr>
      );
    }
    return patients.map((patient) => (
      <tr key={patient.id}>
        <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-500">
          {patient.patient_id}
        </td>
        <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
          {patient.patient_name}
        </td>
        <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
          <a
            href="#"
            onClick={(e) => {
              e.preventDefault();
              onStartNewNote(patient);
            }}
            className="text-green-600 hover:text-green-800 font-semibold"
          >
            Start New Note
          </a>
          <a
            href="#"
            onClick={(e) => {
              e.preventDefault();
              onEditClick(patient);
            }}
            className="text-blue-600 hover:text-blue-800 ml-4 font-semibold"
          >
            Edit
          </a>
          <a
            href="#"
            onClick={(e) => {
              e.preventDefault();
              onViewHistory(patient);
            }}
            className="text-teal-600 hover:text-teal-800 ml-4 font-semibold"
          >
            View History
          </a>
        </td>
        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
          {patient.last_visit}
        </td>
        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
          {patient.email}
        </td>
      </tr>
    ));
  };

  return (
    <>
      {/* Header */}
      <div className="flex flex-wrap gap-y-2 justify-between items-center mb-6">
        <div>
          <h1 className="text-3xl font-bold text-gray-800 mb-2">Patients</h1>
          {currentWorkplace && (
            <p className="text-gray-500">
              Viewing patients for {currentWorkplace.name} workplace.
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-4">
          {isSearchResults && (
            <button
              onClick={onClearSearch}
              className="bg-white border border-gray-400 text-gray-800 font-semibold py-2 px-4 rounded-lg hover:bg-gray-100 transition duration-300 flex items-center gap-2"
            >
              <span> Clear Search</span>
            </button>
          )}
          <button
            onClick={currentWorkplace ? onGenerateUnassignedNote : undefined}
            disabled={!currentWorkplace}
            className={`bg-white border border-gray-300 text-gray-700 font-semibold py-2 px-4 rounded-lg flex items-center gap-x-2 ${
              currentWorkplace
                ? "hover:bg-gray-50 cursor-pointer"
                : "opacity-50 cursor-not-allowed"
            }`}
          >
            <i className="fa-solid fa-file-medical"></i>
            <span>Generate Unassigned Note</span>
          </button>
          <button
            onClick={currentWorkplace ? onFindPatientClick : undefined}
            disabled={!currentWorkplace}
            className={`bg-teal-600 text-white font-bold py-2 px-4 rounded-lg transition duration-300 flex items-center gap-x-2 ${
              currentWorkplace
                ? "hover:bg-teal-700 cursor-pointer"
                : "opacity-50 cursor-not-allowed"
            }`}
          >
            <i className="fa-solid fa-search"></i>
            <span>Find or Add Patient</span>
          </button>
        </div>
      </div>

      {/* Patient Table */}
      <div className="bg-white shadow-md rounded-lg overflow-x-auto">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th
                scope="col"
                className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider whitespace-nowrap"
              >
                Patient ID
              </th>
              <th
                scope="col"
                className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider whitespace-nowrap"
              >
                Patient Name
              </th>
              <th
                scope="col"
                className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider whitespace-nowrap"
              >
                Actions
              </th>
              <th
                scope="col"
                className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider whitespace-nowrap"
              >
                Last Visit
              </th>
              <th
                scope="col"
                className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider whitespace-nowrap"
              >
                Email
              </th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {renderPatientRows()}
          </tbody>
        </table>

        {/* Pagination Controls */}
        {totalPages > 1 && !isSearchResults && (
          <div className="flex items-center justify-between px-6 py-4 border-t border-gray-200 bg-gray-50">
            <div className="flex items-center text-sm text-gray-700">
              <span>
                Showing page {currentPage} of {totalPages} ({totalPatients}{" "}
                total patients)
              </span>
            </div>
            <div className="flex items-center space-x-2">
              <button
                onClick={() => onPageChange(currentPage - 1)}
                disabled={currentPage === 1}
                className={`flex items-center px-3 py-2 text-sm font-medium rounded-md ${
                  currentPage === 1
                    ? "text-gray-400 cursor-not-allowed"
                    : "text-gray-700 hover:text-gray-900 hover:bg-gray-100"
                }`}
              >
                <ChevronLeft size={16} className="mr-1" />
                Previous
              </button>

              <div className="flex items-center space-x-1">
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
                      onClick={() => onPageChange(pageNum)}
                      className={`px-3 py-2 text-sm font-medium rounded-md ${
                        currentPage === pageNum
                          ? "bg-teal-600 text-white"
                          : "text-gray-700 hover:text-gray-900 hover:bg-gray-100"
                      }`}
                    >
                      {pageNum}
                    </button>
                  );
                })}
              </div>

              <button
                onClick={() => onPageChange(currentPage + 1)}
                disabled={currentPage === totalPages}
                className={`flex items-center px-3 py-2 text-sm font-medium rounded-md ${
                  currentPage === totalPages
                    ? "text-gray-400 cursor-not-allowed"
                    : "text-gray-700 hover:text-gray-900 hover:bg-gray-100"
                }`}
              >
                Next
                <ChevronRight size={16} className="ml-1" />
              </button>
            </div>
          </div>
        )}
      </div>
    </>
  );
};

export default Patient;
