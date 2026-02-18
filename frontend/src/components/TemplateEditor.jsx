import React from "react";

const TemplateEditor = ({
  value,
  onChange,
  placeholder = "Enter template content...",
  rows = 8,
  className = "",
  readOnly = false,
}) => {
  return (
    <div className={`space-y-2 ${className}`}>
      <div>
        <textarea
          value={value}
          onChange={readOnly ? undefined : onChange}
          placeholder={readOnly ? "" : placeholder}
          rows={rows}
          readOnly={readOnly}
          className={`w-full px-3 py-2 border rounded-md shadow-sm sm:text-sm font-mono ${
            readOnly
              ? "bg-gray-50 border-gray-200 text-gray-700 cursor-not-allowed"
              : "bg-white border-gray-300 placeholder-gray-400 focus:outline-none focus:ring-teal-500 focus:border-teal-500"
          }`}
          style={{ resize: readOnly ? "none" : "vertical" }}
        />
      </div>
      {readOnly && (
        <p className="text-sm text-gray-500">
          This content is read-only. Use the{" "}
          <span className="font-medium text-teal-600">Template Wizard</span> to
          edit template structure and content.
        </p>
      )}
    </div>
  );
};

export default TemplateEditor;
