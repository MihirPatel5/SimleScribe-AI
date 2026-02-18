import React, { useState, useEffect } from "react";
import { useOutletContext, useNavigate, useLocation } from "react-router-dom";
import { toast } from "react-toastify";
import { sendPdfEmail, archivePdf, getTemplate } from "../api";
import { insertContentAboveSignature } from "../utils/digitalSignature";

// Import new components
import NoteHeader from "../components/ReviewNote/NoteHeader";
import TreatmentNoteSection from "../components/ReviewNote/TreatmentNoteSection";
import MissedDataPanel from "../components/ReviewNote/MissedDataPanel";
import PatientInstructionsPanel from "../components/ReviewNote/PatientInstructionsPanel";
import ReceptionistTasksPanel from "../components/ReviewNote/ReceptionistTasksPanel";
import ActionButtons from "../components/ReviewNote/ActionButtons";

// Custom hook for session storage state
const useSessionStorageState = (key, defaultValue) => {
  const [state, setState] = useState(() => {
    try {
      const storedValue = sessionStorage.getItem(key);
      if (storedValue) {
        return JSON.parse(storedValue);
      }
    } catch (error) {
      console.error("Error reading from sessionStorage", error);
    }
    return defaultValue;
  });

  const setValue = (newValue) => {
    try {
      const valueToStore =
        newValue instanceof Function ? newValue(state) : newValue;
      setState(valueToStore);
      sessionStorage.setItem(key, JSON.stringify(valueToStore));
    } catch (error) {
      console.error("Error setting sessionStorage", error);
    }
  };

  return [state, setValue];
};

