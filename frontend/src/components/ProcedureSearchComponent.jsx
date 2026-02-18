import React, { useState, useRef, useEffect, useCallback } from "react";
import { Search, Mic, X } from "lucide-react";
import { searchTemplates } from "../api";
import api from "../api";
import AlertModal from "./AlertModal";

const ProcedureSearchComponent = ({
  onAddProcedure,
  onAddMultipleProcedures,
  existingProcedures = [],
}) => {
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isVoiceRecording, setIsVoiceRecording] = useState(false);
  const [showResults, setShowResults] = useState(false);

  // Alert modal state
  const [alertModal, setAlertModal] = useState({
    isOpen: false,
    title: "",
    message: "",
    type: "info",
  });

  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const searchInputRef = useRef(null);

  // Handle text search
  const handleSearch = useCallback(async (query) => {
    if (!query.trim()) {
      setSearchResults([]);
      setShowResults(false);
      return;
    }

    setIsSearching(true);
    try {
      const response = await searchTemplates(query);
      const results = response.data?.templates || [];
      setSearchResults(results);
      setShowResults(true);
    } catch (error) {
      console.error("Search error:", error);
      setSearchResults([]);
      setShowResults(true);
    } finally {
      setIsSearching(false);
    }
  }, []);

  // Handle input change
  const handleInputChange = (e) => {
    const value = e.target.value;
    setSearchQuery(value);

    // Auto-search with debounce
    if (value.trim()) {
      const timeoutId = setTimeout(() => {
        handleSearch(value);
      }, 300);

      return () => clearTimeout(timeoutId);
    } else {
      setSearchResults([]);
      setShowResults(false);
    }
  };

  // Handle Enter key press
  const handleKeyPress = (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      handleSearch(searchQuery);
    }
  };

  // Start voice recording
  const startVoiceRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = async () => {
        if (audioChunksRef.current.length > 0) {
          const audioBlob = new Blob(audioChunksRef.current, {
            type: "audio/wav",
          });

          // Process voice input
          await processVoiceInput(audioBlob);
        }

        // Clean up
        stream.getTracks().forEach((track) => track.stop());
        audioChunksRef.current = [];
      };

      mediaRecorder.start();
      setIsVoiceRecording(true);
    } catch (error) {
      showAlert(
        "Microphone Access Error",
        "Unable to access microphone. Please check your permissions.",
        "error",
      );
    }
  };

  // Stop voice recording
  const stopVoiceRecording = () => {
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== "inactive"
    ) {
      mediaRecorderRef.current.stop();
      setIsVoiceRecording(false);
    }
  };

  // Process voice input
  const processVoiceInput = async (audioBlob) => {
    try {
      const formData = new FormData();
      formData.append("audio_file", audioBlob, "search.wav");

      const response = await api.post("/api/notes/speech-to-text/", formData, {
        headers: {
          "Content-Type": "multipart/form-data",
        },
      });

      const transcript = response.data.transcript || "";

      if (transcript.trim()) {
        setSearchQuery(transcript);
        await handleSearch(transcript);
      }
    } catch (error) {
      console.error("Voice processing error:", error);
      if (error.response?.status === 401) {
        showAlert(
          "Authentication Error",
          "Authentication failed. Please log in again.",
          "error",
        );
      } else {
        showAlert(
          "Voice Processing Error",
          "Failed to process voice input. Please try again.",
          "error",
        );
      }
    }
  };

  // Check if procedure already exists
  const isProcedureAlreadyAdded = (templateId, templateName) => {
    return existingProcedures.some(
      (proc) => proc.templateId === templateId || proc.name === templateName,
    );
  };

  // Show alert modal
  const showAlert = (title, message, type = "info") => {
    setAlertModal({
      isOpen: true,
      title,
      message,
      type,
    });
  };

  // Close alert modal
  const closeAlert = () => {
    setAlertModal({
      isOpen: false,
      title: "",
      message: "",
      type: "info",
    });
  };

  // Add single procedure
  const handleAddProcedure = (template) => {
    // Check for duplicates
    if (isProcedureAlreadyAdded(template.id, template.template_name)) {
      showAlert(
        "Duplicate Procedure",
        `"${template.template_name}" is already added to your procedure list.`,
        "warning",
      );
      return;
    }

    if (onAddProcedure) {
      onAddProcedure(template.id, template.template_name);
    }
    setSearchQuery("");
    setSearchResults([]);
    setShowResults(false);
  };

  // Add multiple procedures from voice input
  const handleAddMultipleProcedures = () => {
    if (searchQuery.trim() && onAddMultipleProcedures) {
      const procedureNames = searchQuery
        .split(/[,.\n]|\s+and\s+/i)
        .map((name) => name.trim())
        .filter((name) => name.length > 0);

      // Filter out duplicates
      const newProcedureNames = procedureNames.filter(
        (name) =>
          !existingProcedures.some(
            (proc) =>
              proc.name === name ||
              proc.templateName === name ||
              (proc.name && proc.name.toLowerCase() === name.toLowerCase()) ||
              (proc.templateName &&
                proc.templateName.toLowerCase() === name.toLowerCase()),
          ),
      );

      if (newProcedureNames.length > 0) {
        onAddMultipleProcedures(newProcedureNames);

        // Show message if some procedures were filtered out
        const filteredCount = procedureNames.length - newProcedureNames.length;
        if (filteredCount > 0) {
          showAlert(
            "Procedures Added",
            `${newProcedureNames.length} procedure(s) added. ${filteredCount} procedure(s) were already in your list and were skipped.`,
            "info",
          );
        }
      } else {
        showAlert(
          "No New Procedures",
          "All procedures are already in your list.",
          "warning",
        );
      }

      setSearchQuery("");
      setSearchResults([]);
      setShowResults(false);
    }
  };

  // Clear search
  const clearSearch = () => {
    setSearchQuery("");
    setSearchResults([]);
    setShowResults(false);
    if (searchInputRef.current) {
      searchInputRef.current.focus();
    }
  };

  // Click outside to close results
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (
        searchInputRef.current &&
        !searchInputRef.current.contains(event.target)
      ) {
        setShowResults(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  return (
    <div className="w-full max-w-2xl mx-auto">
      <div className="mb-6">
        <h2 className="text-xl font-semibold text-gray-800 mb-4">
          Find Procedure Template
        </h2>

        <div className="relative" ref={searchInputRef}>
          {/* Search Input */}
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
              <Search className="h-5 w-5 text-gray-400" />
            </div>

            <input
              type="text"
              value={searchQuery}
              onChange={handleInputChange}
              onKeyPress={handleKeyPress}
              placeholder="Search procedures by name or item number..."
              className="w-full pl-10 pr-20 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm"
              disabled={isVoiceRecording}
            />

            <div className="absolute inset-y-0 right-0 flex items-center">
              {searchQuery && (
                <button
                  onClick={clearSearch}
                  className="p-1 mr-2 text-gray-400 hover:text-gray-600 rounded-full hover:bg-gray-100"
                  type="button"
                >
                  <X className="h-4 w-4" />
                </button>
              )}

              <button
                onClick={
                  isVoiceRecording ? stopVoiceRecording : startVoiceRecording
                }
                className={`mr-3 p-2 rounded-full transition-colors ${
                  isVoiceRecording
                    ? "bg-red-500 text-white animate-pulse"
                    : "text-gray-400 hover:text-gray-600 hover:bg-gray-100"
                }`}
                type="button"
                title={isVoiceRecording ? "Stop recording" : "Voice search"}
              >
                <Mic className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Search Results Dropdown */}
          {showResults && (
            <div className="absolute z-10 w-full mt-1 bg-white border border-gray-300 rounded-lg shadow-lg max-h-80 overflow-y-auto">
              {isSearching ? (
                <div className="p-4 text-center text-gray-500">
                  <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-blue-500 mx-auto mb-2"></div>
                  Searching...
                </div>
              ) : searchResults.length > 0 ? (
                <div className="py-2">
                  {searchResults.map((template) => (
                    <button
                      key={template.id}
                      onClick={() => handleAddProcedure(template)}
                      className="w-full px-4 py-3 text-left hover:bg-gray-50 border-b border-gray-100 last:border-b-0 transition-colors"
                      type="button"
                    >
                      <div className="font-medium text-gray-900">
                        {template.template_name}
                      </div>
                      {template.trigger_keywords &&
                        template.trigger_keywords.length > 0 && (
                          <div className="text-sm text-gray-500 mt-1">
                            Keywords: {template.trigger_keywords.join(", ")}
                          </div>
                        )}
                    </button>
                  ))}
                </div>
              ) : (
                <div className="p-4">
                  <div className="text-gray-500 text-center mb-3">
                    No templates found for "{searchQuery}"
                  </div>
                  {searchQuery.trim() && (
                    <button
                      onClick={handleAddMultipleProcedures}
                      className="w-full bg-blue-500 hover:bg-blue-600 text-white py-2 px-4 rounded-lg transition-colors text-sm"
                      type="button"
                    >
                      Add "{searchQuery}" as procedure(s)
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Voice Recording Indicator */}
        {isVoiceRecording && (
          <div className="mt-3 p-3 bg-red-50 border border-red-200 rounded-lg">
            <div className="flex items-center justify-center text-red-600">
              <div className="animate-pulse flex items-center">
                <div className="w-3 h-3 bg-red-500 rounded-full mr-2"></div>
                Recording... Speak your procedure names
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Alert Modal */}
      <AlertModal
        isOpen={alertModal.isOpen}
        onClose={closeAlert}
        title={alertModal.title}
        message={alertModal.message}
        type={alertModal.type}
      />
    </div>
  );
};

export default ProcedureSearchComponent;
