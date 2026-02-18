import axios from "axios";
import { toast } from "react-toastify";

// Global session expiry handler (can be set by Dashboard component)
let globalSessionExpiryHandler = null;

// Function to set the global session expiry handler
export const setGlobalSessionExpiryHandler = (handler) => {
  globalSessionExpiryHandler = handler;
};

const getAPIBaseURL = () => {
  const hostname = window.location.hostname;

  // Production multi-tenant setup
  if (hostname.includes("dentalnote.ai")) {
    return "https://dental-note-ai-api-facb03337757.herokuapp.com/";
  }

  // Heroku Review Apps -> Use relative path (proxied by Nginx)
  if (
    hostname.includes("herokuapp.com") &&
    (hostname.includes("-pr-") || hostname.includes("-revi-"))
  ) {
    return window.location.origin;
  }

  // STAGING: dental-note-ai-staging.herokuapp.com
  if (hostname.includes("dental-note-ai-staging")) {
    return "https://dental-note-ai-api-staging-4dcfe9511c66.herokuapp.com";
  }

  // Heroku Live App -> Talk directly to the Production API
  if (hostname.includes("herokuapp.com")) {
    return "https://dental-note-ai-api-facb03337757.herokuapp.com";
  }

  // Development multi-tenant setup
  if (hostname.includes("localhost") && hostname !== "localhost") {
    return `http://${hostname}:8000`;
  }

  // Default development (public schema)
  return "http://localhost:8000";
};

const api = axios.create({
  baseURL: getAPIBaseURL(),
  withCredentials: true,
  xsrfCookieName: "csrftoken",
  xsrfHeaderName: "X-CSRFToken",
});

api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem("accessToken");
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error),
);

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const statusCode = error.response?.status;
    const responseData = error.response?.data || {};

    // Check multiple possible error response formats
    const errorDetail =
      responseData.detail ||
      responseData.error ||
      responseData.message ||
      (typeof responseData === "string" ? responseData : "") ||
      "";

    const errorCode = responseData.error_code;
    const retryAfter = responseData.retry_after;

    // Handle 429 Too Many Requests (Rate Limiting)
    if (statusCode === 429) {
      const waitTime = retryAfter || 60;
      const message =
        errorDetail ||
        `Too many requests. Please wait ${waitTime} seconds before trying again.`;

      console.warn(`[API] Rate limit exceeded. Wait time: ${waitTime}s`, {
        errorCode,
        retryAfter,
        errorDetail,
      });
      const isLoginRequest = error.config?.url?.includes("/login/");
      if (!isLoginRequest) {
        toast.error(message, {
          toastId: "rate-limit-toast", // Prevent duplicate toasts
          autoClose: 10000, // Show for 10 seconds
        });
      }
    }

    const errorDetailLower = errorDetail.toLowerCase();
    const isVerificationRequired =
      errorDetailLower.includes(
        "workplace access requires security verification",
      ) ||
      errorDetailLower.includes("verification has expired") ||
      errorDetailLower.includes("verification_required") ||
      errorDetailLower.includes("security verification") ||
      errorDetailLower.includes("security challenge");

    // Log for debugging
    if (statusCode === 401 || statusCode === 419 || statusCode === 403) {
      console.log("[API Interceptor] Received auth error:", {
        statusCode,
        errorDetail,
        isVerificationRequired,
        hasHandler: !!globalSessionExpiryHandler,
        path: window.location.pathname,
      });
    }

    // Handle 401, 419, or 403 with verification message
    if (
      statusCode === 401 ||
      statusCode === 419 ||
      (statusCode === 403 && isVerificationRequired)
    ) {
      // Dispatch a global event for listeners (like useSessionMonitor)
      // This is the source of truth for session death.
      if (!isVerificationRequired) {
        window.dispatchEvent(new CustomEvent("session-expired"));
      }

      // Check if we are not already on the login page to avoid loops
      if (
        window.location.pathname !== "/login" &&
        window.location.pathname !== "/admin/login"
      ) {
        // Try to get current workplace from localStorage
        const currentWorkplaceId = localStorage.getItem("currentWorkplaceId");
        const currentWorkplaceName = localStorage.getItem(
          `workplace_${currentWorkplaceId}_name`,
        );

        // If we have a global session expiry handler, use it instead of redirecting
        if (globalSessionExpiryHandler) {
          console.log(
            `[API] Session/verification expired (${statusCode}), triggering re-authentication modal`,
            {
              hasWorkplaceId: !!currentWorkplaceId,
              handlerSet: !!globalSessionExpiryHandler,
              errorDetail,
            },
          );

          // Clear verified workplaces from localStorage when verification expires
          if (isVerificationRequired && currentWorkplaceId) {
            console.log(
              "[API Interceptor] Clearing expired verification from localStorage:",
              {
                workplaceId: currentWorkplaceId,
                errorDetail,
              },
            );
            const currentVerified = JSON.parse(
              localStorage.getItem("verifiedWorkplaces") || "[]",
            );
            const updatedVerified = currentVerified.filter(
              (id) => id !== parseInt(currentWorkplaceId, 10),
            );
            localStorage.setItem(
              "verifiedWorkplaces",
              JSON.stringify(updatedVerified),
            );
          }

          // Get workplace info if available (can be null if not set)
          const workplace = currentWorkplaceId
            ? {
                id: parseInt(currentWorkplaceId, 10),
                name: currentWorkplaceName || "Unknown Workplace",
              }
            : null;

          console.log("[API Interceptor] Calling globalSessionExpiryHandler:", {
            workplace,
            statusCode,
            errorDetail,
            isVerificationRequired,
          });

          globalSessionExpiryHandler(workplace);
        } else {
          // Fallback to login redirect if no handler or workplace
          console.log(
            `[API] Session/verification expired (${statusCode}), redirecting to login (no handler set)`,
          );
          localStorage.removeItem("accessToken");
          localStorage.removeItem("refreshToken");
          localStorage.removeItem("currentWorkplaceId");
          window.location.href = "/login";
        }
      }
    }
    return Promise.reject(error);
  },
);

