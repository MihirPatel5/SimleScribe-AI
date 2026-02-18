import React, { useState } from "react";
import { X, Mail, Printer } from "lucide-react";

const AttachInfoSheetModal = ({ isOpen, onClose, onInsert }) => {
  const [sectionName, setSectionName] = useState("information-documents");
  const [includeEmailed, setIncludeEmailed] = useState(true);
  const [includeHardcopy, setIncludeHardcopy] = useState(false);
  const [insertMode, setInsertMode] = useState("select_one"); // 'select_one' | 'option_if'

  if (!isOpen) return null;

  const handleInsert = () => {
    if (onInsert) {
      onInsert({
        sectionName: sectionName.trim() || "information-documents",
        includeEmailed,
        includeHardcopy,
        insertMode,
      });
    }
    if (onClose) {
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-md">
        <div className="flex items-center justify-between px-4 py-3 border-b border-gray-200">
          <h2 className="text-lg font-semibold text-gray-900">
            Attach Information Sheets
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-4 py-3 space-y-4 text-sm text-gray-700">
          <p>
            Configure how you want to attach information sheet triggers. The
            Template Wizard will insert a section with a
            <span className="font-mono"> [SELECT_ONE]</span> block and
            <span className="font-mono"> [OPTION_IF]</span> options that include
            the appropriate
            <span className="font-mono"> [INFO_SHEET_*]</span> tags.
          </p>

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              Section Name (SECTION_NAME)
            </label>
            <input
              type="text"
              value={sectionName}
              onChange={(e) => setSectionName(e.target.value)}
              className="w-full px-2 py-1 border border-gray-300 rounded text-sm"
              placeholder="information-documents"
            />
          </div>

          <div className="space-y-2">
            <div className="text-xs font-semibold text-gray-700">
              Info sheet options to insert
            </div>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={includeEmailed}
                onChange={(e) => setIncludeEmailed(e.target.checked)}
              />
              <span className="flex items-center gap-2">
                <Mail className="w-4 h-4" />
                <span>Emailed Info Sheet ([INFO_SHEET_EMAILED])</span>
              </span>
            </label>

            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={includeHardcopy}
                onChange={(e) => setIncludeHardcopy(e.target.checked)}
              />
              <span className="flex items-center gap-2">
                <Printer className="w-4 h-4" />
                <span>Hardcopy Info Sheet ([INFO_SHEET_HARDCOPY])</span>
              </span>
            </label>
          </div>

          <div className="space-y-1 text-xs text-gray-700">
            <div className="font-semibold">Insert mode</div>
            <label className="flex items-center gap-2">
              <input
                type="radio"
                value="select_one"
                checked={insertMode === "select_one"}
                onChange={() => setInsertMode("select_one")}
              />
              <span>[SELECT_ONE] with [OPTION_IF] options</span>
            </label>
            <label className="flex items-center gap-2">
              <input
                type="radio"
                value="option_if"
                checked={insertMode === "option_if"}
                onChange={() => setInsertMode("option_if")}
              />
              <span>Only [OPTION_IF] options (advanced)</span>
            </label>
          </div>

          <button
            type="button"
            onClick={handleInsert}
            disabled={!includeEmailed && !includeHardcopy}
            className="w-full px-3 py-2 rounded-md bg-teal-600 text-white text-sm disabled:opacity-50"
          >
            Insert Selected Info Sheet Options
          </button>
        </div>

        <div className="px-4 py-3 border-t border-gray-200 bg-gray-50 text-xs text-gray-500">
          You can further edit the generated section or option text after it has
          been inserted into the template.
        </div>
      </div>
    </div>
  );
};

export default AttachInfoSheetModal;
