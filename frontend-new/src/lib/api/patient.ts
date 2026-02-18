import { api } from './client';

export type Gender = 'MALE' | 'FEMALE' | 'OTHER' | 'PREFER_NOT_TO_SAY';

export interface Patient {
  id: number;
  patient_name: string;
  email?: string;
  patient_id?: string;
  date_of_birth?: string;
  phone?: string;
  address?: string;
  gender?: Gender;
  is_active: boolean;
  created_at: string;
}

export interface SentNoteHistory {
  id: number;
  patient: number;
  sent_by_username: string;
  treatment_note: string;
  post_op_instructions: string[];
  template_names: string[];
  sent_at: string;
  download_url: string | null;
}

export interface PatientCreatePayload {
  patient_name: string;
  email?: string;
  patient_id?: string;
  date_of_birth?: string;
  phone?: string;
  address?: string;
  gender?: Gender;
}

export interface BulkUploadResponse {
  total_rows: number;
  successful: number;
  failed: number;
  errors?: Array<{
    row: number;
    patient_name?: string;
    patient_id?: string;
    errors: string[];
  }>;
}

export const patientApi = {
  getPatients: (workplaceId: number, page = 1, pageSize = 10, tenantSchema?: string) => {
    let url = `/api/workplaces/${workplaceId}/patients/?page=${page}&page_size=${pageSize}`;
    if (tenantSchema) url += `&tenant_schema=${encodeURIComponent(tenantSchema)}`;
    return api.get<{ results: Patient[]; count: number }>(url);
  },

  searchPatients: (workplaceId: number, searchTerm: string, tenantSchema?: string) => {
    const params: any = { search: searchTerm, page_size: 100 };
    if (tenantSchema) params.tenant_schema = tenantSchema;
    return api.get<{ results: Patient[] }>(`/api/workplaces/${workplaceId}/patients/`, { params });
  },

  createPatient: (workplaceId: number, payload: PatientCreatePayload) =>
    api.post<Patient>(`/api/workplaces/${workplaceId}/patients/`, payload),

  updatePatient: (workplaceId: number, patientId: number, payload: Partial<PatientCreatePayload>) =>
    api.put<Patient>(`/api/workplaces/${workplaceId}/patients/${patientId}/`, payload),

  deletePatient: (workplaceId: number, patientId: number) =>
    api.delete<void>(`/api/workplaces/${workplaceId}/patients/${patientId}/`),

  bulkUpload: (workplaceId: number, file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return api.post<BulkUploadResponse>(
      `/api/workplaces/${workplaceId}/patients/bulk-upload/`,
      formData,
      {
        headers: { 'Content-Type': 'multipart/form-data' },
      }
    );
  },

  getPatientDetail: (workplaceId: number, patientId: number) =>
    api.get<Patient>(`/api/workplaces/${workplaceId}/patients/${patientId}/`),

  getNoteHistory: (patientId: number) =>
    api.get<{ results: SentNoteHistory[]; count: number }>(`/api/notes/patient-note-history/${patientId}/`),

  deleteNoteHistory: (historyId: number) =>
    api.delete<void>(`/api/notes/sent-note-history/${historyId}/delete/`),
};