// Forgot password API helpers
export const sendPasswordResetEmail = (email) =>
  api.post("/api/auth/password-reset/", { email });

export const validatePasswordResetToken = (uidb64, token) =>
  api.get(`/api/auth/password-reset/${uidb64}/${token}/validate/`);

export const resetPasswordConfirm = (
  uidb64,
  token,
  otp,
  password,
  password_confirm,
) =>
  api.post(`/api/auth/password-reset/confirm/${uidb64}/${token}/`, {
    otp,
    password,
    password_confirm,
  });

export const getUserProfile = () => api.get("/api/auth/profile/");

export const updateUserProfile = (profileData) =>
  api.put("/api/auth/profile/", profileData);

export const getWorkplaces = () => api.get("/api/workplaces/");

export const createWorkplace = (workplaceData) => {
  // Check if we have a file upload, if so use FormData
  if (
    workplaceData.patient_database &&
    workplaceData.patient_database instanceof File
  ) {
    const formData = new FormData();

    // Add all fields to FormData
    Object.keys(workplaceData).forEach((key) => {
      if (key === "assistant_names") {
        // Handle array fields - append each item with the same key name
        workplaceData[key].forEach((name) => {
          formData.append("assistant_names", name);
        });
      } else if (key === "patient_database") {
        // Add the file
        formData.append(key, workplaceData[key]);
      } else {
        // Add regular fields
        formData.append(key, workplaceData[key]);
      }
    });

    return api.post("/api/workplaces/", formData, {
      headers: {
        "Content-Type": "multipart/form-data",
      },
    });
  } else {
    // No file upload, send as regular JSON - exclude patient_database field
    const { patient_database: _, ...cleanData } = workplaceData;
    return api.post("/api/workplaces/", cleanData);
  }
};

export const updateWorkplace = (workplaceId, workplaceData) => {
  // Check if we have a file upload, if so use FormData
  if (
    workplaceData.patient_database &&
    workplaceData.patient_database instanceof File
  ) {
    const formData = new FormData();

    // Add all fields to FormData
    Object.keys(workplaceData).forEach((key) => {
      if (key === "assistant_names") {
        // Handle array fields - append each item with the same key name
        workplaceData[key].forEach((name) => {
          formData.append("assistant_names", name);
        });
      } else if (key === "patient_database") {
        // Add the file
        formData.append(key, workplaceData[key]);
      } else {
        // Add regular fields
        formData.append(key, workplaceData[key]);
      }
    });

    return api.put(`/api/workplaces/${workplaceId}/`, formData, {
      headers: {
        "Content-Type": "multipart/form-data",
      },
    });
  } else {
    // No file upload, send as regular JSON - exclude patient_database field
    const { patient_database: _, ...cleanData } = workplaceData;
    return api.put(`/api/workplaces/${workplaceId}/`, cleanData);
  }
};

