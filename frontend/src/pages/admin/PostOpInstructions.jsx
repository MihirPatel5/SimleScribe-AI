import React, { useState, useEffect, useRef } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useProfile } from "../../context/ProfileContext.jsx";
import api, {
  createPostOpInstruction,
  getPostOpInstruction,
  getPostOpInstructions,
  updatePostOpInstruction,
  deletePostOpInstruction,
} from "../../api";
import { toast } from "react-toastify";
import { Upload } from "lucide-react";

const InputField = ({
  label,
  value,
  onChange,
  placeholder,
  description,
  error,
  required,
}) => (
  <div>
    <label className="block text-sm font-medium text-gray-700">
      {label}
      {required && <span className="text-red-500 ml-1">*</span>}
    </label>
    <input
      type="text"
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      className={`mt-1 block w-full px-3 py-2 bg-white border rounded-md shadow-sm placeholder-gray-400 focus:outline-none focus:ring-teal-500 focus:border-teal-500 sm:text-sm ${
        error
          ? "border-red-300 focus:ring-red-500 focus:border-red-500"
          : "border-gray-300"
      }`}
    />
    {error && <p className="mt-1 text-sm text-red-600">{error}</p>}
    {description && <p className="mt-2 text-sm text-gray-500">{description}</p>}
  </div>
);

const TextAreaField = ({
  label,
  value,
  onChange,
  placeholder,
  description,
  rows = 8,
  error,
  required,
}) => (
  <div>
    <label className="block text-sm font-medium text-gray-700">
      {label}
      {required && <span className="text-red-500 ml-1">*</span>}
    </label>
    <textarea
      rows={rows}
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      className={`mt-1 block w-full px-3 py-2 bg-white border rounded-md shadow-sm placeholder-gray-400 focus:outline-none focus:ring-teal-500 focus:border-teal-500 sm:text-sm ${
        error
          ? "border-red-300 focus:ring-red-500 focus:border-red-500"
          : "border-gray-300"
      }`}
    ></textarea>
    {error && <p className="mt-1 text-sm text-red-600">{error}</p>}
    {description && <p className="mt-2 text-sm text-gray-500">{description}</p>}
  </div>
);

