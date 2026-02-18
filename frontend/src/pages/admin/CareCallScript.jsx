import React, { useState, useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  createCareCallInstruction,
  getCareCallInstruction,
  updateCareCallInstruction,
} from "../../api";
import { useProfile } from "../../context/ProfileContext.jsx";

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

const SelectField = ({
  label,
  value,
  onChange,
  options,
  description,
  error,
  required,
}) => (
  <div>
    <label className="block text-sm font-medium text-gray-700">
      {label}
      {required && <span className="text-red-500 ml-1">*</span>}
    </label>
    <select
      value={value}
      onChange={onChange}
      className={`mt-1 block w-full px-3 py-2 bg-white border rounded-md shadow-sm focus:outline-none focus:ring-teal-500 focus:border-teal-500 sm:text-sm ${
        error
          ? "border-red-300 focus:ring-red-500 focus:border-red-500"
          : "border-gray-300"
      }`}
    >
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
    {error && <p className="mt-1 text-sm text-red-600">{error}</p>}
    {description && <p className="mt-2 text-sm text-gray-500">{description}</p>}
  </div>
);

const ManageCareCallScript = () => {
  const { id } = useParams();
  const isEditMode = Boolean(id);
  const [title, setTitle] = useState("");
  const [procedureType, setProcedureType] = useState("");
  const [version, setVersion] = useState("");
  const [content, setContent] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);
  const [validationErrors, setValidationErrors] = useState({});
  const navigate = useNavigate();
  const { profile } = useProfile();

  useEffect(() => {
    if (isEditMode) {
      const fetchInstruction = async () => {
        try {
          const { data } = await getCareCallInstruction(id);
          setTitle(data.title);
          setProcedureType(data.procedure_type);
          setVersion(data.version);
          setContent(data.content);
        } catch (error) {
          console.error("Failed to fetch care call instruction:", error);
          setError("Failed to load instruction data.");
        }
      };
      fetchInstruction();
    }
  }, [id, isEditMode]);

  const procedureTypes = [
    { value: "", label: "Select Procedure Type" },
    { value: "extraction", label: "Post-Extraction Care Call" },
    { value: "implant", label: "Implant Follow-up" },
    { value: "root_canal", label: "Root Canal Check-in" },
  ];

  const handleCancel = () => {
    setTitle("");
    setProcedureType("");
    setVersion("");
    setContent("");
    setError(null);
    setSuccess(null);
  };

  const validateForm = () => {
    const errors = {};

    if (!title.trim()) {
      errors.title = "This field is required.";
    }

    if (!procedureType || procedureType === "") {
      errors.procedureType = "This field is required.";
    }

    if (!content.trim()) {
      errors.content = "This field is required.";
    }

    setValidationErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!validateForm()) {
      return;
    }

    setIsLoading(true);
    setError(null);

    const payload = {
      title,
      procedure_type: procedureType,
      version,
      content,
      created_by: profile.id,
    };

    try {
      if (isEditMode) {
        await updateCareCallInstruction(id, payload);
      } else {
        await createCareCallInstruction(payload);
      }
      navigate("/admin/templates", {
        state: {
          defaultTab: "Care-Call Instructions",
          successMessage: `Script successfully ${isEditMode ? "updated" : "created"}.`,
        },
      });
    } catch (err) {
      setError("Failed to save care call script. Please try again.");
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto py-10 px-4 sm:px-6 lg:px-8">
      <div className="text-center">
        <h1 className="text-3xl font-bold text-gray-800 mb-4">
          {isEditMode ? "Edit Care Call Script" : "Add Care Call Script"}
        </h1>
      </div>
      <div className="bg-white p-8 rounded-lg shadow-md">
        {error && (
          <div
            className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded relative mb-4"
            role="alert"
          >
            {error}
          </div>
        )}
        {success && (
          <div
            className="bg-green-100 border border-green-400 text-green-700 px-4 py-3 rounded relative mb-4"
            role="alert"
          >
            {success}
          </div>
        )}
        <div className="flex justify-between items-center mb-6">
          <h2 className="text-2xl font-semibold text-gray-800 mb-6">
            {isEditMode ? "Edit Care-Call Script" : "Create Care-Call Script"}
          </h2>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          <InputField
            label="Script Title"
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              if (validationErrors.title) {
                setValidationErrors((prev) => ({ ...prev, title: null }));
              }
            }}
            placeholder="e.g., Post-Extraction Care Call"
            description="A descriptive title for the care call script."
            error={validationErrors.title}
            required={true}
          />
          <SelectField
            label="Procedure Type"
            value={procedureType}
            onChange={(e) => {
              setProcedureType(e.target.value);
              if (validationErrors.procedureType) {
                setValidationErrors((prev) => ({
                  ...prev,
                  procedureType: null,
                }));
              }
            }}
            options={procedureTypes}
            description="The dental procedure this care call script is designed for."
            error={validationErrors.procedureType}
            required={true}
          />
          <InputField
            label="Version"
            value={version}
            onChange={(e) => setVersion(e.target.value)}
            placeholder="e.g., 1.0, A, Draft"
            description="A version identifier for this specific script (e.g., 1.0, 2.1, Draft)."
          />
          <TextAreaField
            label="Build Script"
            value={content}
            onChange={(e) => {
              setContent(e.target.value);
              if (validationErrors.content) {
                setValidationErrors((prev) => ({ ...prev, content: null }));
              }
            }}
            placeholder="Enter your care call script here. Use placeholders like:..."
            description="Compose your care call script using dynamic placeholders for automated note generation."
            error={validationErrors.content}
            required={true}
          />
          <div className="flex justify-end space-x-4">
            <button
              type="button"
              onClick={() =>
                navigate("/admin/templates", {
                  state: { defaultTab: "Care-Call Instructions" },
                })
              }
              className="bg-red-600 hover:bg-red-700 text-white py-2 px-6 rounded-md shadow-sm text-sm font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="bg-teal-600 hover:bg-teal-700 text-white py-2 px-4 rounded-md shadow-sm text-sm font-medium"
              disabled={isLoading}
            >
              {isLoading
                ? "Saving..."
                : isEditMode
                  ? "Update Script"
                  : "Create Script"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default ManageCareCallScript;
