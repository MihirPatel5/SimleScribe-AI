/**
 * Dental Chart Mapping Utilities
 * Converts FDI tooth numbers to client-required option IDs and formats
 */

// Mapping from FDI tooth numbers to client's required option IDs
// Based on your DSL document - correcting the mapping inconsistencies
export const toothToOptionIdMap = {
  // Permanent teeth - Upper Right (Q1)
  18: "UR8",
  17: "UR7",
  16: "UR6",
  15: "UR5",
  14: "UR4",
  13: "UR3",
  12: "UR2",
  11: "UR1",

  // Permanent teeth - Upper Left (Q2)
  21: "UL1",
  22: "UL2",
  23: "UL3",
  24: "UL4",
  25: "UL5",
  26: "UL6",
  27: "UL7",
  28: "UL8",

  // Permanent teeth - Lower Left (Q3)
  31: "LL1",
  32: "LL2",
  33: "LL3",
  34: "LL4",
  35: "LL5",
  36: "LL6",
  37: "LL7",
  38: "LL8",

  // Permanent teeth - Lower Right (Q4)
  41: "LR1",
  42: "LR2",
  43: "LR3",
  44: "LR4",
  45: "LR5",
  46: "LR6",
  47: "LR7",
  48: "LR8",

  // Deciduous teeth - Upper Right (Q5)
  51: "URA",
  52: "URB",
  53: "URC",
  54: "URD",
  55: "URE",

  // Deciduous teeth - Upper Left (Q6)
  61: "ULA",
  62: "ULB",
  63: "ULC",
  64: "ULD",
  65: "ULE",

  // Deciduous teeth - Lower Left (Q7)
  71: "LLA",
  72: "LLB",
  73: "LLC",
  74: "LLD",
  75: "LLE",

  // Deciduous teeth - Lower Right (Q8)
  81: "LRA",
  82: "LRB",
  83: "LRC",
  84: "LRD",
  85: "LRE",
};

/**
 * Get option ID for a tooth number
 * @param {number} toothNumber - FDI tooth number
 * @returns {string} - Option ID (e.g., "UR8", "UL1")
 */
export const getToothOptionId = (toothNumber) => {
  return toothToOptionIdMap[toothNumber] || `T${toothNumber}`;
};

/**
 * Get tooth display name for DSL
 * @param {number} toothNumber - FDI tooth number
 * @returns {string} - Display name (e.g., "Tooth #18")
 */
export const getToothDisplayName = (toothNumber) => {
  return `Tooth #${toothNumber}`;
};

/**
 * Generate DSL for multi-select dental chart (standalone OPTION_IF blocks)
 * @param {Array<number>} selectedTeeth - Array of FDI tooth numbers
 * @returns {string} - Generated DSL
 */
export const generateMultiSelectDentalChartDSL = (selectedTeeth = []) => {
  if (!selectedTeeth.length) {
    return "";
  }

  let dsl = "";

  // Sort teeth for consistent output
  const sortedTeeth = [...selectedTeeth].sort((a, b) => a - b);

  sortedTeeth.forEach((toothNumber) => {
    const displayName = getToothDisplayName(toothNumber);
    const optionId = getToothOptionId(toothNumber);

    dsl += `[OPTION_IF: "${displayName}", [OPTION_ID: "${optionId}"]]\n`;
    dsl += `[/OPTION_IF]\n`;
  });

  return dsl;
};

/**
 * Generate DSL for single-select dental chart (SELECT_ONE with OPTION_IF blocks)
 * @param {Array<number>} availableTeeth - Array of FDI tooth numbers to include as options
 * @returns {string} - Generated DSL
 */
export const generateSingleSelectDentalChartDSL = (availableTeeth = []) => {
  if (!availableTeeth.length) {
    return "";
  }

  let dsl = "[SELECT_ONE]\n";

  // Sort teeth for consistent output
  const sortedTeeth = [...availableTeeth].sort((a, b) => a - b);

  sortedTeeth.forEach((toothNumber) => {
    const displayName = getToothDisplayName(toothNumber);
    const optionId = getToothOptionId(toothNumber);

    dsl += `[OPTION_IF: "${displayName}", [OPTION_ID: "${optionId}"]]\n`;
    dsl += `[/OPTION_IF]\n`;
  });

  dsl += "[/SELECT_ONE]\n";

  return dsl;
};

/**
 * Get all permanent teeth numbers
 * @returns {Array<number>} - Array of permanent tooth FDI numbers
 */
export const getAllPermanentTeeth = () => {
  return [
    // Upper Right
    18, 17, 16, 15, 14, 13, 12, 11,
    // Upper Left
    21, 22, 23, 24, 25, 26, 27, 28,
    // Lower Left
    31, 32, 33, 34, 35, 36, 37, 38,
    // Lower Right
    41, 42, 43, 44, 45, 46, 47, 48,
  ];
};

/**
 * Get all deciduous teeth numbers
 * @returns {Array<number>} - Array of deciduous tooth FDI numbers
 */
export const getAllDeciduousTeeth = () => {
  return [
    // Upper Right
    51, 52, 53, 54, 55,
    // Upper Left
    61, 62, 63, 64, 65,
    // Lower Left
    71, 72, 73, 74, 75,
    // Lower Right
    81, 82, 83, 84, 85,
  ];
};

/**
 * Get all teeth numbers (permanent + deciduous)
 * @returns {Array<number>} - Array of all tooth FDI numbers
 */
export const getAllTeeth = () => {
  return [...getAllPermanentTeeth(), ...getAllDeciduousTeeth()];
};

// Determine basic tooth type (anterior, premolar, molar) from FDI number
const getToothTypeFromNumber = (toothNumber) => {
  if (!toothNumber) return null;
  const pos = toothNumber % 10;
  if (pos >= 1 && pos <= 3) return "anterior";
  if (pos >= 4 && pos <= 5) return "premolar";
  return "molar";
};

// Default surface sets for each tooth type – used when auto-attaching
// SURFACES metadata for single-select dental charts with surfaces enabled.
const ANTERIOR_SURFACES = [
  "labial",
  "lingual",
  "mesial",
  "distal",
  "incisal",
  "mesial corner",
  "distal corner",
  "labial root",
  "lingual root",
  "mesial root",
  "distal root",
];

const PREMOLAR_SURFACES = [
  "buccal",
  "buccal cusp",
  "mesial",
  "occlusal",
  "distal",
  "lingual cusp",
  "lingual",
  "buccal root",
  "lingual root",
  "mesial root",
  "distal root",
];

const MOLAR_SURFACES = [
  "buccal",
  "mesiobuccal cusp",
  "distobuccal cusp",
  "mesial",
  "occlusal",
  "distal",
  "mesiolingual cusp",
  "distolingual cusp",
  "lingual",
  "buccal root",
  "lingual root",
  "mesial root",
  "distal root",
];

export const getDefaultSurfacesForTooth = (toothNumber) => {
  const t = getToothTypeFromNumber(toothNumber);
  if (t === "anterior") return ANTERIOR_SURFACES;
  if (t === "premolar") return PREMOLAR_SURFACES;
  if (t === "molar") return MOLAR_SURFACES;
  return [];
};
