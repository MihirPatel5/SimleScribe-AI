import React from "react";
import CustomDropdown from "../../common/CustomDropdown";

const IncludeAnyCreateModal = ({
  isOpen,
  sections,
  includeDraft,
  setIncludeDraft,
  includeSearch,
  setIncludeSearch,
  allOptionIds,
  onClose,
  setSections,
}) => {
  if (!isOpen) return null;

  const selected = (includeDraft.ids || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  // Check if section already has INCLUDE_IF_ANY rule
  const targetSection =
    includeDraft.sectionIndex !== null
      ? sections[includeDraft.sectionIndex]
      : null;
  const hasExistingIncludeIfAny =
    targetSection &&
    ((Array.isArray(targetSection.includeIfAny) &&
      targetSection.includeIfAny.length > 0) ||
      (Array.isArray(targetSection.depRules) &&
        targetSection.depRules.some(
          (r) => r.action === "include" && r.match === "any",
        )));

  // Get existing IDs if any
  const existingIds = targetSection
    ? targetSection.includeIfAny ||
      targetSection.depRules?.find(
        (r) => r.action === "include" && r.match === "any",
      )?.optionIds ||
      []
    : [];

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center">
      <div className="bg-white rounded-lg shadow-xl p-6 w-full max-w-xl">
        <h3 className="text-2xl font-bold mb-4">
          Create Dependency (INCLUDE_IF_ANY)
        </h3>
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700">
              Target Section
            </label>
            {includeDraft.sectionIndex !== null ? (
              <input
                readOnly
                className="mt-1 block w-full border rounded-md px-3 py-2 bg-gray-50"
                value={`${sections[includeDraft.sectionIndex]?.title || "Untitled"} (${sections[includeDraft.sectionIndex]?.id || ""})`}
              />
            ) : (
              <CustomDropdown
                className="mt-1"
                value={includeDraft.sectionIndex}
                onChange={(value) =>
                  setIncludeDraft((d) => ({
                    ...d,
                    sectionIndex: value,
                  }))
                }
                options={sections.map((s, i) => ({
                  value: i,
                  label: `${s.title || "Untitled"} (${s.id || ""})`,
                }))}
                placeholder="Select a section…"
                showMaxItems={5}
                showSearch={true}
              />
            )}
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700">
              Trigger Options (OPTION_IDs)
            </label>
            <input
              type="text"
              className="mt-1 w-full border rounded-md px-3 py-2"
              placeholder="Search or select options"
              value={includeSearch}
              onChange={(e) => setIncludeSearch(e.target.value)}
            />
            <div className="mt-2 flex flex-wrap gap-2">
              {selected.length === 0 ? (
                <span className="text-xs text-gray-400">
                  No triggers selected
                </span>
              ) : (
                selected.map((idv) => (
                  <span
                    key={idv}
                    className="text-[11px] px-2 py-1 rounded border border-teal-200 bg-teal-50 text-teal-700 flex items-center gap-1"
                  >
                    {idv}
                    <button
                      type="button"
                      className="ml-1 text-teal-800 hover:text-teal-900"
                      onClick={() => {
                        setIncludeDraft((d) => {
                          const parts = (d.ids || "")
                            .split(",")
                            .map((s) => s.trim())
                            .filter(Boolean);
                          const next = parts.filter((p) => p !== idv);
                          return { ...d, ids: next.join(", ") };
                        });
                      }}
                    >
                      ×
                    </button>
                  </span>
                ))
              )}
            </div>
            {allOptionIds.length > 0 && (
              <div className="mt-3 max-h-40 overflow-auto border rounded p-2 bg-white">
                {allOptionIds
                  .filter((o) =>
                    o
                      .toLowerCase()
                      .includes(includeSearch.trim().toLowerCase()),
                  )
                  .map((idv) => {
                    const picked = selected.includes(idv);
                    return (
                      <button
                        key={idv}
                        type="button"
                        className={`w-full text-left text-[12px] px-2 py-1 rounded ${picked ? "bg-teal-600 text-white" : "hover:bg-gray-50"}`}
                        onClick={() => {
                          setIncludeDraft((d) => {
                            const parts = (d.ids || "")
                              .split(",")
                              .map((s) => s.trim())
                              .filter(Boolean);
                            const set = new Set(parts);
                            if (set.has(idv)) set.delete(idv);
                            else set.add(idv);
                            return { ...d, ids: Array.from(set).join(", ") };
                          });
                        }}
                      >
                        {idv}
                      </button>
                    );
                  })}
              </div>
            )}
          </div>

          {/* Show warning if rule already exists */}
          {hasExistingIncludeIfAny && (
            <div className="mt-4 p-3 bg-amber-100 border border-amber-400 text-amber-800 rounded">
              <strong>Note:</strong> This section already has an INCLUDE_IF_ANY
              rule with option IDs: [{existingIds.join(", ")}]. Adding new IDs
              will merge them together.
            </div>
          )}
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
              includeDraft.sectionIndex === null ||
              includeDraft.ids.trim().length === 0
            }
            onClick={() => {
              const newIds = Array.from(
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

                // Merge with existing IDs to avoid duplicate tags
                const existingIncludeIds = sec.includeIfAny || [];
                const mergedIds = Array.from(
                  new Set([...existingIncludeIds, ...newIds]),
                );

                // Remove any depRules with include:any to consolidate into includeIfAny
                const cleanedDepRules = Array.isArray(sec.depRules)
                  ? sec.depRules.filter(
                      (r) => !(r.action === "include" && r.match === "any"),
                    )
                  : [];

                next[idx] = {
                  ...sec,
                  includeIfAny: mergedIds,
                  depRules:
                    cleanedDepRules.length > 0 ? cleanedDepRules : undefined,
                };
                return next;
              });
              onClose();
            }}
          >
            {hasExistingIncludeIfAny ? "Merge & Apply" : "Apply Dependency"}
          </button>
        </div>
      </div>
    </div>
  );
};

export default IncludeAnyCreateModal;
