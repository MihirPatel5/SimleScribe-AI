import React, { useState, useEffect } from "react";
import { Users, X } from "lucide-react";
import { toast } from "react-toastify";
import { getCareCallInstructions, sendReceptionistEmail } from "../../api";
import CustomDropdown from "../common/CustomDropdown";

const ReceptionistTasksPanel = ({
  workplace,
  patient,
  treatmentNote,
  addedTasks = [],
  onTasksChange,
  onSendToReceptionist,
  keywordsData = [],
}) => {
  const [emailClinicalNote, setEmailClinicalNote] = useState(false);
  const [emailCareCallInstructions, setEmailCareCallInstructions] =
    useState(false);
  const [selectedTask, setSelectedTask] = useState("");
  const [availableTasks, setAvailableTasks] = useState([]);
  const [isLoadingTasks, setIsLoadingTasks] = useState(false);

  useEffect(() => {
    fetchTasks();
  }, [workplace?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const fetchTasks = async () => {
    if (!workplace?.id) return;

    setIsLoadingTasks(true);
    try {
      const response = await getCareCallInstructions(workplace.id, 1, 100);
      setAvailableTasks(response.data.results || response.data || []);
    } catch (error) {
      console.error("Failed to fetch care call instructions:", error);
      toast.error("Failed to load receptionist tasks");
    } finally {
      setIsLoadingTasks(false);
    }
  };

  const handleAddTask = () => {
    if (!selectedTask) {
      toast.warn("Please select a task to add.");
      return;
    }

    const taskToAdd = availableTasks.find(
      (task) => task.id.toString() === selectedTask,
    );

    if (!taskToAdd) {
      toast.error("Selected task not found.");
      return;
    }

    // Check if already added
    if (addedTasks.some((task) => task.id === taskToAdd.id)) {
      toast.warn("This task is already added.");
      return;
    }

    const updatedTasks = [...addedTasks, taskToAdd];
    onTasksChange(updatedTasks);
    setSelectedTask("");
    toast.success("Task added successfully!");
  };

  const handleRemoveTask = (taskId) => {
    const updatedTasks = addedTasks.filter((task) => task.id !== taskId);
    onTasksChange(updatedTasks);
    toast.success("Task removed successfully!");
  };

  const handleSendToReceptionist = async () => {
    const selectedOptions = {
      emailClinicalNote,
      emailCareCallInstructions,
      tasks: addedTasks,
    };

    // Require at least one email option to be selected
    if (!emailClinicalNote && !emailCareCallInstructions) {
      toast.warn(
        "Please select at least one email option (Clinical Note or Care Call Instructions).",
      );
      return;
    }

    // If Care Call Instructions is selected, require at least one task
    if (emailCareCallInstructions && addedTasks.length === 0) {
      toast.warn(
        "Please add at least one Care Call Instruction or uncheck the option.",
      );
      return;
    }

    if (!patient?.id || !workplace?.id) {
      toast.error("Patient or workplace information is missing.");
      return;
    }

    try {
      const treatmentNoteContent =
        typeof treatmentNote === "string"
          ? treatmentNote
          : treatmentNote?.treatment_note ||
            treatmentNote?.data?.treatment_note ||
            "";

      // Process keywords data for API payload (same logic as patient email)
      const keyword_selections = {};
      const text_inputs = {};

      if (keywordsData && keywordsData.length > 0) {
        keywordsData.forEach((item) => {
          if (
            item.sectionTitle &&
            item.selectedOptions &&
            item.selectedOptions.length > 0
          ) {
            keyword_selections[item.sectionTitle] = item.selectedOptions;
          }

          if (item.sectionTitle === "TEXT INPUTS" && item.textInputs) {
            Object.assign(text_inputs, item.textInputs);
          }
        });
        console.log("DEBUG: Processed keyword_selections:", keyword_selections);
        console.log("DEBUG: Processed text_inputs:", text_inputs);
      } else {
        console.log("DEBUG: No keywords data available for receptionist email");
      }

      const payload = {
        workplace_id: workplace.id,
        patient_id: patient.id,
        treatment_note: treatmentNoteContent,
        care_call_instruction_ids: addedTasks.map((task) => task.id),
        email_clinical_note: emailClinicalNote,
        email_care_call_instructions: emailCareCallInstructions,
        keyword_selections: keyword_selections,
        text_inputs: text_inputs,
      };

      await sendReceptionistEmail(payload);
      toast.success("Receptionist notification sent successfully!");

      // Call the original callback for any additional handling
      onSendToReceptionist(selectedOptions);
    } catch (error) {
      console.error("Failed to send to receptionist:", error);
      toast.error("Failed to send notification to receptionist.");
    }
  };

  return (
    <div className="bg-white rounded-lg border border-gray-200 p-4">
      <div className="flex items-center gap-2 mb-6">
        <Users className="w-5 h-5 text-teal-500" />
        <h3 className="text-lg font-semibold text-gray-900">
          For Receptionist
        </h3>
      </div>

      {/* Email Options */}
      <div className="space-y-4 mb-8">
        <label className="flex items-center gap-3">
          <input
            type="checkbox"
            checked={emailClinicalNote}
            onChange={(e) => setEmailClinicalNote(e.target.checked)}
            className="w-4 h-4 text-teal-600 border-gray-300 rounded focus:ring-teal-500"
          />
          <span className="text-gray-700 text-sm font-medium">
            Note, Info & Care Guides
          </span>
        </label>

        <label className="flex items-center gap-3">
          <input
            type="checkbox"
            checked={emailCareCallInstructions}
            onChange={(e) => setEmailCareCallInstructions(e.target.checked)}
            className="w-4 h-4 text-teal-600 border-gray-300 rounded focus:ring-teal-500"
          />
          <span className="text-gray-700 text-sm font-medium">
            Patient Follow-Up Instructions
          </span>
        </label>
      </div>

      {/* Task Selection */}
      <div className="mb-6">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="w-full sm:flex-1 min-w-0">
            <CustomDropdown
              value={selectedTask}
              onChange={(val) => setSelectedTask(val)}
              options={availableTasks
                .filter(
                  (task) => !addedTasks.some((added) => added.id === task.id),
                )
                .map((task) => ({
                  value: task.id.toString(),
                  label: task.title || task.name,
                }))}
              placeholder={
                isLoadingTasks
                  ? "Loading tasks..."
                  : "Select Follow-Up Instructions"
              }
              disabled={isLoadingTasks}
              showSearch
              className="w-full"
              dropdownClassName="min-w-[200px]"
            />
          </div>
          <button
            onClick={handleAddTask}
            disabled={!selectedTask || isLoadingTasks}
            className="bg-teal-500 hover:bg-teal-600 disabled:bg-gray-300 text-white font-medium py-3 px-4 sm:px-6 rounded-lg transition-colors text-sm whitespace-nowrap w-full sm:w-auto"
          >
            Add
          </button>
        </div>
      </div>

      {/* Selected Tasks */}
      <div className="mb-6">
        <p className="text-sm font-medium text-gray-700 mb-2">
          Selected Patient Follow-Up Instructions:
        </p>
        {addedTasks.length === 0 ? (
          <div className="text-sm text-gray-500 bg-gray-50 border border-gray-200 rounded-lg px-3 py-2">
            No tasks selected
          </div>
        ) : (
          <div
            className="space-y-2 max-h-32 overflow-y-auto pr-2"
            style={{
              scrollbarWidth: "thin",
              scrollbarColor: "#CBD5E0 #F7FAFC",
            }}
          >
            {addedTasks.map((task) => (
              <div
                key={task.id}
                className="flex items-center justify-between bg-gray-50 border border-gray-200 rounded-lg p-2"
              >
                <span className="text-gray-800 text-sm font-medium">
                  {task.title || task.name}
                </span>
                <button
                  onClick={() => handleRemoveTask(task.id)}
                  className="text-gray-600 hover:text-gray-800 p-1"
                  aria-label="Remove task"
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
        onClick={handleSendToReceptionist}
        className="w-full bg-teal-500 hover:bg-teal-600 text-white font-medium py-3 px-4 rounded-lg transition-colors flex items-center justify-center gap-2"
      >
        <Users className="w-4 h-4" />
        Email to Receptionist
      </button>
    </div>
  );
};

export default ReceptionistTasksPanel;
