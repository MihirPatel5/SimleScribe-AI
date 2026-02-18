/* eslint-disable react-hooks/rules-of-hooks */
/* eslint-disable no-unused-vars */
import React, {
  useState,
  useEffect,
  useRef,
  useCallback,
  useMemo,
} from "react";
import { useOutletContext, useNavigate, useLocation } from "react-router-dom";
import { toast } from "react-toastify";
import api, {
  getNoteTemplates,
  getNoteTemplatesGroupedByCategory,
  searchTemplates,
  parseTemplateForKeywords,
  generateNoteFromKeywords,
} from "../api";
import { Mic, X } from "lucide-react";
import KeywordSelectionModalComponent from "../components/modals/KeywordSelectionModalComponent";
import MatchingModal from "../components/modals/MatchingModal";
import ProcedureSearchComponent from "../components/ProcedureSearchComponent";
import TemplateCategorySidebar from "../components/TemplateCategorySidebar";
import AlertModal from "../components/AlertModal";
import SecurityChallengeModal from "../components/SecurityChallengeModal";
import { useProfile } from "../context/ProfileContext.jsx";

const NewNote = () => {
  const {
    currentWorkplace: workplace,
    selectedPatientForNote: patientFromContext,
    isWorkplaceVerified: isWorkplaceVerifiedFromContext,
  } = useOutletContext();
  const profileContext = useProfile();
  const profile = profileContext?.profile || null;
  const location = useLocation();
  const [isUnassigned, setIsUnassigned] = useState(
    location.state?.isUnassigned || false,
  );
  const [patient, setPatient] = useState(
    location.state?.patient || patientFromContext,
  );
  const navigate = useNavigate();
  const [noteContent, setNoteContent] = useState("");
  const [transcriptionAttempted, setTranscriptionAttempted] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingStage, setRecordingStage] = useState("idle"); // 'idle', 'procedure-list', 'dictation'
  const [isPaused, setIsPaused] = useState(false);
  const [elapsedTime, setElapsedTime] = useState(0);
  const [noteTemplatesByCategory, setNoteTemplatesByCategory] = useState([]);
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const timerRef = useRef(null);

  // Procedure List State
  const [procedures, setProcedures] = useState([]);
  const [currentProcedureIndex, setCurrentProcedureIndex] = useState(0);
  const [isGuidedDictationOpen, setIsGuidedDictationOpen] = useState(false);
  const [procedureDictations, setProcedureDictations] = useState({});
  const [procedureIdCounter, setProcedureIdCounter] = useState(0);
  const [isGenerating, setIsGenerating] = useState(false);

  // New state for matching modal and unmatched procedures
  const [isMatchingModalOpen, setIsMatchingModalOpen] = useState(false);
  const [unmatchedProcedures, setUnmatchedProcedures] = useState([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const searchQueryRef = useRef("");

  // New state for keyword selection feature
  const [isKeywordSelectionModalOpen, setIsKeywordSelectionModalOpen] =
    useState(false);
  const [selectedProcedureForKeywords, setSelectedProcedureForKeywords] =
    useState(null);
  const [parsedSyntax, setParsedSyntax] = useState({});
  const [keywordSelections, setKeywordSelections] = useState({});
  const [keywordSelectionsByProcedure, setKeywordSelectionsByProcedure] =
    useState({});
  const [textInputValues, setTextInputValues] = useState({});
  const [textInputValuesByProcedure, setTextInputValuesByProcedure] = useState(
    {},
  );
  const [tempTextInputValues, setTempTextInputValues] = useState({});
  const [inlineRecordingStates, setInlineRecordingStates] = useState({});
  const [draggedProcedureId, setDraggedProcedureId] = useState(null);
  const [currentKeywordProcedureIndex, setCurrentKeywordProcedureIndex] =
    useState(0);
  const [proceduresForKeywords, setProceduresForKeywords] = useState([]);

  // Layout configuration (multi-column keyword layout) - defaults to 1 column
  // Template-level settings from SELECT_ONE/SELECT_MULTIPLE tags will override these defaults
  const [layoutColumns] = useState(1); // Default to 1 column - templates can override
  const [layoutFlow] = useState("left_to_right"); // Default flow - templates can override

  // Alert modal state
  const [alertModal, setAlertModal] = useState({
    isOpen: false,
    title: "",
    message: "",
    type: "info",
  });

  // Security verification state
  const [showSecurityModal, setShowSecurityModal] = useState(false);
  const [isSessionExpired, setIsSessionExpired] = useState(false);
  const [savedStateBeforeVerification, setSavedStateBeforeVerification] =
    useState(null);

  // Check if workplace is verified (from context or localStorage)
  const verifiedWorkplaces = JSON.parse(
    localStorage.getItem("verifiedWorkplaces") || "[]",
  );
  const isWorkplaceVerified =
    profile?.is_staff ||
    profile?.is_superuser ||
    isWorkplaceVerifiedFromContext ||
    (workplace?.id && verifiedWorkplaces.includes(workplace.id));

  // Show alert modal
  const showAlert = (title, message, type = "info") => {
    setAlertModal({
      isOpen: true,
      title,
      message,
      type,
    });
  };

  // Fetch note templates grouped by category for the sidebar
  useEffect(() => {
    const fetchTemplates = async () => {
      try {
        const response = await getNoteTemplatesGroupedByCategory();
        const data = response.data || [];

        // Expecting: [{ category: string, templates: [] }, ...]
        setNoteTemplatesByCategory(Array.isArray(data) ? data : []);
      } catch (error) {
        console.error("Error fetching templates:", error);
        setNoteTemplatesByCategory([]);
      }
    };
    fetchTemplates();
  }, []);

  // Drag-and-drop reordering for Selected Procedures
  const handleProcedureDragStart = (procedureId) => {
    setDraggedProcedureId(procedureId);
  };

  const handleProcedureDragOver = (event) => {
    // Allow dropping by preventing default
    event.preventDefault();
  };

  const handleProcedureDrop = (targetProcedureId) => {
    if (!draggedProcedureId || draggedProcedureId === targetProcedureId) return;

    setProcedures((prevProcedures) => {
      const updated = [...prevProcedures];
      const fromIndex = updated.findIndex((p) => p.id === draggedProcedureId);
      const toIndex = updated.findIndex((p) => p.id === targetProcedureId);

      if (fromIndex === -1 || toIndex === -1) {
        return prevProcedures;
      }

      const [moved] = updated.splice(fromIndex, 1);
      updated.splice(toIndex, 0, moved);

      return updated;
    });

    setDraggedProcedureId(null);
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

  const addProcedure = (templateId, templateName) => {
    // Prevent duplicates: if a procedure with the same templateId (or same
    // name as fallback) already exists, show a warning and do not add again.
    const isDuplicate = procedures.some(
      (proc) =>
        (proc.templateId && proc.templateId === templateId) ||
        proc.name?.toLowerCase() === templateName?.toLowerCase(),
    );

    if (isDuplicate) {
      showAlert(
        "Duplicate Procedure",
        `"${templateName}" is already added to your procedure list.`,
        "warning",
      );
      return;
    }

    const newId = `procedure_${Date.now()}_${procedureIdCounter}`;
    const newProcedure = {
      id: newId,
      templateId,
      name: templateName,
      dictation: "",
      status: "matched",
      type: "template",
    };
    setProcedures((prevProcedures) => [...prevProcedures, newProcedure]);
    setProcedureIdCounter((prev) => prev + 1);
  };

  const addMultipleProcedures = async (procedureNames) => {
    let counter = procedureIdCounter;
    const newProcedures = [];

    for (const name of procedureNames) {
      let templateId = null;
      let templateName = null;

      // Try to find matching template
      try {
        const searchResponse = await searchTemplates(name);
        if (
          searchResponse.data &&
          searchResponse.data.templates &&
          searchResponse.data.templates.length > 0
        ) {
          // Use the first matching template
          const bestMatch = searchResponse.data.templates[0];
          templateId = bestMatch.id;
          templateName = bestMatch.template_name;
        }
      } catch (error) {
        console.error(`Error searching templates for "${name}":`, error);
      }

      const newProcedure = {
        id: `procedure_${Date.now()}_${counter}`,
        templateId: templateId,
        templateName: templateName,
        name: name,
        dictation: "",
        status: templateId ? "matched" : "unmatched", // Track matching status
        type: templateId ? "template" : "unmatched", // Track procedure type
      };
      counter++;
      newProcedures.push(newProcedure);
    }

    setProcedures((prev) => [...prev, ...newProcedures]);
    setProcedureIdCounter(counter);

    // Check if there are unmatched procedures and show matching modal
    const unmatched = newProcedures.filter(
      (proc) => proc.status === "unmatched",
    );
    if (unmatched.length > 0) {
      setUnmatchedProcedures(unmatched);
      setIsMatchingModalOpen(true);
    }
  };

  const removeProcedure = (procedureId) => {
    setProcedures((prev) => prev.filter((p) => p.id !== procedureId));
    // Clean up dictation data
    setProcedureDictations((prev) => {
      const newDict = { ...prev };
      delete newDict[procedureId];
      return newDict;
    });

    // Update session storage immediately after removing procedure
    const updatedProcedures = procedures.filter((p) => p.id !== procedureId);
    const updatedDictations = { ...procedureDictations };
    delete updatedDictations[procedureId];

    if (patient || isUnassigned) {
      const stateToSave = {
        noteContent,
        procedures: updatedProcedures,
        procedureDictations: updatedDictations,
        transcriptionAttempted,
      };
      const storageKey = isUnassigned ? "unassigned" : patient.id;
      sessionStorage.setItem(
        `newNoteState_${storageKey}`,
        JSON.stringify(stateToSave),
      );
    }
  };

  // Add default "History/Consent" template when page loads
  const addDefaultHistoryConsentTemplate = useCallback(async () => {
    try {
      // Search for "History/Consent" template
      const searchResponse = await searchTemplates("History/Consent");

      if (
        searchResponse.data &&
        searchResponse.data.templates &&
        searchResponse.data.templates.length > 0
      ) {
        // Find exact match or best match
        const exactMatch = searchResponse.data.templates.find(
          (t) => t.template_name.toLowerCase() === "history/consent",
        );
        const template = exactMatch || searchResponse.data.templates[0];

        // Add the default procedure using functional setState to avoid dependency on procedureIdCounter
        setProcedureIdCounter((prevCounter) => {
          const newId = `procedure_${Date.now()}_${prevCounter}`;
          const defaultProcedure = {
            id: newId,
            templateId: template.id,
            name: template.template_name,
            dictation: "",
            status: "matched",
            type: "template",
          };

          // Use functional setState to ADD to existing procedures, not replace them
          setProcedures((prevProcedures) => {
            // Check if History/Consent already exists to avoid duplicates
            const alreadyExists = prevProcedures.some(
              (p) =>
                p.templateId === template.id ||
                p.name?.toLowerCase().includes("history"),
            );

            if (alreadyExists) {
              return prevProcedures; // Don't add duplicate
            }

            // Add to beginning of array

            return [defaultProcedure, ...prevProcedures];
          });

          return prevCounter + 1;
        });
      } else {
        console.warn("⚠️ History/Consent template not found in database");
      }
    } catch (error) {
      console.error("❌ Error adding default History/Consent template:", error);
    }
  }, []); // Empty dependency array since we use functional setState

  // Handle template search for unmatched procedures
  const handleTemplateSearch = useCallback(async (query) => {
    if (query.trim().length > 0) {
      try {
        const response = await searchTemplates(query);
        setSearchResults(response.data?.templates || []);
      } catch (error) {
        setSearchResults([]);
      }
    }
  }, []);

  // Keep searchQueryRef in sync with searchQuery state
  useEffect(() => {
    searchQueryRef.current = searchQuery;
  }, [searchQuery]);

  // Handle search input change - NO auto-search
  const handleSearchInputChange = useCallback((e) => {
    setSearchQuery(e.target.value);
  }, []);

  // Handle search on Enter key down (onKeyPress is deprecated)
  const handleSearchKeyDown = useCallback(
    (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        handleTemplateSearch(searchQueryRef.current);
        // Keep focus on the input after triggering search
        if (e.currentTarget && typeof e.currentTarget.focus === "function") {
          // Defer to next tick to allow any re-render
          setTimeout(() => e.currentTarget.focus(), 0);
        }
      }
    },
    [handleTemplateSearch],
  );

  // Handle manual search button click
  const handleSearchButtonClick = useCallback(() => {
    handleTemplateSearch(searchQueryRef.current);
  }, [handleTemplateSearch]);

  // Match procedure with selected template
  const matchProcedureWithTemplate = useCallback(
    (procedureId, templateId, templateName) => {
      setProcedures((prev) =>
        prev.map((proc) =>
          proc.id === procedureId
            ? { ...proc, templateId, status: "matched", type: "template" }
            : proc,
        ),
      );
      setUnmatchedProcedures((prev) =>
        prev.filter((proc) => proc.id !== procedureId),
      );
    },
    [],
  );

  // Convert procedure to free-flow dictation
  const convertToFreeFlow = useCallback((procedureId) => {
    setProcedures((prev) =>
      prev.map((proc) =>
        proc.id === procedureId
          ? {
              ...proc,
              status: "free-flow",
              type: "free-flow",
              templateId: null,
            }
          : proc,
      ),
    );
    setUnmatchedProcedures((prev) =>
      prev.filter((proc) => proc.id !== procedureId),
    );
  }, []);

  // Close matching modal
  const closeMatchingModal = useCallback(() => {
    setIsMatchingModalOpen(false);
    setUnmatchedProcedures([]);
    setSearchQuery("");
    setSearchResults([]);
  }, []);

  const handleSelectKeywords = async () => {
    // Get all procedures with templates for keyword selection
    const proceduresWithTemplates = procedures.filter(
      (proc) => proc.templateId && proc.status === "matched",
    );

    if (proceduresWithTemplates.length > 0) {
      setProceduresForKeywords(proceduresWithTemplates);
      setCurrentKeywordProcedureIndex(0);

      try {
        // Parse template syntax for the first procedure
        const firstProcedure = proceduresWithTemplates[0];

        setSelectedProcedureForKeywords(firstProcedure);
        const response = await parseTemplateForKeywords(
          firstProcedure.templateId,
        );
        setParsedSyntax(response.data.sections);

        // Preselect defaults and initialize inputs for stability
        applyDefaultSelections(response.data.sections);

        setIsKeywordSelectionModalOpen(true);
      } catch (error) {
        console.error("Error parsing template for keywords:", error);
        console.error("Error details:", error.response?.data || error.message);

        // More specific error message
        const errorMessage =
          error.response?.data?.error ||
          error.message ||
          "Unknown error occurred";
        showAlert(
          "Template Error",
          `Failed to load template data: ${errorMessage}. Please ensure the procedure has a valid template assigned.`,
          "error",
        );
      }
    } else {
      // More detailed message about why no templates are available
      const totalProcedures = procedures.length;
      const matchedProcedures = procedures.filter(
        (proc) => proc.status === "matched",
      ).length;
      const proceduresWithTemplateIds = procedures.filter(
        (proc) => proc.templateId,
      ).length;

      showAlert(
        "No Templates Available",
        `No procedures with templates available for keyword selection. Please ensure your procedures are matched with templates. (Total procedures: ${totalProcedures}, Matched: ${matchedProcedures}, With templates: ${proceduresWithTemplateIds})`,
        "warning",
      );
    }
  };

  const handleDictateWithVoice = () => {
    setCurrentProcedureIndex(0);
    setIsGuidedDictationOpen(true);
  };

  // Keyword selection modal functions
  const closeKeywordSelectionModal = () => {
    setIsKeywordSelectionModalOpen(false);
    setSelectedProcedureForKeywords(null);
    setProceduresForKeywords([]);
    setCurrentKeywordProcedureIndex(0);
    setKeywordSelections({});
    setKeywordSelectionsByProcedure({});
    setTextInputValues({});
    setTextInputValuesByProcedure({});
    setTempTextInputValues({});
    setParsedSyntax({});
  };

  // Navigate to next procedure in keyword selection
  const nextKeywordProcedure = async () => {
    if (currentKeywordProcedureIndex < proceduresForKeywords.length - 1) {
      // Save current procedure's selections before moving to next
      const currentProcId =
        proceduresForKeywords[currentKeywordProcedureIndex].id;
      setKeywordSelectionsByProcedure((prev) => ({
        ...prev,
        [currentProcId]: { ...keywordSelections },
      }));
      setTextInputValuesByProcedure((prev) => ({
        ...prev,
        [currentProcId]: { ...textInputValues },
      }));

      const nextIndex = currentKeywordProcedureIndex + 1;
      const nextProcedure = proceduresForKeywords[nextIndex];

      try {
        // Parse template syntax for the next procedure
        const response = await parseTemplateForKeywords(
          nextProcedure.templateId,
        );
        setSelectedProcedureForKeywords(nextProcedure);
        setParsedSyntax(response.data.sections);
        setCurrentKeywordProcedureIndex(nextIndex);

        // Load existing selections for this procedure or start fresh
        const existingSelections =
          keywordSelectionsByProcedure[nextProcedure.id] || {};
        const existingTextInputs =
          textInputValuesByProcedure[nextProcedure.id] || {};

        setKeywordSelections(existingSelections);
        setTextInputValues(existingTextInputs);
        setTempTextInputValues(existingTextInputs);

        // Apply defaults only if no existing selections
        if (Object.keys(existingSelections).length === 0) {
          applyDefaultSelections(response.data.sections);
        }
      } catch (error) {
        console.error("Error parsing template for next procedure:", error);
        showAlert(
          "Template Error",
          "Failed to load template data for next procedure.",
          "error",
        );
      }
    }
  };

  // Navigate to previous procedure in keyword selection
  const previousKeywordProcedure = async () => {
    if (currentKeywordProcedureIndex > 0) {
      // Save current procedure's selections before moving to previous
      const currentProcId =
        proceduresForKeywords[currentKeywordProcedureIndex].id;
      setKeywordSelectionsByProcedure((prev) => ({
        ...prev,
        [currentProcId]: { ...keywordSelections },
      }));
      setTextInputValuesByProcedure((prev) => ({
        ...prev,
        [currentProcId]: { ...textInputValues },
      }));

      const prevIndex = currentKeywordProcedureIndex - 1;
      const prevProcedure = proceduresForKeywords[prevIndex];

      try {
        // Parse template syntax for the previous procedure
        const response = await parseTemplateForKeywords(
          prevProcedure.templateId,
        );
        setSelectedProcedureForKeywords(prevProcedure);
        setParsedSyntax(response.data.sections);
        setCurrentKeywordProcedureIndex(prevIndex);

        // Load existing selections for this procedure or start fresh
        const existingSelections =
          keywordSelectionsByProcedure[prevProcedure.id] || {};
        const existingTextInputs =
          textInputValuesByProcedure[prevProcedure.id] || {};

        setKeywordSelections(existingSelections);
        setTextInputValues(existingTextInputs);
        setTempTextInputValues(existingTextInputs);

        // Apply defaults only if no existing selections
        if (Object.keys(existingSelections).length === 0) {
          applyDefaultSelections(response.data.sections);
        }
      } catch (error) {
        console.error("Error parsing template for previous procedure:", error);
        showAlert(
          "Template Error",
          "Failed to load template data for previous procedure.",
          "error",
        );
      }
    }
  };

  // Helper: preselect defaults and initialize required inputs
  const applyDefaultSelections = (sections) => {
    if (!Array.isArray(sections)) return;
    setKeywordSelections((prevSel) => {
      const updatedSel = { ...prevSel };
      sections.forEach((section) => {
        if (section.type === "select_one") {
          const defaultOption = Array.isArray(section.options)
            ? section.options.find((opt) => opt.is_default)
            : null;
          if (!updatedSel[section.section_key]) {
            if (defaultOption) {
              // Only select if there's an explicit default option
              updatedSel[section.section_key] = defaultOption.option_key;
            }
          }
        }
      });
      return updatedSel;
    });

    // Initialize text inputs as empty strings for selected options that require input
    setTextInputValues((prevVals) => {
      const updatedVals = { ...prevVals };
      sections.forEach((section) => {
        if (section.type === "select_one" && Array.isArray(section.options)) {
          section.options.forEach((opt) => {
            if (opt.requires_input) {
              if (updatedVals[opt.option_key] == null) {
                updatedVals[opt.option_key] = "";
              }
            }
          });
        }
      });
      return updatedVals;
    });

    // Initialize temp text inputs as well
    setTempTextInputValues((prevVals) => {
      const updatedVals = { ...prevVals };
      sections.forEach((section) => {
        if (section.type === "select_one" && Array.isArray(section.options)) {
          section.options.forEach((opt) => {
            if (opt.requires_input) {
              if (updatedVals[opt.option_key] == null) {
                updatedVals[opt.option_key] = "";
              }
            }
          });
        }
      });
      return updatedVals;
    });
  };

  const handleKeywordInputChange = useCallback(
    (sectionKey, optionKey) => {
      if (!parsedSyntax || !parsedSyntax[sectionKey]) return;

      const section = parsedSyntax[sectionKey];
      const option = section.options.find(
        (opt) => opt.option_key === optionKey,
      );

      if (option) {
        setKeywordSelections((prevSelections) => {
          const newSelections = { ...prevSelections };

          // For select_one sections, clear other selections in the same section
          if (section.type === "select_one") {
            section.options.forEach((opt) => {
              if (opt.option_key !== optionKey) {
                delete newSelections[opt.option_key];
                // Also clear any associated keywords
                if (opt.keywords) {
                  opt.keywords.forEach((keyword) => {
                    delete newSelections[keyword];
                  });
                }
                // Clear option_id if it exists
                if (opt.option_id) {
                  delete newSelections[opt.option_id];
                }
              }
            });
          }

          // Toggle the current selection
          const isCurrentlySelected = newSelections[optionKey];
          if (isCurrentlySelected) {
            delete newSelections[optionKey];
            // Also remove associated keywords
            if (option.keywords) {
              option.keywords.forEach((keyword) => {
                delete newSelections[keyword];
              });
            }
            // Remove option_id if it exists
            if (option.option_id) {
              delete newSelections[option.option_id];
            }
          } else {
            newSelections[optionKey] = true;
            // Also add associated keywords
            if (option.keywords) {
              option.keywords.forEach((keyword) => {
                newSelections[keyword] = true;
              });
            }
            // Add option_id if it exists
            if (option.option_id) {
              newSelections[option.option_id] = true;
            }
          }

          return newSelections;
        });
      }
    },
    [parsedSyntax],
  );

  const handleTextInputChange = useCallback((inputKey, value) => {
    // Update temporary state immediately for UI responsiveness
    setTempTextInputValues((prev) => ({
      ...prev,
      [inputKey]: value,
    }));
  }, []);

  const toggleInputMicRecording = (inputKey) => {
    setInlineRecordingStates((prev) => {
      const newStates = { ...prev };
      // Stop all other recordings
      Object.keys(newStates).forEach((key) => {
        if (key !== inputKey) {
          newStates[key] = false;
        }
      });
      // Toggle the current one
      newStates[inputKey] = !prev[inputKey];
      return newStates;
    });

    // TODO: Implement actual STT for inline recording
    if (!inlineRecordingStates[inputKey]) {
      // Simulate STT after 2 seconds
      setTimeout(() => {
        setTextInputValues((prev) => ({
          ...prev,
          [inputKey]:
            ((prev[inputKey] || "").trim() ? prev[inputKey] + " " : "") +
            "[Simulated voice input]",
        }));
        setInlineRecordingStates((prev) => ({
          ...prev,
          [inputKey]: false,
        }));
      }, 2000);
    }
  };

  const stopRecording = () => {
    setInlineRecordingStates({});
  };

  // Open matching modal for specific procedure
  const openMatchingModalForProcedure = useCallback(async (procedure) => {
    setUnmatchedProcedures([procedure]);
    setIsMatchingModalOpen(true);
    setSearchQuery(""); // Clear search query when opening modal
    // Auto-search for templates when modal opens
    try {
      const response = await searchTemplates(procedure.name);
      setSearchResults(response.data?.templates || []);
    } catch (error) {
      setSearchResults([]);
    }
  }, []);

  const startGuidedDictation = async () => {
    if (procedures.length === 0) {
      showAlert(
        "No Procedures Added",
        "Please add at least one procedure before starting note generation.",
        "warning",
      );
      return;
    }
    // Directly go to keyword selection modal, bypassing entry method choice
    await handleSelectKeywords();
  };

  const nextProcedure = (currentDictation = "") => {
    // Save current dictation before moving to next procedure
    if (currentDictation && procedures[currentProcedureIndex]) {
      saveDictation(procedures[currentProcedureIndex].id, currentDictation);
    }

    if (currentProcedureIndex < procedures.length - 1) {
      setCurrentProcedureIndex((prev) => prev + 1);
    } else {
      // All procedures completed, close modal and generate note
      setIsGuidedDictationOpen(false);
      handleGenerateNote();
    }
  };

  const previousProcedure = (currentDictation = "") => {
    // Save current dictation before moving to previous procedure
    if (currentDictation && procedures[currentProcedureIndex]) {
      saveDictation(procedures[currentProcedureIndex].id, currentDictation);
    }

    if (currentProcedureIndex > 0) {
      setCurrentProcedureIndex((prev) => prev - 1);
    }
  };

  const exitGuidedDictation = (currentDictation = "") => {
    // Save current dictation before exiting
    if (currentDictation && procedures[currentProcedureIndex]) {
      saveDictation(procedures[currentProcedureIndex].id, currentDictation);
    }

    // Clear session storage when exiting guided dictation
    if (patient || isUnassigned) {
      const storageKey = isUnassigned ? "unassigned" : patient.id;
      sessionStorage.removeItem(`newNoteState_${storageKey}`);
    }

    setIsGuidedDictationOpen(false);
  };

  const saveDictation = (procedureId, text) => {
    setProcedureDictations((prev) => {
      const updated = {
        ...prev,
        [procedureId]: text,
      };
      return updated;
    });
  };

  useEffect(() => {
    const fetchTemplates = async () => {
      try {
        const response = await getNoteTemplatesGroupedByCategory();
        const data = response.data || [];

        // Expecting: [{ category: string, templates: [] }, ...]
        setNoteTemplatesByCategory(Array.isArray(data) ? data : []);
      } catch (error) {
        console.error("Error fetching templates:", error);
        setNoteTemplatesByCategory([]);
      }
    };
    fetchTemplates();
  }, []);

  // Check verification on mount and when workplace changes
  useEffect(() => {
    if (!workplace) return;

    // Skip check for admins
    if (profile?.is_staff || profile?.is_superuser) {
      return;
    }

    // Check if workplace verification is required
    if (!isWorkplaceVerified && !showSecurityModal) {
      // Save current state before showing verification modal
      const storageKey = `newNoteState_${isUnassigned ? "unassigned" : patient?.id || "new"}`;
      const currentState = {
        noteContent,
        procedures,
        procedureDictations,
        transcriptionAttempted,
        recordingStage,
        keywordSelections,
        keywordSelectionsByProcedure,
        textInputValues,
        textInputValuesByProcedure,
        isUnassigned,
        patient,
      };
      sessionStorage.setItem(storageKey, JSON.stringify(currentState));
      setSavedStateBeforeVerification(currentState);

      // Show security modal
      setShowSecurityModal(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workplace?.id, isWorkplaceVerified]);

  // Periodic check for verification expiry (every 5 seconds)
  useEffect(() => {
    if (!workplace?.id || profile?.is_staff || profile?.is_superuser) return;

    const checkVerificationExpiry = () => {
      const verificationTimestamp = localStorage.getItem(
        `verification_timestamp_${workplace.id}`,
      );

      // If no timestamp or timestamp is older than 1 minute, verification expired
      if (!verificationTimestamp) {
        if (isWorkplaceVerified && !showSecurityModal) {
          // Save current state before showing verification modal
          const storageKey = `newNoteState_${isUnassigned ? "unassigned" : patient?.id || "new"}`;
          const currentState = {
            noteContent,
            procedures,
            procedureDictations,
            transcriptionAttempted,
            recordingStage,
            keywordSelections,
            keywordSelectionsByProcedure,
            textInputValues,
            textInputValuesByProcedure,
            isUnassigned,
            patient,
          };
          sessionStorage.setItem(storageKey, JSON.stringify(currentState));
          setSavedStateBeforeVerification(currentState);
          setShowSecurityModal(true);
        }
        return;
      }

      try {
        const timestamp = new Date(verificationTimestamp);
        const now = new Date();
        const minutesSinceVerification = (now - timestamp) / (1000 * 60);
        const hoursSinceVerification = minutesSinceVerification / 60;

        // If more than 24 hours has passed, verification has expired
        if (
          hoursSinceVerification > 24 &&
          isWorkplaceVerified &&
          !showSecurityModal
        ) {
          console.log("[NewNote] Verification expired, showing security modal");
          // Save current state before showing verification modal
          const storageKey = `newNoteState_${isUnassigned ? "unassigned" : patient?.id || "new"}`;
          const currentState = {
            noteContent,
            procedures,
            procedureDictations,
            transcriptionAttempted,
            recordingStage,
            keywordSelections,
            keywordSelectionsByProcedure,
            textInputValues,
            textInputValuesByProcedure,
            isUnassigned,
            patient,
          };
          sessionStorage.setItem(storageKey, JSON.stringify(currentState));
          setSavedStateBeforeVerification(currentState);
          setShowSecurityModal(true);
        }
      } catch (error) {
        console.error(
          "[NewNote] Error checking verification timestamp:",
          error,
        );
      }
    };

    // Check immediately
    checkVerificationExpiry();

    // Then check every 5 seconds
    const interval = setInterval(checkVerificationExpiry, 5000);

    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workplace?.id, isWorkplaceVerified, showSecurityModal, profile]);

  // Restore state after verification
  const handleVerificationSuccess = useCallback(
    (workplaceId) => {
      // Update verified workplaces in localStorage
      const currentVerified = JSON.parse(
        localStorage.getItem("verifiedWorkplaces") || "[]",
      );
      if (!currentVerified.includes(workplaceId)) {
        localStorage.setItem(
          "verifiedWorkplaces",
          JSON.stringify([...currentVerified, workplaceId]),
        );
      }

      // Store verification timestamp for expiry checking
      const verificationTimestamp = new Date().toISOString();
      localStorage.setItem(
        `verification_timestamp_${workplaceId}`,
        verificationTimestamp,
      );

      setShowSecurityModal(false);
      setIsSessionExpired(false);

      // Restore saved state if available
      if (savedStateBeforeVerification) {
        const {
          noteContent: savedNoteContent,
          procedures: savedProcedures,
          procedureDictations: savedProcedureDictations,
          transcriptionAttempted: savedTranscriptionAttempted,
          recordingStage: savedRecordingStage,
          keywordSelections: savedKeywordSelections,
          keywordSelectionsByProcedure: savedKeywordSelectionsByProcedure,
          textInputValues: savedTextInputValues,
          textInputValuesByProcedure: savedTextInputValuesByProcedure,
        } = savedStateBeforeVerification;

        if (savedProcedures && savedProcedures.length > 0) {
          setProcedures(savedProcedures);
          const maxCounter = Math.max(
            ...savedProcedures.map((p) => {
              const match = p.id.match(/procedure_\d+_(\d+)/);
              return match ? parseInt(match[1]) : 0;
            }),
            0,
          );
          setProcedureIdCounter(maxCounter + 1);
        }

        setNoteContent(savedNoteContent || "");
        setProcedureDictations(savedProcedureDictations || {});
        setTranscriptionAttempted(savedTranscriptionAttempted || false);
        setRecordingStage(savedRecordingStage || "idle");
        setKeywordSelections(savedKeywordSelections || {});
        setKeywordSelectionsByProcedure(
          savedKeywordSelectionsByProcedure || {},
        );
        setTextInputValues(savedTextInputValues || {});
        setTextInputValuesByProcedure(savedTextInputValuesByProcedure || {});

        setSavedStateBeforeVerification(null);
        toast.success("Workplace verified. Your work has been preserved.");
      }
    },
    [savedStateBeforeVerification],
  );

  useEffect(() => {
    if (!patient && !isUnassigned) {
      return;
    }

    const storageKey = `newNoteState_${isUnassigned ? "unassigned" : patient.id}`;
    const savedState = sessionStorage.getItem(storageKey);

    if (savedState) {
      try {
        const {
          noteContent,
          procedures,
          procedureDictations,
          transcriptionAttempted,
          recordingStage,
        } = JSON.parse(savedState);

        if (procedures && procedures.length > 0) {
          setProcedures(procedures);

          // Update procedure counter to avoid ID conflicts
          const maxCounter = Math.max(
            ...procedures.map((p) => {
              const match = p.id.match(/procedure_\d+_(\d+)/);
              return match ? parseInt(match[1]) : 0;
            }),
          );
          setProcedureIdCounter(maxCounter + 1);
        } else {
          // No saved procedures - add default "History/Consent" template
          addDefaultHistoryConsentTemplate();
        }

        setNoteContent(noteContent || "");
        setProcedureDictations(procedureDictations || {});
        setTranscriptionAttempted(transcriptionAttempted || false);
        setRecordingStage(recordingStage || "idle");
      } catch (error) {
        console.error("Error parsing saved state:", error);
        // Clear corrupted data
        sessionStorage.removeItem(storageKey);
        // Add default template on error
        addDefaultHistoryConsentTemplate();
      }
    } else {
      // No saved state - add default "History/Consent" template
      addDefaultHistoryConsentTemplate();
    }
  }, [patient, addDefaultHistoryConsentTemplate]);

  useEffect(() => {
    if (isRecording && !isPaused) {
      timerRef.current = setInterval(() => {
        setElapsedTime((prev) => prev + 1);
      }, 1000);
    } else {
      clearInterval(timerRef.current);
    }
    return () => clearInterval(timerRef.current);
  }, [isRecording, isPaused]);

  useEffect(() => {
    if (!patient && !isUnassigned) return;

    // Save state whenever it changes, including when procedures are added or removed
    const stateToSave = {
      noteContent,
      procedures,
      procedureDictations,
      transcriptionAttempted,
      recordingStage,
    };

    const storageKey = `newNoteState_${isUnassigned ? "unassigned" : patient.id}`;
    sessionStorage.setItem(storageKey, JSON.stringify(stateToSave));
  }, [
    noteContent,
    isUnassigned,
    procedures,
    procedureDictations,
    transcriptionAttempted,
    recordingStage,
    patient,
  ]);

  // Layout preferences removed - now defaults to 1 column
  // Template-level settings from SELECT_ONE/SELECT_MULTIPLE tags will override defaults

  const formatTime = (seconds) => {
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    return `${minutes.toString().padStart(2, "0")}:${remainingSeconds.toString().padStart(2, "0")}`;
  };

  const startTimer = () => {
    timerRef.current = setInterval(() => {
      setElapsedTime((prev) => prev + 1);
    }, 1000);
  };

  const stopTimer = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  const handleStartRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];

      // Set recording stage based on context
      if (isGuidedDictationOpen) {
        setRecordingStage("dictation");
      }

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.start();
      setIsRecording(true);

      // Only set to procedure-list if not already set to dictation
      if (!isGuidedDictationOpen) {
        setRecordingStage("procedure-list");
      }
      setIsPaused(false);
      setElapsedTime(0);
      startTimer();
    } catch (error) {
      showAlert(
        "Microphone Access Error",
        "Unable to access microphone. Please check your permissions.",
        "error",
      );
    }
  };

  const handleStopRecording = async () => {
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== "inactive"
    ) {
      mediaRecorderRef.current.stop();

      // Wait for the recording to finish and process
      mediaRecorderRef.current.onstop = async () => {
        setIsRecording(false);
        stopTimer();

        if (audioChunksRef.current.length > 0) {
          const audioBlob = new Blob(audioChunksRef.current, {
            type: "audio/wav",
          });
          const formData = new FormData();
          formData.append("audio_file", audioBlob, "recording.wav");

          try {
            const response = await api.post(
              "/api/notes/speech-to-text/",
              formData,
              {
                headers: { "Content-Type": "multipart/form-data" },
              },
            );
            const transcript = response.data.transcript || "";

            if (transcript.trim()) {
              if (recordingStage === "procedure-list") {
                // Process transcript to   procedures and add them
                const procedureNames = transcript
                  .split(/[,.\n]|\s+and\s+/i)
                  .map((name) => name.trim())
                  .filter((name) => name.length > 0);

                if (procedureNames.length > 0) {
                  await addMultipleProcedures(procedureNames);
                }

                // Move to next stage
                setRecordingStage("idle");
              } else if (
                recordingStage === "dictation" &&
                procedures.length > 0
              ) {
                // Handle dictation for the current procedure
                const currentProcedure = procedures[currentProcedureIndex];
                if (currentProcedure) {
                  const existingDictation =
                    procedureDictations[currentProcedure.id] || "";
                  const newDictation =
                    existingDictation +
                    (existingDictation ? " " : "") +
                    transcript;

                  setProcedureDictations((prev) => {
                    const updated = {
                      ...prev,
                      [currentProcedure.id]: newDictation,
                    };
                    return updated;
                  });

                  // Force update of local dictation state in modal
                  window.dispatchEvent(
                    new CustomEvent("dictationUpdated", {
                      detail: {
                        procedureId: currentProcedure.id,
                        newDictation,
                      },
                    }),
                  );
                }
                setRecordingStage("idle");
              }
            }
          } catch (error) {
            showAlert(
              "Recording Error",
              "Failed to process recording. Please try again.",
              "error",
            );
          }
        }

        audioChunksRef.current = [];
        setRecordingStage("idle");
      };
    }
  };

  const handlePauseRecording = () => {
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state === "recording"
    ) {
      mediaRecorderRef.current.pause();
      setIsPaused(true);
      stopTimer();
    }
  };

  const handleResumeRecording = () => {
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state === "paused"
    ) {
      mediaRecorderRef.current.resume();
      setIsPaused(false);
      startTimer();
    }
  };

  const handleRestartRecording = async () => {
    if (mediaRecorderRef.current?.state !== "inactive") {
      mediaRecorderRef.current?.stop();
    }
    stopTimer();
    setElapsedTime(0);
    audioChunksRef.current = [];
    setTimeout(handleStartRecording, 100); // Rerun start logic after a brief delay
  };

  const handleGenerateNoteFromKeywords = async () => {
    if (isGenerating) return;

    // Check verification before generating note
    if (!isWorkplaceVerified && workplace) {
      // Save current state
      const storageKey = `newNoteState_${isUnassigned ? "unassigned" : patient?.id || "new"}`;
      const currentState = {
        noteContent,
        procedures,
        procedureDictations,
        transcriptionAttempted,
        recordingStage,
        keywordSelections,
        keywordSelectionsByProcedure,
        textInputValues,
        textInputValuesByProcedure,
        isUnassigned,
        patient,
      };
      sessionStorage.setItem(storageKey, JSON.stringify(currentState));
      setSavedStateBeforeVerification(currentState);

      toast.error("Please verify workplace access before generating a note.");
      setShowSecurityModal(true);
      return;
    }

    setIsGenerating(true);
    try {
      // Save current procedure's selections before generating
      const currentProcId =
        proceduresForKeywords[currentKeywordProcedureIndex].id;
      const updatedKeywordSelectionsByProcedure = {
        ...keywordSelectionsByProcedure,
        [currentProcId]: { ...keywordSelections },
      };
      const updatedTextInputValuesByProcedure = {
        ...textInputValuesByProcedure,
        [currentProcId]: { ...textInputValues },
      };

      setKeywordSelectionsByProcedure(updatedKeywordSelectionsByProcedure);
      setTextInputValuesByProcedure(updatedTextInputValuesByProcedure);
      // Extract placeholder names from option content and map to text input values
      const extractedTextInputs = {};

      // Debug: Log current textInputValues

      // parsedSyntax is an array of sections, not an object
      if (Array.isArray(parsedSyntax)) {
        parsedSyntax.forEach((section) => {
          if (section && section.options && Array.isArray(section.options)) {
            section.options.forEach((option) => {
              // Debug: Log each option to see structure
              // Removed noisy debug log for product options

              // Check for product selections or text inputs
              if (
                (option.requires_input || option.product_options) &&
                (textInputValues[option.option_key] ||
                  tempTextInputValues[option.option_key])
              ) {
                // For product placeholders, use placeholder_name directly
                if (
                  option.placeholder_type === "product" &&
                  option.placeholder_name
                ) {
                  const productValue =
                    textInputValues[option.option_key] ||
                    tempTextInputValues[option.option_key];
                  if (productValue) {
                    extractedTextInputs[option.placeholder_name] = productValue;
                  }
                } else if (option.content) {
                  // For other placeholders, extract from content
                  const bracketPlaceholders = option.content.match(
                    /\[([a-zA-Z_][a-zA-Z0-9_]*)\]/g,
                  );
                  const bracePlaceholders = option.content.match(
                    /\{([a-zA-Z_][a-zA-Z0-9_]*)\}/g,
                  );

                  const allPlaceholders = [
                    ...(bracketPlaceholders || []).map((p) => p.slice(1, -1)),
                    ...(bracePlaceholders || []).map((p) => p.slice(1, -1)),
                  ];

                  // Map text input values from option key to placeholder names
                  if (allPlaceholders.length > 0) {
                    allPlaceholders.forEach((placeholder) => {
                      extractedTextInputs[placeholder] =
                        textInputValues[option.option_key];
                    });
                  }
                }
              }
            });
          }
        });
      }

      // Debug: Log final extractedTextInputs before API call

      // Prepare procedures data for keyword-based generation
      const proceduresData = await Promise.all(
        proceduresForKeywords.map(async (procedure) => {
          // Get the specific keyword selections for this template
          const templateKeywordSelections =
            updatedKeywordSelectionsByProcedure[procedure.id] || {};
          const templateTextInputs =
            updatedTextInputValuesByProcedure[procedure.id] || {};

          // Extract text inputs for this specific template by parsing its syntax
          const templateExtractedTextInputs = {};

          try {
            // Parse the template syntax to get the correct structure for this template
            const templateResponse = await parseTemplateForKeywords(
              procedure.templateId,
            );
            const templateSections = templateResponse.data.sections;

            // Extract text inputs specific to this template
            if (Array.isArray(templateSections)) {
              templateSections.forEach((section) => {
                if (
                  section &&
                  section.options &&
                  Array.isArray(section.options)
                ) {
                  section.options.forEach((option) => {
                    if (
                      (option.requires_input || option.product_options) &&
                      (templateTextInputs[option.option_key] ||
                        templateTextInputs[option.placeholder_name])
                    ) {
                      // For product placeholders, use placeholder_name directly
                      if (
                        option.placeholder_type === "product" &&
                        option.placeholder_name
                      ) {
                        // Look for product value in both option_key and placeholder_name locations
                        const productValue =
                          templateTextInputs[option.placeholder_name] ||
                          templateTextInputs[option.option_key];
                        if (productValue) {
                          templateExtractedTextInputs[option.placeholder_name] =
                            productValue;
                        }
                      } else if (option.content) {
                        // For other placeholders, extract from content
                        const bracketPlaceholders = option.content.match(
                          /\[([a-zA-Z_][a-zA-Z0-9_]*)\]/g,
                        );
                        const bracePlaceholders = option.content.match(
                          /\{([a-zA-Z_][a-zA-Z0-9_]*)\}/g,
                        );

                        const allPlaceholders = [
                          ...(bracketPlaceholders || []).map((p) =>
                            p.slice(1, -1),
                          ),
                          ...(bracePlaceholders || []).map((p) =>
                            p.slice(1, -1),
                          ),
                        ];

                        // Map text input values from placeholder_name to placeholder names
                        if (allPlaceholders.length > 0) {
                          allPlaceholders.forEach((placeholder) => {
                            // Look for text input value in placeholder_name first, then option_key as fallback
                            const textValue =
                              templateTextInputs[option.placeholder_name] ||
                              templateTextInputs[option.option_key];
                            if (textValue) {
                              templateExtractedTextInputs[placeholder] =
                                textValue;
                            }
                          });
                        }
                      }
                    }
                  });
                }
              });
            }
          } catch (error) {
            console.error(
              `Error parsing template ${procedure.templateId} for text inputs:`,
              error,
            );
            // Fallback: use the stored text inputs directly
            Object.assign(templateExtractedTextInputs, templateTextInputs);
          }

          // Get tooth surface selections from keywordSelections
          const toothSurfaceSelections = {};
          Object.entries(templateKeywordSelections).forEach(([key, value]) => {
            if (
              key.startsWith("_tooth_surfaces_") &&
              value &&
              typeof value === "object"
            ) {
              // value is an object like { "24": ["Occlusal", "Buccal"] }
              Object.entries(value).forEach(([toothNumber, surfaces]) => {
                if (Array.isArray(surfaces) && surfaces.length > 0) {
                  toothSurfaceSelections[toothNumber] = surfaces;
                }
              });
            }
          });

          const formatToothLabel = (toothNumberStr) => {
            const num = parseInt(toothNumberStr, 10);
            if (Number.isNaN(num)) return `Tooth ${toothNumberStr}`;

            const quadrant = Math.floor(num / 10);
            const position = num % 10;
            const quadrantMap = {
              1: "UR",
              2: "UL",
              3: "LL",
              4: "LR",
            };
            const prefix = quadrantMap[quadrant];
            if (!prefix || position <= 0) {
              return `Tooth ${toothNumberStr}`;
            }
            return `${prefix}${position}`;
          };

          let surfaceNote = "";
          if (Object.keys(toothSurfaceSelections).length > 0) {
            surfaceNote =
              "\n" +
              Object.entries(toothSurfaceSelections)
                .map(([toothNumber, surfaces]) => {
                  const toothLabel = formatToothLabel(toothNumber);
                  // const surfacesText = surfaces.join(", ");
                  return `- Tooth ${toothLabel}\n- Surfaces restored today:`;
                })
                .join("\n");
          }

          // Add surface note to the first text input if available, or create a new one
          const textInputsWithSurfaces = { ...templateExtractedTextInputs };
          if (surfaceNote) {
            // Add to existing note or create new one
            const noteKey =
              Object.keys(templateExtractedTextInputs).find(
                (key) =>
                  key.toLowerCase().includes("note") ||
                  key.toLowerCase().includes("comment"),
              ) || "tooth_surfaces";

            if (textInputsWithSurfaces[noteKey]) {
              textInputsWithSurfaces[noteKey] += surfaceNote;
            } else {
              textInputsWithSurfaces[noteKey] = surfaceNote.trimStart();
            }
          }

          return {
            template_id: procedure.templateId,
            keyword_selections: templateKeywordSelections,
            text_inputs: textInputsWithSurfaces,
            _tooth_surfaces: toothSurfaceSelections, // Include raw surface data for backend if needed
          };
        }),
      );

      const response = await generateNoteFromKeywords(proceduresData);

      // Save the new note data to sessionStorage so the ReviewNote page can access it
      // Use 'unassigned' as key if no patient
      const storageKey = isUnassigned ? "unassigned" : patient.id;

      sessionStorage.setItem(
        `reviewNote_treatmentNote_${storageKey}`,
        JSON.stringify(response.data),
      );
      sessionStorage.setItem(
        `reviewNote_missedData_${storageKey}`,
        JSON.stringify((response.data && response.data.missed_data) || []),
      );

      // Use the dictated_note from backend response if available, otherwise fallback to frontend generation
      let dictationText = "Generated from keyword selections:";

      if (response.data && response.data.dictated_note) {
        // Use the formatted section headers from backend
        dictationText = response.data.dictated_note;
      } else {
        // Fallback: Create dictation text from all templates (aggregated behavior)
        dictationText = "Generated from keyword selections:\n\n";

        // Process each template's data to build comprehensive dictation text
        for (const procedureData of proceduresData) {
          const templateId = procedureData.template_id;
          const templateKeywordSelections = procedureData.keyword_selections;
          const templateTextInputs = procedureData.text_inputs;

          // Get template name for better organization
          const templateProcedure = proceduresForKeywords.find(
            (p) => p.templateId === templateId,
          );
          const templateName = templateProcedure
            ? templateProcedure.name
            : `Template ${templateId}`;

          if (Object.keys(templateKeywordSelections).length > 0) {
            try {
              // Parse the template syntax to get section structure
              const templateResponse =
                await parseTemplateForKeywords(templateId);
              const templateSections = templateResponse.data.sections;

              const sectionGroups = {};

              // Group selections by section for this template
              if (Array.isArray(templateSections)) {
                templateSections.forEach((section) => {
                  if (
                    section &&
                    section.options &&
                    Array.isArray(section.options)
                  ) {
                    const selectedOptionsInSection = [];

                    section.options.forEach((option) => {
                      if (templateKeywordSelections[option.option_key]) {
                        selectedOptionsInSection.push(
                          option.display_text || option.option_key,
                        );
                      }
                    });

                    if (selectedOptionsInSection.length > 0) {
                      sectionGroups[section.heading] = selectedOptionsInSection;
                    }
                  }
                });
              }

              // Add template sections to dictation text
              if (Object.keys(sectionGroups).length > 0) {
                Object.entries(sectionGroups).forEach(
                  ([sectionHeading, options]) => {
                    dictationText += `${sectionHeading.toUpperCase()}: ${options.join(", ")}\n`;
                  },
                );
              }

              // Add text inputs for this template
              const templateTextInputsText = Object.entries(templateTextInputs)
                .filter(([key, value]) => value && value.trim())
                .map(
                  ([key, value]) =>
                    `${key.replace(/([A-Z])/g, " $1").trim()}: ${value}`,
                )
                .join(", ");

              if (templateTextInputsText) {
                dictationText += `Text Inputs: ${templateTextInputsText}\n`;
              }

              // Add spacing between templates
              if (
                proceduresData.indexOf(procedureData) <
                proceduresData.length - 1
              ) {
                dictationText += "\n";
              }
            } catch (error) {
              console.error(
                `Error parsing template ${templateId} for fallback dictation:`,
                error,
              );
              // Fallback: just list the selected option keys
              const selectedKeys = Object.keys(
                templateKeywordSelections,
              ).filter((key) => templateKeywordSelections[key]);
              if (selectedKeys.length > 0) {
                dictationText += `${templateName.toUpperCase()}: ${selectedKeys.join(", ")}\n`;
              }
            }
          }
        }
      }

      sessionStorage.setItem(
        `reviewNote_dictation_${storageKey}`,
        JSON.stringify(dictationText),
      );
      sessionStorage.setItem(
        `reviewNote_patient_${storageKey}`,
        JSON.stringify(patient),
      );
      sessionStorage.setItem(
        `reviewNote_templateIds_${storageKey}`,
        JSON.stringify(proceduresData.map((p) => p.template_id)),
      );
      sessionStorage.setItem(
        `reviewNote_isUnassigned`,
        JSON.stringify(isUnassigned),
      );

      // Prepare structured keyword data for Review Note page
      const structuredKeywords = [];

      // Process each template's data to build structured keyword data
      for (const procedureData of proceduresData) {
        const templateId = procedureData.template_id;
        const templateKeywordSelections = procedureData.keyword_selections;
        const templateTextInputs = procedureData.text_inputs;

        if (
          Object.keys(templateKeywordSelections).length > 0 ||
          Object.keys(templateTextInputs).length > 0
        ) {
          try {
            // Parse the template syntax to get section structure
            const templateResponse = await parseTemplateForKeywords(templateId);
            const templateSections = templateResponse.data.sections;

            // Group selections by section for this template
            if (Array.isArray(templateSections)) {
              templateSections.forEach((section) => {
                if (
                  section &&
                  section.options &&
                  Array.isArray(section.options)
                ) {
                  const selectedOptionsInSection = [];

                  section.options.forEach((option) => {
                    if (templateKeywordSelections[option.option_key]) {
                      selectedOptionsInSection.push(
                        option.display_text || option.option_key,
                      );
                    }
                  });

                  if (selectedOptionsInSection.length > 0) {
                    structuredKeywords.push({
                      sectionTitle: section.heading,
                      selectedOptions: selectedOptionsInSection,
                    });
                  }
                }
              });
            }

            // Add text inputs as separate entries if they exist
            if (Object.keys(templateTextInputs).length > 0) {
              const filteredTextInputs = Object.fromEntries(
                Object.entries(templateTextInputs).filter(
                  ([, value]) => value && value.trim(),
                ),
              );

              if (Object.keys(filteredTextInputs).length > 0) {
                structuredKeywords.push({
                  sectionTitle: "TEXT INPUTS",
                  textInputs: filteredTextInputs,
                });
              }
            }
          } catch (error) {
            console.error(
              `Error parsing template ${templateId} for structured keywords:`,
              error,
            );
          }
        }
      }

      // Close the keyword selection modal
      closeKeywordSelectionModal();

      navigate(`/dashboard/review-note`, {
        state: {
          patient: patient,
          keywords: structuredKeywords,
          treatmentNote: response.data,
          dictatedNoteSummary: dictationText,
          isUnassigned: isUnassigned,
        },
      });
    } catch (error) {
      console.error("Error generating note from keywords:", error);
      showAlert(
        "Generation Error",
        "An error occurred while generating the note from keyword selections.",
        "error",
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const handleGenerateNote = async () => {
    if (isGenerating) return;

    // Check verification before generating note
    if (!isWorkplaceVerified && workplace) {
      // Save current state
      const storageKey = `newNoteState_${isUnassigned ? "unassigned" : patient?.id || "new"}`;
      const currentState = {
        noteContent,
        procedures,
        procedureDictations,
        transcriptionAttempted,
        recordingStage,
        keywordSelections,
        keywordSelectionsByProcedure,
        textInputValues,
        textInputValuesByProcedure,
        isUnassigned,
        patient,
      };
      sessionStorage.setItem(storageKey, JSON.stringify(currentState));
      setSavedStateBeforeVerification(currentState);

      toast.error("Please verify workplace access before generating a note.");
      setShowSecurityModal(true);
      return;
    }

    // Combine all procedure dictations
    const allDictations = procedures
      .map((proc) => {
        const dictation = procedureDictations[proc.id] || "";
        return `${proc.name}: ${dictation}`;
      })
      .join("\n\n");

    if (!allDictations.trim()) {
      showAlert(
        "No Dictation",
        "Please complete dictation for at least one procedure before generating a note.",
        "warning",
      );
      return;
    }

    setIsGenerating(true);
    try {
      // Get template IDs from matched procedures only
      const selectedTemplateIds = procedures
        .filter((p) => p.status === "matched" && p.templateId)
        .map((p) => p.templateId);

      // Check if we have at least some procedures with dictation
      const proceduresWithDictation = procedures.filter(
        (proc) =>
          procedureDictations[proc.id] && procedureDictations[proc.id].trim(),
      );

      if (proceduresWithDictation.length === 0) {
        showAlert(
          "No Dictation",
          "Please complete dictation for at least one procedure before generating a note.",
          "warning",
        );
        return;
      }

      // Allow note generation even if no templates are matched (for free-flow only notes)
      const hasMatchedProcedures = selectedTemplateIds.length > 0;
      const hasFreeFlowProcedures = procedures.some(
        (p) => p.status === "free-flow",
      );

      // Prepare request data based on procedure types
      const requestData = {
        stt_text: allDictations,
      };

      // Only include template_ids if we have matched procedures
      if (hasMatchedProcedures) {
        requestData.template_ids = selectedTemplateIds;
      }

      // Add flag for free-flow procedures
      if (hasFreeFlowProcedures) {
        requestData.has_free_flow = true;
      }

      const response = await api.post("/api/notes/generate-note/", requestData);

      // Create a unique storage key (use 'unassigned' if no patient)
      const storageKey = isUnassigned ? "unassigned" : patient.id;

      // Save the new note data to sessionStorage so the ReviewNote page can access it
      sessionStorage.setItem(
        `reviewNote_treatmentNote_${storageKey}`,
        JSON.stringify(response.data),
      );
      sessionStorage.setItem(
        `reviewNote_missedData_${storageKey}`,
        JSON.stringify(response.data.missed_data),
      );
      sessionStorage.setItem(
        `reviewNote_dictation_${storageKey}`,
        JSON.stringify(allDictations),
      );
      sessionStorage.setItem(
        `reviewNote_patient_${storageKey}`,
        JSON.stringify(patient),
      );
      sessionStorage.setItem(
        `reviewNote_templateIds_${storageKey}`,
        JSON.stringify(selectedTemplateIds),
      );
      sessionStorage.setItem(
        `reviewNote_isUnassigned`,
        JSON.stringify(isUnassigned),
      );

      navigate(`/dashboard/review-note`, {
        state: {
          patient: patient,
          missedData: response.data.missed_data || [],
          isUnassigned: isUnassigned,
        },
      });
    } catch (error) {
      showAlert(
        "Generation Error",
        "An error occurred while generating the note.",
        "error",
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const getCurrentProcedurePrompts = () => {
    if (procedures.length === 0 || currentProcedureIndex >= procedures.length) {
      return [];
    }

    const currentProcedure = procedures[currentProcedureIndex];

    // Safety check for grouped templates from backend
    if (!Array.isArray(noteTemplatesByCategory)) {
      return [];
    }

    // Flatten grouped templates into a single array for lookup
    const flatTemplates = noteTemplatesByCategory.flatMap((group) => {
      if (!group || !Array.isArray(group.templates)) return [];
      return group.templates;
    });

    let template = null;

    // First try to find template by templateId
    if (currentProcedure.templateId) {
      template = flatTemplates.find(
        (t) => t.id === currentProcedure.templateId,
      );
    }

    // If no template found by ID, try to find by trigger keywords
    if (!template) {
      template = flatTemplates.find((t) => {
        if (!t.trigger_keywords || !Array.isArray(t.trigger_keywords)) {
          return false;
        }
        const match = t.trigger_keywords.some(
          (keyword) =>
            keyword.toLowerCase() === currentProcedure.name.toLowerCase() ||
            currentProcedure.name.toLowerCase().includes(keyword.toLowerCase()),
        );
        return match;
      });
    }

    if (
      template &&
      template.formatted_prompt &&
      template.formatted_prompt.trim()
    ) {
      const prompts = template.formatted_prompt
        .split("\n")
        .filter((prompt) => prompt.trim())
        .map((prompt) => prompt.trim());
      return prompts;
    }

    // Fallback to original on_screen_prompt if formatted_prompt is not available
    if (
      template &&
      template.on_screen_prompt &&
      template.on_screen_prompt.trim()
    ) {
      const prompts = template.on_screen_prompt
        .split("\n")
        .filter((prompt) => prompt.trim())
        .map((prompt) => prompt.trim());
      return prompts;
    }

    // Return empty array if no template prompts - no static fallback
    return [];
  };

  const GuidedDictationModal = () => {
    // Move all hooks to the top before any conditional returns
    const [localDictation, setLocalDictation] = useState("");
    const [hasUserEdited, setHasUserEdited] = useState(false);
    const textareaRef = useRef(null);

    // Conditional returns after hooks
    if (!isGuidedDictationOpen || procedures.length === 0) return null;

    const currentProcedure = procedures[currentProcedureIndex];

    // Safety check for currentProcedure
    if (!currentProcedure) {
      return null;
    }

    // Update local state when procedure changes
    useEffect(() => {
      if (!currentProcedure) return;

      const newDictation = procedureDictations[currentProcedure.id] || "";
      setLocalDictation(newDictation);
      setHasUserEdited(false);
    }, [currentProcedureIndex, currentProcedure?.id, procedureDictations]);

    // Listen for dictation updates from recording
    useEffect(() => {
      if (!currentProcedure) return;

      const handleDictationUpdate = (event) => {
        if (event.detail.procedureId === currentProcedure.id) {
          // If the user is currently editing, do not override their text with STT updates.
          if (hasUserEdited) return;
          // Update the text from STT, but do NOT reset hasUserEdited.
          setLocalDictation(event.detail.newDictation);
        }
      };

      window.addEventListener("dictationUpdated", handleDictationUpdate);
      return () =>
        window.removeEventListener("dictationUpdated", handleDictationUpdate);
    }, [currentProcedure, hasUserEdited]);

    const handleTextChange = (e) => {
      const newValue = e.target.value;

      setLocalDictation(newValue);
      setHasUserEdited(true);
      // No auto-save on typing; only save when the user clicks Save.
    };

    // Restore cursor position after state update
    const handleCursorPosition = (e) => {
      const cursorPosition = e.target.selectionStart;

      setTimeout(() => {
        if (textareaRef.current) {
          textareaRef.current.setSelectionRange(cursorPosition, cursorPosition);
        }
      }, 0);
    };

    return (
      <div className="fixed inset-0 bg-black bg-opacity-50 flex justify-center items-center z-50 p-4">
        <div className="bg-white rounded-lg shadow-2xl p-4 sm:p-6 w-full max-w-2xl max-h-[90vh] overflow-y-auto">
          {/* Header with navigation arrows */}
          <div className="flex justify-between items-center mb-4">
            <button
              onClick={() => previousProcedure(localDictation)}
              disabled={currentProcedureIndex === 0}
              className="p-2 rounded-full hover:bg-gray-100 disabled:opacity-30 disabled:cursor-not-allowed"
            >
              <svg
                className="w-5 h-5 text-gray-600"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M15 19l-7-7 7-7"
                />
              </svg>
            </button>

            <div className="text-center">
              <h2 className="text-lg font-bold text-gray-800">
                {currentProcedure.status === "free-flow"
                  ? "Free-flow Dictation"
                  : "Dictating"}
                : {currentProcedure.name}
              </h2>
              <span className="text-sm text-gray-500">
                {/* Procedure {currentProcedureIndex + 1} of {procedures.length} */}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => nextProcedure(localDictation)}
                // disabled={currentProcedureIndex >= procedures.length - 1 || !localDictation.trim()}
                className="p-2 rounded-full hover:bg-gray-100 disabled:opacity-30 disabled:cursor-not-allowed"
              >
                <svg
                  className="w-5 h-5 text-gray-600"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M9 5l7 7-7 7"
                  />
                </svg>
              </button>
              <button
                onClick={() => exitGuidedDictation(localDictation)}
                className="bg-red-500 text-white p-1 rounded-full transition-colors"
                title="Exit guided dictation"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Progress bar */}
          <div className="mb-6">
            <div className="w-full bg-gray-200 rounded-full h-2">
              <div
                className="bg-blue-500 h-2 rounded-full transition-all duration-300"
                style={{
                  width: `${((currentProcedureIndex + 1) / procedures.length) * 100}%`,
                }}
              ></div>
            </div>
          </div>

          {/* Show prompts only for matched procedures */}
          {currentProcedure.status === "matched" && (
            <div className="bg-gray-50 rounded-md p-4 mb-5 max-h-40 overflow-y-auto">
              {getCurrentProcedurePrompts().length > 0 ? (
                <div className="text-gray-600 text-sm space-y-1">
                  {getCurrentProcedurePrompts().map((prompt, index) => {
                    // Check if this line is a topic header (ends with colon)
                    if (prompt.endsWith(":")) {
                      return (
                        <p key={index} className="font-bold text-black">
                          {prompt}
                        </p>
                      );
                    }
                    // Regular content line
                    return (
                      <p key={index} className="ml-0 text-sm text-gray-900">
                        {prompt}
                      </p>
                    );
                  })}
                </div>
              ) : (
                <div className="text-gray-400 text-sm font-bold italic">
                  No prompts available for this procedure.
                </div>
              )}
            </div>
          )}

          {/* Show free-flow message for free-flow procedures */}
          {currentProcedure.status === "free-flow" && (
            <div className="bg-blue-50 rounded-md p-4 mb-4">
              <div className="text-blue-700 text-sm">
                <strong>Free-flow dictation:</strong> Record your clinical notes
                in your own words without template guidance.
              </div>
            </div>
          )}

          {/* Show unmatched message for unmatched procedures */}
          {currentProcedure.status === "unmatched" && (
            <div className="bg-yellow-50 rounded-md p-4 mb-4">
              <div className="text-yellow-700 text-sm">
                <strong>Unmatched procedure:</strong> No template found.
                Consider matching with a template or converting to free-flow.
              </div>
            </div>
          )}

          <div className="mb-6">
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Editable Dictated Text
            </label>

            <div className="relative">
              <textarea
                ref={textareaRef}
                value={localDictation}
                onChange={handleTextChange}
                autoComplete="off"
                spellCheck={false}
                autoCorrect="off"
                autoCapitalize="off"
                data-gramm="false"
                data-gramm_editor="false"
                placeholder={`Start recording or type your notes for ${currentProcedure.name}...`}
                className="w-full h-32 p-3 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500 resize-none text-sm"
              />
            </div>
          </div>

          {/* Recording controls */}
          <div className="flex justify-center items-center gap-4 mb-8">
            {!isRecording ? (
              <button
                onClick={handleStartRecording}
                className="w-16 h-16 bg-red-500 hover:bg-red-600 text-white rounded-full flex items-center justify-center shadow-lg transition-all duration-200 hover:scale-105"
              >
                <Mic className="w-8 h-8" />
              </button>
            ) : (
              <div className="flex items-center gap-4">
                <button
                  onClick={handleStartRecording}
                  className="w-16 h-16 bg-red-500 hover:bg-red-600 text-white rounded-full flex items-center justify-center shadow-lg animate-pulse"
                >
                  <Mic className="w-8 h-8" />
                </button>
                <div className="text-red-600 font-medium">
                  Recording... {formatTime(elapsedTime)}
                </div>
                <button
                  onClick={
                    isPaused ? handleResumeRecording : handlePauseRecording
                  }
                  className="px-4 py-2 bg-yellow-500 hover:bg-yellow-600 text-white rounded-lg transition-colors"
                >
                  {isPaused ? "Resume" : "Pause"}
                </button>
                <button
                  onClick={handleStopRecording}
                  className="px-4 py-2 bg-gray-600 hover:bg-gray-700 text-white rounded-lg transition-colors"
                >
                  Stop
                </button>
              </div>
            )}
          </div>

          {/* Bottom actions */}
          <div className="flex justify-between items-center">
            <button
              onClick={() => {
                saveDictation(currentProcedure.id, localDictation);
                setHasUserEdited(false);
              }}
              disabled={!localDictation.trim() || !hasUserEdited}
              className="bg-gray-500 hover:bg-gray-600 disabled:bg-gray-300 disabled:cursor-not-allowed text-white font-medium py-3 px-6 rounded-lg transition-colors"
            >
              Save Edited Text
            </button>

            <button
              onClick={() => nextProcedure(localDictation)}
              disabled={!localDictation.trim()}
              className="bg-green-500 hover:bg-green-600 disabled:bg-green-400 disabled:cursor-not-allowed text-white font-medium py-3 px-8 rounded-lg transition-colors"
            >
              {currentProcedureIndex < procedures.length - 1
                ? "Next"
                : "Finish & Generate Note"}
            </button>
          </div>
        </div>
      </div>
    );
  };

  if (!patient && !isUnassigned) {
    return (
      <div className="flex justify-center items-center h-screen">
        <p>Loading patient data...</p>
      </div>
    );
  }

  return (
    <div id="new-note-page" className="page">
      <div className="bg-gray-50 min-h-screen">
        <div className="w-full mx-auto">
          <div className="bg-white p-6 sm:p-8 lg:p-10 rounded-xl border border-gray-200 shadow-sm min-h-[80vh]">
            <div className="mb-6">
              <div className="flex items-start justify-between gap-4 mb-2 flex-wrap">
                <div>
                  <h1 className="text-2xl sm:text-3xl font-bold text-gray-800">
                    {isUnassigned ? (
                      "Generate Procedure Notes"
                    ) : (
                      <>
                        Generate Procedure Notes: {patient.patient_name}{" "}
                        {patient.patient_id}
                      </>
                    )}
                  </h1>
                  <p className="text-sm sm:text-base text-gray-600 mt-1">
                    {isUnassigned
                      ? "Search and add procedures for note generation (no patient assignment)"
                      : "Search and add procedures for today's visit using text or voice input"}
                  </p>
                </div>

                <div className="flex items-center gap-3 sm:shrink-0 flex-wrap">
                  <button
                    type="button"
                    onClick={() => {
                      // Clear session storage when cancelling
                      if (patient || isUnassigned) {
                        const storageKey = isUnassigned
                          ? "unassigned"
                          : patient.id;
                        sessionStorage.removeItem(`newNoteState_${storageKey}`);
                      }
                      navigate(-1);
                    }}
                    className="text-sm font-medium text-gray-600 hover:text-gray-800"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={startGuidedDictation}
                    disabled={procedures.length === 0}
                    className="px-5 py-2 rounded-md text-sm font-semibold text-white bg-teal-600 hover:bg-teal-700 disabled:bg-gray-400 disabled:cursor-not-allowed transition-colors"
                  >
                    Start Note Generation
                  </button>
                </div>
              </div>
            </div>
            <div className="flex flex-col lg:flex-row gap-6">
              {/* Left: Template categories accordion */}
              <TemplateCategorySidebar
                templatesByCategory={noteTemplatesByCategory}
                onSelectTemplate={addProcedure}
              />

              {/* Right: Search + Selected Procedures */}
              <div className="flex-1 flex flex-col gap-8">
                <section>
                  <ProcedureSearchComponent
                    onAddProcedure={addProcedure}
                    onAddMultipleProcedures={addMultipleProcedures}
                    existingProcedures={procedures}
                  />
                </section>

                <section>
                  <div className="!m-0 bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
                    <div className="p-[12px_0] sm:p-5 border-b border-gray-100 flex justify-between items-center flex-wrap gap-2">
                      <h3 className="text-lg font-semibold text-gray-800">
                        Selected Procedures
                      </h3>
                      <span className="px-2 py-1 bg-gray-100 text-xs font-semibold rounded text-gray-600">
                        {procedures.length || 0} Item
                        {procedures.length === 1 ? "" : "s"}
                      </span>
                    </div>

                    <div className="max-h-[320px] overflow-y-auto">
                      {procedures.length === 0 ? (
                        <div className="p-6">
                          <p className="text-gray-500 text-sm">
                            • Your selected procedures will appear here...
                          </p>
                        </div>
                      ) : (
                        <div className="divide-y divide-gray-200">
                          {procedures.map((procedure, index) => (
                            <div
                              key={procedure.id}
                              className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-4 cursor-move"
                              draggable
                              onDragStart={() =>
                                handleProcedureDragStart(procedure.id)
                              }
                              onDragOver={handleProcedureDragOver}
                              onDrop={() => handleProcedureDrop(procedure.id)}
                            >
                              <div className="flex items-center gap-3 min-w-0 flex-wrap">
                                <div className="w-8 h-8 rounded-full bg-teal-100 text-teal-700 flex items-center justify-center text-xs font-semibold">
                                  {index + 1}
                                </div>
                                <div className="min-w-0">
                                  <p className="text-gray-800 text-sm font-semibold break-words">
                                    {procedure.name}
                                  </p>
                                  {procedure.status === "matched" && (
                                    <p className="text-xs text-teal-600 italic mt-0.5">
                                      Matched Successfully
                                    </p>
                                  )}
                                </div>

                                {procedure.status === "unmatched" && (
                                  <span className="bg-yellow-100 text-yellow-800 text-xs px-2 py-1 rounded-full">
                                    Unmatched
                                  </span>
                                )}
                                {procedure.status === "free-flow" && (
                                  <span className="bg-blue-100 text-blue-800 text-xs px-2 py-1 rounded-full">
                                    Free-flow
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-2 shrink-0 flex-wrap">
                                {procedure.status === "unmatched" && (
                                  <button
                                    onClick={() =>
                                      openMatchingModalForProcedure(procedure)
                                    }
                                    className="bg-blue-500 hover:bg-blue-600 text-white text-xs px-3 py-1 rounded transition-colors"
                                  >
                                    Match Template
                                  </button>
                                )}
                                <button
                                  onClick={() => removeProcedure(procedure.id)}
                                  className="text-red-500 hover:text-red-600 text-sm font-medium"
                                >
                                  Remove
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="p-4 bg-gray-50 border-t border-gray-100 text-center">
                      <p className="text-sm text-gray-500">
                        Drag items to reorder them in the final clinical note.
                      </p>
                    </div>
                  </div>
                </section>

                {/* Footer buttons moved to header to match updated UI design */}
              </div>
            </div>
          </div>
        </div>
      </div>
      {isGuidedDictationOpen && <GuidedDictationModal />}
      <MatchingModal
        isOpen={isMatchingModalOpen}
        unmatchedProcedures={unmatchedProcedures}
        searchQuery={searchQuery}
        searchResults={searchResults}
        onClose={closeMatchingModal}
        onSearchInputChange={handleSearchInputChange}
        onSearchKeyDown={handleSearchKeyDown}
        onSearchButtonClick={handleSearchButtonClick}
        onMatchTemplate={matchProcedureWithTemplate}
        onConvertToFreeFlow={convertToFreeFlow}
      />
      <KeywordSelectionModalComponent
        isOpen={isKeywordSelectionModalOpen}
        selectedProcedureForKeywords={selectedProcedureForKeywords}
        parsedSyntax={parsedSyntax}
        proceduresForKeywords={proceduresForKeywords}
        currentKeywordProcedureIndex={currentKeywordProcedureIndex}
        previousKeywordProcedure={previousKeywordProcedure}
        nextKeywordProcedure={nextKeywordProcedure}
        closeKeywordSelectionModal={closeKeywordSelectionModal}
        handleGenerateNoteFromKeywords={handleGenerateNoteFromKeywords}
        keywordSelections={keywordSelections}
        setKeywordSelections={setKeywordSelections}
        textInputValues={textInputValues}
        setTextInputValues={setTextInputValues}
        tempTextInputValues={tempTextInputValues}
        setTempTextInputValues={setTempTextInputValues}
        inlineRecordingStates={inlineRecordingStates}
        toggleInputMicRecording={toggleInputMicRecording}
        isGenerating={isGenerating}
        workplaceId={workplace?.id}
        patientId={patient?.id || "unassigned"}
        layoutColumns={layoutColumns}
        layoutFlow={layoutFlow}
      />

      {/* Alert Modal */}
      <AlertModal
        isOpen={alertModal.isOpen}
        onClose={closeAlert}
        title={alertModal.title}
        message={alertModal.message}
        type={alertModal.type}
      />

      {/* Security Challenge Modal */}
      {workplace && (
        <SecurityChallengeModal
          show={showSecurityModal}
          onClose={() => {
            if (!isSessionExpired) {
              setShowSecurityModal(false);
            }
          }}
          workplace={workplace}
          workplaces={[workplace]} // Pass single workplace as array
          showWorkplaceSelection={false} // Don't show selection for single workplace
          isSessionExpired={isSessionExpired}
          onVerifySuccess={handleVerificationSuccess}
        />
      )}
    </div>
  );
};

export default NewNote;
