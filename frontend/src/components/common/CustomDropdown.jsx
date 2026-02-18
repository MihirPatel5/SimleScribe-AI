import React, { useState, useRef, useEffect } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";

const CustomDropdown = ({
  value,
  onChange,
  options = [],
  placeholder = "Select...",
  disabled = false,
  className = "",
  maxHeight = "200px",
  showMaxItems = 5,
  showSearch = false,
  // Optional extra class names for the dropdown menu panel itself
  dropdownClassName = "",
  ...props
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const dropdownRef = useRef(null);
  const inputRef = useRef(null);

  // Filter options based on search term (only if search is enabled)
  const filteredOptions = showSearch
    ? options.filter(
        (option) =>
          option.label.toLowerCase().includes(searchTerm.toLowerCase()) ||
          (option.value &&
            option.value
              .toString()
              .toLowerCase()
              .includes(searchTerm.toLowerCase())),
      )
    : options;

  // Find selected option (handle null/undefined values)
  const selectedOption =
    value !== null && value !== undefined
      ? options.find((option) => option.value === value)
      : null;

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false);
        setSearchTerm("");
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  // Handle keyboard navigation
  useEffect(() => {
    const handleKeyDown = (event) => {
      if (!isOpen) return;

      if (event.key === "Escape") {
        setIsOpen(false);
        setSearchTerm("");
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  const handleToggle = () => {
    if (disabled) return;
    setIsOpen(!isOpen);
    if (!isOpen) {
      setSearchTerm("");
      // Focus on input when opening (only if search is enabled)
      if (showSearch) {
        setTimeout(() => {
          if (inputRef.current) {
            inputRef.current.focus();
          }
        }, 100);
      }
    }
  };

  const handleOptionClick = (option) => {
    onChange(option.value);
    setIsOpen(false);
    setSearchTerm("");
  };

  const calculateDropdownHeight = () => {
    const itemHeight = 40; // Approximate height per item
    const maxItemsHeight = showMaxItems * itemHeight;
    const actualItemsHeight = filteredOptions.length * itemHeight;
    return Math.min(maxItemsHeight, actualItemsHeight, parseInt(maxHeight));
  };

  return (
    <div
      className={`relative ${className}`}
      ref={dropdownRef}
      style={{ zIndex: "auto" }}
      {...props}
    >
      {/* Dropdown Trigger */}
      <button
        type="button"
        className={`
          w-full px-3 py-2 text-left bg-white border rounded-md shadow-sm
          flex items-center justify-between
          ${
            disabled
              ? "bg-gray-50 text-gray-400 cursor-not-allowed"
              : "hover:border-gray-400 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500 cursor-pointer"
          }
          ${isOpen ? "border-teal-500 ring-2 ring-teal-500" : "border-gray-300"}
        `}
        onClick={handleToggle}
        disabled={disabled}
      >
        <span
          className={`flex-1 min-w-0 ${
            selectedOption ? "text-gray-900" : "text-gray-500"
          } truncate`}
        >
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        {isOpen ? (
          <ChevronUp className="w-4 h-4 text-gray-400" />
        ) : (
          <ChevronDown className="w-4 h-4 text-gray-400" />
        )}
      </button>

      {/* Dropdown Menu */}
      {isOpen && (
        <div
          className={`absolute z-[60] w-full mt-1 bg-white border border-gray-300 rounded-md shadow-lg max-h-60 overflow-visible ${dropdownClassName}`}
        >
          {/* Search Input */}
          {showSearch && options.length > 5 && (
            <div className="p-2 border-b border-gray-200">
              <input
                ref={inputRef}
                type="text"
                className="w-full px-2 py-1 text-sm border border-gray-300 rounded focus:outline-none focus:ring-1 focus:ring-teal-500 focus:border-teal-500"
                placeholder="Search..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                onClick={(e) => e.stopPropagation()}
              />
            </div>
          )}

          {/* Options List */}
          <div
            className="overflow-auto py-1"
            style={{
              maxHeight: `${Math.min(calculateDropdownHeight(), 200)}px`,
            }}
          >
            {filteredOptions.length === 0 ? (
              <div className="px-3 py-2 text-sm text-gray-500">
                No options found
              </div>
            ) : (
              filteredOptions.map((option, index) => (
                <button
                  key={option.value || index}
                  type="button"
                  className={`
                    w-full px-3 py-2 text-left text-sm hover:bg-gray-100 focus:bg-gray-100 focus:outline-none transition-colors
                    ${option.value === value ? "bg-teal-50 text-teal-700 font-medium" : "text-gray-900"}
                  `}
                  onClick={() => handleOptionClick(option)}
                  title={option.label}
                >
                  <div className="truncate">{option.label}</div>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default CustomDropdown;
