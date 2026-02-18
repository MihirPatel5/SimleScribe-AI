import React, { useRef, useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";

const TemplateCategorySidebar = ({ templatesByCategory, onSelectTemplate }) => {
  // Track multiple expanded categories so more than one accordion section can
  // be open at the same time. Start with all categories collapsed.
  const [expandedCategories, setExpandedCategories] = useState([]);

  const containerRef = useRef(null);

  const scrollToTop = () => {
    if (containerRef.current) {
      containerRef.current.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  return (
    <aside
      ref={containerRef}
      className="w-full lg:w-1/3 border border-gray-200 rounded-lg bg-gray-50 max-h-[700px] overflow-y-scroll scrollbar-thin scrollbar-thumb-gray-300 scrollbar-track-gray-100"
    >
      <div className="px-4 py-3 border-b border-gray-200 sticky top-0 bg-gray-50 z-10 flex items-center justify-between">
        <h3 className="text-xs font-semibold tracking-wide text-gray-500 uppercase">
          Procedure Categories
        </h3>
        <button
          type="button"
          onClick={scrollToTop}
          className="flex items-center justify-center w-6 h-6 rounded-full border border-gray-200 bg-white/80 text-gray-400 hover:bg-gray-100 hover:text-gray-600 shadow-sm"
          aria-label="Scroll to top"
        >
          <ChevronUp className="w-3 h-3" />
        </button>
      </div>

      <div className="divide-y divide-gray-200">
        {templatesByCategory.map(({ category, templates }) => {
          const isMandatory = category === "Mandatory Clinical Notes";
          const isExpanded = expandedCategories.includes(category);
          const hasTemplates = Array.isArray(templates) && templates.length > 0;

          return (
            <div key={category}>
              <button
                type="button"
                onClick={() => {
                  setExpandedCategories((prev) => {
                    if (prev.includes(category)) {
                      return prev.filter((c) => c !== category);
                    }
                    return [...prev, category];
                  });
                }}
                className={`w-full flex items-center justify-between px-4 py-2 text-left text-base border-l-4 transition-colors ${
                  isMandatory
                    ? "font-semibold border-red-500 text-red-600 " +
                      (isExpanded ? "bg-red-50" : "bg-gray-50/40")
                    : "font-medium border-transparent text-gray-800 hover:bg-gray-100"
                }`}
              >
                <span className="truncate">{category}</span>
                {isExpanded ? (
                  <ChevronUp
                    className={
                      isMandatory
                        ? "w-4 h-4 text-red-400"
                        : "w-4 h-4 text-gray-400"
                    }
                  />
                ) : (
                  <ChevronDown
                    className={
                      isMandatory
                        ? "w-4 h-4 text-red-400"
                        : "w-4 h-4 text-gray-400"
                    }
                  />
                )}
              </button>

              {isExpanded && hasTemplates && (
                <div className="bg-gray-50 border-t border-gray-100">
                  {templates.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() =>
                        onSelectTemplate(tpl.id, tpl.template_name)
                      }
                      className="w-full text-left px-5 py-2 text-sm flex items-center justify-between gap-2 transition-colors hover:bg-teal-50 group"
                    >
                      <span className="truncate text-gray-800 group-hover:text-teal-700">
                        {tpl.template_name}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </aside>
  );
};

export default TemplateCategorySidebar;
