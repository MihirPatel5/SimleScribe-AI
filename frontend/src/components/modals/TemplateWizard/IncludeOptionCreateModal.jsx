import React from "react";
import { slugifyTitleToId } from "../../../utils/templateWizard";
import CustomDropdown from "../../common/CustomDropdown";

const IncludeOptionCreateModal = ({
  isOpen,
  sections,
  includeOptionDraft,
  setIncludeOptionDraft,
  onClose,
  setSections,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center">
      <div className="bg-white rounded-lg shadow-xl p-6 w-full max-w-xl">
        <h3 className="text-2xl font-bold mb-4">
          Create Conditional Section (INCLUDE_IF_OPTION)
        </h3>
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700">
              Select Source Section (where OPTION_ID lives)
            </label>
            <CustomDropdown
              className="mt-1"
              value={includeOptionDraft.sourceSectionIndex}
              onChange={(value) =>
                setIncludeOptionDraft((d) => ({
                  ...d,
                  sourceSectionIndex: value,
                  triggerId: "",
                }))
              }
              options={sections.map((s, i) => ({
                value: i,
                label: `${s.title || "Untitled"} (${s.id || slugifyTitleToId(s.title)})`,
              }))}
              placeholder="Select a section…"
              showMaxItems={5}
              showSearch={true}
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700">
              Trigger OPTION_ID
            </label>
            <select
              className="mt-1 block w-full border rounded-md px-3 py-2"
              value={includeOptionDraft.triggerId}
              onChange={(e) =>
                setIncludeOptionDraft((d) => ({
                  ...d,
                  triggerId: e.target.value,
                }))
              }
              disabled={includeOptionDraft.sourceSectionIndex === null}
            >
              <option value="">Select an OPTION_ID…</option>
              {(() => {
                const idx = includeOptionDraft.sourceSectionIndex;
                const sec = idx === null ? null : sections[idx];
                const entries = [];
                if (sec && Array.isArray(sec.blocks)) {
                  sec.blocks.forEach((blk) => {
                    if (
                      blk &&
                      blk.type === "selectOne" &&
                      Array.isArray(blk.options)
                    ) {
                      blk.options.forEach((opt) => {
                        entries.push({
                          id: (opt?.id || "").trim(),
                          keyword: opt?.keyword || "Option",
                        });
                      });
                    }
                  });
                }
                return entries.map((e, i) => (
                  <option key={i} value={e.id} disabled={!e.id}>
                    {e.keyword}
                    {e.id ? ` (${e.id})` : " — needs OPTION_ID"}
                  </option>
                ));
              })()}
            </select>
            <p className="text-xs text-gray-500 mt-1">
              Choose the OPTION_ID that should trigger inclusion of this new
              section.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-gray-700">
                Section ID
              </label>
              <input
                type="text"
                className="mt-1 w-full border rounded-md px-3 py-2 font-mono"
                placeholder="e.g., SensitiveTeethDescription"
                value={includeOptionDraft.id}
                onChange={(e) =>
                  setIncludeOptionDraft((d) => ({ ...d, id: e.target.value }))
                }
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700">
                Title
              </label>
              <input
                type="text"
                className="mt-1 w-full border rounded-md px-3 py-2"
                placeholder="e.g., SENSITIVITY DESCRIPTION"
                value={includeOptionDraft.title}
                onChange={(e) =>
                  setIncludeOptionDraft((d) => ({
                    ...d,
                    title: e.target.value,
                  }))
                }
              />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700">
              Content
            </label>
            <textarea
              className="mt-1 w-full border rounded-md px-3 py-2 font-mono"
              rows={4}
              placeholder="Your content here"
              value={includeOptionDraft.content}
              onChange={(e) =>
                setIncludeOptionDraft((d) => ({
                  ...d,
                  content: e.target.value,
                }))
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
            disabled={
              includeOptionDraft.sourceSectionIndex === null ||
              includeOptionDraft.triggerId.trim().length === 0 ||
              includeOptionDraft.title.trim().length === 0
            }
            onClick={() => {
              setSections((prev) => [
                ...prev,
                {
                  id:
                    includeOptionDraft.id ||
                    slugifyTitleToId(includeOptionDraft.title) ||
                    "section",
                  title: (includeOptionDraft.title || "")
                    .toString()
                    .toUpperCase(),
                  content: includeOptionDraft.content || "Your content here",
                  includeIfOption: includeOptionDraft.triggerId,
                },
              ]);
              setIncludeOptionDraft({
                sourceSectionIndex: null,
                triggerId: "",
                title: "",
                id: "",
                content: "",
              });
              onClose();
            }}
          >
            Add Conditional Section
          </button>
        </div>
      </div>
    </div>
  );
};

export default IncludeOptionCreateModal;
