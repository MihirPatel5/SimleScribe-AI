/**
 * Utility functions for generating digital signatures for treatment notes
 */

/**
 * Generates a digital signature block for treatment notes
 * @param {Object} user - User object containing user information
 * @param {Object} workplace - Workplace object containing workplace information
 * @param {string} selectedAssistant - Selected assistant name (optional)
 * @returns {string} Formatted digital signature
 */
export const generateDigitalSignature = (
  user,
  workplace,
  selectedAssistant = null,
) => {
  const now = new Date();

  // Format date as DD/MM/YYYY
  const date = now.toLocaleDateString("en-AU", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });

  // Format time as HH:MM AM/PM
  const time = now.toLocaleTimeString("en-AU", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });

  // Get user name and workplace name
  const userName = user?.full_name || user?.username || "Unknown User";
  const workplaceName = workplace?.name || "Unknown Workplace";

  // Determine assistant name to use
  let assistantName = userName; // Default to user name

  if (selectedAssistant) {
    // Use the selected assistant name
    assistantName = selectedAssistant;
  } else if (workplace?.assistants && workplace.assistants.length > 0) {
    // If no specific assistant selected but workplace has assistants, use the first one
    assistantName = workplace.assistants[0].name;
  }

  // Generate the signature block
  const signature = `

ASSISTANT: ${assistantName}
DIGITALLY SIGNED: Dr. ${userName}, ${workplaceName}
Date and Time of Note Completion: ${date}, ${time}`;

  return signature;
};

/**
 * Adds digital signature to treatment note content
 * @param {string} noteContent - Original note content
 * @param {Object} user - User object
 * @param {Object} workplace - Workplace object
 * @param {string} selectedAssistant - Selected assistant name (optional)
 * @returns {string} Note content with digital signature
 */
export const addDigitalSignatureToNote = (
  noteContent,
  user,
  workplace,
  selectedAssistant = null,
) => {
  if (!noteContent) return "";

  const signature = generateDigitalSignature(
    user,
    workplace,
    selectedAssistant,
  );

  // Check if signature already exists to avoid duplicates
  if (noteContent.includes("DIGITALLY SIGNED:")) {
    // Remove existing signature and add new one
    const signatureIndex = noteContent.lastIndexOf("\n\nASSISTANT:");
    if (signatureIndex !== -1) {
      noteContent = noteContent.substring(0, signatureIndex);
    }
  }

  return noteContent + signature;
};

/**
 * Removes digital signature from treatment note content
 * @param {string} noteContent - Note content with signature
 * @returns {string} Note content without signature
 */
export const removeDigitalSignatureFromNote = (noteContent) => {
  if (!noteContent) return "";

  const signatureIndex = noteContent.lastIndexOf("\n\nASSISTANT:");
  if (signatureIndex !== -1) {
    return noteContent.substring(0, signatureIndex);
  }

  return noteContent;
};

/**
 * Inserts new content above the digital signature
 * @param {string} noteContent - Current note content with signature
 * @param {string} newContent - New content to insert
 * @returns {string} Updated note content
 */
export const insertContentAboveSignature = (noteContent, newContent) => {
  if (!noteContent) return newContent;

  const signatureIndex = noteContent.lastIndexOf("\n\nASSISTANT:");
  if (signatureIndex !== -1) {
    // Insert new content before the signature
    const beforeSignature = noteContent.substring(0, signatureIndex);
    const signature = noteContent.substring(signatureIndex);
    return beforeSignature + "\n\n" + newContent + signature;
  }

  // No signature found, just append
  return noteContent + "\n\n" + newContent;
};
