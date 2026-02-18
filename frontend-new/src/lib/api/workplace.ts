import { api } from './client';

export interface Assistant {
  id: number;
  name: string;
}

export interface Workplace {
  id: number;
  name: string;
  notification_email?: string;
  assistants: Assistant[];
  send_confirmation: boolean;
}

export interface WorkplaceCreatePayload {
  name: string;
  notification_email?: string;
  assistant_names: string[];
  send_confirmation: boolean;
  patient_database?: File;
}

export const workplaceApi = {
  getWorkplaces: () => api.get<Workplace[]>('/api/workplaces/'),

  createWorkplace: (payload: WorkplaceCreatePayload) => {
    if (payload.patient_database instanceof File) {
      const formData = new FormData();
      formData.append('name', payload.name);
      if (payload.notification_email) {
        formData.append('notification_email', payload.notification_email);
      }
      formData.append('send_confirmation', String(payload.send_confirmation));
      payload.assistant_names.forEach((name) => {
        formData.append('assistant_names', name);
      });
      formData.append('patient_database', payload.patient_database);

      return api.post<Workplace>('/api/workplaces/', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
    }
    return api.post<Workplace>('/api/workplaces/', payload);
  },

  updateWorkplace: (id: number, payload: Partial<WorkplaceCreatePayload>) => {
    if (payload.patient_database instanceof File) {
      const formData = new FormData();
      if (payload.name) formData.append('name', payload.name);
      if (payload.notification_email) {
        formData.append('notification_email', payload.notification_email);
      }
      if (payload.send_confirmation !== undefined) {
        formData.append('send_confirmation', String(payload.send_confirmation));
      }
      payload.assistant_names?.forEach((name) => {
        formData.append('assistant_names', name);
      });
      formData.append('patient_database', payload.patient_database);

      return api.put<Workplace>(`/api/workplaces/${id}/`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
    }
    return api.put<Workplace>(`/api/workplaces/${id}/`, payload);
  },

  deleteWorkplace: (id: number) => api.delete<void>(`/api/workplaces/${id}/`),

  requestAccess: (id: number) =>
    api.post<{ detail: string }>(`/api/workplaces/${id}/request-access/`),

  verifyAccess: (id: number, otp: string) =>
    api.post<{ detail: string }>(`/api/workplaces/${id}/verify-access/`, { otp }),

  getAssistants: (id: number) => api.get<Assistant[]>(`/api/workplaces/${id}/assistants/`),
};
