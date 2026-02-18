import React, { useMemo, useState } from "react";
import { Wand2, X } from "lucide-react";
import { slugifyTitleToId } from "../../../utils/templateWizard";

const NewSectionModal = ({ isOpen, onClose, onCreate }) => {
  // Display Text (user-facing title)
  const [displayText, setDisplayText] = useState("");
  // Section Name (used to derive ID)
  const [sectionName, setSectionName] = useState("");
  // Initial content/body
  const [initialContent, setInitialContent] = useState("");
  // Mandatory flag
  const [mandatory, setMandatory] = useState(false);
  // Tooltip flag - for instructional content that should not appear in clinical notes
  const [isTooltipOnly, setIsTooltipOnly] = useState(false);

  const computedId = useMemo(() => {
    const base = (
      slugifyTitleToId(sectionName || displayText) || "section"
    ).trim();
    return base || "section";
  }, [sectionName, displayText]);

  if (!isOpen) return null;

  const handleSubmit = () => {
    let content = (initialContent || "").trim();
    if (content) {
      if (content === "-") {
        content = "- ";
      } else if (!/^\s*[-–—]/.test(content)) {
        content = "- " + content;
      }
    }

    onCreate({
      id: computedId,
      title: (displayText || "Untitled").toString().toUpperCase(),
      mandatory,
      content: content || "",
      isTooltipOnly, // Include tooltip flag
    });
    onClose();
    setDisplayText("");
    setSectionName("");
    setInitialContent("");
    setMandatory(false);
    setIsTooltipOnly(false);
  };

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-lg">
        <div className="px-5 py-4 border-b flex items-center justify-between">
          <div className="flex items-center gap-2 text-teal-700 font-semibold">
            <Wand2 size={18} /> Add New Section
          </div>
          <button
            onClick={onClose}
            className="text-gray-500 hover:text-gray-800"
          >
            <X size={18} />
          </button>
        </div>
        <div className="p-5 space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700">
              Section Name (e.g., "history-review")
            </label>
            <input
              className="mt-1 w-full border rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-teal-500"
              value={sectionName}
              onChange={(e) => setSectionName(e.target.value)}
              placeholder="e.g., history-review"
            />
            <p className="mt-1 text-xs text-gray-500">
              Computed ID: <span className="font-mono">{computedId}</span>
            </p>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700">
              Display Text (e.g., "HISTORY REVIEW")
            </label>
            <input
              className="mt-1 w-full border rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-teal-500 uppercase"
              value={displayText}
              onChange={(e) => setDisplayText(e.target.value.toUpperCase())}
              placeholder="e.g., history review"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700">
              Initial Content
            </label>
            <textarea
              className="mt-1 w-full border rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-teal-500 font-mono"
              rows={4}
              value={initialContent}
              onChange={(e) => setInitialContent(e.target.value)}
              placeholder="e.g. your content here (bullet point will be added automatically)"
            />
          </div>
          <label className="inline-flex items-center gap-2 text-sm text-gray-700">
            <input
              type="checkbox"
              checked={isTooltipOnly}
              onChange={(e) => setIsTooltipOnly(e.target.checked)}
            />
            Use the Initial Content text as a tool tip, do not include in the
            clinical note generated.
          </label>
          <label className="inline-flex items-center gap-2 text-sm text-gray-700">
            <input
              type="checkbox"
              checked={mandatory}
              onChange={(e) => setMandatory(e.target.checked)}
            />
            Is this section mandatory?
          </label>
        </div>
        <div className="px-5 py-3 bg-gray-50 border-t flex justify-end gap-2">
          <button
            onClick={onClose}
            className="px-4 py-2 text-gray-700 bg-white border rounded-md hover:bg-gray-100"
          >
            Cancel
          </button>
          <button
            onClick={handleSubmit}
            className="px-4 py-2 text-white bg-teal-600 rounded-md hover:bg-teal-700"
          >
            Add Section
          </button>
        </div>
      </div>
    </div>
  );
};

export default NewSectionModal;
