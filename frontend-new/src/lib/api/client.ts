import axios from 'axios';
import { toast } from 'react-toastify';

const getAPIBaseURL = () => {
  const hostname = window.location.hostname;

  // Production multi-tenant setup
  if (hostname.includes('smilescribe.ai')) {
    return 'https://dental-note-ai-api-facb03337757.herokuapp.com/';
  }

  // Heroku Review Apps -> Use relative path (proxied by Nginx)
  if (
    hostname.includes('herokuapp.com') &&
    (hostname.includes('-pr-') || hostname.includes('-revi-'))
  ) {
    return window.location.origin;
  }

  // STAGING
  if (hostname.includes('dental-note-ai-staging')) {
    return 'https://dental-note-ai-api-staging-4dcfe9511c66.herokuapp.com';
  }

  // Heroku Live App -> Talk directly to the Production API
  if (hostname.includes('herokuapp.com')) {
    return 'https://dental-note-ai-api-facb03337757.herokuapp.com';
  }

  // Development multi-tenant setup
  if (hostname.includes('localhost') && hostname !== 'localhost') {
    return `http://${hostname}:8000`; // Use 8000 for local subdomains to match backend
  }

  // Use relative path for local development to use Vite proxy
  if (hostname === 'localhost' || hostname === '127.0.0.1') {
    return '';
  }

  // Default development (public schema)
  return 'http://localhost:8000';
};

export const api = axios.create({
  baseURL: getAPIBaseURL(),
  withCredentials: true,
  xsrfCookieName: 'csrftoken',
  xsrfHeaderName: 'X-CSRFToken',
});

// Global session expiry handler
let globalSessionExpiryHandler: ((workplace: any) => void) | null = null;

export const setGlobalSessionExpiryHandler = (handler: (workplace: any) => void) => {
  globalSessionExpiryHandler = handler;
};

// Request interceptor
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('accessToken');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const statusCode = error.response?.status;
    const responseData = error.response?.data || {};

    const errorDetail =
      responseData.detail ||
      responseData.error ||
      responseData.message ||
      (typeof responseData === 'string' ? responseData : '') ||
      '';

    const retryAfter = responseData.retry_after;

    // Handle 429 Too Many Requests
    if (statusCode === 429) {
      const waitTime = retryAfter || 60;
      const message =
        errorDetail || `Too many requests. Please wait ${waitTime} seconds before trying again.`;

      const isLoginRequest = error.config?.url?.includes('/login/');
      if (!isLoginRequest) {
        toast.error(message, {
          toastId: 'rate-limit-toast',
          autoClose: 10000,
        });
      }
    }

    const errorDetailLower = errorDetail.toLowerCase();
    const isVerificationRequired =
      errorDetailLower.includes('workplace access requires security verification') ||
      errorDetailLower.includes('verification has expired') ||
      errorDetailLower.includes('verification_required') ||
      errorDetailLower.includes('security verification') ||
      errorDetailLower.includes('security challenge');

    // Handle 401, 419, or 403 with verification message
    if (
      statusCode === 401 ||
      statusCode === 419 ||
      (statusCode === 403 && isVerificationRequired)
    ) {
      if (!isVerificationRequired) {
        window.dispatchEvent(new CustomEvent('session-expired'));
      }

      if (window.location.pathname !== '/login' && window.location.pathname !== '/admin/login') {
        const currentWorkplaceId = localStorage.getItem('currentWorkplaceId');
        const currentWorkplaceName = localStorage.getItem(`workplace_${currentWorkplaceId}_name`);

        if (globalSessionExpiryHandler) {
          if (isVerificationRequired && currentWorkplaceId) {
            const currentVerified = JSON.parse(localStorage.getItem('verifiedWorkplaces') || '[]');
            const updatedVerified = currentVerified.filter(
              (id: number) => id !== parseInt(currentWorkplaceId, 10)
            );
            localStorage.setItem('verifiedWorkplaces', JSON.stringify(updatedVerified));
          }

          const workplace = currentWorkplaceId
            ? {
              id: parseInt(currentWorkplaceId, 10),
              name: currentWorkplaceName || 'Unknown Workplace',
            }
            : null;

          globalSessionExpiryHandler(workplace);
        } else {
          localStorage.removeItem('accessToken');
          localStorage.removeItem('refreshToken');
          localStorage.removeItem('currentWorkplaceId');
          window.location.href = '/login';
        }
      }
    }

    return Promise.reject(error);
  }
);

export default api;
