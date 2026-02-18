import React, { useState, useEffect, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
  getNoteTemplate,
  updateNoteTemplate,
  createNoteTemplate,
  getNoteTemplates,
  getPostOpInstructions,
  getCareCallInstructions,
  getPlaceholders,
  getWorkplaces,
} from "../../api";
import { useProfile } from "../../context/ProfileContext.jsx";
import TemplateEditor from "../../components/TemplateEditor";

const InputField = ({
  label,
  placeholder,
  description,
  name,
  value,
  onChange,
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
      name={name}
      value={value ?? ""}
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

const SelectField = ({
  label,
  name,
  value,
  onChange,
  options,
  description,
}) => (
  <div>
    <label className="block text-sm font-medium text-gray-700">{label}</label>
    <select
      name={name}
      value={value ?? ""}
      onChange={onChange}
      className="mt-1 block w-full px-3 py-2 bg-white border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-teal-500 focus:border-teal-500 sm:text-sm"
    >
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
    {description && <p className="mt-2 text-sm text-gray-500">{description}</p>}
  </div>
);

const TextAreaField = ({
  label,
  placeholder,
  description,
  rows = 4,
  name,
  value,
  onChange,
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
      name={name}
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

const TemplateViewModal = ({ template, onClose }) => {
  if (!template) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex justify-center items-center z-50">
      <div className="bg-white rounded-lg shadow-xl p-6 w-full max-w-2xl relative">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-gray-500 hover:text-gray-800"
        >
          <svg
            className="h-6 w-6"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M6 18L18 6M6 6l12 12"
            />
          </svg>
        </button>
        <h2 className="text-2xl font-bold mb-4 text-gray-800">
          {template.template_name}
        </h2>
        <div className="space-y-4 text-sm">
          <div>
            <h3 className="font-semibold text-gray-600">Content:</h3>
            <p className="text-gray-800 bg-gray-50 p-3 rounded-md mt-1 whitespace-pre-wrap">
              {template.template_content}
            </p>
          </div>
          <div>
            <h3 className="font-semibold text-gray-600">Triggers:</h3>
            <div className="grid grid-cols-2 gap-2 mt-1">
              <p>
                <span className="font-medium">Template Category:</span>{" "}
                {template.Template_Category || "N/A"}
              </p>
              <p>
                <span className="font-medium">Tooth ID:</span>{" "}
                {template.tooth_identifier_trigger || "N/A"}
              </p>
              <p>
                <span className="font-medium">Surface:</span>{" "}
                {template.surface_trigger || "N/A"}
              </p>
              <p>
                <span className="font-medium">Finding:</span>{" "}
                {template.finding_trigger || "N/A"}
              </p>
              <p>
                <span className="font-medium">Complication:</span>{" "}
                {template.complication_trigger || "N/A"}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

const NoteTemplates = () => {
  const navigate = useNavigate();
  const { id } = useParams();
  const isEditMode = Boolean(id);
  const { profile } = useProfile();

  const [allTemplates, setAllTemplates] = useState([]);
  const [templateSearchTerm, setTemplateSearchTerm] = useState("");
  const [filteredTemplates, setFilteredTemplates] = useState([]);
  const [allPostOpInstructions, setAllPostOpInstructions] = useState([]);
  const [postOpSearchTerm, setPostOpSearchTerm] = useState("");
  const [filteredPostOp, setFilteredPostOp] = useState([]);
  const [allCareCallInstructions, setAllCareCallInstructions] = useState([]);
  const [careCallSearchTerm, setCareCallSearchTerm] = useState("");
  const [filteredCareCall, setFilteredCareCall] = useState([]);

  const [isTemplateDropdownOpen, setIsTemplateDropdownOpen] = useState(false);
  const [isPostOpDropdownOpen, setIsPostOpDropdownOpen] = useState(false);
  const [isCareCallDropdownOpen, setIsCareCallDropdownOpen] = useState(false);

  const [allPlaceholders, setAllPlaceholders] = useState([]);
  const [placeholderSearchTerm, setPlaceholderSearchTerm] = useState("");
  const [filteredPlaceholders, setFilteredPlaceholders] = useState([]);
  const [isPlaceholderDropdownOpen, setIsPlaceholderDropdownOpen] =
    useState(false);
  const placeholderDropdownRef = useRef(null);

  const [workplaces, setWorkplaces] = useState([]);
  const [workplaceSearchTerm, setWorkplaceSearchTerm] = useState("");
  const [filteredWorkplaces, setFilteredWorkplaces] = useState([]);
  const [isWorkplaceDropdownOpen, setIsWorkplaceDropdownOpen] = useState(false);
  const [categorySearchTerm, setCategorySearchTerm] = useState("");
  const [isCategoryDropdownOpen, setIsCategoryDropdownOpen] = useState(false);

  const initialState = {
    template_name: "",
    icon: "",
    Template_Category: "",
    tooth_identifier_trigger: "",
    surface_trigger: "",
    finding_trigger: "",
    complication_trigger: "",
    patient_age_trigger: "",
    gender_trigger: "",
    trigger_keywords: [],
    generic_terms: "",
    on_screen_prompt: "",
    linked_templates: [],
    linked_post_operative_instructions: [],
    linked_care_call_instructions: [],
    placeholders: [],
    template_content: "",
    scope: "",
    workplace: null,
  };
  const [formData, setFormData] = useState(initialState);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);
  const [validationErrors, setValidationErrors] = useState({});

  // Normalised, de-duplicated list of selected template categories.
  // We store multiple categories in Template_Category as a single string
  // separated by "||" so that category names containing commas (e.g.
  // "Preventive, Prophylactic...") are treated as a single value.
  const selectedCategories = (() => {
    const raw = formData.Template_Category;
    if (!raw) return [];

    const parts = raw.includes("||") ? raw.split("||") : [raw];
    return Array.from(
      new Set(parts.map((c) => c.trim()).filter((c) => c.length > 0)),
    );
  })();

  useEffect(() => {
    const fetchInitialData = async () => {
      try {
        setIsLoading(true);

        // Fetch all data in parallel
        const [
          placeholdersRes,
          templatesRes,
          postOpRes,
          careCallRes,
          workplacesRes,
        ] = await Promise.all([
          getPlaceholders(),
          getNoteTemplates(1, 100), // Get more templates
          getPostOpInstructions(),
          getCareCallInstructions(),
          getWorkplaces(),
        ]);

        // Set all available data with array validation
        // Handle paginated responses (results array) vs direct arrays
        setAllPlaceholders(
          Array.isArray(placeholdersRes.data?.results)
            ? placeholdersRes.data.results
            : Array.isArray(placeholdersRes.data)
              ? placeholdersRes.data
              : [],
        );
        setAllTemplates(
          Array.isArray(templatesRes.data?.results)
            ? templatesRes.data.results
            : Array.isArray(templatesRes.data)
              ? templatesRes.data
              : [],
        );
        setAllPostOpInstructions(
          Array.isArray(postOpRes.data?.results)
            ? postOpRes.data.results
            : Array.isArray(postOpRes.data)
              ? postOpRes.data
              : [],
        );
        setAllCareCallInstructions(
          Array.isArray(careCallRes.data?.results)
            ? careCallRes.data.results
            : Array.isArray(careCallRes.data)
              ? careCallRes.data
              : [],
        );
        setWorkplaces(
          Array.isArray(workplacesRes.data?.results)
            ? workplacesRes.data.results
            : Array.isArray(workplacesRes.data)
              ? workplacesRes.data
              : [],
        );

        console.log("Data after setting state:", {
          placeholdersCount: Array.isArray(placeholdersRes.data?.results)
            ? placeholdersRes.data.results.length
            : Array.isArray(placeholdersRes.data)
              ? placeholdersRes.data.length
              : 0,
          templatesCount: Array.isArray(templatesRes.data?.results)
            ? templatesRes.data.results.length
            : Array.isArray(templatesRes.data)
              ? templatesRes.data.length
              : 0,
          postOpCount: Array.isArray(postOpRes.data?.results)
            ? postOpRes.data.results.length
            : Array.isArray(postOpRes.data)
              ? postOpRes.data.length
              : 0,
          careCallCount: Array.isArray(careCallRes.data?.results)
            ? careCallRes.data.results.length
            : Array.isArray(careCallRes.data)
              ? careCallRes.data.length
              : 0,
          workplacesCount: Array.isArray(workplacesRes.data?.results)
            ? workplacesRes.data.results.length
            : Array.isArray(workplacesRes.data)
              ? workplacesRes.data.length
              : 0,
        });

        if (id) {
          // Fetch the specific template data
          const templateRes = await getNoteTemplate(id);
          const templateData = templateRes.data;

          // Check if this is a global template and user is Tenant Admin
          const isGlobalTemplate = templateData.is_global_template === true;
          const isTenantAdmin = profile?.role === "Tenant Admin";

          if (isGlobalTemplate && isTenantAdmin) {
            // Show info message that editing will create a tenant copy
            setSuccess(
              "Note: This is a global template. Editing will create a tenant-specific copy with your organization's name appended to the title.",
            );
          }

          // Prepare the form data with resolved linked items
          const formData = {
            ...templateData,
            workplace: templateData.workplace || null,
            placeholders: templateData.placeholders || [],
            linked_templates: templateData.linked_templates || [],
            linked_post_operative_instructions:
              templateData.linked_post_operative_instructions || [],
            linked_care_call_instructions:
              templateData.linked_care_call_instructions || [],
          };

          setFormData(formData);
        } else {
          // Set default values for new template
          setFormData(initialState);
        }
      } catch (error) {
        console.error("Error fetching initial data:", error);

        // Provide more specific error messages
        let errorMessage = "Failed to load data. Please refresh the page.";

        if (error.response) {
          const status = error.response.status;
          const data = error.response.data;

          if (status === 403) {
            errorMessage =
              "You don't have permission to access this resource. Please contact your administrator.";
          } else if (status === 404) {
            errorMessage =
              "Resource not found. It may have been deleted or you don't have access.";
          } else if (status === 401) {
            errorMessage = "Your session has expired. Please log in again.";
          } else if (data?.detail) {
            errorMessage = data.detail;
          } else if (data?.error) {
            errorMessage = data.error;
          } else if (typeof data === "string") {
            errorMessage = data;
          }
        } else if (error.message) {
          errorMessage = `Error: ${error.message}`;
        }

        setError(errorMessage);
      } finally {
        setIsLoading(false);
      }
    };

    fetchInitialData();
  }, [id]); // Note: profile is checked inside fetchInitialData when needed

  useEffect(() => {
    const templatesArray = Array.isArray(allTemplates) ? allTemplates : [];

    if (templateSearchTerm && templateSearchTerm.trim()) {
      const filtered = templatesArray.filter((template) => {
        const matches =
          template &&
          template.template_name &&
          template.template_name
            .toLowerCase()
            .includes(templateSearchTerm.toLowerCase().trim());
        return matches;
      });
      setFilteredTemplates(filtered);
    } else {
      setFilteredTemplates(templatesArray);
    }
  }, [templateSearchTerm, allTemplates]);

  useEffect(() => {
    const placeholdersArray = Array.isArray(allPlaceholders)
      ? allPlaceholders
      : [];
    if (placeholderSearchTerm && placeholderSearchTerm.trim()) {
      const filtered = placeholdersArray.filter(
        (p) =>
          p &&
          p.name &&
          p.name
            .toLowerCase()
            .includes(placeholderSearchTerm.toLowerCase().trim()),
      );
      setFilteredPlaceholders(filtered);
    } else {
      setFilteredPlaceholders(placeholdersArray);
    }
  }, [placeholderSearchTerm, allPlaceholders]);

  useEffect(() => {
    const postOpArray = Array.isArray(allPostOpInstructions)
      ? allPostOpInstructions
      : [];
    if (postOpSearchTerm && postOpSearchTerm.trim()) {
      const filtered = postOpArray.filter(
        (instruction) =>
          instruction &&
          instruction.title &&
          instruction.title
            .toLowerCase()
            .includes(postOpSearchTerm.toLowerCase().trim()),
      );
      setFilteredPostOp(filtered);
    } else {
      setFilteredPostOp(postOpArray);
    }
  }, [postOpSearchTerm, allPostOpInstructions]);

  useEffect(() => {
    const careCallArray = Array.isArray(allCareCallInstructions)
      ? allCareCallInstructions
      : [];
    if (careCallSearchTerm && careCallSearchTerm.trim()) {
      const filtered = careCallArray.filter(
        (instruction) =>
          instruction &&
          instruction.title &&
          instruction.title
            .toLowerCase()
            .includes(careCallSearchTerm.toLowerCase().trim()),
      );
      setFilteredCareCall(filtered);
    } else {
      setFilteredCareCall(careCallArray);
    }
  }, [careCallSearchTerm, allCareCallInstructions]);

  useEffect(() => {
    const workplacesArray = Array.isArray(workplaces) ? workplaces : [];
    if (workplaceSearchTerm && workplaceSearchTerm.trim()) {
      setFilteredWorkplaces(
        workplacesArray.filter(
          (wp) =>
            wp &&
            wp.name &&
            wp.name
              .toLowerCase()
              .includes(workplaceSearchTerm.toLowerCase().trim()),
        ),
      );
    } else {
      setFilteredWorkplaces(workplacesArray);
    }
  }, [workplaceSearchTerm, workplaces]);

  // Handle click outside to close placeholder dropdown
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (
        placeholderDropdownRef.current &&
        !placeholderDropdownRef.current.contains(event.target)
      ) {
        setIsPlaceholderDropdownOpen(false);
      }
    };

    if (isPlaceholderDropdownOpen) {
      document.addEventListener("mousedown", handleClickOutside);
      return () => {
        document.removeEventListener("mousedown", handleClickOutside);
      };
    }
  }, [isPlaceholderDropdownOpen]);

  const handleSelectTemplate = (template) => {
    if (!template || !template.id) return;
    const currentTemplates = formData.linked_templates || [];
    if (!currentTemplates.find((t) => t && t.id === template.id)) {
      setFormData((prevState) => ({
        ...prevState,
        linked_templates: [...currentTemplates, template],
      }));
    }
    setTemplateSearchTerm("");
    setIsTemplateDropdownOpen(false);
  };

  const handleRemoveTemplate = (templateId) => {
    if (!templateId) return;
    setFormData((prevState) => ({
      ...prevState,
      linked_templates: (prevState.linked_templates || []).filter(
        (t) => t && t.id !== templateId,
      ),
    }));
  };

  const handleSelectPostOp = (inst) => {
    if (!inst || !inst.id) return;
    const currentInstructions =
      formData.linked_post_operative_instructions || [];
    if (!currentInstructions.find((i) => i && i.id === inst.id)) {
      setFormData((prevState) => ({
        ...prevState,
        linked_post_operative_instructions: [...currentInstructions, inst],
      }));
    }
    setPostOpSearchTerm("");
    setIsPostOpDropdownOpen(false);
  };

  const handleRemovePostOp = (instId) => {
    if (!instId) return;
    setFormData((prevState) => ({
      ...prevState,
      linked_post_operative_instructions: (
        prevState.linked_post_operative_instructions || []
      ).filter((i) => i && i.id !== instId),
    }));
  };

  const handleSelectCareCall = (inst) => {
    if (!inst || !inst.id) return;
    const currentInstructions = formData.linked_care_call_instructions || [];
    if (!currentInstructions.find((i) => i && i.id === inst.id)) {
      setFormData((prevState) => ({
        ...prevState,
        linked_care_call_instructions: [...currentInstructions, inst],
      }));
    }
    setCareCallSearchTerm("");
    setIsCareCallDropdownOpen(false);
  };

  const handleRemoveCareCall = (instId) => {
    if (!instId) return;
    setFormData((prevState) => ({
      ...prevState,
      linked_care_call_instructions: (
        prevState.linked_care_call_instructions || []
      ).filter((i) => i && i.id !== instId),
    }));
  };

  const handleSelectPlaceholder = (placeholder) => {
    if (!placeholder || !placeholder.id) return;
    const currentPlaceholders = formData.placeholders || [];
    if (!currentPlaceholders.find((p) => p && p.id === placeholder.id)) {
      setFormData((prevState) => ({
        ...prevState,
        placeholders: [...currentPlaceholders, placeholder],
      }));
    }
    setPlaceholderSearchTerm("");
    setIsPlaceholderDropdownOpen(false);
  };

  const handleRemovePlaceholder = (id) => {
    if (!id) return;
    setFormData((prevState) => ({
      ...prevState,
      placeholders: (prevState.placeholders || []).filter(
        (p) => p && p.id !== id,
      ),
    }));
  };

  const handleSelectWorkplace = (workplace) => {
    setFormData((prev) => ({ ...prev, workplace: workplace.id }));
    setWorkplaceSearchTerm("");
    if (validationErrors.workplace) {
      setValidationErrors((prev) => ({ ...prev, workplace: null }));
    }
    setIsWorkplaceDropdownOpen(false);
  };

  const handleRemoveWorkplace = () => {
    setFormData((prev) => ({ ...prev, workplace: null }));
    // Note: Don't clear workplace validation error on removal since it becomes required again
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const validateForm = () => {
    const errors = {};

    if (!formData.template_name.trim()) {
      errors.template_name = "This field is required.";
    }

    if (!formData.scope) {
      errors.scope = "This field is required.";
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

    // Prepare submission data by mapping linked items to their IDs
    const submissionData = {
      ...formData,
      linked_templates: (formData.linked_templates || []).map((item) =>
        typeof item === "object" ? item.id : item,
      ),
      linked_post_operative_instructions: (
        formData.linked_post_operative_instructions || []
      ).map((item) => (typeof item === "object" ? item.id : item)),
      linked_care_call_instructions: (
        formData.linked_care_call_instructions || []
      ).map((item) => (typeof item === "object" ? item.id : item)),
      placeholders: (formData.placeholders || []).map((item) =>
        typeof item === "object" ? item.id : item,
      ),
      workplace: formData.scope === "WORKPLACE" ? formData.workplace : null,
    };

    try {
      if (isEditMode) {
        const response = await updateNoteTemplate(id, submissionData);

        // Check if a tenant copy was created (for global templates)
        const isGlobalTemplate = formData.is_global_template === true;
        const isTenantAdmin = profile?.role === "Tenant Admin";

        if (isGlobalTemplate && isTenantAdmin && response.data) {
          // A tenant copy was created
          const newTemplateName =
            response.data.template_name || submissionData.template_name;
          navigate("/admin/templates", {
            state: {
              defaultTab: "Note Templates",
              successMessage: `Tenant-specific template "${newTemplateName}" created successfully. The original global template remains unchanged.`,
            },
          });
          return;
        }

        // Regular template update
        navigate("/admin/templates", {
          state: {
            defaultTab: "Note Templates",
            successMessage: `Template successfully updated.`,
          },
        });
      } else {
        await createNoteTemplate(submissionData);

        // Navigate back to the templates list with a success message
        navigate("/admin/templates", {
          state: {
            defaultTab: "Note Templates",
            successMessage: `Template successfully created.`,
          },
        });
      }
    } catch (err) {
      const data = err?.response?.data;
      console.error("Failed to save template:", data || err.message);
      const fieldErrors = {};
      let topError = null;

      if (data) {
        if (typeof data === "string") {
          topError = data;
        } else {
          if (data.detail) topError = data.detail;
          Object.keys(data).forEach((k) => {
            if (k === "detail") return;
            const v = data[k];
            if (Array.isArray(v)) fieldErrors[k] = v.join(" ");
            else if (typeof v === "string") fieldErrors[k] = v;
            else if (v && typeof v === "object")
              fieldErrors[k] = JSON.stringify(v);
          });
        }
      }

      setValidationErrors((prev) => ({ ...prev, ...fieldErrors }));
      setError(
        topError || fieldErrors.template_name || "Failed to save template.",
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="p-0 sm:p-4">
      <form
        onSubmit={handleSubmit}
        className="bg-white p-3 sm:p-8 rounded-lg shadow-md"
      >
        <h1 className="text-2xl font-bold text-gray-900">
          {isEditMode ? "Edit Note Template" : "Create Note Template"}
        </h1>
        <p className="text-sm text-gray-500 mb-8">
          Define the template's properties, keywords, and content.
        </p>
        {isEditMode &&
          formData.is_global_template &&
          profile?.role === "Tenant Admin" && (
            <div className="bg-blue-50 border border-blue-200 text-blue-800 px-4 py-3 rounded mb-4">
              <p className="font-semibold">ℹ️ Global Template Notice</p>
              <p className="text-sm mt-1">
                You are editing a global template. Your changes will create a
                tenant-specific copy with your organization's name appended to
                the title. The original global template will remain unchanged.
              </p>
            </div>
          )}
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

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <div className="lg:col-span-2 space-y-6">
            <InputField
              label="Template Name"
              name="template_name"
              value={formData.template_name}
              onChange={(e) => {
                handleChange(e);
                if (validationErrors.template_name) {
                  setValidationErrors((prev) => ({
                    ...prev,
                    template_name: null,
                  }));
                }
              }}
              placeholder="e.g., Standard Restoration"
              required={true}
            />
            <InputField
              label="Icon (e.g., Unicode Char, Emoji)"
              name="icon"
              value={formData.icon}
              onChange={handleChange}
              placeholder="e.g., 🦷, 💉"
            />
            <div>
              <label className="block text-sm font-medium text-gray-700">
                Template Category
              </label>
              {/* Search input similar to Linked Templates */}
              <div className="mt-1 relative">
                <input
                  type="text"
                  placeholder="Type to search categories..."
                  value={categorySearchTerm}
                  onChange={(e) => setCategorySearchTerm(e.target.value)}
                  onFocus={() => setIsCategoryDropdownOpen(true)}
                  onBlur={() =>
                    setTimeout(() => setIsCategoryDropdownOpen(false), 150)
                  }
                  className="w-full px-3 py-2 bg-white border border-gray-300 rounded-md shadow-sm"
                />
                {isCategoryDropdownOpen && (
                  <div className="absolute z-10 w-full bg-white border border-gray-300 rounded-md mt-1 max-h-40 overflow-y-auto text-sm">
                    {[
                      "Mandatory Clinical Notes",
                      "Diagnostic Services",
                      "Preventive, Prophylactic...",
                      "Periodontics",
                      "Oral Surgery",
                      "Endodontics",
                      "Restorative Services",
                      "Prosthodontics",
                      "Dentures & Maxillofacial",
                      "Orthodontics",
                      "Miscellaneous Services",
                    ]
                      .filter((cat) =>
                        categorySearchTerm.trim().length === 0
                          ? true
                          : cat
                              .toLowerCase()
                              .includes(categorySearchTerm.toLowerCase()),
                      )
                      .map((cat) => {
                        const isSelected = selectedCategories.includes(cat);
                        return (
                          <div
                            key={cat}
                            onMouseDown={(e) => {
                              e.preventDefault();
                              if (selectedCategories.includes(cat)) {
                                // Do not add duplicates; just close search
                                setCategorySearchTerm("");
                                return;
                              }
                              const updated = [...selectedCategories, cat];
                              setFormData((prev) => ({
                                ...prev,
                                Template_Category: updated.join("||"),
                              }));
                              setCategorySearchTerm("");
                            }}
                            className={`px-4 py-2 cursor-pointer ${
                              isSelected
                                ? "bg-teal-50 text-teal-700 font-medium"
                                : "hover:bg-gray-100"
                            }`}
                          >
                            {cat}
                          </div>
                        );
                      })}
                  </div>
                )}
              </div>
              {/* Selected categories displayed as chips */}
              <div className="mt-2 min-h-[3rem] border border-gray-300 text-gray-500 rounded-md p-2 bg-gray-50">
                <div className="flex flex-wrap gap-2">
                  {selectedCategories.map((cat) => (
                    <span
                      key={cat}
                      className="inline-flex items-center px-2 py-1 rounded-md text-sm font-medium bg-gray-200"
                    >
                      {cat}
                      <button
                        type="button"
                        onClick={() => {
                          const updated = selectedCategories.filter(
                            (c) => c !== cat,
                          );
                          setFormData((prev) => ({
                            ...prev,
                            Template_Category: updated.join("||"),
                          }));
                        }}
                        className="ml-1 text-red-500 hover:text-red-700"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              </div>
              <p className="mt-2 text-sm text-gray-500">
                Search for and select one or more clinical categories this
                template belongs to.
              </p>
            </div>
            <InputField
              label="Finding Trigger"
              name="finding_trigger"
              value={formData.finding_trigger}
              onChange={handleChange}
              placeholder="e.g., Caries, Fracture, Infection"
            />
            <InputField
              label="Complication Trigger"
              name="complication_trigger"
              value={formData.complication_trigger}
              onChange={handleChange}
              placeholder="e.g., Post-op pain, Swelling, Allergy"
            />
            <InputField
              label="Patient Age Trigger"
              name="patient_age_trigger"
              value={formData.patient_age_trigger}
              onChange={handleChange}
              placeholder="e.g., 0-12, 13-18, 65+"
              description="Specify an age range (e.g., '0-12', '13-18', '65+') or a single age for the trigger."
            />
            <SelectField
              label="Gender Trigger"
              name="gender_trigger"
              value={formData.gender_trigger}
              onChange={handleChange}
              options={[
                { value: "", label: "Select gender..." },
                { value: "Male", label: "Male" },
                { value: "Female", label: "Female" },
              ]}
              description="Select the patient's gender to trigger this template."
            />
            <div>
              <label className="block text-sm font-medium text-gray-700">
                Trigger Keywords
              </label>
              <div className="mt-1">
                <input
                  type="text"
                  placeholder="Type keyword and press Enter to add..."
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      const keyword = e.target.value.trim();
                      if (
                        keyword &&
                        !formData.trigger_keywords.includes(keyword)
                      ) {
                        setFormData((prev) => ({
                          ...prev,
                          trigger_keywords: [...prev.trigger_keywords, keyword],
                        }));
                        e.target.value = "";
                      }
                    }
                  }}
                  className="block w-full px-3 py-2 bg-white border border-gray-300 rounded-md shadow-sm placeholder-gray-400 focus:outline-none focus:ring-teal-500 focus:border-teal-500 sm:text-sm"
                />
              </div>
              <div className="mt-2 min-h-[3rem] border border-gray-300 text-gray-500 rounded-md p-2 overflow-y-auto">
                <div className="flex flex-wrap gap-2">
                  {formData.trigger_keywords.map((keyword, index) => (
                    <span
                      key={index}
                      className="inline-flex items-center px-2 py-1 rounded-md text-sm font-medium bg-gray-200 "
                    >
                      {keyword}
                      <button
                        type="button"
                        onClick={() => {
                          setFormData((prev) => ({
                            ...prev,
                            trigger_keywords: prev.trigger_keywords.filter(
                              (_, i) => i !== index,
                            ),
                          }));
                        }}
                        className="ml-1 text-red-500 hover:text-red-700"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              </div>
              <p className="mt-2 text-sm text-gray-500">
                Enter keywords that can trigger this template during voice
                search. Press Enter to add each keyword.
              </p>
            </div>
            <TextAreaField
              label="Generic Terms"
              name="generic_terms"
              value={formData.generic_terms}
              onChange={handleChange}
              placeholder="e.g., patient comfortable, good prognosis"
              description="Enter generic terms and phrases used in the dental note template."
            />
            <TextAreaField
              label="On-Screen Prompt"
              name="on_screen_prompt"
              value={formData.on_screen_prompt}
              onChange={handleChange}
              placeholder="e.g., Please detail the details of the composite restoration or tooth number..."
              description="This text will be displayed to the user as a prompt when this template is selected."
            />
            <div>
              <label className="block text-sm font-medium text-gray-700">
                Linked Templates
              </label>
              <div className="mt-1 relative">
                <input
                  type="text"
                  placeholder="Type to search templates..."
                  value={templateSearchTerm}
                  onChange={(e) => setTemplateSearchTerm(e.target.value)}
                  onFocus={() => setIsTemplateDropdownOpen(true)}
                  onBlur={() =>
                    setTimeout(() => setIsTemplateDropdownOpen(false), 150)
                  } // Delay to allow click
                  className="w-full px-3 py-2 bg-white border border-gray-300 rounded-md shadow-sm"
                />
                {isTemplateDropdownOpen && (
                  <div className="absolute z-10 w-full bg-white border border-gray-300 rounded-md mt-1 max-h-60 overflow-y-auto">
                    {(filteredTemplates || []).length === 0 ? (
                      <div className="px-4 py-2 text-gray-500">
                        {templateSearchTerm
                          ? "No templates found"
                          : "No templates available"}
                      </div>
                    ) : (
                      (filteredTemplates || []).map((template) =>
                        template && template.id ? (
                          <div
                            key={template.id}
                            onClick={() => handleSelectTemplate(template)}
                            className="px-4 py-2 cursor-pointer hover:bg-gray-100"
                          >
                            {template.template_name || "Unnamed Template"}
                          </div>
                        ) : null,
                      )
                    )}
                  </div>
                )}
              </div>
              <div className="mt-2 h-24 border border-gray-300 rounded-md p-2 text-sm text-gray-500 bg-gray-50 overflow-y-auto">
                {Array.isArray(formData.linked_templates) &&
                  formData.linked_templates.map((template) =>
                    template && template.id ? (
                      <div
                        key={template.id}
                        className="flex justify-between items-center bg-gray-200 rounded-md px-2 py-1 mb-1"
                      >
                        <span>
                          {template.template_name || "Unnamed Template"}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRemoveTemplate(template.id)}
                          className="text-red-500 hover:text-red-700"
                        >
                          X
                        </button>
                      </div>
                    ) : null,
                  )}
              </div>
              <p className="mt-2 text-sm text-gray-500">
                Search for and select templates to link. Selected templates will
                be suggested to the user after this template is used.
              </p>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700">
                Linked Post-Operative Instructions
              </label>
              <div className="mt-1 relative">
                <input
                  type="text"
                  placeholder="Type to search post-op instructions..."
                  value={postOpSearchTerm}
                  onChange={(e) => setPostOpSearchTerm(e.target.value)}
                  onFocus={() => setIsPostOpDropdownOpen(true)}
                  onBlur={() =>
                    setTimeout(() => setIsPostOpDropdownOpen(false), 150)
                  }
                  className="w-full px-3 py-2 bg-white border border-gray-300 rounded-md shadow-sm"
                />
                {isPostOpDropdownOpen && (
                  <div className="absolute z-10 w-full bg-white border border-gray-300 rounded-md mt-1 max-h-60 overflow-y-auto">
                    {(filteredPostOp || []).map((inst) =>
                      inst && inst.id ? (
                        <div
                          key={inst.id}
                          onClick={() => handleSelectPostOp(inst)}
                          className="px-4 py-2 cursor-pointer hover:bg-gray-100"
                        >
                          {inst.title || "Unnamed Instruction"}
                        </div>
                      ) : null,
                    )}
                  </div>
                )}
              </div>
              <div className="mt-2 h-24 border border-gray-300 rounded-md p-2 text-sm text-gray-500 bg-gray-50 overflow-y-auto">
                {Array.isArray(formData.linked_post_operative_instructions) &&
                  formData.linked_post_operative_instructions.map((inst) =>
                    inst && inst.id ? (
                      <div
                        key={inst.id}
                        className="flex justify-between items-center bg-gray-200 rounded-md px-2 py-1 mb-1"
                      >
                        <span>{inst.title || "Unnamed Instruction"}</span>
                        <button
                          type="button"
                          onClick={() => handleRemovePostOp(inst.id)}
                          className="text-red-500 hover:text-red-700"
                        >
                          X
                        </button>
                      </div>
                    ) : null,
                  )}
              </div>
              <p className="mt-2 text-sm text-gray-500">
                Search for and select post-operative instructions to link to
                this template.
              </p>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700">
                Linked Care-Call Instructions
              </label>
              <div className="mt-1 relative">
                <input
                  type="text"
                  placeholder="Type to search care-call instructions..."
                  value={careCallSearchTerm}
                  onChange={(e) => setCareCallSearchTerm(e.target.value)}
                  onFocus={() => setIsCareCallDropdownOpen(true)}
                  onBlur={() =>
                    setTimeout(() => setIsCareCallDropdownOpen(false), 150)
                  }
                  className="w-full px-3 py-2 bg-white border border-gray-300 rounded-md shadow-sm"
                />
                {isCareCallDropdownOpen && (
                  <div className="absolute z-10 w-full bg-white border border-gray-300 rounded-md mt-1 max-h-60 overflow-y-auto">
                    {(filteredCareCall || []).map((inst) =>
                      inst && inst.id ? (
                        <div
                          key={inst.id}
                          onClick={() => handleSelectCareCall(inst)}
                          className="px-4 py-2 cursor-pointer hover:bg-gray-100"
                        >
                          {inst.title || "Unnamed Instruction"}
                        </div>
                      ) : null,
                    )}
                  </div>
                )}
              </div>
              <div className="mt-2 h-24 border border-gray-300 rounded-md p-2 text-sm text-gray-500 bg-gray-50 overflow-y-auto">
                {Array.isArray(formData.linked_care_call_instructions) &&
                  formData.linked_care_call_instructions.map((inst) =>
                    inst && inst.id ? (
                      <div
                        key={inst.id}
                        className="flex justify-between items-center bg-gray-200 rounded-md px-2 py-1 mb-1"
                      >
                        <span>{inst.title || "Unnamed Instruction"}</span>
                        <button
                          type="button"
                          onClick={() => handleRemoveCareCall(inst.id)}
                          className="text-red-500 hover:text-red-700"
                        >
                          X
                        </button>
                      </div>
                    ) : null,
                  )}
              </div>
              <p className="mt-2 text-sm text-gray-500">
                Search for and select care-call instructions to link to this
                template.
              </p>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Template Content
              </label>
              <TemplateEditor
                value={formData.template_content}
                onChange={(e) => {
                  setFormData((prev) => ({
                    ...prev,
                    template_content: e.target.value,
                  }));
                }}
                placeholder="Instrument: Direct composite restoration on tooth {tooth_number}.&#10;..."
                rows={8}
                readOnly={true}
              />
            </div>
          </div>
          <div className="space-y-6">
            <div>
              <h3 className="text-sm font-medium text-gray-700">
                Template Scope
                <span className="text-red-500 ml-1">*</span>
              </h3>
              {validationErrors.scope && (
                <p className="mt-1 text-sm text-red-600">
                  {validationErrors.scope}
                </p>
              )}
              <div className="mt-2 space-y-2">
                <div className="flex items-center">
                  <input
                    id="global"
                    name="scope"
                    type="radio"
                    value="GLOBAL"
                    checked={formData.scope === "GLOBAL"}
                    onChange={(e) => {
                      handleChange(e);
                      if (validationErrors.scope) {
                        setValidationErrors((prev) => ({
                          ...prev,
                          scope: null,
                        }));
                      }
                    }}
                    className="focus:ring-teal-500 h-4 w-4 text-teal-600 border-gray-300"
                  />
                  <label
                    htmlFor="global"
                    className="ml-3 block text-sm font-medium text-gray-700"
                  >
                    Global
                  </label>
                </div>
                <p className="ml-7 text-sm text-gray-500">
                  Available to all users and workplaces.
                </p>
                <div className="flex items-center">
                  <input
                    id="workplace"
                    name="scope"
                    type="radio"
                    value="WORKPLACE"
                    checked={formData.scope === "WORKPLACE"}
                    onChange={(e) => {
                      handleChange(e);
                      if (validationErrors.scope) {
                        setValidationErrors((prev) => ({
                          ...prev,
                          scope: null,
                        }));
                      }
                    }}
                    className="focus:ring-teal-500 h-4 w-4 text-teal-600 border-gray-300"
                  />
                  <label
                    htmlFor="workplace"
                    className="ml-3 block text-sm font-medium text-gray-700"
                  >
                    Workplace
                  </label>
                </div>
                <p className="ml-7 text-sm text-gray-500">
                  Only for a specific workplace.
                </p>
                {formData.scope === "WORKPLACE" && (
                  <div className="mt-4">
                    <label className="block text-sm font-medium text-gray-700">
                      Select Workplace
                      <span className="text-red-500 ml-1">*</span>
                    </label>
                    {validationErrors.workplace && (
                      <p className="mt-1 text-sm text-red-600">
                        {validationErrors.workplace}
                      </p>
                    )}
                    <div className="relative">
                      {!formData.workplace ? (
                        <div>
                          <input
                            type="text"
                            placeholder="Type to search workplaces..."
                            value={workplaceSearchTerm}
                            onChange={(e) =>
                              setWorkplaceSearchTerm(e.target.value)
                            }
                            onFocus={() => setIsWorkplaceDropdownOpen(true)}
                            onBlur={() =>
                              setTimeout(
                                () => setIsWorkplaceDropdownOpen(false),
                                150,
                              )
                            }
                            className="mt-1 block w-full px-3 py-2 bg-white border border-gray-300 rounded-md shadow-sm"
                          />
                          {isWorkplaceDropdownOpen && (
                            <div className="absolute z-10 w-full bg-white border border-gray-300 rounded-md mt-1 max-h-40 overflow-y-auto">
                              {filteredWorkplaces.map((wp) => (
                                <div
                                  key={wp.id}
                                  onClick={() => handleSelectWorkplace(wp)}
                                  className="px-4 py-2 cursor-pointer hover:bg-gray-100"
                                >
                                  {wp.name}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      ) : null}
                      <div className="mt-2 min-h-[4rem] border border-gray-300 rounded-md p-2 text-sm text-gray-500 bg-gray-50 overflow-y-auto">
                        {formData.workplace &&
                          (() => {
                            const selectedWorkplace = workplaces.find(
                              (w) => w.id === formData.workplace,
                            );
                            return (
                              <div className="flex justify-between items-center bg-gray-200 rounded-md px-2 py-1 mb-1">
                                <span>
                                  {selectedWorkplace
                                    ? selectedWorkplace.name
                                    : "..."}
                                </span>
                                <button
                                  type="button"
                                  onClick={handleRemoveWorkplace}
                                  className="text-red-500 hover:text-red-700 font-bold"
                                >
                                  X
                                </button>
                              </div>
                            );
                          })()}
                      </div>
                    </div>
                  </div>
                )}
                <div className="flex items-center">
                  <input
                    id="user"
                    name="scope"
                    type="radio"
                    value="USER"
                    checked={formData.scope === "USER"}
                    onChange={handleChange}
                    className="focus:ring-teal-500 h-4 w-4 text-teal-600 border-gray-300"
                  />
                  <label
                    htmlFor="user"
                    className="ml-3 block text-sm font-medium text-gray-700"
                  >
                    User
                  </label>
                </div>
                <p className="ml-7 text-sm text-gray-500">
                  Private template for the current user.
                </p>
              </div>
            </div>
            <div className="relative">
              <h3 className="text-sm font-medium text-gray-700">
                Available Placeholders
              </h3>
              <input
                type="text"
                placeholder="Type to search placeholders..."
                value={placeholderSearchTerm}
                onChange={(e) => setPlaceholderSearchTerm(e.target.value)}
                onFocus={() => setIsPlaceholderDropdownOpen(true)}
                onBlur={() =>
                  setTimeout(() => setIsPlaceholderDropdownOpen(false), 150)
                }
                className="mt-1 block w-full px-3 py-2 bg-white border border-gray-300 rounded-md shadow-sm"
              />
              {isPlaceholderDropdownOpen && (
                <div className="absolute z-50 w-full bg-white border border-gray-300 rounded-md mt-1 max-h-60 overflow-y-auto shadow-lg">
                  {(filteredPlaceholders || []).map((placeholder) =>
                    placeholder && placeholder.id ? (
                      <div
                        key={placeholder.id}
                        onClick={() => handleSelectPlaceholder(placeholder)}
                        className="px-4 py-2 cursor-pointer hover:bg-gray-100"
                      >
                        {`{${placeholder.name || "unnamed"}}`}
                      </div>
                    ) : null,
                  )}
                </div>
              )}
              <div className="mt-2 h-40 border border-gray-300 rounded-md p-2 text-sm text-gray-500 bg-gray-50 overflow-y-auto">
                {Array.isArray(formData.placeholders) &&
                  formData.placeholders.map((placeholder) =>
                    placeholder && placeholder.id ? (
                      <div
                        key={placeholder.id}
                        className="flex justify-between items-center bg-gray-200 rounded-md px-2 py-1 mb-1"
                      >
                        <span>{`{${placeholder.name || "unnamed"}}`}</span>
                        <button
                          type="button"
                          onClick={() =>
                            handleRemovePlaceholder(placeholder.id)
                          }
                          className="text-red-500 hover:text-red-700 font-bold"
                        >
                          X
                        </button>
                      </div>
                    ) : null,
                  )}
              </div>
              <p className="mt-2 text-sm text-gray-500">
                Search for and select placeholders to use in the template
                content. They will be replaced with the dental's dictated notes.
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap justify-end mt-8 gap-4">
          <button
            type="button"
            onClick={() => navigate("/admin/templates")}
            className="bg-white py-2 px-4 border border-gray-300 rounded-md shadow-sm text-sm font-medium text-gray-700 hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-teal-500"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isLoading}
            className="inline-flex justify-center py-2 px-4 border border-transparent shadow-sm text-sm font-medium rounded-md text-white bg-teal-600 hover:bg-teal-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-teal-500"
          >
            {isLoading
              ? "Saving..."
              : isEditMode
                ? "Update Template"
                : "Save Template"}
          </button>
        </div>
      </form>
    </div>
  );
};

export default NoteTemplates;
