import React, { useMemo, useRef, useState } from "react";
import { X } from "lucide-react";
import InteractiveToothChart from "../tooth-chart/InteractiveToothChart";
import KeywordSurfaceOnlyModal from "./KeywordSurfaceOnlyModal";

const getToothTypeFromNumber = (toothNumber) => {
  if (!toothNumber) return null;
  const pos = toothNumber % 10;
  if (pos >= 1 && pos <= 3) return "anterior";
  if (pos >= 4 && pos <= 5) return "premolar";
  return "molar";
};

const KeywordToothSurfaceModal = ({ isOpen, onClose, onComplete }) => {
  const [selectedTooth, setSelectedTooth] = useState(null);
  const [error, setError] = useState("");
  const surfacesRef = useRef([]);
  const [showSurfaceModal, setShowSurfaceModal] = useState(false);

  const toothType = useMemo(
    () => getToothTypeFromNumber(selectedTooth),
    [selectedTooth],
  );

  // Reset state when modal opens
  React.useEffect(() => {
    if (isOpen) {
      setSelectedTooth(null);
      surfacesRef.current = [];
      setError("");
      setShowSurfaceModal(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleToothSelectionChange = (teeth) => {
    const toothNumber = teeth && teeth.length > 0 ? teeth[0] : null;
    setSelectedTooth(toothNumber);
    surfacesRef.current = [];
    setError("");

    if (toothNumber) {
      setShowSurfaceModal(true);
    }
  };

  const handleCancel = () => {
    setSelectedTooth(null);
    surfacesRef.current = [];
    setError("");
    onClose();
  };

  const handleSurfaceModalSave = (surfaces) => {
    const selectedSurfaces = Array.isArray(surfaces)
      ? surfaces
      : surfacesRef.current || [];

    if (!selectedSurfaces || selectedSurfaces.length === 0) {
      setError("Please select at least one surface.");
      setShowSurfaceModal(false);
      return;
    }

    if (onComplete) {
      onComplete({ toothNumber: selectedTooth, surfaces: selectedSurfaces });
    }

    setShowSurfaceModal(false);
    setSelectedTooth(null);
    surfacesRef.current = [];
    setError("");
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-3">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b">
          <h2 className="text-lg font-semibold text-gray-800">
            Tooth &amp; Surface Selection
          </h2>
          <button
            onClick={handleCancel}
            className="text-gray-500 hover:text-gray-700 transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          <div className="bg-gray-50 rounded-lg p-3 space-y-3">
            <p className="text-sm text-gray-700 font-medium">
              1. Select a single tooth
            </p>
            <InteractiveToothChart
              selectedTeeth={selectedTooth ? [selectedTooth] : []}
              onToothSelectionChange={handleToothSelectionChange}
              singleSelect={true}
              showMixedDentition={true}
              disabled={false}
              showSelectedDisplay={true}
            />
          </div>

          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-md px-3 py-2">
              {error}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end px-4 py-3 border-t bg-gray-50">
          <button
            onClick={handleCancel}
            className="px-4 py-2 text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50 transition-colors"
          >
            Cancel
          </button>
        </div>
      </div>

      <KeywordSurfaceOnlyModal
        isOpen={showSurfaceModal}
        toothType={toothType}
        onCancel={() => setShowSurfaceModal(false)}
        onSave={handleSurfaceModalSave}
      />
    </div>
  );
};

export default KeywordToothSurfaceModal;