export const deleteWorkplace = (workplaceId) =>
  api.delete(`/api/workplaces/${workplaceId}/`);

export const requestWorkplaceAccess = (workplaceId) => {
  console.log("[API] requestWorkplaceAccess called:", {
    workplaceId,
    endpoint: `/api/workplaces/${workplaceId}/request-access/`,
    timestamp: new Date().toISOString(),
  });
  return api
    .post(`/api/workplaces/${workplaceId}/request-access/`)
    .then((response) => {
      console.log("[API] requestWorkplaceAccess response:", {
        workplaceId,
        status: response.status,
        data: response.data,
        timestamp: new Date().toISOString(),
      });
      return response;
    })
    .catch((error) => {
      console.error("[API] requestWorkplaceAccess error:", {
        workplaceId,
        status: error.response?.status,
        error: error.response?.data || error.message,
        timestamp: new Date().toISOString(),
      });
      throw error;
    });
};

export const verifyWorkplaceAccess = (workplaceId, otp) => {
  console.log("[API] verifyWorkplaceAccess called:", {
    workplaceId,
    otpLength: otp?.length,
    endpoint: `/api/workplaces/${workplaceId}/verify-access/`,
    timestamp: new Date().toISOString(),
  });

  return api
    .post(`/api/workplaces/${workplaceId}/verify-access/`, { otp })
    .then((response) => {
      console.log("[API] verifyWorkplaceAccess response:", {
        workplaceId,
        status: response.status,
        data: response.data,
        timestamp: new Date().toISOString(),
      });
      return response;
    })
    .catch((error) => {
      console.error("[API] verifyWorkplaceAccess error:", {
        workplaceId,
        status: error.response?.status,
        error: error.response?.data || error.message,
        timestamp: new Date().toISOString(),
      });
      throw error;
    });
};

export const getWorkplacePatients = (
  workplaceId,
  page = 1,
  pageSize = 10,
  tenantSchema = null,
) => {
  const user = JSON.parse(localStorage.getItem("user"));

  // Always use workplace-specific endpoint when workplaceId is provided
  // This ensures admins get patients from the correct tenant schema
  if (workplaceId) {
    let url = `/api/workplaces/${workplaceId}/patients/?page=${page}&page_size=${pageSize}`;
    // For admins, include tenant_schema to ensure we query the correct schema
    if (tenantSchema) {
      url += `&tenant_schema=${encodeURIComponent(tenantSchema)}`;
    }
    return api.get(url);
  }

  // Fallback: If no workplaceId and user is admin, fetch all patients
  // (This case should rarely happen)
  if (user && (user.is_staff || user.is_superuser)) {
    return api.get(`/api/patients/?page=${page}&page_size=${pageSize}`);
  }

  // For regular users without workplaceId, return empty
  return Promise.reject(new Error("Workplace ID is required"));
};

export const getWorkplaceAssistants = (workplaceId) =>
  api.get(`/api/workplaces/${workplaceId}/assistants/`);

export const retrieveWorkplacePatient = (workplaceId, patientId) =>
  api.get(`/api/workplaces/${workplaceId}/patients/${patientId}/`);

export const findPatient = (workplaceId, searchTerm, tenantSchema = null) => {
  let url = `/api/workplaces/${workplaceId}/patients/`;
  const params = {
    search: searchTerm,
    page_size: 100, // Request more results for search to show all matches
  };

  // For admins, include tenant_schema to ensure we query the correct schema
  if (tenantSchema) {
    params.tenant_schema = tenantSchema;
  }

  return api.get(url, { params });
};

export const getWorkplaceNotes = (workplaceId) =>
  api.get(`/api/workplaces/${workplaceId}/notes/`);

export const createNote = (workplaceId, noteData) =>
  api.post(`/api/workplaces/${workplaceId}/notes/`, noteData);

