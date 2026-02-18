import React, { useState, useEffect } from "react";
import { User, X } from "lucide-react";
import { toast } from "react-toastify";
import { getPostOpInstructions } from "../../api";
import EmailUnassignedNoteModal from "../modals/EmailUnassignedNoteModal";
import CustomDropdown from "../common/CustomDropdown";

const PatientInstructionsPanel = ({
  workplace,
  addedInstructions = [],
  onInstructionsChange,
  onSendToPatient,
  isUnassigned = false,
  preferredPostOpIds = [],
}) => {
  const [emailPostOp, setEmailPostOp] = useState(false);
  const [emailClinicalNote, setEmailClinicalNote] = useState(false);
  const [selectedInstruction, setSelectedInstruction] = useState("");
  const [availableInstructions, setAvailableInstructions] = useState([]);
  const [isLoadingInstructions, setIsLoadingInstructions] = useState(false);
  const [sortedInstructions, setSortedInstructions] = useState([]);

  // Modal state for unassigned notes
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSending, setIsSending] = useState(false);

  useEffect(() => {
    fetchInstructions();
  }, [workplace?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!availableInstructions || availableInstructions.length === 0) {
      setSortedInstructions([]);
      return;
    }

    if (!preferredPostOpIds || preferredPostOpIds.length === 0) {
      setSortedInstructions(availableInstructions);
      return;
    }

    const preferredSet = new Set(preferredPostOpIds.map((id) => Number(id)));

    const preferred = [];
    const others = [];

    availableInstructions.forEach((inst) => {
      if (preferredSet.has(Number(inst.id))) {
        preferred.push(inst);
      } else {
        others.push(inst);
      }
    });

    setSortedInstructions([...preferred, ...others]);
  }, [availableInstructions, preferredPostOpIds]);

  const fetchInstructions = async () => {
    if (!workplace?.id) return;

    setIsLoadingInstructions(true);
    try {
      const response = await getPostOpInstructions(workplace.id, 1, 100);
      setAvailableInstructions(response.data.results || response.data || []);
    } catch (error) {
      console.error("Failed to fetch post-op instructions:", error);
      toast.error("Failed to load instructions");
    } finally {
      setIsLoadingInstructions(false);
    }
  };

  const handleAddInstruction = () => {
    if (!selectedInstruction) {
      toast.warn("Please select an instruction to add.");
      return;
    }

    const instructionToAdd = availableInstructions.find(
      (inst) => inst.id.toString() === selectedInstruction,
    );

    if (!instructionToAdd) {
      toast.error("Selected instruction not found.");
      return;
    }

    // Check if already added
    if (addedInstructions.some((inst) => inst.id === instructionToAdd.id)) {
      toast.warn("This instruction is already added.");
      return;
    }

    const updatedInstructions = [...addedInstructions, instructionToAdd];
    onInstructionsChange(updatedInstructions);
    setSelectedInstruction("");
    toast.success("Instruction added successfully!");
  };

  const handleRemoveInstruction = (instructionId) => {
    const updatedInstructions = addedInstructions.filter(
      (inst) => inst.id !== instructionId,
    );
    onInstructionsChange(updatedInstructions);
    toast.success("Instruction removed successfully!");
  };

  const handleSendToPatient = () => {
    // Require at least one option selected
    if (!emailPostOp && !emailClinicalNote) {
      toast.error(
        "Please select Clinical Note and/or Post-Operative Instructions.",
      );
      return;
    }

    // If Post-Op is selected, require at least one instruction added
    if (emailPostOp && addedInstructions.length === 0) {
      toast.error(
        "Please add at least one Post-Operative Instruction or uncheck the option.",
      );
      return;
    }

    // For unassigned notes, open modal to get patient details
    if (isUnassigned) {
      setIsModalOpen(true);
      return;
    }

    // For assigned notes, proceed directly
    const selectedOptions = {
      emailPostOp,
      emailClinicalNote,
      instructions: addedInstructions,
    };

    onSendToPatient(selectedOptions);
  };

  const handleModalSendEmail = async (patientDetails) => {
    setIsSending(true);

    const selectedOptions = {
      emailPostOp,
      emailClinicalNote,
      instructions: addedInstructions,
      // Include manual patient details for unassigned notes
      manualPatientName: patientDetails.manualPatientName,
      manualPatientId: patientDetails.manualPatientId,
      manualPatientEmail: patientDetails.manualPatientEmail,
      manualPatientYearOfBirth: patientDetails.manualPatientYearOfBirth,
    };

    try {
      await onSendToPatient(selectedOptions);
      setIsModalOpen(false);
    } catch (error) {
      // Error handling is done in parent component
      console.error("Failed to send email:", error);
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="bg-white rounded-lg border border-gray-200 p-4">
      <div className="flex items-center gap-2 mb-4">
        <User className="w-4 h-6 text-blue-500" />
        <h3 className="text-base font-semibold text-gray-900">For Patient</h3>
      </div>

      {/* Email Options */}
      <div className="space-y-3 mb-6">
        <label className="flex items-center gap-3">
          <input
            type="checkbox"
            checked={emailPostOp}
            onChange={(e) => setEmailPostOp(e.target.checked)}
            className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
          />
          <span className="text-gray-700 text-sm font-medium">
            Patient Information & Care Guides
          </span>
        </label>

        <label className="flex items-center gap-3">
          <input
            type="checkbox"
            checked={emailClinicalNote}
            onChange={(e) => setEmailClinicalNote(e.target.checked)}
            className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
          />
          <span className="text-gray-700 text-sm font-medium">
            Clinical Note
          </span>
        </label>
      </div>

      {/* Instruction Selection */}
      <div className="mb-6">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="w-full sm:flex-1 min-w-0">
            <CustomDropdown
              value={selectedInstruction}
              onChange={(val) => setSelectedInstruction(val)}
              options={sortedInstructions
                .filter(
                  (inst) =>
                    !addedInstructions.some((added) => added.id === inst.id),
                )
                .map((instruction) => ({
                  value: instruction.id.toString(),
                  label: instruction.title || instruction.name,
                }))}
              placeholder={
                isLoadingInstructions
                  ? "Loading instructions..."
                  : "Select Info & Care Guide"
              }
              disabled={isLoadingInstructions}
              showSearch
            />
          </div>
          <button
            onClick={handleAddInstruction}
            disabled={!selectedInstruction || isLoadingInstructions}
            className="bg-blue-500 hover:bg-blue-600 disabled:bg-gray-300 text-white font-medium py-3 px-6 rounded-lg transition-colors text-sm whitespace-nowrap flex-shrink-0 min-w-[80px]"
          >
            Add
          </button>
        </div>
      </div>

      {/* Selected Instructions */}
      <div className="mb-6">
        <p className="text-sm font-medium text-gray-700 mb-2">
          Selected Patient Info & Care Guides:
        </p>
        {addedInstructions.length === 0 ? (
          <div className="text-sm text-gray-500 bg-gray-50 border border-gray-200 rounded-lg px-3 py-2">
            No instructions selected
          </div>
        ) : (
          <div
            className="space-y-2 max-h-32 overflow-y-auto pr-2"
            style={{
              scrollbarWidth: "thin",
              scrollbarColor: "#CBD5E0 #F7FAFC",
            }}
          >
            {addedInstructions.map((instruction) => (
              <div
                key={instruction.id}
                className="flex items-center justify-between bg-gray-50 border border-gray-200 rounded-lg p-2"
              >
                <span className="text-gray-800 text-sm font-medium">
                  {instruction.title || instruction.name}
                </span>
                <button
                  onClick={() => handleRemoveInstruction(instruction.id)}
                  className="text-gray-600 hover:text-gray-800 p-1"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Send Button */}
      <button
        onClick={handleSendToPatient}
        className="w-full bg-blue-500 hover:bg-blue-600 text-white font-medium py-3 px-4 rounded-lg transition-colors flex items-center justify-center gap-2"
      >
        <User className="w-4 h-4" />
        Email to Patient
      </button>

      {/* Modal for Unassigned Notes */}
      <EmailUnassignedNoteModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSendEmail={handleModalSendEmail}
        isLoading={isSending}
        // When only Patient Information & Care Guides is selected (and
        // Clinical Note is not), use the simplified modal variant.
        isInfoSheetsOnly={emailPostOp && !emailClinicalNote}
        // Track when the Clinical Note checkbox is selected so the
        // modal can use the "Email Clinical Note/Care Guides" variant
        // with optional Patient ID.
        isClinicalNoteSelected={emailClinicalNote}
      />
    </div>
  );
};

export default PatientInstructionsPanel;
