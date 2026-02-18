import React, { useEffect, useRef } from "react";
import { X } from "lucide-react";

// Memoized Search Input Component to prevent re-renders and maintain focus
const SearchInput = React.memo(
  ({
    searchQuery,
    onSearchInputChange,
    onSearchKeyDown,
    onSearchButtonClick,
  }) => {
    const inputRef = useRef(null);

    useEffect(() => {
      // Ensure input retains focus when modal re-renders
      if (inputRef.current && document.activeElement !== inputRef.current) {
        inputRef.current.focus();
      }
    });

    return (
      <div className="mb-6">
        <label className="block text-sm font-medium text-gray-700 mb-2">
          Search Templates
        </label>
        <div className="flex gap-2">
          <input
            ref={inputRef}
            type="text"
            value={searchQuery}
            onChange={onSearchInputChange}
            onKeyDown={onSearchKeyDown}
            placeholder="Type to search for templates and press Enter..."
            className="flex-1 p-3 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            autoComplete="off"
            spellCheck="false"
            autoFocus
          />
          <button
            onClick={onSearchButtonClick}
            className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 transition-colors"
            type="button"
          >
            Search
          </button>
        </div>
      </div>
    );
  },
);

const MatchingModal = ({
  isOpen,
  unmatchedProcedures,
  searchQuery,
  searchResults,
  onClose,
  onSearchInputChange,
  onSearchKeyDown,
  onSearchButtonClick,
  onMatchTemplate,
  onConvertToFreeFlow,
}) => {
  if (!isOpen || !unmatchedProcedures || unmatchedProcedures.length === 0) {
    return null;
  }

  const currentUnmatched = unmatchedProcedures[0]; // Process one at a time

  const handleTemplateClick = (template) => {
    onMatchTemplate(currentUnmatched.id, template.id, template.template_name);
    if (unmatchedProcedures.length <= 1) {
      onClose();
    }
  };

  const handleFreeFlowClick = () => {
    onConvertToFreeFlow(currentUnmatched.id);
    if (unmatchedProcedures.length <= 1) {
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex justify-center items-center z-50">
      <div className="bg-white rounded-lg shadow-2xl w-full max-w-lg mx-4">
        {/* Header - Stable */}
        <div className="flex justify-between items-center p-6 border-b border-gray-200">
          <h2 className="text-xl font-semibold text-gray-900">
            Match Procedure to Template
          </h2>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600"
            type="button"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        <div className="p-6">
          {/* Search Input - Stable Component */}
          <SearchInput
            searchQuery={searchQuery}
            onSearchInputChange={onSearchInputChange}
            onSearchKeyDown={onSearchKeyDown}
            onSearchButtonClick={onSearchButtonClick}
          />

          {/* Two Column Layout - Stable */}
          <div className="grid grid-cols-2 gap-6 mb-6">
            {/* Left Column - Unmatched Term */}
            <div>
              <h3 className="text-sm font-medium text-gray-700 mb-3">
                Unmatched Term
              </h3>
              <div className="border border-gray-300 rounded-md p-3 bg-gray-50">
                <div className="text-gray-900 font-medium">
                  {currentUnmatched.name}
                </div>
              </div>
              <p className="text-xs text-gray-500 mt-2">
                Press Enter or click Search to find templates.
              </p>
            </div>

            {/* Right Column - Matching Templates */}
            <div>
              <h3 className="text-sm font-medium text-gray-700 mb-3">
                Matching Templates
              </h3>
              <div className="border border-gray-300 rounded-md p-3 bg-gray-50 min-h-[100px] max-h-[150px] overflow-y-auto">
                {searchResults && searchResults.length > 0 ? (
                  <div className="space-y-2">
                    {searchResults.slice(0, 5).map((template) => (
                      <button
                        key={`template-${template.id}`}
                        onClick={() => handleTemplateClick(template)}
                        className="w-full p-2 bg-white border border-gray-200 rounded cursor-pointer hover:bg-blue-50 hover:border-blue-300 transition-colors text-left"
                        type="button"
                      >
                        <div className="text-sm font-medium text-gray-900">
                          {template.template_name}
                        </div>
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="text-sm text-gray-500 italic text-center py-4">
                    {searchQuery && searchQuery.length > 0
                      ? "Press Enter or click Search to find templates."
                      : "Enter search terms above."}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Center "Or" */}
          <div className="text-center my-4">
            <span className="text-gray-500 text-sm">Or</span>
          </div>

          {/* Record as Free Text Button */}
          <div className="text-center">
            <button
              onClick={handleFreeFlowClick}
              className="bg-blue-600 hover:bg-blue-700 text-white font-medium py-2 px-6 rounded-md transition-colors"
              type="button"
            >
              Record as Free Text
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default MatchingModal;
