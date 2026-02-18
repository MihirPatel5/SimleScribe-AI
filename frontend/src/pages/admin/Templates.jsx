import React, { useState, useEffect } from "react";
import ConfirmationModal from "../../components/ConfirmationModal";
import DuplicateTemplateModal from "../../components/DuplicateTemplateModal";
import {
  Plus,
  Search,
  Eye,
  Edit,
  Trash2,
  GripVertical,
  ChevronLeft,
  ChevronRight,
  Copy,
} from "lucide-react";
import { useNavigate, useLocation } from "react-router-dom";
import { useProfile } from "../../context/ProfileContext";
import api, {
  getPostOpInstructions,
  getCareCallInstructions,
  getNoteTemplates,
  deleteCareCallInstruction,
  deleteNoteTemplate,
  deletePostOpInstruction,
  getNoteTemplate,
  getPostOpInstruction,
  getCareCallInstruction,
  getWorkplaces,
  duplicateNoteTemplate,
} from "../../api";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";

const tabConfig = {
  "Note Templates": {
    placeholder: "Search templates...",
    buttonText: "Add Note Template",
  },
  "Care-Call Instructions": {
    placeholder: "Search care-calls...",
    buttonText: "Add Care-Call",
  },
  "Post-Op Instructions": {
    placeholder: "Search instructions...",
    buttonText: "Add Instruction",
  },
};

const DetailItem = ({ label, value }) => (
  <div>
    <h4 className="text-sm font-semibold text-gray-600">{label}</h4>
    <p className="text-gray-800 bg-gray-50 p-2 rounded-md mt-1 min-h-[38px]">
      {value || <span className="text-gray-400">N/A</span>}
    </p>
  </div>
);

const LinkedItemsList = ({ label, items }) => {
  if (!items || items.length === 0) {
    return <DetailItem label={label} value={null} />;
  }

  return (
    <div className="py-4 sm:py-5 sm:grid sm:grid-cols-3 sm:gap-4">
      <dt className="text-sm font-medium text-gray-500">{label}</dt>
      <dd className="mt-1 text-sm text-gray-900 sm:mt-0 sm:col-span-2">
        <ul className="list-disc list-inside space-y-1">
          {items.map((item, index) => (
            <li key={index}>{item}</li>
          ))}
        </ul>
      </dd>
    </div>
  );
};

