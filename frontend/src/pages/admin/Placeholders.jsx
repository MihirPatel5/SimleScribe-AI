import React, { useState, useEffect, useCallback } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import {
  Plus,
  ChevronUp,
  ChevronDown,
  PlusCircle,
  Edit,
  Trash2,
} from "lucide-react";
import { useProfile } from "../../context/ProfileContext";
import {
  getPlaceholders,
  createPlaceholder,
  updatePlaceholder,
  deletePlaceholder,
} from "../../api";

const PlaceholderModal = ({ isOpen, onClose, onSave, placeholder }) => {
  const [name, setName] = useState("");
  const [tag, setTag] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (isOpen) {
      if (placeholder) {
        setName(placeholder.name);
        setTag(placeholder.tag);
      } else {
        setName("");
        setTag("");
        setError("");
      }
    }
  }, [placeholder, isOpen]);

  const handleNameChange = (e) => {
    const value = e.target.value;
    setName(value);
    setTag(`{${value.trim().toLowerCase().replace(/\s+/g, "_")}}`);
  };

  const handleSave = () => {
    if (!name.trim()) {
      setError("Placeholder Name cannot be blank.");
      return;
    }
    setError("");
    onSave({ ...placeholder, name, tag });
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    handleSave();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex justify-center items-center z-50">
      <form
        onSubmit={handleSubmit}
        className="bg-white p-6 rounded-lg shadow-xl w-full max-w-md"
      >
        <h2 className="text-2xl font-bold mb-4">
          {placeholder ? "Edit Placeholder" : "Add New Placeholder"}
        </h2>
        <div className="mb-4">
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Placeholder Name
          </label>
          <input
            type="text"
            value={name}
            onChange={handleNameChange}
            placeholder="e.g., Patient Name"
            className={`w-full px-3 py-2 border ${error ? "border-red-500" : "border-gray-300"} rounded-md shadow-sm focus:outline-none focus:ring-teal-500 focus:border-teal-500`}
            autoFocus
          />
          {error && <p className="text-red-500 text-xs mt-1">{error}</p>}
        </div>
        <div className="mb-6">
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Generated Tag
          </label>
          <input
            type="text"
            value={tag}
            readOnly
            placeholder="{placeholder_tag}"
            className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-teal-500 focus:border-teal-500 bg-gray-100 text-gray-500 cursor-not-allowed"
          />
        </div>
        <div className="flex justify-end space-x-4">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-gray-200 text-gray-800 rounded-md hover:bg-gray-300"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="px-4 py-2 bg-teal-500 text-white rounded-md hover:bg-teal-600"
          >
            Save
          </button>
        </div>
      </form>
    </div>
  );
};

const DeleteConfirmationModal = ({
  isOpen,
  onClose,
  onConfirm,
  placeholderName,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex justify-center items-center z-50">
      <div className="bg-white p-8 rounded-lg shadow-xl text-center">
        <h2 className="text-2xl font-bold mb-4">Delete Confirmation</h2>
        <p className="mb-6 text-gray-600">
          Are you sure you want to delete placeholder "
          <span className="font-semibold">{placeholderName}</span>"? This action
          cannot be undone.
        </p>
        <div className="flex justify-center space-x-4">
          <button
            onClick={onClose}
            className="px-6 py-2 bg-gray-200 text-gray-800 rounded-md hover:bg-gray-300"
          >
            Close
          </button>
          <button
            onClick={onConfirm}
            className="px-6 py-2 bg-red-600 text-white rounded-md hover:bg-red-700"
          >
            Confirm
          </button>
        </div>
      </div>
    </div>
  );
};

