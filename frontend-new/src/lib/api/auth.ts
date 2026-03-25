import { api } from './client';

export interface RegisterPayload {
  email: string;
  password: string;
  full_name: string;
  preferred_salutation: string;
  dentist_category: string;
  home_address: string;
  mobile_phone_number: string;
  clinic_name: string;
  subdomain: string;
  ahpra_registration_number: string;
  country: string;
}

export interface RegisterResponse {
  login_url: string;
  mobile_verification_token: string;
  user_id: number;
}

export interface OTPPayload {
  token: string;
  otp: string;
}

export interface ResendOTPPayload {
  token: string;
}

export const authApi = {
  register: (payload: RegisterPayload) =>
    api.post<RegisterResponse>('/api/auth/register/', payload),

  verifyMobile: (payload: OTPPayload) =>
    api.post<{ email_verification_token: string }>('/api/auth/verify-mobile-otp/', payload),

  verifyEmail: (payload: OTPPayload) => api.post<void>('/api/auth/verify-email-otp/', payload),

  resendMobileOtp: (payload: ResendOTPPayload) =>
    api.post<void>('/api/auth/resend-mobile-otp/', payload),

  resendEmailOtp: (payload: ResendOTPPayload) =>
    api.post<void>('/api/auth/resend-email-otp/', payload),

  sendPasswordResetEmail: (email: string) =>
    api.post<{ detail: string }>('/api/auth/password-reset/', { email }),

  validateResetToken: (uidb64: string, token: string) =>
    api.get<void>(`/api/auth/password-reset/${uidb64}/${token}/validate/`),

  confirmPasswordReset: (uidb64: string, token: string, payload: any) =>
    api.post<void>(`/api/auth/password-reset/confirm/${uidb64}/${token}/`, payload),

  getSessionStatus: () =>
    api.get<{ time_remaining: number; warning: boolean }>('/api/auth/session/status/'),

  extendSession: () => api.post<void>('/api/auth/session/extend/'),

  getProfile: () => api.get<any>('/api/auth/profile/'),

  updateProfile: (payload: any) => api.put<any>('/api/auth/profile/', payload),

  login: (payload: any) =>
    api.post<{ access: string; refresh: string; role: string }>('/api/auth/login/', payload),

  adminLogin: (payload: any) =>
    api.post<{ access: string; refresh: string; role: string; two_factor_required?: boolean }>('/api/auth/admin/login/', payload),

  validateSetupToken: (token: string) =>
    api.post<{ valid: boolean; user?: any; message?: string }>('/api/auth/password-setup/validate-token/', { token }),

  setupPassword: (payload: any) =>
    api.post<{ success: boolean; message?: string }>('/api/auth/password-setup/setup-password/', payload),

  getCsrf: () => api.get<void>('/api/auth/csrf/'),

  getFrontendConfig: () => api.get<{ recaptcha_site_key?: string }>('/api/auth/config/frontend/'),
};
