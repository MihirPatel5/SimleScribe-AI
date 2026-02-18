import React, { useState, useEffect } from "react";
import { ToastContainer, toast } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import { Routes, Route, useNavigate, Navigate, Outlet } from "react-router-dom";
import { jwtDecode } from "jwt-decode";
import api, { logout } from "./api";
import { getTenantInfo } from "./utils/tenant";
import LandingPage from "./pages/LandingPage";
import LoginPage from "./pages/LoginPage";
import Dashboard from "./pages/Dashboard";
import Patient from "./pages/Patient";
import Preferences from "./pages/Preferences";
import ProfilePage from "./pages/ProfilePage";
import NewNote from "./pages/NewNote";
import ReviewNote from "./pages/ReviewNote";
import TreatmentNoteHistory from "./pages/TreatmentNoteHistory";
import SignupPage from "./pages/SignupPage";
import VerifyMobilePage from "./pages/VerifyMobilePage";
import ConfirmEmailPage from "./pages/ConfirmEmailPage";
import ForgotPasswordPage from "./pages/ForgotPasswordPage";
import PasswordSetupPage from "./pages/PasswordSetupPage";
import CheckEmailPage from "./pages/CheckEmailPage";
import PasswordResetLandingPage from "./pages/PasswordResetLandingPage";
import NoteTemplates from "./pages/admin/NoteTemplates";
import ManageCareCallScript from "./pages/admin/CareCallScript";
import PostOpInstructions from "./pages/admin/PostOpInstructions";
import PasswordResetOTPPage from "./pages/PasswordResetOTPPage";
import PatientManagement from "./pages/PatientManagement";
import DentistManagement from "./pages/DentistManagement";
import AdminDashboard from "./pages/admin/AdminDashboard";
import DashboardContent from "./pages/admin/components/DashboardContent";
import UserManagement from "./pages/admin/UserManagement";
import AdminManagement from "./pages/admin/AdminManagement";
import Templates from "./pages/admin/Templates";
import AddProducts from "./pages/admin/AddProducts";
import ApiRateLimiter from "./pages/admin/ApiRateLimiter";
import CustomVocabulary from "./pages/admin/CustomVocabulary";
import Uptime from "./pages/admin/Uptime";
import Placeholders from "./pages/admin/Placeholders";
import TemplateValidator from "./pages/admin/TemplateValidator";
import TemplateWizard from "./pages/admin/TemplateWizard";
import TemplateWizardHelp from "./pages/admin/TemplateWizardHelp";
import AdminLoginPage from "./pages/admin/AdminLoginPage";
import AdminVerify2FA from "./pages/admin/AdminVerify2FA";
import AdminSecurity2FA from "./pages/admin/AdminSecurity2FA";
import { ProfileProvider, useProfile } from "./context/ProfileContext";
import AdminRoute from "./components/AdminRoute";
import LoggedInRedirect from "./components/LoggedInRedirect";
import FreeTrialStatusCard from "./components/FreeTrialStatusCard";
import { useSessionMonitor } from "./hooks/useSessionMonitor";
import SessionWarningModal from "./components/SessionWarningModal";

const getInitialAuthState = () => {
  const accessToken = localStorage.getItem("accessToken");
  if (!accessToken) {
    return false;
  }
  try {
    const decodedToken = jwtDecode(accessToken);
    if (decodedToken.exp * 1000 < Date.now()) {
      localStorage.removeItem("accessToken");
      localStorage.removeItem("refreshToken");
      return false;
    }
    return true;
  } catch (error) {
    console.error("Invalid token on initial load:", error);
    // If token is invalid, clear it
    localStorage.removeItem("accessToken");
    localStorage.removeItem("refreshToken");
    return false;
  }
};

// A component to protect routes that require authentication
const ProtectedRoute = ({ isAuthenticated }) => {
  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }
  return <Outlet />;
};

