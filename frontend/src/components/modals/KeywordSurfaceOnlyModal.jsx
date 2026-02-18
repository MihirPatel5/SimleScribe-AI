import React, { useMemo } from "react";
import { X } from "lucide-react";
import AnteriorSurfaceSelector from "../tooth-chart/AnteriorSurfaceSelector";
import PremolarSurfaceSelector from "../tooth-chart/PremolarSurfaceSelector";
import MolarSurfaceSelector from "../tooth-chart/MolarSurfaceSelector";

const KeywordSurfaceOnlyModal = ({ isOpen, toothType, onCancel, onSave }) => {
  const [selectedSurfaces, setSelectedSurfaces] = React.useState([]);

  // Reset surfaces when modal opens
  React.useEffect(() => {
    if (isOpen) {
      setSelectedSurfaces([]);
    }
  }, [isOpen]);

  const handleSurfaceChange = (surfaces) => {
    setSelectedSurfaces(Array.isArray(surfaces) ? surfaces : []);
  };

  const handleClear = () => {
    setSelectedSurfaces([]);
  };

  const handleSaveClick = () => {
    if (!selectedSurfaces.length) {
      // Don't save if no surfaces selected
      return;
    }
    onSave(selectedSurfaces);
  };

  const hasSelectedSurfaces = selectedSurfaces.length > 0;

  const selector = useMemo(() => {
    if (!toothType) {
      return (
        <p className="text-xs text-gray-500">
          Select a tooth first, then choose its surfaces here.
        </p>
      );
    }
    if (toothType === "anterior") {
      return (
        <AnteriorSurfaceSelector
          value={selectedSurfaces}
          onChange={handleSurfaceChange}
        />
      );
    }
    if (toothType === "premolar") {
      return (
        <PremolarSurfaceSelector
          value={selectedSurfaces}
          onChange={handleSurfaceChange}
        />
      );
    }
    return (
      <MolarSurfaceSelector
        value={selectedSurfaces}
        onChange={handleSurfaceChange}
      />
    );
  }, [toothType, selectedSurfaces]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/40 z-[60] flex items-center justify-center p-3">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b">
          <h2 className="text-lg font-semibold text-gray-800">
            Select Tooth Surfaces
          </h2>
          <button
            onClick={onCancel}
            className="text-gray-500 hover:text-gray-700 transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          <div className="bg-gray-50 rounded-lg p-3 space-y-3">{selector}</div>
        </div>

        <div className="flex items-center justify-between px-4 py-3 border-t bg-gray-50">
          <button
            onClick={handleClear}
            className="px-4 py-2 text-red-600 bg-white border border-red-300 rounded-md hover:bg-red-50 transition-colors"
          >
            Clear
          </button>
          <div className="flex items-center gap-2">
            <button
              onClick={onCancel}
              className="px-4 py-2 text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50 transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={handleSaveClick}
              disabled={!hasSelectedSurfaces}
              className={`px-4 py-2 rounded-md transition-colors ${
                hasSelectedSurfaces
                  ? "bg-emerald-600 text-white hover:bg-emerald-700"
                  : "bg-gray-300 text-gray-500 cursor-not-allowed"
              }`}
            >
              Save
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default KeywordSurfaceOnlyModal;