export const createPatient = (workplaceId, patientData) =>
  api.post(`/api/workplaces/${workplaceId}/patients/`, patientData);

export const updatePatient = (workplaceId, patientId, patientData) =>
  api.put(`/api/workplaces/${workplaceId}/patients/${patientId}/`, patientData);

export const deletePatient = (workplaceId, patientId) =>
  api.delete(`/api/workplaces/${workplaceId}/patients/${patientId}/`);

export const bulkUploadPatients = (workplaceId, file) => {
  const formData = new FormData();
  formData.append("file", file);

  return api.post(
    `/api/workplaces/${workplaceId}/patients/bulk-upload/`,
    formData,
    {
      headers: { "Content-Type": "multipart/form-data" },
    },
  );
};

export const getKeywordLayoutPreferences = () =>
  api.get("/api/notes/keyword-layout-preferences/");

export const updateKeywordLayoutPreferences = (prefs) =>
  api.put("/api/notes/keyword-layout-preferences/", prefs);

export const speechToText = (audioBlob) => {
  const formData = new FormData();
  formData.append("audio", audioBlob, "audio.wav");

  return api.post("/api/notes/speech-to-text/", formData, {
    headers: {
      "Content-Type": "multipart/form-data",
    },
  });
};

export const validateTemplate = (templateContent) => {
  return api.post("/api/notes/validate-template/", {
    template_content: templateContent,
  });
};

export const transcribeAudio = (audioFile) => {
  const formData = new FormData();
  formData.append("audio_file", audioFile);

  // Corrected the URL to match the backend endpoint
  return api.post("/api/notes/speech-to-text/", formData, {
    headers: {
      "Content-Type": "multipart/form-data",
    },
  });
};

export const logout = (refreshToken) =>
  api.post(`/api/auth/logout/`, { refresh: refreshToken });

export const getPostOpInstructions = (workplaceId, page = 1, pageSize = 10) => {
  const baseUrl = workplaceId
    ? `/api/post-op-instructions/?workplace=${workplaceId}`
    : `/api/post-op-instructions/`;
  const url = `${baseUrl}${workplaceId ? "&" : "?"}page=${page}&page_size=${pageSize}`;
  return api.get(url);
};

export const getCareCallInstructions = (
  workplaceId,
  page = 1,
  pageSize = 10,
) => {
  const baseUrl = workplaceId
    ? `/api/care-call-instructions/?workplace=${workplaceId}`
    : `/api/care-call-instructions/`;
  const url = `${baseUrl}${workplaceId ? "&" : "?"}page=${page}&page_size=${pageSize}`;
  return api.get(url);
};

export const sendPdfEmail = (payload) => {
  return api.post(`/api/notes/send/`, payload);
};

export const sendReceptionistEmail = (payload) => {
  return api.post(`/api/notes/send-receptionist/`, payload);
};

export const archivePdf = (payload) => {
  return api.post(`/api/notes/archive-pdf/`, payload);
};

export const createCareCallInstruction = (instructionData) =>
  api.post(`/api/care-call-instructions/`, instructionData);

export const getCareCallInstruction = (id) =>
  api.get(`/api/care-call-instructions/${id}/`);

export const updateCareCallInstruction = (id, data) =>
  api.put(`/api/care-call-instructions/${id}/`, data);

export const createPostOpInstruction = (instructionData) => {
  // Check if instructionData is FormData (for file uploads)
  const config =
    instructionData instanceof FormData
      ? { headers: { "Content-Type": "multipart/form-data" } }
      : {};
  return api.post(`/api/post-op-instructions/`, instructionData, config);
};

export const getPostOpInstruction = (id) =>
  api.get(`/api/post-op-instructions/${id}/`);

export const updatePostOpInstruction = (id, data) => {
  // Check if data is FormData (for file uploads)
  const config =
    data instanceof FormData
      ? { headers: { "Content-Type": "multipart/form-data" } }
      : {};
  return api.put(`/api/post-op-instructions/${id}/`, data, config);
};

export const deleteNoteTemplate = (id) =>
  api.delete(`/api/note-templates/${id}/`);

export const deletePostOpInstruction = (id) =>
  api.delete(`/api/post-op-instructions/${id}/`);

export const deleteCareCallInstruction = (id) =>
  api.delete(`/api/care-call-instructions/${id}/`);

