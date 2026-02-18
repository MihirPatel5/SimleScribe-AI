import React, { useState, useEffect } from "react";
import { toast } from "react-toastify";
import {
  addDigitalSignatureToNote,
  removeDigitalSignatureFromNote,
} from "../../utils/digitalSignature";

const TreatmentNoteSection = ({
  treatmentNote,
  onEditNote,
  user,
  workplace,
  selectedInfoSheets = [],
}) => {
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editedContent, setEditedContent] = useState("");
  const [noteWithSignature, setNoteWithSignature] = useState("");
  const [selectedAssistant, setSelectedAssistant] = useState("");

  // Initialize selected assistant when workplace changes
  useEffect(() => {
    if (workplace?.assistants && workplace.assistants.length > 0) {
      // Auto-select the first assistant if none is selected
      if (!selectedAssistant) {
        setSelectedAssistant(workplace.assistants[0].name);
      }
    }
  }, [workplace, selectedAssistant]);

  // Add digital signature to the note when treatmentNote, user, workplace, or selectedAssistant changes
  useEffect(() => {
    const noteContent =
      typeof treatmentNote === "string"
        ? treatmentNote
        : treatmentNote?.treatment_note ||
          treatmentNote?.data?.treatment_note ||
          "";

    if (noteContent && user && workplace) {
      const signedNote = addDigitalSignatureToNote(
        noteContent,
        user,
        workplace,
        selectedAssistant,
      );
      setNoteWithSignature(signedNote);
    } else {
      setNoteWithSignature(noteContent);
    }
  }, [treatmentNote, user, workplace, selectedAssistant]);

  const handleCopyNote = () => {
    const baseNoteContent =
      noteWithSignature ||
      (typeof treatmentNote === "string"
        ? treatmentNote
        : treatmentNote?.treatment_note ||
          treatmentNote?.data?.treatment_note ||
          "");

    // Append selected info/post-op instruction sheets to the copied text
    let noteContent = baseNoteContent;

    if (selectedInfoSheets && selectedInfoSheets.length > 0) {
      const header = "Selected Info Sheet(s)";
      const items = selectedInfoSheets
        .map((sheet) => sheet.title || sheet.name || "(Untitled Info Sheet)")
        .join("\n- ");

      const infoBlock = `\n\n${header}\n- ${items}`;

      // Only add if not already present in the note content
      if (!baseNoteContent.includes(header)) {
        // Try to insert above the digital signature section if present
        const signatureMarker = "ASSISTANT:";
        const signatureIndex = baseNoteContent.indexOf(signatureMarker);

        if (signatureIndex !== -1) {
          // Find the start of the signature section paragraph
          const beforeSignature = baseNoteContent
            .slice(0, signatureIndex)
            .trimEnd();
          const signatureAndAfter = baseNoteContent.slice(signatureIndex);

          noteContent = `${beforeSignature}${infoBlock}\n\n${signatureAndAfter}`;
        } else {
          // Fallback: append at the end
          noteContent = `${baseNoteContent}${infoBlock}`;
        }
      }
    }

    if (noteContent) {
      navigator.clipboard
        .writeText(noteContent)
        .then(() => {
          toast.success("Note copied to clipboard!");
        })
        .catch((err) => {
          console.error("Failed to copy note: ", err);
          toast.error("Failed to copy note.");
        });
    } else {
      toast.warn("There is no note content to copy.");
    }
  };

  const handleEditClick = () => {
    const noteContent =
      typeof treatmentNote === "string"
        ? treatmentNote
        : treatmentNote?.treatment_note ||
          treatmentNote?.data?.treatment_note ||
          "";
    // Remove signature for editing, user will see clean content
    const contentWithoutSignature = removeDigitalSignatureFromNote(noteContent);
    setEditedContent(contentWithoutSignature);
    setIsEditModalOpen(true);
  };

  const handleSaveEdit = () => {
    onEditNote(editedContent);
    setIsEditModalOpen(false);
    toast.success("Note updated successfully!");
  };

  const handleCancelEdit = () => {
    setIsEditModalOpen(false);
    setEditedContent("");
  };

  const renderNoteContent = () => {
    const noteContent =
      noteWithSignature ||
      (typeof treatmentNote === "string"
        ? treatmentNote
        : treatmentNote?.treatment_note ||
          treatmentNote?.data?.treatment_note ||
          "");

    if (!noteContent) {
      return <p className="text-gray-500">No note content available.</p>;
    }

    // Split content into sections and format
    const sections = noteContent.split("\n\n");

    // Find the first section that contains the digital signature header
    const firstSignatureIndex = sections.findIndex((section) =>
      section.trim().startsWith("ASSISTANT:"),
    );

    return (
      <div className="space-y-4">
        {sections.map((section, index) => {
          if (!section.trim()) return null;

          const lines = section.split("\n");
          const title = lines[0];
          const content = lines.slice(1);

          // Check if this is the digital signature section
          const isDigitalSignature = title.startsWith("ASSISTANT:");

          // Check if this looks like a section header (all caps or starts with specific patterns)
          // Heuristic: treat as header if
          // 1) it matches our uppercase pattern OR
          // 2) it is followed by bullet-style lines (starts with • or -)
          const bulletLike =
            content.length > 0 &&
            (content[0].trim().startsWith("•") ||
              content[0].trim().startsWith("-"));

          const isSectionHeader =
            title.match(/^[-A-Z0-9\s&()/]+$/) || // e.g. PATIENT CATEGORY, SIGNIFICANT MEDICAL/MEDICATION
            bulletLike || // Title-case headers immediately followed by bullets
            title.includes("INJECTION") ||
            title.includes("ANAESTHETIC") ||
            title.includes("DELIVERY") ||
            title.includes("RISKS");

          return (
            <div key={index} className="mb-4">
              {isDigitalSignature ? (
                <>
                  {selectedInfoSheets &&
                    selectedInfoSheets.length > 0 &&
                    index === firstSignatureIndex && (
                      <div className="mb-4 pt-3 border-t border-gray-300">
                        <h3 className="font-semibold text-gray-900 mb-2">
                          Selected Info Sheet(s)
                        </h3>
                        <ul className="list-disc list-inside space-y-1 text-gray-700">
                          {selectedInfoSheets.map((sheet) => (
                            <li key={sheet.id}>
                              {sheet.title ||
                                sheet.name ||
                                "(Untitled Info Sheet)"}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                  {/* Special formatting for digital signature section */}
                  <div className="border-t border-gray-300 pt-4 mt-6">
                    <div className="space-y-1">
                      <p className="text-gray-900">
                        <span className="font-bold">ASSISTANT:</span>{" "}
                        {title.replace("ASSISTANT:", "").trim()}
                      </p>
                      {content.map((line, lineIndex) => {
                        if (!line.trim()) return null;

                        // Handle DIGITALLY SIGNED line
                        if (line.startsWith("DIGITALLY SIGNED:")) {
                          const value = line
                            .replace("DIGITALLY SIGNED:", "")
                            .trim();
                          return (
                            <p key={lineIndex} className="text-gray-900">
                              <span className="font-bold">
                                DIGITALLY SIGNED:
                              </span>{" "}
                              {value}
                            </p>
                          );
                        }

                        // Handle Date and Time line
                        if (
                          line.startsWith("Date and Time of Note Completion:")
                        ) {
                          const value = line
                            .replace("Date and Time of Note Completion:", "")
                            .trim();
                          return (
                            <p key={lineIndex} className="text-gray-900">
                              <span className="font-bold">
                                Date and Time of Note Completion:
                              </span>{" "}
                              {value}
                            </p>
                          );
                        }

                        // Default case for any other lines
                        return (
                          <p key={lineIndex} className="text-gray-900">
                            {line}
                          </p>
                        );
                      })}
                    </div>
                  </div>
                </>
              ) : isSectionHeader ? (
                <>
                  <h3 className="font-semibold text-gray-900 mb-2">{title}</h3>
                  <div className="ml-4 space-y-1">
                    {content.map((line, lineIndex) => {
                      if (!line.trim()) return null;
                      return (
                        <div key={lineIndex} className="block">
                          {line.startsWith("•") || line.startsWith("-") ? (
                            <p className="text-gray-700">{line}</p>
                          ) : (
                            <p className="text-gray-700">• {line}</p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </>
              ) : (
                <p className="text-gray-700 whitespace-pre-wrap">{section}</p>
              )}
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <>
      <div className="bg-gray-50 rounded-lg border border-gray-200 mb-4">
        <div className="p-2">
          <div className="flex justify-between items-start mb-4">
            <div>
              <h2 className="text-lg font-semibold text-gray-900 mb-1">
                Treatment Note
              </h2>
              <p className="text-sm text-gray-500">
                Default products are highlighted. Click on a product to see
                alternatives.
              </p>
            </div>
            <div className="flex flex-wrap gap-2 w-full sm:w-auto">
              <button
                onClick={handleCopyNote}
                className="bg-blue-500 hover:bg-blue-600 text-white font-medium py-2 px-4 rounded text-sm transition-colors"
              >
                Copy Note
              </button>
              <button
                onClick={handleEditClick}
                className="border border-gray-300 hover:border-gray-400 text-gray-700 font-medium py-2 px-4 rounded text-sm transition-colors"
              >
                Edit Note
              </button>
            </div>
          </div>

          <div
            className="bg-gray-50 rounded p-4 text-sm text-gray-800 leading-relaxed max-h-96 overflow-y-auto"
            style={{
              scrollbarWidth: "thin",
              scrollbarColor: "#CBD5E0 #F7FAFC",
              whiteSpace: "pre-wrap", // Preserve newlines and spaces
            }}
          >
            {renderNoteContent()}
          </div>
        </div>
      </div>

      {/* Edit Note Modal */}
      {isEditModalOpen && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex justify-center items-center z-50">
          <div className="bg-white rounded-lg shadow-2xl p-8 w-full max-w-4xl max-h-[80vh] overflow-y-auto">
            <h2 className="text-2xl font-bold text-gray-800 mb-4">
              Edit Treatment Note
            </h2>
            <textarea
              value={editedContent}
              onChange={(e) => setEditedContent(e.target.value)}
              className="w-full h-96 p-4 border border-gray-300 rounded-lg shadow-sm bg-white resize-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              placeholder="Enter your treatment note content..."
            />
            <div className="flex justify-end gap-4 mt-6">
              <button
                onClick={handleCancelEdit}
                className="font-semibold text-gray-600 hover:text-gray-800 py-2 px-4 rounded-lg"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveEdit}
                className="bg-blue-500 hover:bg-blue-600 text-white font-bold py-2 px-4 rounded-lg shadow-sm"
              >
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default TreatmentNoteSection;
