import React from "react";
import { slugifyTitleToId } from "../../../utils/templateWizard";
import CustomDropdown from "../../common/CustomDropdown";

const EditSectionModal = ({
  isOpen,
  sections,
  editSectionDraft,
  setEditSectionDraft,
  selectedSectionIndex,
  onCancel,
  onSave,
  onSaveAndNext,
  onDelete,
}) => {
  if (!isOpen) return null;

  const current =
    editSectionDraft.sectionIndex !== null &&
    sections[editSectionDraft.sectionIndex]
      ? sections[editSectionDraft.sectionIndex]
      : null;
  const isDirty = current
    ? (editSectionDraft.id || "") !== (current.id || "") ||
      (editSectionDraft.title || "") !== (current.title || "") ||
      (editSectionDraft.content || "") !== (current.content || "") ||
      !!editSectionDraft.mandatory !== !!current.mandatory ||
      !!editSectionDraft.isTooltipOnly !== !!current.isTooltipOnly
    : false;

  // Check if there's a next section to navigate to
  const hasNextSection =
    editSectionDraft.sectionIndex !== null &&
    editSectionDraft.sectionIndex < sections.length - 1;

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center">
      <div className="bg-white rounded-lg shadow-xl p-6 w-full max-w-xl">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-2xl font-bold">Edit Section</h3>
          {editSectionDraft.sectionIndex !== null && (
            <div className="text-sm text-gray-500">
              Section {editSectionDraft.sectionIndex + 1} of {sections.length}
            </div>
          )}
        </div>
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700">
              Select section to edit
            </label>
            <CustomDropdown
              className="mt-1"
              value={editSectionDraft.sectionIndex}
              onChange={(idx) => {
                if (idx === null) {
                  setEditSectionDraft((d) => ({ ...d, sectionIndex: null }));
                  return;
                }
                const s = sections[idx] || {};
                setEditSectionDraft({
                  sectionIndex: idx,
                  id: s.id || slugifyTitleToId(s.title),
                  title: s.title || "",
                  content: s.content || "",
                  mandatory: !!s.mandatory,
                  isTooltipOnly: !!s.isTooltipOnly,
                });
              }}
              options={sections.map((s, i) => ({
                value: i,
                label: `${s.title || "Untitled"} (${s.id || slugifyTitleToId(s.title)})`,
              }))}
              placeholder="Select…"
              showMaxItems={5}
              showSearch={true}
            />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-gray-700">
                Section ID
              </label>
              <input
                className="mt-1 w-full border rounded-md px-3 py-2 font-mono"
                value={editSectionDraft.id}
                onChange={(e) =>
                  setEditSectionDraft((d) => ({ ...d, id: e.target.value }))
                }
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700">
                Title
              </label>
              <input
                className="mt-1 w-full border rounded-md px-3 py-2"
                value={editSectionDraft.title}
                onChange={(e) =>
                  setEditSectionDraft((d) => ({ ...d, title: e.target.value }))
                }
              />
            </div>
          </div>
          <label className="inline-flex items-center gap-2 text-sm text-gray-700">
            <input
              type="checkbox"
              checked={!!editSectionDraft.mandatory}
              onChange={(e) =>
                setEditSectionDraft((d) => ({
                  ...d,
                  mandatory: e.target.checked,
                }))
              }
            />
            Mandatory
          </label>
          <div>
            <label className="block text-sm font-medium text-gray-700">
              Content
            </label>
            <textarea
              className="mt-1 w-full border rounded-md px-3 py-2 font-mono"
              rows={5}
              value={editSectionDraft.content}
              onChange={(e) =>
                setEditSectionDraft((d) => ({ ...d, content: e.target.value }))
              }
              placeholder="e.g. your content here (bullet point will be added automatically)"
            />
          </div>
          <label className="inline-flex items-center gap-2 text-sm text-gray-700">
            <input
              type="checkbox"
              checked={!!editSectionDraft.isTooltipOnly}
              onChange={(e) =>
                setEditSectionDraft((d) => ({
                  ...d,
                  isTooltipOnly: e.target.checked,
                }))
              }
            />
            Use the Initial Content text as a tool tip, do not include in the
            clinical note generated.
          </label>
        </div>
        <div className="mt-6 flex justify-between gap-2">
          <button
            className="px-4 py-2 rounded-md bg-red-100 text-red-700 disabled:opacity-50"
            disabled={editSectionDraft.sectionIndex === null}
            onClick={() => {
              if (typeof onDelete === "function")
                onDelete(editSectionDraft.sectionIndex);
            }}
          >
            Delete Section
          </button>
          <div className="flex gap-2">
            <button
              className="bg-gray-200 text-gray-800 px-4 py-2 rounded-md"
              onClick={onCancel}
            >
              Cancel
            </button>
            <button
              className="bg-teal-600 text-white px-4 py-2 rounded-md disabled:opacity-50"
              disabled={!isDirty || editSectionDraft.sectionIndex === null}
              onClick={onSave}
            >
              Save & Close
            </button>
            {hasNextSection && (
              <button
                className="bg-blue-600 text-white px-4 py-2 rounded-md disabled:opacity-50"
                disabled={!isDirty || editSectionDraft.sectionIndex === null}
                onClick={onSaveAndNext}
              >
                Save & Next
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default EditSectionModal;