// A wrapper that enforces subscription / free-trial rules for tenant routes.
// Uses ProfileContext, so must be rendered inside ProfileProvider.
const SubscriptionGuard = ({ onLogout }) => {
  const { profile, loading } = useProfile();
  const [showTrialModal, setShowTrialModal] = useState(false);
  const [daysRemaining, setDaysRemaining] = useState(null);
  const [severity, setSeverity] = useState("info");

  // Track whether we're starting Stripe checkout to avoid duplicate clicks
  const [isStartingCheckout, setIsStartingCheckout] = useState(false);

  useEffect(() => {
    if (loading || !profile) {
      return;
    }

    if (
      profile.is_superuser ||
      ["Super Admin", "Support Staff"].includes(profile.role)
    ) {
      setShowTrialModal(false);
      return;
    }

    const subscriptionActive = profile.subscription_active;
    const trialDays = profile.tenant_trial_days_remaining;

    // If there is an active subscription, do not show the trial modal
    if (subscriptionActive) {
      setShowTrialModal(false);
      return;
    }

    // When there is no explicit trialDays from backend, treat as unknown and
    // fall back to 0 (expired) so that users without payment are blocked.
    let days = typeof trialDays === "number" ? trialDays : 0;
    if (days < 0) {
      days = 0;
    }

    // Determine severity bucket
    let level = "info";
    if (days <= 14 && days >= 7) {
      level = "warning";
    } else if (days <= 6) {
      level = "urgent";
    }

    if (days >= 15 && days <= 30) {
      const dismissedKey = "freeTrialPopupDismissed";
      if (sessionStorage.getItem(dismissedKey) === "true") {
        setShowTrialModal(false);
        return;
      }
    }

    // Show modal if trial is expired (0 days) or within the 1-30 day warning period
    if (days <= 30) {
      setDaysRemaining(days);
      setSeverity(level);
      setShowTrialModal(true);
    } else {
      setShowTrialModal(false);
    }
  }, [loading, profile]);

  const handleSubscribe = async () => {
    if (isStartingCheckout) return;
    setIsStartingCheckout(true);

    try {
      const response = await api.get("/api/auth/stripe/checkout/");
      const url = response.data?.checkout_url;
      if (!url) {
        toast.error("Unable to start checkout. Please contact support.");
        return;
      }
      window.location.href = url;
    } catch (error) {
      console.error("Failed to start Stripe checkout", error);
      toast.error(
        error.response?.data?.error ||
          "Could not start checkout. Please try again or contact support.",
      );
    } finally {
      setIsStartingCheckout(false);
    }
  };

  const handleSecondary = () => {
    if (daysRemaining !== null && daysRemaining <= 0) {
      // Trial expired: secondary action is to log out
      if (onLogout) {
        onLogout();
      }
      return;
    }

    // During the trial (days > 0), "Remind Me Later" simply hides the modal.
    // For days 30–15 we also remember dismissal for this browser session.
    if (daysRemaining >= 15 && daysRemaining <= 30) {
      sessionStorage.setItem("freeTrialPopupDismissed", "true");
    }
    setShowTrialModal(false);
  };

  const handleClose = () => {
    // Close behaves the same as remind later during the trial ranges.
    handleSecondary();
  };

  if (loading) {
    return null;
  }

  return (
    <>
      {/* Render the guarded content */}
      <Outlet />

      {/* Free trial modal overlay, when applicable */}
      {showTrialModal && (
        <FreeTrialStatusCard
          daysRemaining={daysRemaining ?? 0}
          severity={severity}
          onSubscribe={handleSubscribe}
          onRemindLater={handleSecondary}
          onClose={daysRemaining && daysRemaining > 0 ? handleClose : undefined}
          // Remind-me button only for days 30–7; for day 0 we still show secondary as Log Out.
          showRemindLater={
            daysRemaining !== null &&
            ((daysRemaining >= 7 && daysRemaining <= 30) || daysRemaining <= 0)
          }
        />
      )}
    </>
  );
};

