import React from "react";

// Reusable tooltip component for showing option/section content on hover.
// Implemented without JSX so this .js file parses cleanly under Vite.

const ContentTooltip = ({ content, show, position }) => {
  if (!show || !content) return null;

  const cleanContent = content
    .replace(/^- /gm, "")
    .replace(/^\s*\n/gm, "")
    .trim();

  if (!cleanContent) return null;

  const tooltipStyle = {
    position: "fixed",
    top: `${position.y}px`,
    left: `${position.x}px`,
    zIndex: 10000,
    backgroundColor: "#1f2937",
    color: "white",
    padding: "8px 12px",
    borderRadius: "6px",
    fontSize: "14px",
    maxWidth: "300px",
    minWidth: "150px",
    wordWrap: "break-word",
    boxShadow:
      "0 10px 25px -5px rgba(0, 0, 0, 0.3), 0 4px 6px -1px rgba(0, 0, 0, 0.1)",
    border: "1px solid #374151",
    pointerEvents: "none",
    transition: "opacity 0.2s ease, transform 0.2s ease",
    opacity: 1,
  };

  return React.createElement(
    "div",
    { style: tooltipStyle },
    React.createElement(
      "div",
      { className: "whitespace-pre-line text-sm leading-relaxed" },
      cleanContent,
    ),
  );
};

export default ContentTooltip;