export const getPlaceholders = (page = 1, pageSize = 13, ordering = "name") => {
  const params = new URLSearchParams({
    page: page.toString(),
    page_size: pageSize.toString(),
    ordering: ordering,
  });
  return api.get(`/api/placeholders/?${params}`);
};

export const createPlaceholder = (placeholderData) =>
  api.post(`/api/placeholders/`, placeholderData);

export const updatePlaceholder = (id, placeholderData) =>
  api.put(`/api/placeholders/${id}/`, placeholderData);

export const deletePlaceholder = (id) => api.delete(`/api/placeholders/${id}/`);

export const getNoteTemplates = (page = 1, pageSize = 10, search = "") => {
  // Standard paginated list of note templates.
  let url = `/api/note-templates/?page=${page}&page_size=${pageSize}`;
  if (search && search.trim()) {
    url += `&search=${encodeURIComponent(search.trim())}`;
  }
  return api.get(url);
};

export const getNoteTemplatesGroupedByCategory = () => {
  return api.get(`/api/note-templates/grouped-by-category/`);
};

export const getNoteTemplate = (id) =>
  api.get(`/api/note-templates/${id}/`, { params: { _: Date.now() } });

export const createNoteTemplate = (noteTemplateData) => {
  return api.post(`/api/note-templates/`, noteTemplateData);
};

export const duplicateNoteTemplate = (id, templateName) => {
  return api.post(`/api/note-templates/${id}/duplicate/`, {
    template_name: templateName,
  });
};

export const updateNoteTemplate = (id, noteTemplateData) => {
  return api.put(`/api/note-templates/${id}/`, noteTemplateData);
};

// Partial update for note templates (e.g., to update only template_content)
export const patchNoteTemplate = (id, partialData) => {
  return api.patch(`/api/note-templates/${id}/`, partialData);
};

export const getPatientNoteHistory = (patientId, page = 1, pageSize = 10) => {
  return api.get(
    `/api/notes/patient-note-history/${patientId}/?page=${page}&page_size=${pageSize}`,
  );
};

export const deleteNoteHistory = (noteId) => {
  return api.delete(`/api/notes/sent-note-history/${noteId}/delete/`);
};

export const createProduct = (productData) =>
  api.post(`/api/products/`, productData);

export const getProduct = (productId) => api.get(`/api/products/${productId}/`);

export const searchProducts = (query, page = 1) =>
  api.get(`/api/products/`, { params: { q: query, page } });

export const updateProduct = (productId, productData) =>
  api.put(`/api/products/${productId}/`, productData);

export const deleteProduct = (productId) =>
  api.delete(`/api/products/${productId}/`);

export const getCategories = () => api.get(`/api/generic-terms/`);

export const getManufacturers = () => api.get(`/api/manufacturers/`);

export const bulkUploadProducts = (formData) => {
  return api.post(`/api/products/bulk-upload/`, formData, {
    headers: {
      "Content-Type": "multipart/form-data",
    },
  });
};

export const getVocabularies = () => api.get(`/api/notes/vocabulary/`);

export const getVocabulary = (id) => api.get(`/api/notes/vocabulary/${id}/`);

export const updateVocabulary = (id, vocabData) =>
  api.put(`/api/notes/vocabulary/${id}/`, vocabData);

export const deleteVocabulary = (id) =>
  api.delete(`/api/notes/vocabulary/${id}/`);

export const updateVocabularyTerm = (id, termData) =>
  api.put(`/api/notes/vocabulary-terms/${id}/`, termData);

export const deleteVocabularyTerm = (id) =>
  api.delete(`/api/notes/vocabulary-terms/${id}/`);

export const uploadTerms = (vocabularyId, file) => {
  const formData = new FormData();
  formData.append("file", file);

  return api.post(
    `/api/notes/vocabulary/${vocabularyId}/upload-terms/`,
    formData,
    {
      headers: {
        "Content-Type": "multipart/form-data",
      },
    },
  );
};

export const addVocabularyTerm = (termData) =>
  api.post(`/api/notes/vocabulary-terms/`, termData);

export const createVocabulary = (vocabData) =>
  api.post(`/api/notes/vocabulary/`, vocabData);