const TemplateViewModal = ({ template, onClose, activeTab, allWorkplaces }) => {
  if (!template) return null;

  const { raw } = template;

  const handleViewPdf = async () => {
    if (!raw?.pdf_url) return;
    try {
      const response = await api.get(raw.pdf_url, { responseType: "blob" });
      const fileBlob = new Blob([response.data], { type: "application/pdf" });
      const fileURL = URL.createObjectURL(fileBlob);
      window.open(fileURL, "_blank");
    } catch (error) {
      console.error("Failed to open PDF:", error);
      window.alert("Failed to open PDF. Please try again.");
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex justify-center items-center z-50">
      <div className="bg-white rounded-lg shadow-xl p-6 w-full max-w-5xl relative max-h-[90vh] overflow-y-auto">
        {/* Sticky close button overlay (no visible bar/line) */}
        <div className="sticky top-0 z-10 -m-6 px-6 pt-4 pb-0 bg-transparent flex justify-end pointer-events-none">
          <button
            onClick={onClose}
            className="text-gray-500 hover:text-gray-800 pointer-events-auto"
            aria-label="Close"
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
        </div>
        {activeTab === "Note Templates" && (
          <>
            <h2 className="text-2xl font-bold mb-6 text-gray-800">
              {raw.template_name}
            </h2>
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
              <div className="lg:col-span-2 space-y-4">
                <DetailItem label="Template Name" value={raw.template_name} />
                <DetailItem label="Icon" value={raw.icon} />
                <DetailItem
                  label="Template Category"
                  value={raw.Template_Category}
                />
                <DetailItem
                  label="Tooth Identifier Trigger"
                  value={raw.tooth_identifier_trigger}
                />
                <DetailItem
                  label="Surface Trigger"
                  value={raw.surface_trigger}
                />
                <DetailItem
                  label="Finding Trigger"
                  value={raw.finding_trigger}
                />
                <DetailItem
                  label="Complication Trigger"
                  value={raw.complication_trigger}
                />
                <DetailItem
                  label="Patient Age Trigger"
                  value={raw.patient_age_trigger}
                />
                <DetailItem label="Gender Trigger" value={raw.gender_trigger} />
                <DetailItem label="Generic Terms" value={raw.generic_terms} />
                <DetailItem
                  label="Trigger Keywords"
                  value={
                    Array.isArray(raw.trigger_keywords) &&
                    raw.trigger_keywords.length > 0
                      ? raw.trigger_keywords.join(", ")
                      : null
                  }
                />
                <DetailItem
                  label="On-Screen Prompt"
                  value={raw.on_screen_prompt}
                />
                <div>
                  <h4 className="text-sm font-semibold text-gray-600">
                    Template Content
                  </h4>
                  <div
                    className="text-gray-800 bg-gray-50 p-3 rounded-md mt-1 whitespace-pre-wrap h-48 overflow-y-auto border"
                    dangerouslySetInnerHTML={{ __html: raw.template_content }}
                  />
                </div>
              </div>
              <div className="space-y-4">
                <DetailItem label="Scope" value={raw.scope} />
                {raw.scope === "WORKPLACE" && (
                  <DetailItem
                    label="Workplace"
                    value={
                      allWorkplaces.find((wp) => wp.id === raw.workplace)
                        ?.name || null
                    }
                  />
                )}
                <LinkedItemsList
                  label="Placeholders"
                  items={raw.placeholders?.map((p) => p.tag) || []}
                />
                <LinkedItemsList
                  label="Linked Templates"
                  items={
                    raw.linked_templates?.map((item) => item.template_name) ||
                    []
                  }
                />
                <LinkedItemsList
                  label="Post-Op Instructions"
                  items={
                    raw.linked_post_operative_instructions?.map(
                      (item) => item.title,
                    ) || []
                  }
                />
                <LinkedItemsList
                  label="Care-Call Instructions"
                  items={
                    raw.linked_care_call_instructions?.map(
                      (item) => item.title,
                    ) || []
                  }
                />
              </div>
            </div>
          </>
        )}
        {activeTab === "Care-Call Instructions" && (
          <>
            <h2 className="text-2xl font-bold mb-6 text-gray-800">
              {raw.title}
            </h2>
            <div className="space-y-4">
              <DetailItem label="Title" value={raw.title} />
              <DetailItem label="Procedure Type" value={raw.procedure_type} />
              <DetailItem label="Version" value={raw.version} />
              <div>
                <h4 className="text-sm font-semibold text-gray-600">
                  Instruction Content
                </h4>
                <div
                  className="text-gray-800 bg-gray-50 p-3 rounded-md mt-1 whitespace-pre-wrap h-48 overflow-y-auto border"
                  dangerouslySetInnerHTML={{ __html: raw.content }}
                />
              </div>
            </div>
          </>
        )}
        {activeTab === "Post-Op Instructions" && (
          <>
            <h2 className="text-2xl font-bold mb-6 text-gray-800">
              {raw.title}
            </h2>
            <div className="space-y-4">
              <DetailItem label="Title" value={raw.title} />
              <DetailItem
                label="Procedure Types"
                value={(raw.procedure_type || []).join(", ")}
              />
              <DetailItem label="Version" value={raw.version} />
              <div>
                <h4 className="text-sm font-semibold text-gray-600">
                  Instruction Content
                </h4>
                <div className="text-gray-800 bg-gray-50 p-3 rounded-md mt-1 whitespace-pre-wrap h-64 overflow-y-auto border">
                  {raw.content}
                </div>
                {raw.pdf_url && (
                  <div className="mt-3">
                    <button
                      type="button"
                      onClick={handleViewPdf}
                      className="inline-flex items-center px-3 py-1.5 border border-gray-400 rounded-md text-sm font-medium text-gray-700 bg-white hover:bg-gray-50 shadow-sm"
                    >
                      View Attached PDF
                    </button>
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

const SortableItem = ({
  id,
  template,
  onDelete,
  onView,
  onEdit,
  onDuplicate,
  canDuplicate,
  isTenantAdmin,
}) => {
  const { attributes, listeners, setNodeRef, transform, transition } =
    useSortable({ id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div ref={setNodeRef} style={style}>
      <TemplateItem
        template={template}
        onDelete={onDelete}
        onView={onView}
        onDuplicate={onDuplicate}
        canDuplicate={canDuplicate}
        dragAttributes={attributes}
        dragListeners={listeners}
        onEdit={onEdit}
        isTenantAdmin={isTenantAdmin}
      />
    </div>
  );
};

const TemplateItem = ({
  template,
  onDelete,
  onView,
  onEdit,
  onDuplicate,
  canDuplicate,
  dragAttributes,
  dragListeners,
}) => {
  const { title, added, edited } = template;
  return (
    <div className="bg-white p-4 rounded-lg border border-gray-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
      <div className="flex items-start sm:items-center gap-3 sm:gap-4">
        <button {...dragAttributes} {...dragListeners} className="cursor-grab">
          <GripVertical className="text-gray-400" />
        </button>
        <div>
          <h3 className="font-semibold text-gray-800 break-words">{title}</h3>
          <p className="text-sm text-gray-500">
            Added: {added} | Edited: {edited}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-start sm:justify-end gap-3 text-gray-500">
        <button
          onClick={() => onView(template)}
          className="hover:text-teal-600"
        >
          <Eye size={20} />
        </button>
        <>
          <button
            onClick={() => onEdit(template)}
            className="hover:text-teal-600"
          >
            <Edit size={20} />
          </button>
          {canDuplicate && (
            <button
              onClick={() => onDuplicate(template)}
              className="hover:text-teal-600"
              title="Duplicate template"
            >
              <Copy size={20} />
            </button>
          )}
          <button
            onClick={() => onDelete(template)}
            className="hover:text-red-600"
          >
            <Trash2 size={20} />
          </button>
        </>
      </div>
    </div>
  );
};

const Templates = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { profile } = useProfile();
  const userRole = profile?.role;
  const isTenantAdmin = userRole === "Tenant Admin";

  const [activeTab, setActiveTab] = useState(
    location.state?.defaultTab || "Note Templates",
  );
  const [allWorkplaces, setAllWorkplaces] = useState([]);
  const [successMessage, setSuccessMessage] = useState(
    location.state?.successMessage || null,
  );

  useEffect(() => {
    if (location.state?.successMessage) {
      const timer = setTimeout(() => setSuccessMessage(null), 5000);
      // Clean up the location state
      navigate(location.pathname, {
        replace: true,
        state: { ...location.state, successMessage: null },
      });
      return () => clearTimeout(timer);
    }
  }, [location.state, navigate, location.pathname]);
  const [templates, setTemplates] = useState({
    "Note Templates": [],
    "Care-Call Instructions": [],
    "Post-Op Instructions": [],
  });
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  const [isViewModalOpen, setIsViewModalOpen] = useState(false);
  const [viewingTemplate, setViewingTemplate] = useState(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [isConfirmModalOpen, setIsConfirmModalOpen] = useState(false);
  const [templateToEdit, setTemplateToEdit] = useState(null);
  const [itemToDelete, setItemToDelete] = useState(null);
  const [isDuplicating, setIsDuplicating] = useState(false);
  const [isDuplicateModalOpen, setIsDuplicateModalOpen] = useState(false);
  const [templateToDuplicate, setTemplateToDuplicate] = useState(null);
  const [duplicateName, setDuplicateName] = useState("");

  // Pagination state
  const [currentPages, setCurrentPages] = useState({
    "Note Templates": 1,
    "Care-Call Instructions": 1,
    "Post-Op Instructions": 1,
  });
  const [totalPages, setTotalPages] = useState({
    "Note Templates": 1,
    "Care-Call Instructions": 1,
    "Post-Op Instructions": 1,
  });

  const generateUniqueDuplicateName = (base) => {
    const baseName = (base || "New Template").trim();
    const existingTitles = (templates["Note Templates"] || []).map((t) =>
      (t.title || "").toLowerCase(),
    );

    if (!existingTitles.includes(baseName.toLowerCase())) {
      return baseName;
    }

    let counter = 2;
    // Append an incrementing number until we find a free name
    while (true) {
      const candidate = `${baseName} ${counter}`;
      if (!existingTitles.includes(candidate.toLowerCase())) {
        return candidate;
      }
      counter += 1;
    }
  };

  const fetchInstructions = async (templateType = null, page = 1) => {
    setIsLoading(true);
    setError(null);
    try {
      const notesPage =
        templateType === "Note Templates"
          ? page
          : currentPages["Note Templates"];
      const postOpPage =
        templateType === "Post-Op Instructions"
          ? page
          : currentPages["Post-Op Instructions"];
      const careCallPage =
        templateType === "Care-Call Instructions"
          ? page
          : currentPages["Care-Call Instructions"];

      const [notesRes, postOpRes, careCallRes] = await Promise.all([
        getNoteTemplates(notesPage),
        getPostOpInstructions(null, postOpPage),
        getCareCallInstructions(null, careCallPage),
      ]);

      const formatInstructions = (data) =>
        data.map((item) => ({
          id: item.id,
          title: item.title,
          added: new Date(item.created_at).toLocaleDateString(),
          edited: item.updated_at
            ? new Date(item.updated_at).toLocaleDateString()
            : "N/A",
          raw: item,
        }));

      const formatNoteTemplates = (data) =>
        data.map((item) => ({
          id: item.id,
          title: item.template_name,
          added: new Date(item.created_at).toLocaleDateString(),
          edited: new Date(item.updated_at).toLocaleDateString(),
          raw: item,
        }));

      const newTemplates = {
        "Note Templates": formatNoteTemplates(
          notesRes.data.results || notesRes.data || [],
        ),
        "Post-Op Instructions": formatInstructions(
          postOpRes.data.results || postOpRes.data || [],
        ),
        "Care-Call Instructions": formatInstructions(
          careCallRes.data.results || careCallRes.data || [],
        ),
      };

      const newTotalPages = {
        "Note Templates": Math.ceil(
          (notesRes.data.count || (notesRes.data || []).length) / 10,
        ),
        "Post-Op Instructions": Math.ceil(
          (postOpRes.data.count || (postOpRes.data || []).length) / 10,
        ),
        "Care-Call Instructions": Math.ceil(
          (careCallRes.data.count || (careCallRes.data || []).length) / 10,
        ),
      };

      setTemplates(newTemplates);
      setTotalPages(newTotalPages);

      if (templateType) {
        setCurrentPages((prev) => ({ ...prev, [templateType]: page }));
      }
    } catch (err) {
      console.error("Failed to fetch templates:", err);
      setError("Failed to load instructions. Please try again later.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    const fetchWorkplaces = async () => {
      try {
        const response = await getWorkplaces();
        setAllWorkplaces(response.data);
      } catch (error) {
        console.error("Error fetching workplaces:", error);
      }
    };

    fetchInstructions();
    fetchWorkplaces();
  }, []);

  const handlePageChange = (templateType, newPage) => {
    setCurrentPages((prev) => ({
      ...prev,
      [templateType]: newPage,
    }));
    fetchInstructions(templateType, newPage);
  };

  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  const handleDragEnd = (event) => {
    const { active, over } = event;

    if (active.id !== over.id) {
      setTemplates((items) => {
        const oldIndex = items[activeTab].findIndex(
          (item) => item.id === active.id,
        );
        const newIndex = items[activeTab].findIndex(
          (item) => item.id === over.id,
        );
        const newItems = { ...items };
        newItems[activeTab] = arrayMove(items[activeTab], oldIndex, newIndex);
        return newItems;
      });
    }
  };

  const handleViewTemplate = async (template) => {
    // Set a temporary state to show loading inside the modal if needed
    setViewingTemplate({ raw: { template_name: "Loading..." } });
    setIsViewModalOpen(true);
    try {
      let response;
      switch (activeTab) {
        case "Note Templates":
          response = await getNoteTemplate(template.id);
          break;
        case "Post-Op Instructions":
          response = await getPostOpInstruction(template.id);
          break;
        case "Care-Call Instructions":
          response = await getCareCallInstruction(template.id);
          break;
        default:
          throw new Error("Invalid tab");
      }
      const data = Array.isArray(response.data)
        ? response.data[0]
        : response.data;
      setViewingTemplate({ raw: data });
    } catch (err) {
      console.error("Failed to fetch template details:", err);
      setError("Failed to load template details.");
      setIsViewModalOpen(false); // Close modal on error
    }
  };

  const handleEdit = (template) => {
    setTemplateToEdit(template);
    setIsConfirmModalOpen(true);
  };

  const handleConfirmEditAndNavigate = () => {
    if (!templateToEdit) return;

    let path;
    switch (activeTab) {
      case "Note Templates":
        path = `/admin/template/note-templates/${templateToEdit.id}`;
        break;
      case "Care-Call Instructions":
        path = `/admin/template/care-call/${templateToEdit.id}`;
        break;
      case "Post-Op Instructions":
        path = `/admin/template/post-op-instructions/${templateToEdit.id}`;
        break;
      default:
        return;
    }
    navigate(path);
    setIsConfirmModalOpen(false);
    setTemplateToEdit(null);
  };

  const handleOpenDeleteModal = (item) => {
    setItemToDelete(item);
  };

  const handleConfirmDelete = async () => {
    if (!itemToDelete) return;

    try {
      switch (activeTab) {
        case "Note Templates":
          await deleteNoteTemplate(itemToDelete.id);
          break;
        case "Post-Op Instructions":
          await deletePostOpInstruction(itemToDelete.id);
          break;
        case "Care-Call Instructions":
          await deleteCareCallInstruction(itemToDelete.id);
          break;
        default:
          throw new Error("Invalid tab selection");
      }

      setTemplates((prev) => ({
        ...prev,
        [activeTab]: prev[activeTab].filter(
          (item) => item.id !== itemToDelete.id,
        ),
      }));
    } catch (err) {
      console.error("Failed to delete item:", err);
      setError("Failed to delete item. Please try again.");
    } finally {
      setItemToDelete(null);
    }
  };

  const handleDuplicate = async (template) => {
    if (activeTab !== "Note Templates" || !template) return;

    const baseName = template.title || "New Template";
    const suggestedName = generateUniqueDuplicateName(`${baseName} (Copy)`);
    setTemplateToDuplicate(template);
    setDuplicateName(suggestedName);
    setIsDuplicateModalOpen(true);
  };

  const handleConfirmDuplicate = async () => {
    if (!templateToDuplicate || !duplicateName || !duplicateName.trim()) return;

    // Ensure final name is unique among existing note templates
    const finalName = generateUniqueDuplicateName(duplicateName.trim());

    try {
      setIsDuplicating(true);
      await duplicateNoteTemplate(templateToDuplicate.id, finalName);
      await fetchInstructions("Note Templates", currentPages["Note Templates"]);
      setIsDuplicateModalOpen(false);
      setTemplateToDuplicate(null);
    } catch (err) {
      console.error("Failed to duplicate template:", err);
      setError("Failed to duplicate template. Please try again.");
    } finally {
      setIsDuplicating(false);
    }
  };

  const handleCancelDuplicate = () => {
    if (isDuplicating) return;
    setIsDuplicateModalOpen(false);
    setTemplateToDuplicate(null);
  };

  const currentTemplates = templates[activeTab] || [];
  const filteredTemplates = currentTemplates.filter((template) =>
    template.title.toLowerCase().includes(searchTerm.toLowerCase()),
  );
  if (isLoading) {
    return <div>Loading templates...</div>;
  }

  if (error) {
    return <div className="text-red-500">{error}</div>;
  }
  const { placeholder, buttonText } = tabConfig[activeTab];

  const DeleteConfirmationModal = ({ item, onConfirm, onCancel }) => {
    if (!item) return null;

    const itemName = item.title || "this item";

    return (
      <div className="fixed inset-0 bg-black bg-opacity-50 flex justify-center items-center z-50">
        <div className="bg-white rounded-lg p-6 shadow-xl w-full max-w-md">
          <h2 className="text-xl font-bold mb-4">Delete Confirmation</h2>
          <p className="mb-6">
            Are you sure you want to delete the template "
            <strong>{itemName}</strong>"? This action cannot be undone.
          </p>
          <div className="flex justify-end gap-4">
            <button
              onClick={onCancel}
              className="bg-gray-200 text-gray-800 px-4 py-2 rounded-md hover:bg-gray-300"
            >
              Close
            </button>
            <button
              onClick={onConfirm}
              className="bg-red-600 text-white px-4 py-2 rounded-md hover:bg-red-700"
            >
              Confirm
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="p-4 md:p-8 bg-gray-50 min-h-screen">
      <DeleteConfirmationModal
        item={itemToDelete}
        onConfirm={handleConfirmDelete}
        onCancel={() => setItemToDelete(null)}
      />
      <DuplicateTemplateModal
        isOpen={isDuplicateModalOpen}
        templateTitle={templateToDuplicate?.title}
        newName={duplicateName}
        onNameChange={setDuplicateName}
        onCancel={handleCancelDuplicate}
        onConfirm={handleConfirmDuplicate}
        isSubmitting={isDuplicating}
      />
      <h1 className="text-2xl md:text-3xl font-bold text-gray-800 mb-6 md:mb-8">
        Template Management
      </h1>
      <div className="bg-white p-4 md:p-8 rounded-lg shadow-md">
        {successMessage && (
          <div
            className="bg-green-100 border border-green-400 text-green-700 px-4 py-3 rounded relative mb-4"
            role="alert"
          >
            {successMessage}
          </div>
        )}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between border-b border-gray-200 mb-6 gap-3 md:gap-0">
          <div className="flex flex-wrap gap-4 md:gap-8">
            {Object.keys(tabConfig).map((tab) => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`py-2 md:py-3 font-medium text-sm md:text-base ${
                  activeTab === tab
                    ? "text-teal-600 border-b-2 border-teal-600"
                    : "text-gray-500"
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-6">
          <div className="relative w-full md:w-1/3">
            <Search
              className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
              size={20}
            />
            <input
              type="text"
              placeholder={placeholder}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
          </div>
          <button
            onClick={() => {
              if (activeTab === "Note Templates") {
                navigate("/admin/template/note-templates");
              } else if (activeTab === "Care-Call Instructions") {
                navigate("/admin/template/care-call");
              } else if (activeTab === "Post-Op Instructions") {
                navigate("/admin/template/post-op-instructions");
              }
            }}
            className="bg-teal-600 text-white px-4 py-2 rounded-lg flex items-center gap-2 hover:bg-teal-700"
          >
            <Plus size={20} />
            <span>{buttonText}</span>
          </button>
        </div>

        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={handleDragEnd}
        >
          <SortableContext
            items={filteredTemplates.map((i) => i.id)}
            strategy={verticalListSortingStrategy}
          >
            <div className="space-y-4">
              {filteredTemplates.map((template) => (
                <SortableItem
                  key={template.id}
                  id={template.id}
                  template={template}
                  onDelete={handleOpenDeleteModal}
                  onView={handleViewTemplate}
                  onEdit={handleEdit}
                  onDuplicate={handleDuplicate}
                  canDuplicate={activeTab === "Note Templates"}
                  isTenantAdmin={isTenantAdmin}
                />
              ))}
            </div>
          </SortableContext>
        </DndContext>

        {/* Pagination Controls */}
        {totalPages[activeTab] > 1 && (
          <div className="flex items-center justify-between mt-6 pt-4 border-t border-gray-200">
            <div className="flex items-center text-sm text-gray-700">
              <span>
                Showing page {currentPages[activeTab]} of{" "}
                {totalPages[activeTab]}
              </span>
            </div>
            <div className="flex items-center space-x-2">
              <button
                onClick={() =>
                  handlePageChange(activeTab, currentPages[activeTab] - 1)
                }
                disabled={currentPages[activeTab] === 1}
                className={`flex items-center px-3 py-2 text-sm font-medium rounded-md ${
                  currentPages[activeTab] === 1
                    ? "text-gray-400 cursor-not-allowed"
                    : "text-gray-700 hover:text-gray-900 hover:bg-gray-100"
                }`}
              >
                <ChevronLeft size={16} className="mr-1" />
                Previous
              </button>

              <div className="flex items-center space-x-1">
                {Array.from(
                  { length: Math.min(5, totalPages[activeTab]) },
                  (_, i) => {
                    let pageNum;
                    if (totalPages[activeTab] <= 5) {
                      pageNum = i + 1;
                    } else if (currentPages[activeTab] <= 3) {
                      pageNum = i + 1;
                    } else if (
                      currentPages[activeTab] >=
                      totalPages[activeTab] - 2
                    ) {
                      pageNum = totalPages[activeTab] - 4 + i;
                    } else {
                      pageNum = currentPages[activeTab] - 2 + i;
                    }

                    return (
                      <button
                        key={pageNum}
                        onClick={() => handlePageChange(activeTab, pageNum)}
                        className={`px-3 py-2 text-sm font-medium rounded-md ${
                          currentPages[activeTab] === pageNum
                            ? "bg-teal-600 text-white"
                            : "text-gray-700 hover:text-gray-900 hover:bg-gray-100"
                        }`}
                      >
                        {pageNum}
                      </button>
                    );
                  },
                )}
              </div>

              <button
                onClick={() =>
                  handlePageChange(activeTab, currentPages[activeTab] + 1)
                }
                disabled={currentPages[activeTab] === totalPages[activeTab]}
                className={`flex items-center px-3 py-2 text-sm font-medium rounded-md ${
                  currentPages[activeTab] === totalPages[activeTab]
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

        <ConfirmationModal
          isOpen={isConfirmModalOpen}
          onClose={() => {
            setIsConfirmModalOpen(false);
            setTemplateToEdit(null);
          }}
          onConfirm={handleConfirmEditAndNavigate}
          title={`Edit: ${templateToEdit?.title}`}
          message="Are you sure you want to proceed to the edit page for this item?"
        />
        {isViewModalOpen && (
          <TemplateViewModal
            template={viewingTemplate}
            onClose={() => setIsViewModalOpen(false)}
            activeTab={activeTab}
            allWorkplaces={allWorkplaces}
          />
        )}
      </div>
    </div>
  );
};

export default Templates;
