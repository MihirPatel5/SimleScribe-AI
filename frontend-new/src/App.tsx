import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import 'react-toastify/dist/ReactToastify.css';

// Pages
import { LoginPage } from './pages/auth/LoginPage';
import SignupPage from './pages/auth/SignupPage';
import { CheckEmailPage } from './pages/auth/CheckEmailPage';
import { PasswordSetupPage } from './pages/auth/PasswordSetupPage';
import VerifyMobilePage from './pages/auth/VerifyMobilePage';
import ConfirmEmailPage from './pages/auth/ConfirmEmailPage';
import ForgotPasswordPage from './pages/auth/ForgotPasswordPage';
import PasswordResetOTPPage from './pages/auth/PasswordResetOTPPage';
import LandingPage from './pages/LandingPage';
// import ProfilePage from './pages/auth/ProfilePage';
import DashboardPage from './pages/dashboard/DashboardPage';
import PatientsPage from './pages/dashboard/PatientsPage';
import TreatmentNoteHistory from './pages/dashboard/TreatmentNoteHistory';
import DentistsPage from './pages/dashboard/DentistsPage';
import { NewNotePage } from './pages/dashboard/NewNotePage';
import { TemplatesPage } from './pages/dashboard/TemplatesPage';
import { TemplateEditorPage } from './pages/dashboard/TemplateEditorPage';
import { PreferencesPage } from './pages/dashboard/PreferencesPage';

// Admin Pages
import { AdminLoginPage } from '@/pages/admin/AdminLoginPage';
import { AdminVerify2FAPage } from '@/pages/admin/AdminVerify2FAPage';
import { UsersPage } from '@/pages/admin/UsersPage';
import { ProductsPage } from '@/pages/admin/ProductsPage';
import { VocabularyPage } from '@/pages/admin/VocabularyPage';
import { AnalyticsPage } from '@/pages/admin/AnalyticsPage';
import { MonitoringPage } from '@/pages/admin/MonitoringPage';
import { AdminManagementPage } from '@/pages/admin/AdminManagementPage';
import { PlaceholdersPage } from '@/pages/admin/PlaceholdersPage';
import { TemplateWizardPage } from '@/pages/admin/TemplateWizardPage';

// Components
import { ErrorBoundary } from './components/shared/ErrorBoundary';
import { ToastProvider } from './components/shared/ToastProvider';
import { useAuthStore } from './lib/store/authStore';
import { useEffect } from 'react';
import { useSessionMonitor } from './hooks/useSessionMonitor';
import { SessionWarningModal } from './components/shared/SessionWarningModal';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function App() {
  const checkAuth = useAuthStore((state) => state.checkAuth);
  const logout = useAuthStore((state) => state.logout);
  const { showWarning, timeRemaining, extendSession } = useSessionMonitor();

  useEffect(() => {
    checkAuth();
  }, [checkAuth]);

  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <BrowserRouter>
            <Routes>
              {/* Public Routes */}
              <Route path="/login" element={<LoginPage />} />
              <Route path="/signup" element={<SignupPage />} />
              <Route path="/check-email" element={<CheckEmailPage />} />
              <Route path="/setup-password" element={<PasswordSetupPage />} />
              <Route path="/verify-mobile" element={<VerifyMobilePage />} />
              <Route path="/confirm-email" element={<ConfirmEmailPage />} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              <Route path="/reset-password" element={<PasswordResetOTPPage />} />
              <Route path="/profile" element={<Navigate to="/dashboard/preferences" replace />} />

              {/* Dashboard & Protected Routes */}
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/dashboard/patients" element={<PatientsPage />} />
              <Route path="/dashboard/patients/:id/history" element={<TreatmentNoteHistory />} />
              <Route path="/dashboard/dentists" element={<DentistsPage />} />
              <Route path="/notes/new" element={<NewNotePage />} />
              <Route path="/dashboard/templates" element={<TemplatesPage />} />
              <Route path="/dashboard/templates/new" element={<TemplateEditorPage />} />
              <Route path="/dashboard/templates/:id/edit" element={<TemplateEditorPage />} />
              <Route path="/dashboard/preferences" element={<PreferencesPage />} />

              {/* Admin Routes */}
              <Route path="/admin/login" element={<AdminLoginPage />} />
              <Route path="/admin/verify-2fa" element={<AdminVerify2FAPage />} />
              <Route path="/admin" element={<Navigate to="/admin/analytics" replace />} />
              <Route path="/admin/users" element={<UsersPage />} />
              <Route path="/admin/products" element={<ProductsPage />} />
              <Route path="/admin/vocabulary" element={<VocabularyPage />} />
              <Route path="/admin/analytics" element={<AnalyticsPage />} />
              <Route path="/admin/monitoring" element={<MonitoringPage />} />
              <Route path="/admin/admins" element={<AdminManagementPage />} />
              <Route path="/admin/placeholders" element={<PlaceholdersPage />} />
              <Route path="/admin/template-wizard" element={<TemplateWizardPage />} />

              {/* Root Redirect */}
              <Route path="/" element={<LandingPage />} />

              {/* 404 Redirect */}
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
          <SessionWarningModal
            isOpen={showWarning}
            timeRemaining={timeRemaining}
            onExtend={extendSession}
            onLogout={logout}
          />
        </ToastProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}

export default App;
