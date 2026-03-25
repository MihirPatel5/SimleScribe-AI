import { api } from './client';

export interface NoteTemplate {
    id: number;
    Template_Name: string;
    Template_Content: string;
    Template_Category: string;
    scope: 'GLOBAL' | 'WORKPLACE' | 'USER';
    is_global_template: boolean;
}

export interface GroupedTemplates {
    category: string;
    templates: NoteTemplate[];
}

export interface TemplateSection {
    section_key: string;
    display_text: string;
    help_text?: string;
    options: TemplateOption[];
    input_type: 'SELECT' | 'MULTI_SELECT' | 'TEXT' | 'TOOTH_SELECTOR';
}

export interface TemplateOption {
    option_key: string;
    display_text: string;
    is_trigger?: boolean;
    trigger_type?: string;
}

export interface ParseTemplateResponse {
    sections: TemplateSection[];
    layout_preferences: {
        columns: number;
        flow: 'row' | 'column';
        layout_preset: string;
    } | null;
}

export interface GenerateNotePayload {
    procedures: Array<{
        template_id: number;
        keyword_selections: Record<string, boolean | string>;
        text_inputs: Record<string, string>;
    }>;
    layout_preferences?: {
        columns: number;
        flow: string;
        layout_preset: string;
    };
}

export interface GenerateNoteResponse {
    treatment_note: string;
    missed_data: string[];
}

export const notesApi = {
    getGroupedTemplates: () =>
        api.get<GroupedTemplates[]>('/api/note-templates/grouped-by-category/'),

    searchTemplates: (query: string) =>
        api.get<NoteTemplate[]>(`/api/notes/search-templates/?q=${encodeURIComponent(query)}`),

    parseKeywords: (templateId: number) =>
        api.get<ParseTemplateResponse>(`/api/notes/note-templates/${templateId}/parse-keywords/`),

    generateNote: (payload: GenerateNotePayload) =>
        api.post<GenerateNoteResponse>('/api/notes/generate-note-from-keywords/', payload),

    transcribeAudio: (audioFile: File) => {
        const formData = new FormData();
        formData.append('audio_file', audioFile);
        return api.post<{ transcript: string }>('/api/notes/speech-to-text/', formData, {
            headers: { 'Content-Type': 'multipart/form-data' },
        });
    },

    sendNote: (payload: any) =>
        api.post('/api/notes/send/', payload),

    getPostOpInstructions: (workplaceId: number, page = 1, pageSize = 10) =>
        api.get(`/api/post-op-instructions/?workplace=${workplaceId}&page=${page}&page_size=${pageSize}`),

    getCareCallInstructions: (workplaceId: number, page = 1, pageSize = 10) =>
        api.get(`/api/care-call-instructions/?workplace=${workplaceId}&page=${page}&page_size=${pageSize}`),

    sendReceptionistEmail: (payload: any) =>
        api.post('/api/notes/send-receptionist/', payload),

    archivePdf: (payload: any) =>
        api.post('/api/notes/archive-pdf/', payload),

    searchInfoSheets: (query: string, workplaceId?: number, limit = 20) =>
        api.post('/api/info-sheets/search/', { query, workplace: workplaceId, limit }),
};
