import React from "react";

const KeywordDisplay = ({ keywords = [], showScrollbar = false }) => {
  // Process keywords to group by section and handle different data formats
  const processKeywords = (keywordData) => {
    const processed = [];

    // Handle array of keyword objects (from keyword selection modal)
    if (Array.isArray(keywordData)) {
      keywordData.forEach((item) => {
        if (typeof item === "object" && item !== null) {
          // Handle object format: { sectionTitle: "...", selectedOptions: [...] }
          if (item.sectionTitle && item.selectedOptions) {
            const optionNames = Array.isArray(item.selectedOptions)
              ? item.selectedOptions.join(", ")
              : item.selectedOptions;
            processed.push({
              section: item.sectionTitle,
              options: optionNames,
            });
          }
          // Handle text input format: { sectionTitle: "...", textInputs: {...} }
          else if (item.sectionTitle && item.textInputs) {
            const textInputEntries = Object.entries(item.textInputs)
              .filter(([key, value]) => value && value.trim())
              .map(([key, value]) => `${key}: ${value}`)
              .join(", ");

            if (textInputEntries) {
              processed.push({
                section: item.sectionTitle,
                options: textInputEntries,
              });
            }
          }
          // Handle alternative object formats
          else if (item.section && item.options) {
            processed.push({
              section: item.section,
              options: Array.isArray(item.options)
                ? item.options.join(", ")
                : item.options,
            });
          }
          // Handle any other object with title/name properties
          else if (item.title || item.name) {
            processed.push({
              section: item.title || item.name,
              options: item.value || item.content || "Selected",
            });
          }
        } else if (typeof item === "string") {
          // Handle string formats like "SECTION: options" or just "section"
          const parts = item.split(":");
          if (parts.length > 1) {
            processed.push({
              section: parts[0].trim(),
              options: parts.slice(1).join(":").trim(),
            });
          } else {
            processed.push({
              section: item.trim(),
              options: "Applied",
            });
          }
        }
      });
    } else if (typeof keywordData === "object" && keywordData !== null) {
      // Handle single object (not array)
      if (keywordData.sectionTitle && keywordData.selectedOptions) {
        const optionNames = Array.isArray(keywordData.selectedOptions)
          ? keywordData.selectedOptions.join(", ")
          : keywordData.selectedOptions;
        processed.push({
          section: keywordData.sectionTitle,
          options: optionNames,
        });
      }
    }

    return processed;
  };

  const processedKeywords = processKeywords(keywords);

  // If processing resulted in empty array, show no keywords message
  if (processedKeywords.length === 0) {
    return (
      <div className="text-sm text-gray-500 italic">No selected keywords</div>
    );
  }

  return (
    <div
      className={`space-y-1 ${showScrollbar ? "max-h-32 overflow-y-auto pr-1" : ""}`}
      style={
        showScrollbar
          ? {
              scrollbarWidth: "thin",
              scrollbarColor: "#CBD5E0 #F7FAFC",
            }
          : {}
      }
    >
      {processedKeywords.map((keyword, index) => (
        <div key={index} className="text-sm text-gray-800 py-1">
          <span className="font-semibold text-gray-700">
            {keyword.section}:
          </span>{" "}
          <span className="text-gray-600">{keyword.options}</span>
        </div>
      ))}
    </div>
  );
};

export default KeywordDisplay;