function App() {
  const navigate = useNavigate();
  const [isAuthenticated, setIsAuthenticated] = useState(getInitialAuthState());

  const { timeRemaining, showWarning, sessionExpired, extendSession } =
    useSessionMonitor(isAuthenticated);

  const tenant = getTenantInfo();
  const path = window.location.pathname;

  if (tenant.isTenant) {
    if (path === "/signup") {
      window.location.href = `${tenant.publicURL}/signup`;
      return null;
    } else if (path.startsWith("/admin")) {
      window.location.href = `${tenant.baseURL}/login`;
      return null;
    }
  }

  // Initialize tenant context on app load
  useEffect(() => {
    // Store tenant info globally for other components
    window.__TENANT_INFO__ = tenant;

    if (tenant.isTenant) {
      document.title = `${tenant.tenantSlug.toUpperCase()} - DentalNote AI`;
    } else {
      document.title = "DentalNote AI";
    }
  }, [tenant]);

  const handleLogin = () => {
    setIsAuthenticated(true);
    window.location.href = "/dashboard";
  };

  const handleAdminLogin = () => {
    setIsAuthenticated(true);
    navigate("/admin");
  };

  const handleLogout = async () => {
    const refreshToken = localStorage.getItem("refreshToken");
    try {
      if (refreshToken) {
        await logout(refreshToken);
      }
    } catch (error) {
      console.error("Logout failed:", error);
    } finally {
      localStorage.removeItem("accessToken");
      localStorage.removeItem("refreshToken");
      localStorage.removeItem("userRole");
      localStorage.removeItem("verifiedWorkplaces"); // Clear verified workplaces on logout
      localStorage.removeItem("currentWorkplaceId"); // Clear current workplace
      setIsAuthenticated(false);
      navigate("/login");
    }
  };

  // Auto-logout handling for session expiration (SEC-034: HIPAA)
  useEffect(() => {
    if (sessionExpired && isAuthenticated) {
      console.log("[App] Session expired due to inactivity, logging out...");
      handleLogout();
    }
  }, [sessionExpired, isAuthenticated]);

  return (
    <ProfileProvider>
      <SessionWarningModal
        isOpen={showWarning}
        timeRemaining={timeRemaining}
        onExtend={extendSession}
        onLogout={handleLogout}
      />
      <ToastContainer
        position="top-right"
        autoClose={3000}
        newestOnTop
        closeOnClick
        pauseOnHover
      />
      <Routes>
        {/* Routes accessible only when logged out */}
        <Route element={<LoggedInRedirect />}>
          <Route
            path="/"
            element={
              <LandingPage
                onGetStarted={() => navigate("/login")}
                onSignIn={() => navigate("/login")}
              />
            }
          />
          <Route
            path="/login"
            element={
              <LoginPage
                onLogin={handleLogin}
                onBackToLanding={() => navigate("/")}
              />
            }
          />
          <Route path="/signup" element={<SignupPage />} />
          <Route path="/verify-mobile" element={<VerifyMobilePage />} />
          <Route path="/confirm-email" element={<ConfirmEmailPage />} />
          <Route path="/setup-password" element={<PasswordSetupPage />} />
          <Route
            path="/admin/login"
            element={<AdminLoginPage onLogin={handleAdminLogin} />}
          />
          <Route
            path="/admin/verify-2fa"
            element={<AdminVerify2FA onLogin={handleAdminLogin} />}
          />
          {/* If someone tries to hit an admin register URL directly, send them to admin login */}
          <Route
            path="/admin/register"
            element={<Navigate to="/admin/login" replace />}
          />
          {/* Forgot Password Flow */}
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/check-email" element={<CheckEmailPage />} />
          <Route
            path="/reset-password"
            element={<PasswordResetLandingPage />}
          />
          <Route
            path="/reset-password/otp-validation"
            element={<PasswordResetOTPPage />}
          />
        </Route>
        <Route element={<ProtectedRoute isAuthenticated={isAuthenticated} />}>
          {/* Subscription / free-trial gating for tenant dashboard routes */}
          <Route element={<SubscriptionGuard onLogout={handleLogout} />}>
            <Route
              path="/dashboard"
              element={<Dashboard onLogout={handleLogout} />}
            >
              <Route index element={<Navigate to="patients" replace />} />
              <Route path="patients" element={<Patient />} />
              <Route path="preferences" element={<Preferences />} />
              <Route path="profile" element={<ProfilePage />} />
              <Route path="new-note" element={<NewNote />} />
              <Route path="review-note" element={<ReviewNote />} />
              <Route
                path="patient/:patientId/history"
                element={<TreatmentNoteHistory />}
              />
              <Route path="patient/:patientId/new-note" element={<NewNote />} />
              <Route
                path="patient/:patientId/review-note"
                element={<ReviewNote />}
              />
              <Route path="dentists" element={<DentistManagement />} />
            </Route>
            <Route
              path="/workplace/:workplaceId/patients"
              element={<PatientManagement />}
            />
          </Route>
        </Route>
        <Route path="/profile" element={<ProfilePage />} />
        <Route element={<AdminRoute />}>
          <Route path="/admin" element={<AdminDashboard />}>
            <Route index element={<DashboardContent />} />
            <Route path="user-management" element={<UserManagement />} />
            <Route path="admin-management" element={<AdminManagement />} />
            <Route path="templates" element={<Templates />} />
            <Route path="placeholders" element={<Placeholders />} />
            <Route
              path="template/note-templates/:id?"
              element={<NoteTemplates />}
            />
            <Route
              path="template/care-call/:id?"
              element={<ManageCareCallScript />}
            />
            <Route
              path="template/post-op-instructions/:id?"
              element={<PostOpInstructions />}
            />
            <Route path="add-products" element={<AddProducts />} />
            <Route path="api-rate-limiter" element={<ApiRateLimiter />} />
            <Route
              path="custom-vocabulary/:id?"
              element={<CustomVocabulary />}
            />
            <Route path="uptime" element={<Uptime />} />
            <Route path="template-validator" element={<TemplateValidator />} />
            <Route path="template-wizard" element={<TemplateWizard />} />
            <Route
              path="template-wizard-help"
              element={<TemplateWizardHelp />}
            />
            <Route path="security" element={<AdminSecurity2FA />} />
          </Route>
        </Route>
        {/* Redirect any unknown paths to the landing page */}
        <Route path="*" element={<Navigate to="/" />} />
      </Routes>
    </ProfileProvider>
  );
}

export default App;