const Placeholders = () => {
  const navigate = useNavigate();
  const { profile } = useProfile();
  const userRole = profile?.role;
  const isTenantAdmin = userRole === "Tenant Admin";

  const [searchParams, setSearchParams] = useSearchParams();
  const [placeholders, setPlaceholders] = useState([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [selectedPlaceholder, setSelectedPlaceholder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [alert, setAlert] = useState(null);

  // Get initial values from URL parameters
  const initialPage = parseInt(searchParams.get("page")) || 1;
  const initialSort = searchParams.get("sort") || "asc";

  // Pagination and sorting state
  const [currentPage, setCurrentPage] = useState(initialPage);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [pageSize] = useState(13);
  const [sortDirection, setSortDirection] = useState(initialSort);

  useEffect(() => {
    if (alert) {
      const timer = setTimeout(() => {
        setAlert(null);
      }, 5000);
      return () => clearTimeout(timer);
    }
  }, [alert]);

  // Sync state with URL parameters when they change
  useEffect(() => {
    const urlPage = parseInt(searchParams.get("page")) || 1;
    const urlSort = searchParams.get("sort") || "asc";

    if (urlPage !== currentPage) {
      setCurrentPage(urlPage);
    }
    if (urlSort !== sortDirection) {
      setSortDirection(urlSort);
    }
  }, [searchParams, currentPage, sortDirection]);

  const fetchPlaceholders = useCallback(async () => {
    try {
      setLoading(true);
      const orderingParam = sortDirection === "desc" ? "-name" : "name";
      const response = await getPlaceholders(
        currentPage,
        pageSize,
        orderingParam,
      );

      if (response.data.results) {
        // Paginated response
        setPlaceholders(response.data.results);
        setTotalCount(response.data.count);
        setTotalPages(Math.ceil(response.data.count / pageSize));
      } else {
        // Non-paginated response (fallback)
        setPlaceholders(response.data);
        setTotalCount(response.data.length);
        setTotalPages(1);
      }
      setError(null);
    } catch (error) {
      setError("Failed to fetch placeholders. Please try again later.");
      console.error(error);
    } finally {
      setLoading(false);
    }
  }, [currentPage, pageSize, sortDirection]);

  useEffect(() => {
    fetchPlaceholders();
  }, [fetchPlaceholders]);

  const handleOpenModal = (placeholder = null) => {
    setSelectedPlaceholder(placeholder);
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setSelectedPlaceholder(null);
  };

  const handleSavePlaceholder = async (placeholderData) => {
    try {
      if (selectedPlaceholder) {
        await updatePlaceholder(selectedPlaceholder.id, placeholderData);
        setAlert({
          type: "success",
          message: "Placeholder updated successfully!",
        });
      } else {
        await createPlaceholder(placeholderData);
        setAlert({
          type: "success",
          message: "Placeholder created successfully!",
        });
      }
      fetchPlaceholders();
      handleCloseModal();
    } catch (err) {
      let errorMessage = "Failed to save placeholder. Please try again later.";
      if (err.response && err.response.data) {
        const errors = err.response.data;
        if (errors.name) {
          errorMessage = `Name: ${errors.name[0]}`;
        } else if (errors.tag) {
          errorMessage = `Tag: ${errors.tag[0]}`;
        } else if (typeof errors === "object") {
          const firstErrorKey = Object.keys(errors)[0];
          errorMessage = `${firstErrorKey}: ${errors[firstErrorKey][0]}`;
        }
      }
      setAlert({ type: "error", message: errorMessage });
    }
  };

  const handleOpenDeleteModal = (placeholder) => {
    setSelectedPlaceholder(placeholder);
    setIsDeleteModalOpen(true);
  };

  const handleCloseDeleteModal = () => {
    setIsDeleteModalOpen(false);
    setSelectedPlaceholder(null);
  };

  const handleDeleteConfirm = async () => {
    if (!selectedPlaceholder) return;
    try {
      await deletePlaceholder(selectedPlaceholder.id);
      setAlert({
        type: "success",
        message: "Placeholder deleted successfully!",
      });
      fetchPlaceholders();
      handleCloseDeleteModal();
    } catch (deleteError) {
      console.error("Delete error:", deleteError);
      setAlert({
        type: "error",
        message: "Failed to delete placeholder. Please try again.",
      });
    }
  };

  // Update URL parameters
  const updateUrlParams = (page, sort) => {
    const params = new URLSearchParams();
    if (page > 1) params.set("page", page.toString());
    if (sort !== "asc") params.set("sort", sort);
    setSearchParams(params);
  };

  // Sorting functionality - only for name field
  const handleSort = () => {
    // Toggle sort direction for name field only
    const newDirection = sortDirection === "asc" ? "desc" : "asc";
    setSortDirection(newDirection);
    setCurrentPage(1); // Reset to first page when sorting
    updateUrlParams(1, newDirection);
  };

  // Pagination functionality
  const handlePageChange = (newPage) => {
    if (newPage >= 1 && newPage <= totalPages) {
      setCurrentPage(newPage);
      updateUrlParams(newPage, sortDirection);
    }
  };

  return (
    <div className="p-4 md:p-6 bg-gray-50 min-h-screen">
      {alert && (
        <div
          className={`fixed top-5 right-5 p-4 rounded-lg shadow-lg flex items-center z-50 ${alert.type === "success" ? "bg-green-100 text-green-800" : "bg-red-100 text-red-800"}`}
        >
          <span className="flex-grow">{alert.message}</span>
          <button
            onClick={() => setAlert(null)}
            className="ml-4 text-xl font-semibold"
          >
            &times;
          </button>
        </div>
      )}

      <div className="mb-6 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <h1 className="text-2xl md:text-3xl font-bold text-gray-800">
          Dictation Placeholders
        </h1>
        <button
          onClick={() => handleOpenModal()}
          className="self-start md:self-auto bg-teal-600 text-white px-4 py-2 rounded-md flex items-center hover:bg-teal-700 transition-colors"
        >
          <PlusCircle className="mr-2 h-5 w-5" />
          Add Placeholder
        </button>
      </div>

      <div className="bg-white shadow-md rounded-lg overflow-auto">
        <table className="min-w-full leading-normal table-fixed">
          <thead>
            <tr className="bg-gray-100">
              <th className="text-left py-3 px-4 font-semibold text-sm text-gray-600 uppercase tracking-wider w-2/5">
                <div className="flex items-center">
                  <span>Placeholder Name</span>
                  <button
                    onClick={handleSort}
                    className="ml-2 p-1 hover:bg-gray-200 rounded transition-colors"
                    title={`Sort ${sortDirection === "asc" ? "Z-A" : "A-Z"}`}
                  >
                    {sortDirection === "desc" ? (
                      <ChevronDown size={16} className="text-gray-600" />
                    ) : (
                      <ChevronUp size={16} className="text-gray-600" />
                    )}
                  </button>
                </div>
              </th>
              <th className="text-left py-3 px-4 font-semibold text-sm text-gray-600 uppercase tracking-wider w-2/5">
                Generated Tag
              </th>
              <th className="text-right py-3 px-4 font-semibold text-sm text-gray-600 uppercase tracking-wider w-1/5">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="text-gray-700">
            {loading ? (
              <tr>
                <td colSpan="3" className="text-center py-4">
                  Loading...
                </td>
              </tr>
            ) : error ? (
              <tr>
                <td colSpan="3" className="text-center py-4 text-red-500">
                  {error}
                </td>
              </tr>
            ) : (
              <>
                {placeholders.map((placeholder, index) => (
                  <tr
                    key={placeholder.id}
                    className={index % 2 === 0 ? "bg-white" : "bg-gray-50"}
                  >
                    <td className="text-left py-3 px-4 text-black">
                      <div className="truncate" title={placeholder.name}>
                        {placeholder.name}
                      </div>
                    </td>
                    <td className="text-left py-3 px-4 font-mono text-sm text-gray-500">
                      <div className="truncate" title={placeholder.tag}>
                        {placeholder.tag}
                      </div>
                    </td>
                    <td className="text-right py-3 px-4">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleOpenModal(placeholder)}
                          className="p-1 text-gray-500 hover:text-gray-700 transition-colors"
                          title="Edit placeholder"
                        >
                          <Edit className="h-5 w-5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenDeleteModal(placeholder)}
                          className="p-1 text-gray-500 hover:text-gray-700 transition-colors"
                          title="Delete placeholder"
                        >
                          <Trash2 className="h-5 w-5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </>
            )}
          </tbody>
        </table>

        {/* Pagination Controls */}
        {totalPages > 1 && (
          <div className="flex justify-between items-center px-4 py-3 bg-gray-50 border-t">
            <div className="text-sm text-gray-600">
              Showing {(currentPage - 1) * pageSize + 1} to{" "}
              {Math.min(currentPage * pageSize, totalCount)} of {totalCount}{" "}
              placeholders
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

      <PlaceholderModal
        isOpen={isModalOpen}
        onClose={handleCloseModal}
        onSave={handleSavePlaceholder}
        placeholder={selectedPlaceholder}
      />

      <DeleteConfirmationModal
        isOpen={isDeleteModalOpen}
        onClose={handleCloseDeleteModal}
        onConfirm={handleDeleteConfirm}
        placeholderName={selectedPlaceholder ? selectedPlaceholder.name : ""}
      />
    </div>
  );
};

export default Placeholders;
