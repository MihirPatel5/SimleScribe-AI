import React, { useState, useEffect, useCallback } from "react";
import { X } from "lucide-react";
import debounce from "../../utils/debounce";
import api, { searchInfoSheets } from "../../api";

const InfoSheetSearchModal = ({
  isOpen,
  mode, // 'emailed' | 'hardcopy'
  workplaceId,
  patientId,
  onClose,
  onAddSheet,
  onRemoveSheet,
}) => {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [selectedSheetId, setSelectedSheetId] = useState(null);
  const [selectedIds, setSelectedIds] = useState([]);
  const [alreadyAddedIds, setAlreadyAddedIds] = useState(new Set());
  const [isLoading, setIsLoading] = useState(false);
  const [isPreviewLoading, setIsPreviewLoading] = useState(false);

  const handleOpenFullPdf = async (sheet) => {
    if (!sheet || !sheet.preview_url) return;
    try {
      const response = await api.get(sheet.preview_url, {
        responseType: "blob",
      });
      const fileBlob = new Blob([response.data], { type: "application/pdf" });
      const fileURL = URL.createObjectURL(fileBlob);
      window.open(fileURL, "_blank");
    } catch (error) {
      console.error("Failed to open info sheet PDF:", error);
      window.alert("Failed to open PDF. Please try again.");
    }
  };

  useEffect(() => {
    if (!isOpen) {
      setQuery("");
      setResults([]);
      setSelectedSheetId(null);
      setSelectedIds([]);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    if (!patientId) return;

    try {
      const key = `reviewNote_infoSheets_emailed_${patientId}`;
      const raw = window.sessionStorage?.getItem(key);
      if (!raw) {
        setAlreadyAddedIds(new Set());
        return;
      }

      const parsed = JSON.parse(raw) || [];
      const ids = new Set(
        Array.isArray(parsed)
          ? parsed
              .filter((item) => item && typeof item.id === "number")
              .map((item) => item.id)
          : [],
      );
      setAlreadyAddedIds(ids);
    } catch {
      setAlreadyAddedIds(new Set());
    }
  }, [isOpen, patientId]);

  const performSearch = useCallback(
    async (searchTerm) => {
      const trimmed = (searchTerm || "").trim();
      if (!trimmed) {
        setResults([]);
        return;
      }
      try {
        setIsLoading(true);
        const response = await searchInfoSheets(
          trimmed,
          workplaceId || null,
          20,
        );
        setResults(response.data || []);
      } catch (error) {
        console.error("Failed to search info sheets:", error);
      } finally {
        setIsLoading(false);
      }
    },
    [workplaceId],
  );

  const debouncedSearch = useCallback(debounce(performSearch, 300), [
    performSearch,
  ]);

  const handleChangeQuery = (value) => {
    setQuery(value);
    debouncedSearch(value);
  };

  const handleRemove = (sheetId) => {
    if (!patientId) return;

    try {
      const storageKey = `reviewNote_infoSheets_emailed_${patientId || "unassigned"}`;
      let existing = [];

      if (typeof window !== "undefined") {
        const raw = window.sessionStorage?.getItem(storageKey);
        if (raw) {
          try {
            existing = JSON.parse(raw) || [];
          } catch {
            existing = [];
          }
        }

        const updated = existing.filter(
          (item) =>
            !(item && typeof item.id === "number" && item.id === sheetId),
        );

        window.sessionStorage?.setItem(storageKey, JSON.stringify(updated));

        setAlreadyAddedIds((prev) => {
          const next = new Set(prev);
          next.delete(sheetId);
          return next;
        });

        if (typeof onRemoveSheet === "function") {
          onRemoveSheet(sheetId);
        }
      }
    } catch {
      // Swallow storage errors; removal is non-critical
    }
  };

  const toggleSelected = (id, isAlreadyAdded) => {
    if (isAlreadyAdded) return;
    setSelectedIds((prev) =>
      prev.includes(id)
        ? prev.filter((existingId) => existingId !== id)
        : [...prev, id],
    );
  };

  const handleConfirm = () => {
    if (!selectedIds || selectedIds.length === 0) return;

    const selectedSheets = results.filter((s) => selectedIds.includes(s.id));
    if (!selectedSheets || selectedSheets.length === 0) return;

    onAddSheet(selectedSheets, mode);
    onClose();
  };

  if (!isOpen) return null;

  const isEmailed = mode === "emailed";

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-4 py-3 border-b border-gray-200">
          <h2 className="text-lg font-semibold text-gray-900">
            Add Patient Info Sheets
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-4 py-3 border-b border-gray-100 bg-gray-50">
          <input
            type="text"
            value={query}
            onChange={(e) => handleChangeQuery(e.target.value)}
            placeholder="Search titles or keywords (e.g., extraction, filling)..."
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm bg-white"
          />
          {isLoading && (
            <p className="mt-2 text-xs text-gray-500">Searching guides...</p>
          )}
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-3 flex gap-4">
          {/* Left: results list with multi-select checkboxes */}
          <div className="w-1/3 pr-3 border-r border-gray-100 flex flex-col">
            <div className="space-y-2 overflow-y-auto max-h-[26rem] pr-1">
              {results.length === 0 ? (
                <div className="text-sm text-gray-500 italic">
                  {query.trim()
                    ? "No guides found. Try different search terms."
                    : "Type above to search patient information guides."}
                </div>
              ) : (
                results.map((sheet) => {
                  const isAlreadyAdded = alreadyAddedIds.has(sheet.id);
                  const isChecked = selectedIds.includes(sheet.id);

                  return (
                    <div
                      key={sheet.id}
                      className={`w-full px-3 py-2 rounded-md border transition-colors text-sm mb-1 cursor-pointer ${
                        selectedSheetId === sheet.id
                          ? "border-blue-500 bg-blue-50"
                          : isAlreadyAdded
                            ? "border-green-300 bg-green-50"
                            : "border-gray-200 hover:bg-gray-50"
                      }`}
                    >
                      <div className="flex items-start gap-2">
                        <input
                          type="checkbox"
                          className="mt-1 h-4 w-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
                          checked={isChecked}
                          disabled={isAlreadyAdded}
                          onChange={() =>
                            toggleSelected(sheet.id, isAlreadyAdded)
                          }
                        />
                        <div
                          className="flex-1 text-left cursor-pointer"
                          onClick={() => {
                            setSelectedSheetId(sheet.id);
                            setIsPreviewLoading(true);
                          }}
                        >
                          <div className="font-medium text-gray-900 whitespace-normal break-words">
                            {sheet.title}
                          </div>
                          {Array.isArray(sheet.keywords) &&
                            sheet.keywords.length > 0 && (
                              <div className="mt-1 text-xs text-gray-500 truncate">
                                {sheet.keywords.join(", ")}
                              </div>
                            )}
                          {isAlreadyAdded && (
                            <div className="mt-1 flex items-center gap-2">
                              <div className="inline-flex items-center px-1.5 py-0.5 rounded bg-green-100 text-[11px] font-medium text-green-800 border border-green-200">
                                Already added
                              </div>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleRemove(sheet.id);
                                }}
                                className="inline-flex items-center px-1.5 py-0.5 rounded bg-red-100 text-[11px] font-medium text-red-600 hover:text-red-700 border border-red-200"
                              >
                                Remove
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
          {/* Right: PDF preview panel */}
          <div className="w-2/3 pl-3 flex flex-col">
            <h3 className="text-sm font-semibold text-gray-800 mb-2">
              PDF Preview{!selectedSheetId && ": Select a guide to view"}
            </h3>

            <div className="flex-1">
              {(() => {
                const selected =
                  selectedSheetId &&
                  results.find((s) => s.id === selectedSheetId);

                if (selected && selected.preview_url) {
                  // Hide PDF viewer toolbar/download/print icons in most browsers
                  // and increase zoom so text is easier to read
                  const previewSrc = `${selected.preview_url}#toolbar=0&navpanes=0&scrollbar=1&zoom=page-width`;
                  return (
                    <div className="relative border border-gray-200 rounded-md overflow-hidden h-96 bg-gray-50 flex items-center justify-center">
                      <iframe
                        src={previewSrc}
                        title="Guide preview"
                        className="w-full h-full"
                        onLoad={() => setIsPreviewLoading(false)}
                      />
                      {isPreviewLoading && (
                        <div className="absolute inset-0 flex items-center justify-center bg-white">
                          Loading PDF preview...
                        </div>
                      )}
                    </div>
                  );
                }

                return (
                  <div className="border border-dashed border-gray-300 rounded-md h-96 bg-gray-50 flex flex-col items-center justify-center text-xs text-gray-500 px-6 text-center">
                    <div className="mb-3 text-red-400">
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        className="h-10 w-10"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={1.5}
                          d="M7 3h6l4 4v14H7V3z"
                        />
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={1.5}
                          d="M9 13h6M9 17h3"
                        />
                      </svg>
                    </div>
                    <div className="font-medium mb-1">
                      This area shows a visual preview of the PDF.
                    </div>
                    <div className="text-[11px] text-gray-500">
                      Select a guide on the left to load its PDF preview. If no
                      preview is available, you can still use the "Open full
                      PDF" link below.
                    </div>
                  </div>
                );
              })()}
            </div>

            {selectedSheetId &&
              (() => {
                const selected = results.find((s) => s.id === selectedSheetId);
                if (!selected || !selected.preview_url) return null;
                return (
                  <div className="mt-2">
                    <button
                      type="button"
                      onClick={() => handleOpenFullPdf(selected)}
                      className="inline-flex items-center text-xs text-blue-600 hover:text-blue-700"
                    >
                      Open full PDF
                    </button>
                  </div>
                );
              })()}
          </div>
        </div>

        <div className="px-4 py-3 border-t border-gray-200 flex items-center justify-between bg-gray-50">
          <div className="text-xs text-gray-500">
            Mode: {isEmailed ? "Emailed Info Sheet" : "Hardcopy Info Sheet"}
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-2 text-sm border border-gray-300 rounded-md text-gray-700 hover:bg-gray-100"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              disabled={!selectedIds || selectedIds.length === 0}
              className="px-4 py-2 text-sm rounded-md text-white bg-blue-600 hover:bg-blue-700 disabled:bg-gray-300 disabled:cursor-not-allowed flex items-center gap-2"
            >
              {isEmailed
                ? "Add Guide to Patient Email"
                : "Give Hardcopy Guide To Patient"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default InfoSheetSearchModal;
