import { api } from './client';

export interface KeywordLayoutPreference {
    id: number;
    columns: number;
    flow: 'left_to_right' | 'top_to_bottom';
    layout_preset: string;
}

export interface WorkplacePreference {
    id: number;
    workplace: number;
    tooth_numbering_system: 'UNS' | 'FDI' | 'PALMER';
    email_post_op_instructions: boolean;
    email_dental_note: boolean;
    dental_assistants: string[];
    default_products?: Record<string, number>;
}

export interface Assistant {
    id: number;
    name: string;
    workplace: number;
    created_at: string;
    updated_at: string;
}

export const preferencesApi = {
    // Current User Keyword Layout
    getKeywordLayout: () =>
        api.get<KeywordLayoutPreference>('/api/keyword-layout-preferences/').then(res =>
            // The endpoint returns a list in some cases, but our viewset list override returns the single object data.
            // If it's an array, take the first one.
            Array.isArray(res.data) ? res.data[0] : res.data
        ),

    updateKeywordLayout: (data: Partial<KeywordLayoutPreference>) =>
        api.patch<KeywordLayoutPreference>('/api/keyword-layout-preferences/user_pref/', data),

    // Workplace Preferences
    getWorkplacePreferences: (workplaceId: string | number) =>
        api.get<WorkplacePreference>(`/api/workplaces/${workplaceId}/preferences/`),

    updateWorkplacePreferences: (workplaceId: string | number, data: Partial<WorkplacePreference>) =>
        api.patch<WorkplacePreference>(`/api/workplaces/${workplaceId}/preferences/`, data),

    // Assistants Management
    getAssistants: (workplaceId: string | number) =>
        api.get<Assistant[]>(`/api/workplaces/${workplaceId}/assistants/`),

    addAssistant: (workplaceId: string | number, name: string) =>
        api.post<Assistant>(`/api/workplaces/${workplaceId}/assistants/`, { name }),

    deleteAssistant: (workplaceId: string | number, id: number) =>
        api.delete(`/api/workplaces/${workplaceId}/assistants/${id}/`),
};
