import { describe, it, expect, beforeEach } from 'vitest';
import { useNoteStore } from './noteStore';

describe('useNoteStore', () => {
    beforeEach(() => {
        useNoteStore.getState().resetWizard();
    });

    it('should initialize with default values', () => {
        const state = useNoteStore.getState();
        expect(state.currentStep).toBe(1);
        expect(state.procedures).toEqual([]);
        expect(state.activeProcedureId).toBeNull();
        expect(state.generatedNote).toBeNull();
    });

    it('should add and select a procedure', () => {
        const mockTemplateData = { sections: [] };
        // @ts-ignore - Mocking template response
        useNoteStore.getState().addProcedure(10, 'Test Template', mockTemplateData);

        const state = useNoteStore.getState();
        expect(state.procedures.length).toBe(1);
        expect(state.procedures[0].templateId).toBe(10);
        expect(state.activeProcedureId).not.toBeNull();
    });

    it('should update tooth selection for active procedure', () => {
        const mockTemplateData = { sections: [] };
        // @ts-ignore
        useNoteStore.getState().addProcedure(1, 'Proc 1', mockTemplateData);
        
        useNoteStore.getState().setTeethSelection([11, 12, 13]);
        const state = useNoteStore.getState();
        const activeProc = state.procedures.find(p => p.id === state.activeProcedureId);
        expect(activeProc?.teethSelection).toEqual([11, 12, 13]);
    });

    it('should update numbering system', () => {
        useNoteStore.getState().setNumberingSystem('UNS');
        expect(useNoteStore.getState().toothNumberingSystem).toBe('UNS');
    });

    it('should reset wizard correctly', () => {
        const mockTemplateData = { sections: [] };
        // @ts-ignore
        useNoteStore.getState().addProcedure(1, 'Proc 1', mockTemplateData);
        useNoteStore.getState().setGeneratedNote('Test note');
        
        useNoteStore.getState().resetWizard();
        const state = useNoteStore.getState();
        expect(state.currentStep).toBe(1);
        expect(state.procedures).toEqual([]);
        expect(state.activeProcedureId).toBeNull();
        expect(state.generatedNote).toBeNull();
    });
});
