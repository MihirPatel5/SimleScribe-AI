import type { ParseTemplateResponse } from '../api/notes';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface NoteWizardState {
    currentStep: number;
    selectedTemplateId: number | null;
    templateData: ParseTemplateResponse | null;
    keywordSelections: Record<string, boolean | string>;
    textInputs: Record<string, string>;
    teethSelection: number[];
    toothSurfaces: Record<number, string[]>;
    generatedNote: string | null;
    isGenerating: boolean;
    toothNumberingSystem: 'UNS' | 'FDI' | 'PALMER';

    // Actions
    setStep: (step: number) => void;
    selectTemplate: (templateId: number | null, data?: ParseTemplateResponse) => void;
    setKeywordSelection: (keyword: string, value: boolean | string) => void;
    setTextInput: (key: string, value: string) => void;
    setTeethSelection: (teeth: number[]) => void;
    setToothSurfaces: (tooth: number, surfaces: string[]) => void;
    setGeneratedNote: (note: string | null) => void;
    setGenerating: (status: boolean) => void;
    setNumberingSystem: (system: 'UNS' | 'FDI' | 'PALMER') => void;
    resetWizard: () => void;
}

export const useNoteStore = create<NoteWizardState>()(
    persist(
        (set) => ({
            currentStep: 1,
            selectedTemplateId: null,
            templateData: null,
            keywordSelections: {},
            textInputs: {},
            teethSelection: [],
            toothSurfaces: {},
            generatedNote: null,
            isGenerating: false,
            toothNumberingSystem: 'FDI',

            setStep: (step) => set({ currentStep: step }),

            selectTemplate: (templateId, data) => set({
                selectedTemplateId: templateId,
                templateData: data || null,
                currentStep: templateId ? 2 : 1,
                // Reset selections when changing template
                keywordSelections: {},
                textInputs: {},
                teethSelection: [],
                toothSurfaces: {},
                generatedNote: null,
            }),

            setKeywordSelection: (keyword, value) => set((state) => ({
                keywordSelections: { ...state.keywordSelections, [keyword]: value }
            })),

            setTextInput: (key, value) => set((state) => ({
                textInputs: { ...state.textInputs, [key]: value }
            })),

            setTeethSelection: (teeth) => set({ teethSelection: teeth }),

            setToothSurfaces: (tooth, surfaces) => set((state) => ({
                toothSurfaces: { ...state.toothSurfaces, [tooth]: surfaces }
            })),

            setGeneratedNote: (note) => set({ generatedNote: note }),

            setGenerating: (status) => set({ isGenerating: status }),

            setNumberingSystem: (system) => set({ toothNumberingSystem: system }),

            resetWizard: () => set({
                currentStep: 1,
                selectedTemplateId: null,
                templateData: null,
                keywordSelections: {},
                textInputs: {},
                teethSelection: [],
                toothSurfaces: {},
                generatedNote: null,
                isGenerating: false,
            }),
        }),
        {
            name: 'smilescribe-note-wizard',
            partialize: (state: NoteWizardState) => ({
                // Persist only essential draft data
                selectedTemplateId: state.selectedTemplateId,
                keywordSelections: state.keywordSelections,
                textInputs: state.textInputs,
                teethSelection: state.teethSelection,
                toothSurfaces: state.toothSurfaces,
            }),
        }
    )
);
