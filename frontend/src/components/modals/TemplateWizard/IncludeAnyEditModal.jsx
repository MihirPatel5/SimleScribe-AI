import React from "react";
import { slugifyTitleToId } from "../../../utils/templateWizard";

const IncludeAnyEditModal = ({
  isOpen,
  sections,
  selectedSectionIndex,
  includeDraft,
  setIncludeDraft,
  onClose,
  setSections,
}) => {
  if (!isOpen) return null;
  const s = sections[selectedSectionIndex] || {};

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center">
      <div className="bg-white rounded-lg shadow-xl p-6 w-full max-w-xl">
        <h3 className="text-2xl font-bold mb-4">
          Edit Dependency (INCLUDE_IF_ANY)
        </h3>
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700">
              Target Section
            </label>
            <input
              readOnly
              className="mt-1 w-full border rounded-md px-3 py-2 bg-gray-50"
              value={
                selectedSectionIndex !== null
                  ? `${s.title || "Untitled"} (${s.id || slugifyTitleToId(s.title)})`
                  : ""
              }
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700">
              OPTION_IDs (comma-separated)
            </label>
            <input
              type="text"
              className="mt-1 w-full border rounded-md px-3 py-2"
              placeholder="e.g., MinimalSensitiveTeeth, ProfuseBleeding"
              value={includeDraft.ids}
              onChange={(e) =>
                setIncludeDraft((d) => ({ ...d, ids: e.target.value }))
              }
            />
          </div>
        </div>
        <div className="mt-6 flex justify-end gap-2">
          <button
            className="bg-gray-200 text-gray-800 px-4 py-2 rounded-md"
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            className="bg-teal-600 text-white px-4 py-2 rounded-md disabled:opacity-50"
            disabled={includeDraft.sectionIndex === null}
            onClick={() => {
              const ids = Array.from(
                new Set(
                  (includeDraft.ids || "")
                    .split(",")
                    .map((s) => s.trim())
                    .filter(Boolean),
                ),
              );
              setSections((prev) => {
                const next = [...prev];
                const idx = includeDraft.sectionIndex;
                const sec = next[idx];
                next[idx] = { ...sec, includeIfAny: ids };
                return next;
              });
              onClose();
            }}
          >
            Save Dependency
          </button>
        </div>
      </div>
    </div>
  );
};

export default IncludeAnyEditModal;
