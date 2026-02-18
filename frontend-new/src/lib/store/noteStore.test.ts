import { describe, it, expect, beforeEach } from 'vitest';
import { useNoteStore } from './noteStore';

describe('noteStore', () => {
    beforeEach(() => {
        useNoteStore.getState().resetWizard();
    });

    it('should initialize with default state', () => {
        const state = useNoteStore.getState();
        expect(state.currentStep).toBe(1);
        expect(state.selectedTemplateId).toBeNull();
        expect(state.toothNumberingSystem).toBe('FDI');
    });

    it('should update step', () => {
        useNoteStore.getState().setStep(3);
        expect(useNoteStore.getState().currentStep).toBe(3);
    });

    it('should select template and advance to step 2', () => {
        useNoteStore.getState().selectTemplate(10, {
            id: 10,
            name: 'Test Template',
            placeholders: [],
            clinical_terms: []
        } as any);
        const state = useNoteStore.getState();
        expect(state.selectedTemplateId).toBe(10);
        expect(state.currentStep).toBe(2);
    });

    it('should update tooth selection', () => {
        useNoteStore.getState().setTeethSelection([11, 12, 13]);
        expect(useNoteStore.getState().teethSelection).toEqual([11, 12, 13]);
    });

    it('should update numbering system', () => {
        useNoteStore.getState().setNumberingSystem('UNS');
        expect(useNoteStore.getState().toothNumberingSystem).toBe('UNS');
    });

    it('should reset wizard correctly', () => {
        useNoteStore.getState().setStep(4);
        useNoteStore.getState().selectTemplate(5);
        useNoteStore.getState().resetWizard();
        const state = useNoteStore.getState();
        expect(state.currentStep).toBe(1);
        expect(state.selectedTemplateId).toBeNull();
        expect(state.generatedNote).toBeNull();
    });
});
