export type NumberingSystem = 'UNS' | 'FDI' | 'PALMER';

export const toothToOptionIdMap: Record<number, string> = {
    // Permanent teeth - Upper Right (Q1)
    18: "UR8", 17: "UR7", 16: "UR6", 15: "UR5", 14: "UR4", 13: "UR3", 12: "UR2", 11: "UR1",
    // Permanent teeth - Upper Left (Q2)
    21: "UL1", 22: "UL2", 23: "UL3", 24: "UL4", 25: "UL5", 26: "UL6", 27: "UL7", 28: "UL8",
    // Permanent teeth - Lower Left (Q3)
    31: "LL1", 32: "LL2", 33: "LL3", 34: "LL4", 35: "LL5", 36: "LL6", 37: "LL7", 38: "LL8",
    // Permanent teeth - Lower Right (Q4)
    41: "LR1", 42: "LR2", 43: "LR3", 44: "LR4", 45: "LR5", 46: "LR6", 47: "LR7", 48: "LR8",
    // Deciduous teeth - Upper Right (Q5)
    51: "URA", 52: "URB", 53: "URC", 54: "URD", 55: "URE",
    // Deciduous teeth - Upper Left (Q6)
    61: "ULA", 62: "ULB", 63: "ULC", 64: "ULD", 65: "ULE",
    // Deciduous teeth - Lower Left (Q7)
    71: "LLA", 72: "LLB", 73: "LLC", 74: "LLD", 75: "LLE",
    // Deciduous teeth - Lower Right (Q8)
    81: "LRA", 82: "LRB", 83: "LRC", 84: "LRD", 85: "LRE",
};

// FDI to UNS map (Permanent)
const fdiToUnsMap: Record<number, string> = {
    18: '1', 17: '2', 16: '3', 15: '4', 14: '5', 13: '6', 12: '7', 11: '8',
    21: '9', 22: '10', 23: '11', 24: '12', 25: '13', 26: '14', 27: '15', 28: '16',
    38: '17', 37: '18', 36: '19', 35: '20', 34: '21', 33: '22', 32: '23', 31: '24',
    41: '25', 42: '26', 43: '27', 44: '28', 45: '29', 46: '30', 47: '31', 48: '32',
    // Deciduous
    55: 'A', 54: 'B', 53: 'C', 52: 'D', 51: 'E',
    61: 'F', 62: 'G', 63: 'H', 64: 'I', 65: 'J',
    75: 'K', 74: 'L', 73: 'M', 72: 'N', 71: 'O',
    81: 'P', 82: 'Q', 83: 'R', 84: 'S', 85: 'T',
};

// FDI to Palmer
const fdiToPalmerMap: Record<number, string> = {
    18: '8┘', 17: '7┘', 16: '6┘', 15: '5┘', 14: '4┘', 13: '3┘', 12: '2┘', 11: '1┘',
    21: '└1', 22: '└2', 23: '└3', 24: '└4', 25: '└5', 26: '└6', 27: '└7', 28: '└8',
    38: '┌8', 37: '┌7', 36: '┌6', 35: '┌5', 34: '┌4', 33: '┌3', 32: '┌2', 31: '┌1',
    41: '1┐', 42: '2┐', 43: '3┐', 44: '4┐', 45: '5┐', 46: '6┐', 47: '7┐', 48: '8┐',
    // Primary/Deciduous Palmer uses A-E
    55: 'E┘', 54: 'D┘', 53: 'C┘', 52: 'B┘', 51: 'A┘',
    61: '└A', 62: '└B', 63: '└C', 64: '└D', 65: '└E',
    75: '┌E', 74: '┌D', 73: '┌C', 72: '┌B', 71: '┌A',
    81: 'A┐', 82: 'B┐', 83: 'C┐', 84: 'D┐', 85: 'E┐',
};

export const getToothOptionId = (toothNumber: number) => toothToOptionIdMap[toothNumber] || `T${toothNumber}`;

export const getToothDisplayName = (num: number, system: NumberingSystem = 'FDI') => {
    switch (system) {
        case 'UNS': return fdiToUnsMap[num] || `${num}`;
        case 'PALMER': return fdiToPalmerMap[num] || `${num}`;
        case 'FDI':
        default: return `${num}`;
    }
};

export const getToothType = (toothNumber: number) => {
    const pos = toothNumber % 10;
    if (pos >= 1 && pos <= 3) return "anterior";
    if (pos >= 4 && pos <= 5) return "premolar";
    return "molar";
};

export const teethLayout = {
    permanent: {
        upperRight: [18, 17, 16, 15, 14, 13, 12, 11],
        upperLeft: [21, 22, 23, 24, 25, 26, 27, 28],
        lowerRight: [48, 47, 46, 45, 44, 43, 42, 41],
        lowerLeft: [31, 32, 33, 34, 35, 36, 37, 38],
    },
    deciduous: {
        upperRight: [55, 54, 53, 52, 51],
        upperLeft: [61, 62, 63, 64, 65],
        lowerRight: [85, 84, 83, 82, 81],
        lowerLeft: [71, 72, 73, 74, 75],
    },
};
