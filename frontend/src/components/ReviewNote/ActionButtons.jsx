import React, { useState } from "react";
import { Plus, Archive, Trash2 } from "lucide-react";
import { toast } from "react-toastify";
import ConfirmDialog from "../common/ConfirmDialog";

const ActionButtons = ({
  onDiscard,
  onAddProcedure,
  onArchiveAsPDF,
  isArchiving = false,
  isUnassigned = false,
}) => {
  const [isAddProcedureModalOpen, setIsAddProcedureModalOpen] = useState(false);
  const [newProcedureNote, setNewProcedureNote] = useState("");
  const [isDiscardConfirmOpen, setIsDiscardConfirmOpen] = useState(false);

  const handleDiscard = () => {
    setIsDiscardConfirmOpen(true);
  };

  const handleConfirmDiscard = () => {
    setIsDiscardConfirmOpen(false);
    onDiscard();
    toast.success("Note discarded successfully!");
  };

  const handleCancelDiscard = () => {
    setIsDiscardConfirmOpen(false);
  };

  const handleAddProcedure = () => {
    setIsAddProcedureModalOpen(true);
  };

  const handleSaveProcedure = () => {
    if (!newProcedureNote.trim()) {
      toast.warn("Please enter procedure details.");
      return;
    }

    onAddProcedure(newProcedureNote.trim());
    setNewProcedureNote("");
    setIsAddProcedureModalOpen(false);
    toast.success("Procedure added successfully!");
  };

  const handleCancelProcedure = () => {
    setNewProcedureNote("");
    setIsAddProcedureModalOpen(false);
  };

  const handleArchiveAsPDF = () => {
    onArchiveAsPDF();
  };

  return (
    <>
      <div className="flex flex-wrap justify-end gap-3 mt-6">
        <button
          onClick={handleDiscard}
          className="flex items-center gap-2 px-6 py-3 border border-gray-300 text-gray-700 font-medium rounded-lg hover:border-gray-400 hover:bg-gray-50 transition-colors text-sm"
        >
          Discard
        </button>

        <button
          onClick={handleAddProcedure}
          className="flex items-center gap-2 px-6 py-3 border border-gray-300 text-gray-700 font-medium rounded-lg hover:border-gray-400 hover:bg-gray-50 transition-colors text-sm"
        >
          Add Procedure
        </button>

        {/* Hide Archive button for unassigned notes (no patient to save to) */}
        {!isUnassigned && (
          <button
            onClick={handleArchiveAsPDF}
            disabled={isArchiving}
            className="flex items-center gap-2 px-6 py-3 bg-green-500 hover:bg-green-600 disabled:bg-green-300 text-white font-medium rounded-lg transition-colors text-sm"
          >
            {isArchiving ? "Archiving..." : "Archive Note as PDF"}
          </button>
        )}
      </div>

      {/* Add Procedure Modal */}
      {isAddProcedureModalOpen && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex justify-center items-center z-50">
          <div className="bg-white rounded-lg shadow-2xl p-8 w-full max-w-2xl">
            <h2 className="text-2xl font-bold text-gray-800 mb-4">
              Add Additional Procedure
            </h2>
            <p className="text-gray-600 mb-4">
              Enter details for the additional procedure to be added to the
              treatment note.
            </p>
            <textarea
              value={newProcedureNote}
              onChange={(e) => setNewProcedureNote(e.target.value)}
              className="w-full h-32 p-4 border border-gray-300 rounded-lg shadow-sm bg-white resize-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              placeholder="Enter procedure details..."
            />
            <div className="flex justify-end gap-4 mt-6">
              <button
                onClick={handleCancelProcedure}
                className="font-semibold text-gray-600 hover:text-gray-800 py-2 px-4 rounded-lg"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveProcedure}
                className="bg-blue-500 hover:bg-blue-600 text-white font-bold py-2 px-4 rounded-lg shadow-sm"
              >
                Add Procedure
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Discard Confirmation Dialog */}
      <ConfirmDialog
        isOpen={isDiscardConfirmOpen}
        onClose={handleCancelDiscard}
        onConfirm={handleConfirmDiscard}
        title="Discard Note"
        message="Are you sure you want to discard this note? This action cannot be undone."
        confirmText="Discard"
        cancelText="Cancel"
        type="danger"
      />
    </>
  );
};

export default ActionButtons;
