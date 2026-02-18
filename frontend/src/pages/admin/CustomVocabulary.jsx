import React, { useState, useEffect } from "react";
import {
  Plus,
  X,
  Trash2,
  Edit,
  Save,
  XCircle,
  AlertTriangle,
} from "lucide-react";
import { useParams, useNavigate } from "react-router-dom";
import {
  getVocabularies,
  getVocabulary,
  addVocabularyTerm,
  createVocabulary,
  toggleVocabularyActive,
  uploadTerms,
  updateVocabularyTerm,
  deleteVocabularyTerm,
  deleteVocabulary,
} from "../../api";

const CustomVocabulary = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [currentView, setCurrentView] = useState("dashboard");
  const [selectedVocabulary, setSelectedVocabulary] = useState(null);
  const [newTerms, setNewTerms] = useState("");
  const [selectedFile, setSelectedFile] = useState(null);
  const [uploadMessage, setUploadMessage] = useState("");
  const [vocabularies, setVocabularies] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [newVocabName, setNewVocabName] = useState("");
  const [newVocabDesc, setNewVocabDesc] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const [isTermsExpanded, setIsTermsExpanded] = useState(false);
  const [editingTermId, setEditingTermId] = useState(null);
  const [editingTermValue, setEditingTermValue] = useState("");
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [itemToDelete, setItemToDelete] = useState(null); // {type: 'term' | 'vocabulary', id: number, name: string}

  const fetchVocabularies = async () => {
    try {
      setIsLoading(true);
      const response = await getVocabularies();
      setVocabularies(response.data);
      setError(null);
    } catch (err) {
      setError(err.message);
      console.error("Failed to fetch vocabularies:", err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (id) {
      const fetchVocabulary = async () => {
        try {
          setIsLoading(true);
          const response = await getVocabulary(id);
          setSelectedVocabulary(response.data);
          setCurrentView("editor");
          setError(null);
        } catch (err) {
          setError(err.message);
          console.error(`Failed to fetch vocabulary ${id}:`, err);
          navigate("/admin/custom-vocabulary");
        } finally {
          setIsLoading(false);
        }
      };
      fetchVocabulary();
    } else {
      fetchVocabularies();
      setCurrentView("dashboard");
    }
  }, [id]);

  const handleManageClick = (vocab) => {
    navigate(`/admin/custom-vocabulary/${vocab.id}`);
  };

  const handleBackClick = () => {
    setSelectedVocabulary(null);
    navigate("/admin/custom-vocabulary");
  };

  const handleFileChange = (e) => {
    const selectedFile = e.target.files[0];
    if (
      selectedFile &&
      (selectedFile.type === "text/plain" || selectedFile.type === "text/csv")
    ) {
      setSelectedFile(selectedFile);
    }
  };

  const handleSave = async () => {
    if (!selectedVocabulary) return;
    setIsLoading(true);
    setError(null);
    setUploadMessage("");

    try {
      let termCount = 0;
      let uploadMessageText = "";
      let vocabAfterUpdate = { ...selectedVocabulary };

      // 1. Add new terms from textarea
      const termsToAdd = newTerms
        .split(/\n|,/)
        .map((term) => term.trim())
        .filter(Boolean);
      if (termsToAdd.length > 0) {
        await Promise.all(
          termsToAdd.map((term) =>
            addVocabularyTerm({
              term: term,
              vocabulary: selectedVocabulary.id,
            }),
          ),
        );
        termCount = termsToAdd.length;
        uploadMessageText += `${termCount} new term(s) added. `;
      }

      // 2. Upload terms from file
      if (selectedFile) {
        const response = await uploadTerms(selectedVocabulary.id, selectedFile);
        vocabAfterUpdate = response.data.vocabulary;
        uploadMessageText += response.data.message;
        setSelectedFile(null);
        const fileInput = document.getElementById("file-upload-input");
        if (fileInput) fileInput.value = "";
      }

      // 3. Refetch vocabulary to get all updates and reflect them
      const finalVocabulary = await getVocabulary(id);
      setSelectedVocabulary(finalVocabulary.data);
      setVocabularies((prev) =>
        prev.map((v) =>
          v.id === selectedVocabulary.id ? finalVocabulary.data : v,
        ),
      );

      setNewTerms("");
      setUploadMessage(uploadMessageText || "Vocabulary saved successfully!");

      setTimeout(() => setUploadMessage(""), 5000);
    } catch (err) {
      console.error("Failed to save vocabulary:", err);
      const errorMessage =
        err.response?.data?.error || "An error occurred while saving.";
      setError(errorMessage);
    } finally {
      setIsLoading(false);
    }
  };

  const handleCreateVocabulary = async (e) => {
    e.preventDefault();
    try {
      await createVocabulary({ name: newVocabName, description: newVocabDesc });
      setIsModalOpen(false);
      setNewVocabName("");
      setNewVocabDesc("");
      fetchVocabularies(); // Refresh the list
    } catch (err) {
      console.error("Failed to create vocabulary:", err);
      setError("Failed to create vocabulary. Please try again.");
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const file = e.dataTransfer.files[0];
    if (file && (file.type === "text/plain" || file.type === "text/csv")) {
      setSelectedFile(file);
    } else {
      // You can add an error message for invalid file types if you want
      console.error("Invalid file type dropped");
    }
  };

  const handleToggleActive = async (id) => {
    try {
      const response = await toggleVocabularyActive(id);
      const updatedVocabulary = response.data;
      setVocabularies((prev) =>
        prev.map((v) => (v.id === id ? updatedVocabulary : v)),
      );
      if (selectedVocabulary && selectedVocabulary.id === id) {
        setSelectedVocabulary(updatedVocabulary);
      }
    } catch (err) {
      console.error("Failed to toggle vocabulary status:", err);
      setError("Failed to update status. Please try again.");
    }
  };

  const handleEditTerm = (term) => {
    setEditingTermId(term.id);
    setEditingTermValue(term.term);
  };

  const handleCancelEdit = () => {
    setEditingTermId(null);
    setEditingTermValue("");
  };

  const handleUpdateTerm = async (termId) => {
    try {
      await updateVocabularyTerm(termId, {
        term: editingTermValue,
        vocabulary: selectedVocabulary.id,
      });
      const finalVocabulary = await getVocabulary(id);
      setSelectedVocabulary(finalVocabulary.data);
      setUploadMessage("Term updated successfully!");
      setTimeout(() => setUploadMessage(""), 3000);
      handleCancelEdit();
    } catch (err) {
      console.error("Failed to update term:", err);
      setError("Failed to update term.");
    }
  };

  const handleDeleteClick = (type, id, name) => {
    setItemToDelete({ type, id, name });
    setShowDeleteConfirm(true);
  };

  const confirmDelete = async () => {
    if (!itemToDelete) return;
    const { type, id } = itemToDelete;
    try {
      if (type === "vocabulary") {
        await deleteVocabulary(id);
        setUploadMessage("Vocabulary deleted successfully!");
        setTimeout(() => {
          setUploadMessage("");
          navigate("/admin/custom-vocabulary");
        }, 2000);
      } else if (type === "term") {
        await deleteVocabularyTerm(id);
        const finalVocabulary = await getVocabulary(selectedVocabulary.id);
        setSelectedVocabulary(finalVocabulary.data);
        setUploadMessage("Term deleted successfully!");
        setTimeout(() => setUploadMessage(""), 3000);
      }
    } catch (err) {
      console.error(`Failed to delete ${type}:`, err);
      setError(`Failed to delete ${type}.`);
    } finally {
      setShowDeleteConfirm(false);
      setItemToDelete(null);
    }
  };

  const renderDashboard = () => {
    return (
      <div>
        <header className="flex flex-wrap gap-y-2 justify-between items-center mb-6">
          <h1 className="text-2xl font-bold text-slate-800">
            Custom Vocabularies
          </h1>
          <button
            onClick={() => setIsModalOpen(true)}
            className="inline-flex items-center gap-2 rounded-md bg-teal-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-teal-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-teal-500"
          >
            <Plus size={18} />
            Create New Vocabulary
          </button>
        </header>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200">
            <thead className="bg-slate-50">
              <tr>
                <th
                  scope="col"
                  className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider"
                >
                  Name
                </th>
                <th
                  scope="col"
                  className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider"
                >
                  Terms
                </th>
                <th
                  scope="col"
                  className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider"
                >
                  Status
                </th>
                <th scope="col" className="relative px-6 py-3">
                  <span className="sr-only">Manage</span>
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-slate-200">
              {isLoading ? (
                <tr>
                  <td colSpan="4" className="text-center py-10">
                    Loading...
                  </td>
                </tr>
              ) : error ? (
                <tr>
                  <td colSpan="4" className="text-center py-10 text-red-600">
                    Error: {error}
                  </td>
                </tr>
              ) : vocabularies && vocabularies.length > 0 ? (
                vocabularies.map((vocab) => (
                  <tr key={vocab.id}>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-sm font-medium text-slate-900">
                        {vocab.name}
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-500">
                      {vocab.term_count}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
                          vocab.is_active
                            ? "bg-green-100 text-green-800"
                            : "bg-yellow-100 text-yellow-800"
                        }`}
                      >
                        <svg
                          className="-ml-0.5 mr-1.5 h-2 w-2"
                          fill="currentColor"
                          viewBox="0 0 8 8"
                        >
                          <circle cx="4" cy="4" r="3"></circle>
                        </svg>
                        {vocab.is_active ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                      <button
                        onClick={() => handleManageClick(vocab)}
                        className="text-teal-600 hover:text-teal-900"
                      >
                        Manage
                      </button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="4" className="text-center py-10">
                    No vocabularies found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  const renderEditor = () => (
    <div>
      <div className="mb-6">
        <button
          onClick={handleBackClick}
          className="text-sm font-medium text-teal-600 hover:text-teal-800 flex items-center gap-2"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 20 20"
            fill="currentColor"
            className="w-5 h-5"
          >
            <path
              fillRule="evenodd"
              d="M12.79 5.23a.75.75 0 01-.02 1.06L8.832 10l3.938 3.71a.75.75 0 11-1.04 1.08l-4.5-4.25a.75.75 0 010-1.08l4.5-4.25a.75.75 0 011.06.02z"
              clipRule="evenodd"
            />
          </svg>
          Back to Vocabularies
        </button>
      </div>
      {error && (
        <div className="p-4 mb-4 text-sm rounded-lg bg-red-100 text-red-700">
          {error}
        </div>
      )}
      {uploadMessage && (
        <div className="p-4 mb-4 text-sm rounded-lg bg-green-100 text-green-700">
          {uploadMessage}
        </div>
      )}
      <div className="bg-white p-8 rounded-lg shadow-lg">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-12">
          <div>
            <div className="flex justify-between items-start mb-2">
              <div className="flex items-center gap-4">
                <h2 className="text-2xl font-bold text-gray-800">
                  Manage Vocabulary: {selectedVocabulary?.name}
                </h2>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={selectedVocabulary?.is_active || false}
                  onChange={() => handleToggleActive(selectedVocabulary.id)}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-gray-200 rounded-full peer peer-focus:outline-none dark:bg-gray-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-0.5 after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-gray-600 peer-checked:bg-teal-600"></div>
                <span
                  className={`ml-3 text-sm font-medium ${selectedVocabulary?.is_active ? "text-green-600" : "text-slate-500"}`}
                >
                  {selectedVocabulary?.is_active ? "Active" : "Inactive"}
                </span>
              </label>
            </div>
            <div className="mt-6">
              <h3 className="text-lg font-semibold leading-6 text-slate-900">
                Current Terms ({selectedVocabulary?.terms?.length || 0})
              </h3>
              <div className="mt-4 space-y-2 max-h-96 overflow-y-auto pr-2">
                {(isTermsExpanded
                  ? selectedVocabulary?.terms
                  : selectedVocabulary?.terms?.slice(0, 7)
                )?.map((term) => (
                  <div
                    key={term.id}
                    className="flex items-center justify-between bg-slate-50 p-3 rounded-md min-h-[48px]"
                  >
                    {editingTermId === term.id ? (
                      <>
                        <input
                          type="text"
                          value={editingTermValue}
                          onChange={(e) => setEditingTermValue(e.target.value)}
                          className="flex-grow bg-white border border-teal-500 rounded-md px-2 py-1 text-sm"
                          autoFocus
                          onKeyDown={(e) =>
                            e.key === "Enter" && handleUpdateTerm(term.id)
                          }
                        />
                        <div className="flex items-center gap-2 ml-2">
                          <button
                            onClick={() => handleUpdateTerm(term.id)}
                            className="text-green-600 hover:text-green-800"
                            title="Save"
                          >
                            <Save size={18} />
                          </button>
                          <button
                            onClick={handleCancelEdit}
                            className="text-slate-500 hover:text-slate-700"
                            title="Cancel"
                          >
                            <XCircle size={18} />
                          </button>
                        </div>
                      </>
                    ) : (
                      <>
                        <span className="text-slate-800 text-sm">
                          {term.term}
                        </span>
                        <div className="flex items-center gap-3">
                          <button
                            onClick={() => handleEditTerm(term)}
                            className="text-slate-500 hover:text-teal-600"
                            title="Edit Term"
                          >
                            <Edit size={16} />
                          </button>
                          <button
                            onClick={() =>
                              handleDeleteClick("term", term.id, term.term)
                            }
                            className="text-slate-500 hover:text-red-600"
                            title="Delete Term"
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                ))}
              </div>
              {selectedVocabulary?.terms?.length > 7 && (
                <button
                  onClick={() => setIsTermsExpanded(!isTermsExpanded)}
                  className="mt-2 text-sm font-semibold text-teal-600 hover:text-teal-700"
                >
                  {isTermsExpanded
                    ? "Show less"
                    : `... and ${selectedVocabulary.terms.length - 7} more`}
                </button>
              )}
            </div>
          </div>

          {/* Right Column: Add New Terms */}
          <div>
            <h3 className="text-xl font-bold text-gray-800 mb-4">
              Add New Terms
            </h3>
            <div>
              <label
                htmlFor="new-terms"
                className="block text-sm font-medium text-slate-700 mb-2"
              >
                Add terms manually
              </label>
              <textarea
                id="new-terms"
                rows="5"
                value={newTerms}
                onChange={(e) => setNewTerms(e.target.value)}
                placeholder="Enter terms separated by commas or new lines"
                className="w-full p-3 border rounded-md border-slate-300 focus:outline-none focus:ring-1 focus:ring-teal-600 focus:border-teal-600"
              ></textarea>
            </div>
            <div className="my-6 text-center text-sm text-slate-500">OR</div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Upload from file
              </label>
              <div
                className={`mt-2 flex justify-center rounded-lg border border-dashed px-6 py-10 ${isDragging ? "border-teal-600 bg-teal-50" : "border-slate-900/25"}`}
                onDragOver={handleDragOver}
                onDragEnter={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
              >
                <div className="text-center">
                  <svg
                    className="mx-auto h-12 w-12 text-gray-300"
                    viewBox="0 0 24 24"
                    fill="currentColor"
                    aria-hidden="true"
                  >
                    <path
                      fillRule="evenodd"
                      d="M1.5 6a2.25 2.25 0 012.25-2.25h16.5A2.25 2.25 0 0122.5 6v12A2.25 2.25 0 0120.25 20.25H3.75A2.25 2.25 0 011.5 18V6zM3 16.06V18c0 .414.336.75.75.75h16.5A.75.75 0 0021 18v-1.94l-2.69-2.689a1.5 1.5 0 00-2.12 0l-.88.879.97.97a.75.75 0 11-1.06 1.06l-5.16-5.159a1.5 1.5 0 00-2.12 0L3 16.061zm10.125-7.81a1.125 1.125 0 112.25 0 1.125 1.125 0 01-2.25 0z"
                      clipRule="evenodd"
                    />
                  </svg>
                  <div className="mt-4 flex text-sm leading-6 text-gray-600">
                    <label
                      htmlFor="file-upload-input"
                      className="relative cursor-pointer rounded-md bg-white font-semibold text-teal-600 focus-within:outline-none focus-within:ring-2 focus-within:ring-teal-600 focus-within:ring-offset-2 hover:text-teal-500"
                    >
                      <span>Upload a file</span>
                      <input
                        id="file-upload-input"
                        name="file-upload"
                        type="file"
                        className="sr-only"
                        onChange={handleFileChange}
                        accept=".txt,.csv"
                      />
                    </label>
                    <p className="pl-1">or drag and drop</p>
                  </div>
                  <p className="text-xs leading-5 text-gray-600">
                    .txt or .csv up to 1MB
                  </p>
                  {selectedFile && (
                    <p className="text-sm text-slate-800 mt-2">
                      Selected: {selectedFile.name}
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
        <div className="mt-8 pt-6 border-t border-slate-200 flex justify-end gap-3">
          <button
            type="button"
            onClick={handleBackClick}
            className="rounded-md bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-900 shadow-sm ring-1 ring-inset ring-slate-300 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={isLoading}
            className="inline-flex items-center rounded-md bg-teal-600 px-6 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-teal-700 disabled:bg-slate-400"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 20 20"
              fill="currentColor"
              className="w-5 h-5 mr-2 -ml-1"
            >
              <path
                fillRule="evenodd"
                d="M15.312 11.424a5.5 5.5 0 01-9.201 2.452l-1.34-1.339a.75.75 0 011.06-1.06l1.34 1.339a4 4 0 006.182-3.32l.006-.005a4 4 0 00-3.32-6.182l-1.339 1.34a.75.75 0 01-1.06-1.06l1.339-1.34a5.5 5.5 0 017.778 7.778z"
                clipRule="evenodd"
              />
            </svg>
            {isLoading ? "Saving..." : "Save and Synchronize"}
          </button>
        </div>
      </div>
    </div>
  );

  const renderDeleteConfirmationModal = () => (
    <div className="fixed inset-0 bg-gray-600 bg-opacity-50 overflow-y-auto h-full w-full z-50 flex items-center justify-center">
      <div className="relative mx-auto p-5 border w-full max-w-md shadow-lg rounded-md bg-white">
        <div className="text-center">
          <div className="mx-auto flex items-center justify-center h-12 w-12 rounded-full bg-red-100">
            <AlertTriangle className="h-6 w-6 text-red-600" />
          </div>
          <h3 className="text-lg leading-6 font-medium text-gray-900 mt-5">
            Delete {itemToDelete?.type}
          </h3>
          <div className="mt-2 px-7 py-3">
            <p className="text-sm text-gray-500">
              Are you sure you want to delete the {itemToDelete?.type}{" "}
              <strong>"{itemToDelete?.name}"</strong>? This action cannot be
              undone.
            </p>
          </div>
          <div className="items-center px-4 py-3 flex justify-center gap-4">
            <button
              onClick={() => setShowDeleteConfirm(false)}
              className="px-4 py-2 bg-gray-200 text-gray-800 rounded-md hover:bg-gray-300 w-24"
            >
              Cancel
            </button>
            <button
              onClick={confirmDelete}
              className="px-4 py-2 bg-red-600 text-white rounded-md hover:bg-red-700 w-24"
            >
              Delete
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  const renderAddVocabularyModal = () => (
    <div className="fixed inset-0 bg-gray-600 bg-opacity-50 overflow-y-auto h-full w-full z-50">
      <div className="relative top-20 mx-auto p-5 border max-w-96 shadow-lg rounded-md bg-white">
        <h3 className="text-lg font-medium leading-6 text-gray-900">
          Add New Vocabulary
        </h3>
        <button
          type="button"
          onClick={() => setIsModalOpen(false)}
          className="absolute top-5 right-5"
        >
          <X size={20} />
        </button>
        <form onSubmit={handleCreateVocabulary} className="mt-4">
          <div>
            <label
              htmlFor="vocab-name"
              className="block text-sm font-medium text-gray-700"
            >
              Name
            </label>
            <input
              type="text"
              id="vocab-name"
              value={newVocabName}
              onChange={(e) => setNewVocabName(e.target.value)}
              className="mt- block w-full rounded-md border border-gray-300 shadow-sm focus:border-teal-500 focus:ring-teal-500 sm:text-sm p-2"
              required
            />
          </div>
          <div className="mt-4">
            <label
              htmlFor="vocab-desc"
              className="block text-sm font-medium text-gray-700"
            >
              Description
            </label>
            <textarea
              id="vocab-desc"
              value={newVocabDesc}
              onChange={(e) => setNewVocabDesc(e.target.value)}
              rows="3"
              className="mt-1 block w-full rounded-md border border-gray-300 shadow-sm focus:border-teal-500 focus:ring-teal-500 sm:text-sm p-2"
            ></textarea>
          </div>
          <div className="mt-6 flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              className="rounded-md bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-900 shadow-sm ring-1 ring-inset ring-slate-300 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex items-center rounded-md bg-teal-600 px-6 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-teal-700"
            >
              Create
            </button>
          </div>
        </form>
      </div>
    </div>
  );

  return (
    <div className="p-0 sm:p-6">
      {isModalOpen && renderAddVocabularyModal()}
      {selectedVocabulary ? renderEditor() : renderDashboard()}
      {showDeleteConfirm && renderDeleteConfirmationModal()}
    </div>
  );
};

export default CustomVocabulary;
