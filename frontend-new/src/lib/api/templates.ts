import { api } from './client';

export interface NoteTemplate {
    id: number;
    template_name: string;
    template_content: string;
    Template_Category: string;
    scope: 'GLOBAL' | 'TENANT' | 'WORKPLACE' | 'USER';
    icon?: string;
    tooth_identifier_trigger?: string;
    surface_trigger?: string;
    finding_trigger?: string;
    complication_trigger?: string;
    gender_trigger?: string;
    patient_age_trigger?: string;
    trigger_keywords?: string[];
    generic_terms?: string;
    on_screen_prompt?: string;
    is_global_template: boolean;
    parent_global_template_id?: number;
    global_template_version: number;
    sync_status: 'synced' | 'modified' | 'outdated' | 'custom';
    created_at: string;
    updated_at: string;
}

export interface TemplateValidationError {
    line_number: number;
    line_content: string;
    error_message: string;
    error_type: string;
}

export interface TemplateValidationSummary {
    valid: boolean;
    error_count: number;
    errors_by_type: Record<string, number>;
    message: string;
}

export interface TemplateValidationResponse {
    valid: boolean;
    errors: TemplateValidationError[];
    summary: TemplateValidationSummary;
}

export interface GroupedTemplates {
    category: string;
    templates: NoteTemplate[];
}

export interface TemplateListResponse {
    count: number;
    next: string | null;
    previous: string | null;
    results: NoteTemplate[];
}

export interface TemplateCreatePayload {
    template_name: string;
    template_content: string;
    Template_Category: string;
    scope?: 'GLOBAL' | 'TENANT' | 'WORKPLACE' | 'USER';
    icon?: string;
    on_screen_prompt?: string;
    trigger_keywords?: string[];
    generic_terms?: string;
}

export const templatesApi = {
    /**
     * Get paginated list of templates
     */
    getTemplates: (params?: { page?: number; page_size?: number; search?: string }) =>
        api.get<TemplateListResponse>('/api/note-templates/', { params }),

    /**
     * Get templates grouped by category
     */
    getGroupedTemplates: () =>
        api.get<GroupedTemplates[]>('/api/note-templates/grouped-by-category/'),

    /**
     * Get single template by ID
     */
    getTemplate: (id: number) =>
        api.get<NoteTemplate>(`/api/note-templates/${id}/`),

    /**
     * Create new template
     */
    createTemplate: (data: TemplateCreatePayload) =>
        api.post<NoteTemplate>('/api/note-templates/', data),

    /**
     * Update existing template
     */
    updateTemplate: (id: number, data: Partial<TemplateCreatePayload>) =>
        api.put<NoteTemplate>(`/api/note-templates/${id}/`, data),

    /**
     * Delete template
     */
    deleteTemplate: (id: number) =>
        api.delete<void>(`/api/note-templates/${id}/`),

    /**
     * Validate template content syntax
     */
    validateTemplate: (content: string) =>
        api.post<TemplateValidationResponse>('/api/notes/validate-template/', {
            template_content: content,
        }),

    /**
     * Duplicate template (creates a copy)
     */
    duplicateTemplate: async (id: number): Promise<{ data: NoteTemplate }> => {
        const original = await api.get<NoteTemplate>(`/api/note-templates/${id}/`);
        const duplicate = await api.post<NoteTemplate>('/api/note-templates/', {
            template_name: `${original.data.template_name} (Copy)`,
            template_content: original.data.template_content,
            Template_Category: original.data.Template_Category,
            scope: original.data.scope,
            icon: original.data.icon,
            on_screen_prompt: original.data.on_screen_prompt,
            trigger_keywords: original.data.trigger_keywords,
            generic_terms: original.data.generic_terms,
        });
        return duplicate;
    },
};
