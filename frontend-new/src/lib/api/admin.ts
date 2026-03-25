import { api } from './client';

export interface AdminUser {
    id: number;
    email: string;
    full_name: string;
    role: 'Super Admin' | 'Support Staff' | 'Tenant Admin' | 'User';
    status: 'Active' | 'Inactive';
    is_active: boolean;
    date_joined: string;
    last_login: string | null;
}

export interface AdminProduct {
    id: number;
    name: string;
    manufacturer: {
        id: number;
        name: string;
    };
    category: Array<{
        id: number;
        name: string;
    }>;
}

export interface CustomVocabulary {
    id: number;
    name: string;
    description: string;
    is_active: boolean;
    status: 'ACTIVE' | 'INACTIVE';
    terms?: Array<{
        id: number;
        term: string;
    }>;
}

export interface VocabularyTerm {
    id: number;
    term: string;
    vocabulary: number;
}

export const adminApi = {
    // User Management
    getUsers: (params?: any) =>
        api.get<{ results: AdminUser[]; count: number }>('/api/auth/users/', { params }),

    updateUser: (id: number, data: Partial<AdminUser>) =>
        api.patch<AdminUser>(`/api/auth/users/${id}/`, data),

    disableUser: (id: number) =>
        api.post<{ id: number; status: string }>(`/api/auth/users/${id}/disable/`),

    enableUser: (id: number) =>
        api.post<{ id: number; status: string }>(`/api/auth/users/${id}/enable/`),

    // Product Management
    getProducts: (params?: any) =>
        api.get<{ results: AdminProduct[]; count: number }>('/api/products/', { params }),

    getAllProducts: () =>
        api.get<AdminProduct[]>('/api/products/all/'),

    createProduct: (data: any) =>
        api.post<AdminProduct>('/api/products/', data),

    updateProduct: (id: number, data: any) =>
        api.patch<AdminProduct>(`/api/products/${id}/`, data),

    deleteProduct: (id: number) =>
        api.delete(`/api/products/${id}/`),

    uploadProductsCsv: (file: File) => {
        const formData = new FormData();
        formData.append('file', file);
        return api.post<{ message: string }>('/api/products/bulk-upload/', formData, {
            headers: { 'Content-Type': 'multipart/form-data' },
        });
    },

    // Vocabulary Management
    getVocabularies: () =>
        api.get<CustomVocabulary[]>('/api/notes/vocabulary/'),

    getVocabulary: (id: number) =>
        api.get<CustomVocabulary>(`/api/notes/vocabulary/${id}/`),

    createVocabulary: (data: any) =>
        api.post<CustomVocabulary>('/api/notes/vocabulary/', data),

    updateVocabulary: (id: number, data: any) =>
        api.patch<CustomVocabulary>(`/api/notes/vocabulary/${id}/`, data),

    deleteVocabulary: (id: number) =>
        api.delete(`/api/notes/vocabulary/${id}/`),

    toggleVocabularyActive: (id: number) =>
        api.post<CustomVocabulary>(`/api/notes/vocabulary/${id}/toggle-active/`),

    uploadVocabularyTerms: (id: number, file: File) => {
        const formData = new FormData();
        formData.append('file', file);
        return api.post<{ message: string; vocabulary: CustomVocabulary }>(
            `/api/notes/vocabulary/${id}/upload-terms/`,
            formData,
            { headers: { 'Content-Type': 'multipart/form-data' } }
        );
    },

    // Vocabulary Terms Management
    deleteVocabularyTerm: (id: number) =>
        api.delete(`/api/notes/vocabulary-terms/${id}/`),

    // Analytics & Monitoring
    getAdmins: () =>
        api.get<AdminUser[]>('/api/auth/admins/'),

    createAdmin: (data: any) =>
        api.post<AdminUser>('/api/auth/admins/', data),

    updateAdmin: (id: number, data: Partial<AdminUser>) =>
        api.patch<AdminUser>(`/api/auth/admins/${id}/`, data),

    deleteAdmin: (id: number) =>
        api.delete(`/api/auth/admins/${id}/`),

    // Placeholder Management
    getPlaceholders: (params?: { page?: number; page_size?: number; ordering?: string }) =>
        api.get<{ results: any[]; count: number }>('/api/placeholders/', { params }),

    createPlaceholder: (data: any) =>
        api.post('/api/placeholders/', data),

    updatePlaceholder: (id: number, data: any) =>
        api.put(`/api/placeholders/${id}/`, data),

    deletePlaceholder: (id: number) =>
        api.delete(`/api/placeholders/${id}/`),

    getStats: () =>
        api.get<AdminDashboardStats>('/api/admin/stats/'),

    getSystemHealth: () =>
        api.get<{ status: string; environment: string }>('/health/'),

    getSmtpHealth: (data: { to: string; subject?: string; text?: string }) =>
        api.post<{ message: string; response: any }>('/api/health/smtp/', data),
};

export interface AdminDashboardStats {
    stats: {
        total_users: number;
        total_tenants: number;
        total_notes: number;
        active_subscriptions: number;
    };
    recent_activity: Array<{
        tenant_name: string;
        patient_name: string;
        workplace_name: string;
        sent_by: string;
        sent_at: string;
        type: string;
    }>;
}