const TagMultiSelect = ({
  label,
  options,
  selectedOptions,
  setSelectedOptions,
  description,
  error,
  required,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleToggleOption = (option) => {
    setSelectedOptions((prev) =>
      prev.some((p) => p.value === option.value)
        ? prev.filter((p) => p.value !== option.value)
        : [...prev, option],
    );
  };

  const handleRemoveOption = (e, option) => {
    e.stopPropagation();
    setSelectedOptions((prev) => prev.filter((p) => p.value !== option.value));
  };

  return (
    <div>
      <label className="block text-sm font-medium text-gray-700">
        {label}
        {required && <span className="text-red-500 ml-1">*</span>}
      </label>
      <div className="relative" ref={dropdownRef}>
        <div
          onClick={() => setIsOpen(!isOpen)}
          className={`mt-1 flex flex-wrap items-center gap-2 p-2 bg-white border rounded-md cursor-pointer min-h-[42px] ${
            error
              ? "border-red-300 focus:ring-red-500 focus:border-red-500"
              : "border-gray-300"
          }`}
        >
          {selectedOptions.length > 0 ? (
            selectedOptions.map((option) => (
              <span
                key={option.value}
                className="flex items-center gap-2 bg-teal-100 text-teal-800 text-sm font-medium px-2 py-1 rounded-full"
              >
                {option.label}
                <button
                  type="button"
                  onClick={(e) => handleRemoveOption(e, option)}
                  className="text-teal-600 hover:text-teal-800"
                >
                  &times;
                </button>
              </span>
            ))
          ) : (
            <span className="text-gray-500">Select procedures...</span>
          )}
        </div>
        {isOpen && (
          <div className="absolute z-10 w-full mt-1 bg-white border border-gray-300 rounded-md shadow-lg">
            <ul className="max-h-60 overflow-auto">
              {options.map((option) => (
                <li
                  key={option.value}
                  onClick={() => handleToggleOption(option)}
                  className={`p-2 cursor-pointer hover:bg-gray-100 flex items-center justify-between ${selectedOptions.some((p) => p.value === option.value) ? "bg-teal-50" : ""}`}
                >
                  {option.label}
                  {selectedOptions.some((p) => p.value === option.value) && (
                    <span className="text-teal-500">&#10003;</span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
      {error && <p className="mt-1 text-sm text-red-600">{error}</p>}
      {description && (
        <p className="mt-2 text-sm text-gray-500">{description}</p>
      )}
    </div>
  );
};

const FileUploadField = ({
  label,
  file,
  onFileChange,
  description,
  error,
  required,
  existingFileName,
  existingFileUrl,
}) => {
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef(null);

  const handleDragEnter = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);

    const files = e.dataTransfer.files;
    if (files && files.length > 0) {
      const file = files[0];
      if (file.type === "application/pdf") {
        onFileChange(file);
      } else {
        toast.error("Please upload a PDF file only");
      }
    }
  };

  const handleFileInputChange = (e) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      const file = files[0];
      if (file.type === "application/pdf") {
        onFileChange(file);
      } else {
        toast.error("Please upload a PDF file only");
        e.target.value = null;
      }
    }
  };

  const handleClick = () => {
    fileInputRef.current?.click();
  };

  const handleViewExistingPdf = async (e) => {
    e.stopPropagation();
    if (!existingFileUrl) return;
    try {
      const response = await api.get(existingFileUrl, { responseType: "blob" });
      const fileBlob = new Blob([response.data], { type: "application/pdf" });
      const fileURL = URL.createObjectURL(fileBlob);
      window.open(fileURL, "_blank");
    } catch (error) {
      console.error("Failed to open PDF:", error);
      toast.error("Failed to open PDF. Please try again.");
    }
  };

  return (
    <div>
      <label className="block text-sm font-medium text-gray-700">
        {label}
        {required && <span className="text-red-500 ml-1">*</span>}
      </label>
      <div
        onClick={handleClick}
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`mt-1 flex flex-col justify-center items-center px-6 pt-5 pb-6 border-2 border-dashed rounded-md cursor-pointer transition-colors ${
          isDragging
            ? "border-teal-400 bg-teal-50"
            : error
              ? "border-red-300 hover:border-red-400"
              : "border-gray-300 hover:border-gray-400"
        }`}
      >
        <div className="space-y-1 text-center">
          <Upload className="mx-auto h-12 w-12 text-gray-400" />
          <div className="flex text-sm text-gray-600">
            <span className="relative cursor-pointer rounded-md font-medium text-teal-600 hover:text-teal-500">
              {file
                ? "Replace file"
                : existingFileName
                  ? "Upload a file to replace"
                  : "Upload a file"}
            </span>
            <p className="pl-1">or drag and drop</p>
          </div>
          <p className="text-xs text-gray-500">PDF only, up to 10MB</p>
          {(file || existingFileName) && (
            <div className="pt-2 flex flex-col items-center gap-1">
              <p className="text-sm text-teal-600 font-medium">
                {file
                  ? `Selected: ${file.name}`
                  : `Current: ${existingFileName}`}
              </p>
              {!file && existingFileName && existingFileUrl && (
                <button
                  type="button"
                  onClick={handleViewExistingPdf}
                  className="text-xs text-blue-600 hover:text-blue-800 underline"
                >
                  View current PDF
                </button>
              )}
            </div>
          )}
        </div>
        <input
          ref={fileInputRef}
          type="file"
          className="hidden"
          accept=".pdf,application/pdf"
          onChange={handleFileInputChange}
        />
      </div>
      {error && <p className="mt-1 text-sm text-red-600">{error}</p>}
      {description && (
        <p className="mt-2 text-sm text-gray-500">{description}</p>
      )}
    </div>
  );
};

const PostOpInstructions = () => {
  const { id } = useParams();
  const isEditMode = Boolean(id);
  const [title, setTitle] = useState("");
  const [selectedProcedures, setSelectedProcedures] = useState([]);
  const [version, setVersion] = useState("");
  const [instructionSource, setInstructionSource] = useState("SCRIPT");
  const [content, setContent] = useState("");
  const [pdfFile, setPdfFile] = useState(null);
  const [existingPdfFileName, setExistingPdfFileName] = useState("");
  const [existingPdfUrl, setExistingPdfUrl] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  const [validationErrors, setValidationErrors] = useState({});
  const [availableInstructions, setAvailableInstructions] = useState([]);
  const [selectedInstructionId, setSelectedInstructionId] = useState("");
  const navigate = useNavigate();
  const { profile } = useProfile();

  const procedureOptions = [
    { value: "extraction", label: "Extraction" },
    { value: "implant placement", label: "Implant Placement" },
    { value: "root canal", label: "Root Canal" },
    { value: "filling", label: "Filling" },
    { value: "crown", label: "Crown" },
    { value: "orthodontic adjustment", label: "Orthodontic Adjustment" },
    { value: "periodontal surgery", label: "Periodontal Surgery" },
    { value: "other", label: "Other" },
  ];

  // Fetch available instructions for edit mode dropdown
  useEffect(() => {
    if (isEditMode) {
      const fetchAvailableInstructions = async () => {
        try {
          const response = await getPostOpInstructions(null, 1, 1000);
          setAvailableInstructions(
            response.data.results || response.data || [],
          );
        } catch (error) {
          console.error("Failed to fetch post-op instructions:", error);
        }
      };
      fetchAvailableInstructions();
    }
  }, [isEditMode]);

  // Load instruction when selecting from dropdown
  useEffect(() => {
    if (selectedInstructionId && isEditMode) {
      const fetchInstruction = async () => {
        setIsLoading(true);
        try {
          const { data } = await getPostOpInstruction(selectedInstructionId);
          setTitle(data.title);
          setContent(data.content || "");
          setInstructionSource(data.instruction_source || "SCRIPT");

          const selected = procedureOptions.filter((option) =>
            (data.procedure_type || []).includes(option.value),
          );
          setSelectedProcedures(selected);
          setVersion(data.version || "");

          // Extract a human-friendly filename from the underlying pdf_file path,
          // while using pdf_url as the secure proxy URL for viewing.
          if (data.pdf_file && data.pdf_url) {
            const rawPath = data.pdf_file.split("?")[0];
            const filenameSegment = rawPath.split("/").pop() || "";
            setExistingPdfFileName(filenameSegment);
            setExistingPdfUrl(data.pdf_url);
          } else {
            setExistingPdfFileName("");
            setExistingPdfUrl("");
          }
          setPdfFile(null);
        } catch (error) {
          console.error("Failed to fetch post-op instruction:", error);
          setError("Failed to load instruction data.");
          toast.error("Failed to load instruction data");
        }
        setIsLoading(false);
      };
      fetchInstruction();
    }
  }, [selectedInstructionId, isEditMode]);

  // Auto-select instruction if ID is provided in URL
  useEffect(() => {
    if (id && isEditMode) {
      setSelectedInstructionId(id);
    }
  }, [id, isEditMode]);

  const validateForm = () => {
    const errors = {};

    if (!title.trim()) {
      errors.title = "This field is required.";
    }

    if (selectedProcedures.length === 0) {
      errors.procedure_type = "This field is required.";
    }

    if (instructionSource === "SCRIPT" && !content.trim()) {
      errors.content = "This field is required when creating from script.";
    }

    if (instructionSource === "PDF" && !pdfFile && !existingPdfFileName) {
      errors.pdf_url = "PDF file is required when uploading PDF.";
    }

    setValidationErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!validateForm()) {
      return;
    }

    // Prevent double submission
    if (isLoading) {
      return;
    }

    setIsLoading(true);
    setError(null);
    setValidationErrors({});

    // Set a timeout to prevent infinite loading state
    const timeoutId = setTimeout(() => {
      setIsLoading(false);
      setError("Request timed out. Please try again.");
      toast.error("Request timed out. Please try again.");
    }, 30000); // 30 second timeout

    // Use FormData for file upload
    const formData = new FormData();
    formData.append("title", title);
    formData.append(
      "procedure_type",
      JSON.stringify(selectedProcedures.map((p) => p.value)),
    );
    formData.append("version", version || "");
    formData.append("instruction_source", instructionSource);

    // Only add workplace if user has workplaces
    if (profile?.workplaces && profile.workplaces.length > 0) {
      formData.append("workplace", profile.workplaces[0].id);
    }

    if (instructionSource === "SCRIPT") {
      formData.append("content", content);
    } else if (instructionSource === "PDF" && pdfFile) {
      formData.append("pdf_file", pdfFile);
    }

    try {
      if (isEditMode && selectedInstructionId) {
        await updatePostOpInstruction(selectedInstructionId, formData);
        toast.success("Instruction successfully updated");
      } else {
        await createPostOpInstruction(formData);
        toast.success("Instruction successfully created");
      }

      // Add a small delay to ensure the toast is visible before navigation
      setTimeout(() => {
        navigate("/admin/templates", {
          state: {
            defaultTab: "Post-Op Instructions",
            successMessage: `Instruction successfully ${isEditMode ? "updated" : "created"}.`,
          },
        });
      }, 100);
    } catch (err) {
      console.error("Error saving instruction:", err);

      // Handle different types of errors
      if (err.response?.data) {
        const errorData = err.response.data;

        // Handle validation errors
        if (errorData.pdf_url) {
          setValidationErrors((prev) => ({
            ...prev,
            pdf_url: errorData.pdf_url[0] || errorData.pdf_url,
          }));
          toast.error(
            "PDF file error: " + (errorData.pdf_url[0] || errorData.pdf_url),
          );
        } else if (errorData.content) {
          setValidationErrors((prev) => ({
            ...prev,
            content: errorData.content[0] || errorData.content,
          }));
          toast.error(
            "Content error: " + (errorData.content[0] || errorData.content),
          );
        } else if (errorData.title) {
          setValidationErrors((prev) => ({
            ...prev,
            title: errorData.title[0] || errorData.title,
          }));
          toast.error(
            "Title error: " + (errorData.title[0] || errorData.title),
          );
        } else {
          // Generic error message
          const errorMessage =
            typeof errorData === "string"
              ? errorData
              : errorData.detail ||
                errorData.message ||
                "Failed to save instruction. Please try again.";
          setError(errorMessage);
          toast.error(errorMessage);
        }
      } else if (err.message) {
        setError(err.message);
        toast.error(err.message);
      } else {
        setError("Failed to save instruction. Please try again.");
        toast.error("Failed to save instruction. Please try again.");
      }
    } finally {
      clearTimeout(timeoutId);
      setIsLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!selectedInstructionId) return;

    if (
      window.confirm(
        "Are you sure you want to delete this instruction? This action cannot be undone.",
      )
    ) {
      setIsLoading(true);
      try {
        await deletePostOpInstruction(selectedInstructionId);
        toast.success("Instruction successfully deleted");
        navigate("/admin/templates", {
          state: {
            defaultTab: "Post-Op Instructions",
            successMessage: "Instruction successfully deleted.",
          },
        });
      } catch (err) {
        setError("Failed to delete instruction. Please try again.");
        toast.error("Failed to delete instruction");
        console.error(err);
      } finally {
        setIsLoading(false);
      }
    }
  };

  return (
    <div className="max-w-4xl mx-auto py-10 px-4 sm:px-6 lg:px-8">
      <div className="bg-white p-8 rounded-lg shadow-md">
        <div className="flex justify-between items-center mb-8">
          <h1 className="text-2xl font-bold text-gray-900">
            {isEditMode
              ? "Edit Post-operative Instructions"
              : "Add Post-operative Instructions"}
          </h1>
          <button
            type="button"
            onClick={() =>
              navigate("/admin/templates", {
                state: { defaultTab: "Post-Op Instructions" },
              })
            }
            className="bg-gray-200 text-gray-700 px-4 py-2 rounded-md text-sm font-medium hover:bg-gray-300"
          >
            Back to Dashboard
          </button>
        </div>

        {error && (
          <div
            className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded relative mb-4"
            role="alert"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-6">
          {isEditMode && (
            <div>
              <label className="block text-sm font-medium text-gray-700">
                Select Instruction to Edit
                <span className="text-red-500 ml-1">*</span>
              </label>
              <select
                value={selectedInstructionId}
                onChange={(e) => setSelectedInstructionId(e.target.value)}
                className="mt-1 block w-full px-3 py-2 bg-white border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-teal-500 focus:border-teal-500 sm:text-sm"
              >
                <option value="">Select an instruction...</option>
                {availableInstructions.map((instruction) => (
                  <option key={instruction.id} value={instruction.id}>
                    {instruction.title}
                  </option>
                ))}
              </select>
            </div>
          )}

          <InputField
            label="Instruction Title"
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              if (validationErrors.title) {
                setValidationErrors((prev) => ({ ...prev, title: null }));
              }
            }}
            placeholder="e.g., Post-Extraction Instructions"
            description="A descriptive title for these post-operative instructions."
            error={validationErrors.title}
            required={true}
          />

          <TagMultiSelect
            label="Procedure Types"
            options={procedureOptions}
            selectedOptions={selectedProcedures}
            setSelectedOptions={(newOptions) => {
              setSelectedProcedures(newOptions);
              if (validationErrors.procedure_type && newOptions.length > 0) {
                setValidationErrors((prev) => ({
                  ...prev,
                  procedure_type: null,
                }));
              }
            }}
            description="Select all dental procedures these instructions are relevant for."
            error={validationErrors.procedure_type}
            required={true}
          />

          <InputField
            label="Version"
            value={version}
            onChange={(e) => setVersion(e.target.value)}
            placeholder="e.g., 1.0, A, Latest"
            description="A version identifier for this set of instructions."
          />

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Instruction Source
              <span className="text-red-500 ml-1">*</span>
            </label>
            <div className="flex gap-4">
              <label className="flex items-center">
                <input
                  type="radio"
                  value="SCRIPT"
                  checked={instructionSource === "SCRIPT"}
                  onChange={(e) => {
                    setInstructionSource(e.target.value);
                    setValidationErrors((prev) => ({
                      ...prev,
                      content: null,
                      pdf_url: null,
                    }));
                  }}
                  className="h-4 w-4 text-teal-600 focus:ring-teal-500 border-gray-300"
                />
                <span className="ml-2 text-sm text-gray-700">
                  Create from Script
                </span>
              </label>
              <label className="flex items-center">
                <input
                  type="radio"
                  value="PDF"
                  checked={instructionSource === "PDF"}
                  onChange={(e) => {
                    setInstructionSource(e.target.value);
                    setValidationErrors((prev) => ({
                      ...prev,
                      content: null,
                      pdf_url: null,
                    }));
                  }}
                  className="h-4 w-4 text-teal-600 focus:ring-teal-500 border-gray-300"
                />
                <span className="ml-2 text-sm text-gray-700">Upload PDF</span>
              </label>
            </div>
          </div>

          {instructionSource === "SCRIPT" && (
            <TextAreaField
              label="Post-operative Instruction Script"
              value={content}
              onChange={(e) => {
                setContent(e.target.value);
                if (validationErrors.content) {
                  setValidationErrors((prev) => ({ ...prev, content: null }));
                }
              }}
              placeholder="Enter your post-operative instructions here. Use placeholders like..."
              description="Compose your post-operative instructions using dynamic placeholders for automated note generation."
              rows={10}
              error={validationErrors.content}
              required={true}
            />
          )}

          {instructionSource === "PDF" && (
            <FileUploadField
              label="Upload Instruction PDF"
              file={pdfFile}
              onFileChange={(file) => {
                setPdfFile(file);
                if (validationErrors.pdf_url) {
                  setValidationErrors((prev) => ({ ...prev, pdf_url: null }));
                }
              }}
              existingFileName={existingPdfFileName}
              existingFileUrl={existingPdfUrl}
              error={validationErrors.pdf_url}
              required={true}
            />
          )}

          <div className="flex justify-between pt-4">
            {isEditMode && selectedInstructionId && (
              <button
                type="button"
                onClick={handleDelete}
                className="bg-red-600 hover:bg-red-700 text-white py-2 px-6 rounded-md shadow-sm text-sm font-medium"
                disabled={isLoading}
              >
                Delete
              </button>
            )}
            <div
              className={`flex ${isEditMode ? "ml-auto" : "w-full justify-end"} space-x-4`}
            >
              <button
                type="button"
                onClick={() =>
                  navigate("/admin/templates", {
                    state: { defaultTab: "Post-Op Instructions" },
                  })
                }
                className="bg-gray-200 hover:bg-gray-300 text-gray-700 py-2 px-6 rounded-md shadow-sm text-sm font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="bg-teal-600 hover:bg-teal-700 text-white py-2 px-6 rounded-md shadow-sm text-sm font-medium"
                disabled={isLoading || (isEditMode && !selectedInstructionId)}
              >
                {isLoading
                  ? "Saving..."
                  : isEditMode
                    ? "Update Instructions"
                    : "Create Instructions"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

export default PostOpInstructions;