export const toggleVocabularyActive = (id) =>
  api.post(`/api/notes/vocabulary/${id}/toggle-active/`);

// --- Preferences Page API Calls ---

export const getAllGenericTerms = () => api.get("/api/all-generic-terms/");

export const getProducts = () => api.get("/api/products/");

// Fetch all products efficiently - try bulk endpoint first, fallback to pagination
export const getAllProducts = async () => {
  try {
    // Try the bulk endpoint first (if it exists)
    const response = await api.get("/api/products/all/");
    return response;
  } catch {
    // Fallback to pagination if bulk endpoint doesn't exist
    console.warn(
      "Bulk products endpoint not available, using pagination fallback",
    );
    let allProducts = [];
    let nextUrl = "/api/products/";

    while (nextUrl) {
      const response = await api.get(nextUrl);
      allProducts = [...allProducts, ...response.data.results];
      nextUrl = response.data.next
        ? response.data.next.replace(api.defaults.baseURL, "")
        : null;
    }

    return { data: allProducts };
  }
};

export const getProductsForDropdown = () => api.get("/api/products/dropdown/");

export const getWorkplacePreferences = (workplaceId) =>
  api.get(`/api/workplaces/${workplaceId}/preferences/`);

export const updateWorkplacePreferences = (workplaceId, prefs) =>
  api.patch(`/api/workplaces/${workplaceId}/preferences/`, prefs);

export const getWorkplaceTermMappings = (workplaceId) =>
  api.get(`/api/workplaces/${workplaceId}/term-mappings/`);

export const createWorkplaceTermMapping = (workplaceId, mapping) => {
  return api.post(`/api/workplaces/${workplaceId}/term-mappings/`, mapping);
};

export const deleteWorkplaceTermMapping = (workplaceId, mappingId) =>
  api.delete(`/api/workplaces/${workplaceId}/term-mappings/${mappingId}/`);

// --- Template Search API ---
export const searchTemplates = (query) =>
  api.post("/api/notes/search-templates/", { query });

// --- Template Parsing for Keywords API ---
export const parseTemplateForKeywords = (templateId) =>
  api.get(`/api/notes/note-templates/${templateId}/parse-keywords/`);

// --- Generate Note from Keywords API ---
export const generateNoteFromKeywords = (procedures) =>
  api.post("/api/notes/generate-note-from-keywords/", { procedures });

// Template API functions - using note-templates endpoint
export const getTemplates = () => api.get("/api/note-templates/?page_size=100");

export const searchTemplatesByQuery = (query, page = 1, pageSize = 20) => {
  let url = `/api/note-templates/?page=${page}&page_size=${pageSize}`;
  if (query && query.trim()) {
    url += `&search=${encodeURIComponent(query.trim())}`;
  }
  return api.get(url);
};

export const createTemplate = (templateData) =>
  api.post("/api/note-templates/", templateData);

export const updateTemplate = (templateId, templateData) =>
  api.put(`/api/note-templates/${templateId}/`, templateData);

export const deleteTemplate = (templateId) =>
  api.delete(`/api/note-templates/${templateId}/`);

export const getTemplate = (templateId) =>
  api.get(`/api/note-templates/${templateId}/`, { params: { _: Date.now() } });

export const searchInfoSheets = (
  query,
  workplaceId = null,
  limit = 20,
  templateId = null,
) => {
  return api.post("/api/info-sheets/search/", {
    query,
    workplace: workplaceId,
    limit,
    template_id: templateId,
  });
};

// --- Dentist Management API ---
export const dentistApi = {
  getDentists: (workplaceId) =>
    api.get("/api/dentists/", { params: { workplace: workplaceId } }),

  addDentist: (data) => api.post("/api/dentists/", data),

  updateDentist: (id, data) => api.put(`/api/dentists/${id}/`, data),

  deleteDentist: (id) => api.delete(`/api/dentists/${id}/`),

  verifyManagerOtp: (payload) =>
    api.post("/api/dentists/manager/verify-otp/", payload),

  updateBilling: (payload) =>
    api.post("/api/dentists/billing/adjust/", payload),

  requestManagerOtp: (payload) =>
    api.post("/api/dentists/manager/request-otp/", payload),

  resendManagerOtp: (payload) =>
    api.post("/api/dentists/manager/resend-otp/", payload),
};

export default api;