const ReviewNote = () => {
  const {
    currentWorkplace: workplace,
    currentUser: user,
    setSelectedPatientForNote,
    setGeneratedNoteContent,
  } = useOutletContext();

  const location = useLocation();
  const navigate = useNavigate();

  // Check if this is an unassigned note
  const [isUnassigned] = useState(() => {
    const saved = sessionStorage.getItem("reviewNote_isUnassigned");
    return saved ? JSON.parse(saved) : location.state?.isUnassigned || false;
  });

  // Core state from location or session storage
  const storageKey = isUnassigned ? "unassigned" : location.state?.patient?.id;
  const [patient, setPatient] = useSessionStorageState(
    `reviewNote_patient_${storageKey}`,
    location.state?.patient,
  );

  const [treatmentNote, setTreatmentNote] = useState(() => {
    const saved = sessionStorage.getItem(
      `reviewNote_treatmentNote_${storageKey}`,
    );
    return saved ? JSON.parse(saved) : location.state?.treatmentNote || null;
  });

  // Template IDs for storing template names in history
  const [templateIds] = useSessionStorageState(
    `reviewNote_templateIds_${storageKey}`,
    location.state?.templateIds || [],
  );

  // Instructions and tasks state
  const [addedInstructions, setAddedInstructions] = useSessionStorageState(
    `reviewNote_addedInstructions_${storageKey}`,
    [],
  );

  const [addedTasks, setAddedTasks] = useSessionStorageState(
    `reviewNote_addedTasks_${storageKey}`,
    [],
  );

  // Missed data state - load from session storage or location state
  const [missedData, setMissedData] = useSessionStorageState(
    `reviewNote_missedData_${storageKey}`,
    location.state?.missedData || [],
  );

  // Update missed data from location state if available
  useEffect(() => {
    if (location.state?.missedData && patient?.id) {
      setMissedData(location.state.missedData);
    }
  }, [location.state?.missedData, patient?.id, setMissedData]);

  // Pre-populate addedInstructions from any info sheets selected during
  // the keyword selection workflow (stored in sessionStorage).
  useEffect(() => {
    if (!storageKey) return;
    if (addedInstructions && addedInstructions.length > 0) return;

    try {
      const key = `reviewNote_infoSheets_emailed_${storageKey}`;
      const raw = sessionStorage.getItem(key);
      if (!raw) return;

      const parsed = JSON.parse(raw) || [];
      if (Array.isArray(parsed) && parsed.length > 0) {
        setAddedInstructions(parsed);
        // Clear the transient store so it doesn't re-apply later
        sessionStorage.removeItem(key);
      }
    } catch (e) {
      console.error("Failed to load pre-selected info sheets for review:", e);
    }
  }, [storageKey, addedInstructions, setAddedInstructions]);

  // Loading states
  const [isArchiving, setIsArchiving] = useState(false);

  // Update patient if location state changes
  useEffect(() => {
    if (location.state?.patient && location.state.patient.id !== patient?.id) {
      setPatient(location.state.patient);
    }
  }, [location.state?.patient, patient?.id, setPatient]);

  // Save treatment note to session storage
  useEffect(() => {
    if (patient?.id && treatmentNote) {
      sessionStorage.setItem(
        `reviewNote_treatmentNote_${patient.id}`,
        JSON.stringify(treatmentNote),
      );
    }
  }, [patient?.id, treatmentNote]);

  // Save keywords to session storage when available
  useEffect(() => {
    if (patient?.id) {
      // Save keywords from location state
      if (location.state?.keywords) {
        sessionStorage.setItem(
          `reviewNote_keywords_${patient.id}`,
          JSON.stringify(location.state.keywords),
        );
      }
      // Also save selectedKeywords if available
      if (location.state?.selectedKeywords) {
        sessionStorage.setItem(
          `reviewNote_keywords_${patient.id}`,
          JSON.stringify(location.state.selectedKeywords),
        );
      }
      // Save dictated note summary if available
      if (location.state?.dictatedNoteSummary) {
        sessionStorage.setItem(
          `reviewNote_dictatedSummary_${patient.id}`,
          JSON.stringify(location.state.dictatedNoteSummary),
        );
      }
    }
  }, [
    patient?.id,
    location.state?.keywords,
    location.state?.selectedKeywords,
    location.state?.dictatedNoteSummary,
  ]);

  // Load preferred Post-Op Instruction IDs from linked templates
  const [preferredPostOpIds, setPreferredPostOpIds] = useState([]);
  useEffect(() => {
    const fetchPreferredPostOps = async () => {
      if (!templateIds || templateIds.length === 0) {
        setPreferredPostOpIds([]);
        return;
      }

      try {
        const responses = await Promise.all(
          templateIds.map((id) => getTemplate(id)),
        );

        const idsSet = new Set();

        responses.forEach((res) => {
          const tpl = res?.data || {};
          const linked = tpl.linked_post_operative_instructions || [];
          linked.forEach((inst) => {
            if (inst && inst.id != null) {
              idsSet.add(inst.id);
            }
          });
        });

        setPreferredPostOpIds(Array.from(idsSet));
      } catch (error) {
        console.error(
          "Failed to load preferred Post-Operative Instructions from templates",
          error,
        );
        setPreferredPostOpIds([]);
      }
    };

    fetchPreferredPostOps();
  }, [templateIds]);

  // Extract keywords from location state or treatment note
  const getKeywordsFromData = () => {
    // Debug: Log what's in location.state

    // First try to get keywords from location state (from keyword selection modal)
    if (location.state?.keywords && location.state.keywords.length > 0) {
      return location.state.keywords;
    }

    // Try to get selectedKeywords (alternative format)
    if (
      location.state?.selectedKeywords &&
      location.state.selectedKeywords.length > 0
    ) {
      return location.state.selectedKeywords;
    }

    // Try to extract from treatment note data
    if (treatmentNote?.keywords && treatmentNote.keywords.length > 0) {
      return treatmentNote.keywords;
    }

    // Try to get from session storage
    const savedKeywords = sessionStorage.getItem(
      `reviewNote_keywords_${patient?.id}`,
    );
    if (savedKeywords) {
      try {
        const parsed = JSON.parse(savedKeywords);
        if (parsed && parsed.length > 0) {
          return parsed;
        }
      } catch (error) {
        console.error("Error parsing saved keywords:", error);
      }
    }

    // Try to get from dictated note summary (from image 3)
    if (location.state?.dictatedNoteSummary) {
      const summary = location.state.dictatedNoteSummary;
      const extractedFromSummary = [];

      // Parse the summary text to extract sections and their content
      const summaryLines = summary.split("\n").filter((line) => line.trim());

      summaryLines.forEach((line) => {
        const trimmedLine = line.trim();
        // Look for lines that contain section titles followed by colons
        if (trimmedLine.includes(":") && trimmedLine.match(/^[A-Z\s&]+:/)) {
          const parts = trimmedLine.split(":");
          const sectionTitle = parts[0].trim();
          const content = parts.slice(1).join(":").trim();

          if (sectionTitle && content) {
            extractedFromSummary.push({
              sectionTitle: sectionTitle,
              selectedOptions: [content],
            });
          }
        }
      });

      if (extractedFromSummary.length > 0) {
        return extractedFromSummary;
      }
    }
    return [];
  };

  // Handle note editing
  const handleEditNote = (editedContent) => {
    setTreatmentNote(editedContent);
    toast.success("Note updated successfully!");
  };

  // Handle recording missed data
  const handleRecordMissedData = (filledData) => {
    try {
      // Get current text inputs from session storage
      const currentTextInputs = JSON.parse(
        sessionStorage.getItem(`reviewNote_textInputs_${patient.id}`) || "{}",
      );

      // Merge filled data with existing inputs
      const updatedTextInputs = { ...currentTextInputs, ...filledData };

      // Store updated inputs
      sessionStorage.setItem(
        `reviewNote_textInputs_${patient.id}`,
        JSON.stringify(updatedTextInputs),
      );

      // Replace placeholders in the current note
      let updatedNote =
        (typeof treatmentNote === "string"
          ? treatmentNote
          : treatmentNote?.treatment_note) || "";

      Object.entries(filledData).forEach(([key, value]) => {
        // Create variations: original, with underscores, with spaces
        const variations = [
          key,
          key.replace(/ /g, "_"),
          key.replace(/_/g, " "),
        ];

        variations.forEach((variant) => {
          // Escape special regex characters
          const escapedKey = variant.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

          // Replace {placeholder} format
          const placeholderPattern = new RegExp(`\\{${escapedKey}\\}`, "gi");
          updatedNote = updatedNote.replace(placeholderPattern, value);

          // Replace [missing: placeholder] format (with closing bracket)
          const missingPattern = new RegExp(
            `\\[missing:\\s*${escapedKey}\\]`,
            "gi",
          );
          updatedNote = updatedNote.replace(missingPattern, value);

          // Replace incomplete [missing: placeholder (WITHOUT closing bracket)
          const incompleteMissingPattern = new RegExp(
            `\\[missing:\\s*${escapedKey}(?!\\])`,
            "gi",
          );
          updatedNote = updatedNote.replace(incompleteMissingPattern, value);
        });
      });

      // Update the treatment note
      setTreatmentNote((prev) => {
        const updated =
          typeof prev === "string"
            ? { treatment_note: updatedNote }
            : { ...prev, treatment_note: updatedNote };

        // Update in sessionStorage
        sessionStorage.setItem(
          `reviewNote_treatmentNote_${patient.id}`,
          JSON.stringify(updated),
        );

        return updated;
      });

      // Remove filled fields from missed data
      const remainingMissedData = missedData.filter((item) => {
        const fieldName = typeof item === "string" ? item : item.field;
        return !Object.prototype.hasOwnProperty.call(filledData, fieldName);
      });

      setMissedData(remainingMissedData);

      toast.success("Missing data added successfully!");
    } catch (error) {
      console.error("Error recording missed data:", error);
      toast.error("Failed to record missed data");
    }
  };

  // Handle patient instructions
  const handleInstructionsChange = (instructions) => {
    setAddedInstructions(instructions);
  };

  const handleSendToPatient = async (options) => {
    // Validate email based on mode
    const emailToUse = isUnassigned
      ? options.manualPatientEmail
      : patient?.email;

    if (!emailToUse) {
      toast.error("Patient email is required to send instructions.");
      return;
    }

    try {
      // Validate Clinical Note content when selected
      if (options.emailClinicalNote) {
        const noteContent =
          typeof treatmentNote === "string"
            ? treatmentNote
            : treatmentNote?.treatment_note || "";
        if (!noteContent || noteContent.trim().length === 0) {
          toast.error(
            "Clinical Note is empty. Please add content or uncheck the option.",
          );
          return;
        }
      }

      const payload = {
        workplace_id: workplace?.id,
        patient_id: isUnassigned ? null : patient.id,
        email: isUnassigned ? options.manualPatientEmail : patient.email,
        manual_patient_name: isUnassigned ? options.manualPatientName : null,
        manual_patient_id: isUnassigned ? options.manualPatientId : null,
        patient_year_of_birth: isUnassigned
          ? options.manualPatientYearOfBirth
          : undefined,
        send_clinical_note: options.emailClinicalNote,
        send_post_op: options.emailPostOp,
        post_op_instruction_ids: options.instructions.map((inst) => inst.id),
        treatment_note:
          typeof treatmentNote === "string"
            ? treatmentNote
            : treatmentNote?.treatment_note || "",
        // Include keywords data for PDF generation
        keywords: getKeywordsFromData() || [],
        keyword_selections: (() => {
          const keywordsData = getKeywordsFromData() || [];
          const selections = {};
          keywordsData.forEach((item) => {
            if (
              item.sectionTitle &&
              item.selectedOptions &&
              item.selectedOptions.length > 0
            ) {
              selections[item.sectionTitle] = item.selectedOptions;
            }
          });
          return selections;
        })(),
        text_inputs: (() => {
          const keywordsData = getKeywordsFromData() || [];
          const textInputs = {};
          keywordsData.forEach((item) => {
            if (item.sectionTitle === "TEXT INPUTS") {
              // Handle different possible structures for text inputs
              if (item.textInputs) {
                Object.assign(textInputs, item.textInputs);
              } else if (item.selectedOptions) {
                // If text inputs are stored in selectedOptions
                item.selectedOptions.forEach((input, index) => {
                  textInputs[`Input ${index + 1}`] = input;
                });
              }
            }
          });
          return textInputs;
        })(),
        info_sheets: {
          emailed: (options.infoSheetsEmailed || []).map((s) => s.id),
          hardcopy: (options.infoSheetsHardcopy || []).map((s) => s.id),
        },
      };

      await sendPdfEmail(payload);
      toast.success("Instructions sent to patient successfully!");
    } catch (error) {
      console.error("Failed to send to patient:", error);
      const backendMsg =
        error?.response?.data?.error ||
        error?.response?.data?.detail ||
        error?.response?.data?.message ||
        "Failed to send instructions to patient.";
      toast.error(backendMsg);
    }
  };

  // Handle receptionist tasks
  const handleTasksChange = (tasks) => {
    setAddedTasks(tasks);
  };

  const handleSendToReceptionist = async (selectedOptions) => {
    // This function is called after the ReceptionistTasksPanel has successfully sent the email
    // It can be used for any additional handling like logging or state updates
    console.log("Receptionist email sent with options:", selectedOptions);
  };

  // Handle action buttons
  const handleDiscard = () => {
    // Clear session storage and navigate back
    const storageKey = isUnassigned ? "unassigned" : patient?.id;
    if (storageKey) {
      sessionStorage.removeItem(`reviewNote_treatmentNote_${storageKey}`);
      sessionStorage.removeItem(`reviewNote_addedInstructions_${storageKey}`);
      sessionStorage.removeItem(`reviewNote_addedTasks_${storageKey}`);
      sessionStorage.removeItem(`reviewNote_patient_${storageKey}`);
      sessionStorage.removeItem(`reviewNote_templateIds_${storageKey}`);
      sessionStorage.removeItem(`reviewNote_missedData_${storageKey}`);
      sessionStorage.removeItem(`reviewNote_dictation_${storageKey}`);
      // Also clear any stored info sheet selections for this session so
      // future keyword flows start without leftover info sheets.
      sessionStorage.removeItem(`reviewNote_infoSheets_emailed_${storageKey}`);
    }
    if (isUnassigned) {
      sessionStorage.removeItem("reviewNote_isUnassigned");
    }

    setSelectedPatientForNote(null);
    setGeneratedNoteContent("");
    navigate("/dashboard/patients");
  };

  const handleAddProcedure = (procedureNote) => {
    // Add procedure to the treatment note, inserting above digital signature if present
    const currentNote =
      typeof treatmentNote === "string"
        ? treatmentNote
        : treatmentNote?.treatment_note || "";

    const procedureContent = "ADDITIONAL PROCEDURE:\n" + procedureNote;
    const updatedNote = insertContentAboveSignature(
      currentNote,
      procedureContent,
    );
    setTreatmentNote(updatedNote);
  };

  const handleArchiveAsPDF = async () => {
    setIsArchiving(true);
    try {
      if (!patient?.id || !workplace?.id) {
        toast.error("Patient or workplace information is missing.");
        return;
      }

      const treatmentNoteContent =
        typeof treatmentNote === "string"
          ? treatmentNote
          : treatmentNote?.treatment_note ||
            treatmentNote?.data?.treatment_note ||
            "";

      // Extract keyword selections and text inputs for PDF generation
      const keywordsData = getKeywordsFromData() || [];
      const keyword_selections = {};
      const text_inputs = {};

      keywordsData.forEach((item) => {
        if (
          item.sectionTitle &&
          item.selectedOptions &&
          item.selectedOptions.length > 0
        ) {
          keyword_selections[item.sectionTitle] = item.selectedOptions;
        }

        if (item.sectionTitle === "TEXT INPUTS") {
          if (item.textInputs) {
            Object.assign(text_inputs, item.textInputs);
          } else if (item.selectedOptions) {
            item.selectedOptions.forEach((input) => {
              if (input && typeof input === "object") {
                Object.assign(text_inputs, input);
              }
            });
          }
        }
      });

      const payload = {
        workplace_id: workplace.id,
        patient_id: patient.id,
        treatment_note: treatmentNoteContent,
        post_op_instruction_ids: addedInstructions.map((inst) => inst.id),
        care_call_instruction_ids: addedTasks.map((task) => task.id),
        template_ids: templateIds || [], // Include template IDs for proper history display
        keyword_selections: keyword_selections, // Include keyword selections
        text_inputs: text_inputs, // Include text inputs
      };

      const response = await archivePdf(payload);

      if (response.data.archive_status === "success") {
        toast.success("Document archived as PDF successfully!");

        // Navigate to patient history
        navigate(`/dashboard/patient/${patient.id}/history`);
      } else {
        throw new Error("Archive failed");
      }
    } catch (error) {
      console.error("Failed to archive note:", error);
      toast.error("Failed to archive note as PDF.");
    } finally {
      setIsArchiving(false);
    }
  };

  // Show loading if no patient data (unless it's an unassigned note)
  if (!patient && !isUnassigned) {
    return (
      <div className="flex justify-center items-center h-64">
        <div className="text-gray-500">Loading patient data...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-7xl mx-auto">
        {/* Main Container - Review Generated Note */}
        <div className="bg-white rounded-lg shadow-lg border border-gray-200 p-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left Column - Main Content */}
            <div className="lg:col-span-8">
              <NoteHeader
                keywords={getKeywordsFromData()}
                patient={patient}
                isUnassigned={isUnassigned}
              />

              <MissedDataPanel
                missedData={missedData}
                treatmentNote={treatmentNote}
                onRecordMissedData={handleRecordMissedData}
              />

              <TreatmentNoteSection
                treatmentNote={treatmentNote}
                onEditNote={handleEditNote}
                user={user}
                workplace={workplace}
                selectedInfoSheets={addedInstructions}
              />

              <ActionButtons
                onDiscard={handleDiscard}
                onAddProcedure={handleAddProcedure}
                onArchiveAsPDF={handleArchiveAsPDF}
                isArchiving={isArchiving}
                isUnassigned={isUnassigned}
              />
            </div>

            {/* Right Column - Sidebar */}
            <div className="lg:col-span-4 space-y-4">
              <PatientInstructionsPanel
                patient={patient}
                workplace={workplace}
                addedInstructions={addedInstructions}
                onInstructionsChange={handleInstructionsChange}
                onSendToPatient={handleSendToPatient}
                isUnassigned={isUnassigned}
                preferredPostOpIds={preferredPostOpIds}
              />

              <ReceptionistTasksPanel
                workplace={workplace}
                patient={patient}
                treatmentNote={treatmentNote}
                addedTasks={addedTasks}
                onTasksChange={handleTasksChange}
                onSendToReceptionist={handleSendToReceptionist}
                keywordsData={getKeywordsFromData()}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ReviewNote;
