import type { ParseTemplateResponse } from '../api/notes';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export interface Procedure {
    id: string;
    templateId: number;
    templateName: string;
    templateData: ParseTemplateResponse | null;
    keywordSelections: Record<string, boolean | string>;
    textInputs: Record<string, string>;
    teethSelection: number[];
    toothSurfaces: Record<number, string[]>;
}

interface NoteWizardState {
    currentStep: number;
    procedures: Procedure[];
    activeProcedureId: string | null;
    generatedNote: string | null;
    isGenerating: boolean;
    missedData: string[];
    toothNumberingSystem: 'UNS' | 'FDI' | 'PALMER';

    // Actions
    setStep: (step: number) => void;
    addProcedure: (templateId: number, templateName: string, data: ParseTemplateResponse) => void;
    updateProcedure: (id: string, updates: Partial<Procedure>) => void;
    removeProcedure: (id: string) => void;
    selectProcedure: (id: string | null) => void;
    setKeywordSelection: (keyword: string, value: boolean | string) => void;
    setTextInput: (key: string, value: string) => void;
    setTeethSelection: (teeth: number[]) => void;
    setToothSurfaces: (tooth: number, surfaces: string[]) => void;
    setGeneratedNote: (note: string | null) => void;
    setMissedData: (data: string[]) => void;
    setGenerating: (status: boolean) => void;
    setNumberingSystem: (system: 'UNS' | 'FDI' | 'PALMER') => void;
    resetWizard: () => void;
}

export const useNoteStore = create<NoteWizardState>()(
    persist(
        (set) => ({
            currentStep: 1,
            procedures: [],
            activeProcedureId: null,
            generatedNote: null,
            isGenerating: false,
            missedData: [],
            toothNumberingSystem: 'FDI',

            setStep: (step) => set({ currentStep: step }),

            addProcedure: (templateId, templateName, data) => set((state) => {
                const newId = `proc_${Date.now()}`;
                const newProcedure: Procedure = {
                    id: newId,
                    templateId,
                    templateName,
                    templateData: data,
                    keywordSelections: {},
                    textInputs: {},
                    teethSelection: [],
                    toothSurfaces: {},
                };
                return {
                    procedures: [...state.procedures, newProcedure],
                    activeProcedureId: newId,
                    currentStep: 2,
                };
            }),

            updateProcedure: (id, updates) => set((state) => ({
                procedures: state.procedures.map((p) =>
                    p.id === id ? { ...p, ...updates } : p
                ),
            })),

            removeProcedure: (id) => set((state) => ({
                procedures: state.procedures.filter((p) => p.id !== id),
                activeProcedureId: state.activeProcedureId === id ? null : state.activeProcedureId,
            })),

            selectProcedure: (id) => set({ activeProcedureId: id, currentStep: 2 }),

            setKeywordSelection: (keyword, value) => set((state) => {
                if (!state.activeProcedureId) return state;
                return {
                    procedures: state.procedures.map((p) =>
                        p.id === state.activeProcedureId
                            ? { ...p, keywordSelections: { ...p.keywordSelections, [keyword]: value } }
                            : p
                    ),
                };
            }),

            setTextInput: (key, value) => set((state) => {
                if (!state.activeProcedureId) return state;
                return {
                    procedures: state.procedures.map((p) =>
                        p.id === state.activeProcedureId
                            ? { ...p, textInputs: { ...p.textInputs, [key]: value } }
                            : p
                    ),
                };
            }),

            setTeethSelection: (teeth) => set((state) => {
                if (!state.activeProcedureId) return state;
                return {
                    procedures: state.procedures.map((p) =>
                        p.id === state.activeProcedureId
                            ? { ...p, teethSelection: teeth }
                            : p
                    ),
                };
            }),

            setToothSurfaces: (tooth, surfaces) => set((state) => {
                if (!state.activeProcedureId) return state;
                return {
                    procedures: state.procedures.map((p) =>
                        p.id === state.activeProcedureId
                            ? { ...p, toothSurfaces: { ...p.toothSurfaces, [tooth]: surfaces } }
                            : p
                    ),
                };
            }),

            setGeneratedNote: (note) => set({ generatedNote: note }),

            setMissedData: (data) => set({ missedData: data }),

            setGenerating: (status) => set({ isGenerating: status }),

            setNumberingSystem: (system) => set({ toothNumberingSystem: system }),

            resetWizard: () => set({
                currentStep: 1,
                procedures: [],
                activeProcedureId: null,
                generatedNote: null,
                isGenerating: false,
                missedData: [],
            }),
        }),
        {
            name: 'smilescribe-note-wizard',
        }
    )
);
