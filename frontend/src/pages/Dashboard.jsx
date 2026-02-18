import React, { useState, useEffect, useCallback } from "react";
import { useNavigate, useLocation, Outlet } from "react-router-dom";
import "../Dashboard.css"; // Import the CSS file
import { toast } from "react-toastify";
import api, {
  getWorkplaces,
  getWorkplacePatients,
  updatePatient,
  createPatient,
  deletePatient,
  createWorkplace,
  updateWorkplace,
  deleteWorkplace,
  logout,
  setGlobalSessionExpiryHandler,
} from "../api"; // Import API functions

import Sidebar from "../components/Sidebar";
import SecurityChallengeModal from "../components/SecurityChallengeModal";
import WorkplaceModal from "../components/WorkplaceModal";
import PatientModal from "../components/PatientModal";
import FindPatientModal from "../components/FindPatientModal";
import { useProfile } from "../context/ProfileContext.jsx";

const Dashboard = ({ onLogout }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const profileContext = useProfile();
  const profile = profileContext?.profile || null;

  const isAdmin =
    profile?.is_superuser ||
    ["Super Admin", "Support Staff"].includes(profile?.role);

  // --- Free trial banner derived state ---
  const rawTrialDays = profile?.tenant_trial_days_remaining;
  let trialDaysRemaining =
    typeof rawTrialDays === "number" ? rawTrialDays : null;
  if (typeof trialDaysRemaining === "number" && trialDaysRemaining < 0) {
    trialDaysRemaining = 0;
  }

  const shouldShowTrialBanner =
    !!profile &&
    !isAdmin &&
    profile.subscription_active === false &&
    typeof trialDaysRemaining === "number" &&
    trialDaysRemaining > 0;

  useEffect(() => {
    // This can be removed if admins and regular users share the same dashboard view
    // if (isAdmin) {
    //   navigate("/admin/dashboard", { replace: true });
    // }

    // Handle Stripe checkout success redirect
    const urlParams = new URLSearchParams(location.search);
    const sessionId = urlParams.get("session_id");
    if (sessionId) {
      // User returned from Stripe checkout - payment was successful
      // The webhook will have already created the dentist
      toast.success(
        "Payment successful! The dentist has been added to your account.",
      );
      // Remove session_id from URL
      navigate(location.pathname, { replace: true });
      // Refresh dentists list if we're on dentist management page
      // This will be handled by the DentistManagement component
    }
  }, [profile, navigate, isAdmin, location]);

  const handleLogout = async () => {
    const refreshToken = localStorage.getItem("refresh_token");
    try {
      if (refreshToken) {
        await logout(refreshToken);
      }
    } catch {
      // Still proceed with client-side logout
    } finally {
      // Clear verified workplaces on logout
      localStorage.removeItem("verifiedWorkplaces");
      setVerifiedWorkplaces([]);
      setHasShownInitialModal(false); // Reset so modal can show again after login
      onLogout(); // This function should handle token removal and redirection
    }
  };

  const handleTrialSubscribeClick = async () => {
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
    }
  };

  // Delete a patient from the workplace
  const handlePatientDelete = async (payload) => {
    const patientId = typeof payload === "object" ? payload?.id : payload;
    const workplaceId =
      (typeof payload === "object" ? payload?.workplace : undefined) ||
      currentWorkplaceId;

    if (!patientId) {
      toast.error("Missing patient id. Cannot delete.");
      return;
    }
    if (!workplaceId) {
      toast.error(
        "No workplace selected. Please select a workplace and try again.",
      );
      return;
    }

    const originalPatients = [...patients];
    const patientToDelete = patients.find((p) => p.id === patientId);

    // Optimistic update
    setPatients((prev) => prev.filter((p) => p.id !== patientId));
    setShowPatientModal(false);
    setEditingPatient(null);
    setPatientInitialData(null);

    try {
      // Extract actual workplace_id for admin users with composite IDs
      let actualWorkplaceId = workplaceId;
      if (currentWorkplace && isAdmin) {
        actualWorkplaceId =
          currentWorkplace.workplace_id || currentWorkplace.id;
      }
      await deletePatient(actualWorkplaceId, patientId);
      toast.success("Patient deleted successfully");
    } catch (error) {
      let msg = "Failed to delete patient. Please try again.";
      if (error.response?.data) {
        const d = error.response.data;
        if (typeof d === "string") msg = d;
        else if (d.detail) msg = d.detail;
      }
      toast.error(msg);

      // Revert the state if the API call fails
      setPatients(originalPatients);
      if (patientToDelete) {
        setEditingPatient(patientToDelete);
        setShowPatientModal(true);
      }
      throw error; // surface to modal
    }
  };

  const handleViewHistory = (patient) => {
    navigate(`/dashboard/patient/${patient.id}/history`);
  };

  const [isSidebarOpen, setIsSidebarOpen] = useState(() => {
    const savedState = localStorage.getItem("isSidebarOpen");
    return savedState !== null ? JSON.parse(savedState) : true;
  });

  const toggleSidebar = () => {
    setIsSidebarOpen((prevState) => {
      const newState = !prevState;
      localStorage.setItem("isSidebarOpen", JSON.stringify(newState));
      return newState;
    });
  };

  // --- REACT STATE ---
  const [workplaces, setWorkplaces] = useState([]);
  const [patients, setPatients] = useState([]);
  const [currentWorkplaceId, setCurrentWorkplaceId] = useState(() => {
    const savedWorkplaceId = localStorage.getItem("currentWorkplaceId");
    // Preserve string format for composite IDs (e.g., "33_1") and numeric IDs
    return savedWorkplaceId || null;
  });

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalPatients, setTotalPatients] = useState(0);

  const [selectedPatientForNote, setSelectedPatientForNote] = useState(() => {
    const savedPatient = localStorage.getItem("selectedPatientForNote");
    return savedPatient ? JSON.parse(savedPatient) : null;
  });
  const [generatedNoteContent, setGeneratedNoteContent] = useState(
    () => localStorage.getItem("generatedNoteContent") || "",
  );
  // Modal states
  const [showWorkplaceModal, setShowWorkplaceModal] = useState(false);
  const [showPatientModal, setShowPatientModal] = useState(false);
  const [showFindPatientModal, setShowFindPatientModal] = useState(false);
  const [workplaceModalMode, setWorkplaceModalMode] = useState("add"); // 'add' or 'edit'
  const [patientModalMode, setPatientModalMode] = useState("add"); // 'add' or 'edit'
  const [editingWorkplace, setEditingWorkplace] = useState(null);
  const [editingPatient, setEditingPatient] = useState(null);
  const [patientInitialData, setPatientInitialData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSearchResults, setIsSearchResults] = useState(false);
  const [verifiedWorkplaces, setVerifiedWorkplaces] = useState(() => {
    const saved = localStorage.getItem("verifiedWorkplaces");
    return saved ? JSON.parse(saved) : [];
  });
  const [verifyingWorkplace, setVerifyingWorkplace] = useState(null);
  const [showSecurityModal, setShowSecurityModal] = useState(false);
  const [hasShownInitialModal, setHasShownInitialModal] = useState(false);
  const [isSessionExpired, setIsSessionExpired] = useState(false);
  const [returnPathAfterVerification, setReturnPathAfterVerification] =
    useState(null);
  const [handlerReady, setHandlerReady] = useState(false);

  const openSecurityModal = (workplaceToVerify = null) => {
    // Remember where the user was (e.g., /dashboard/new-note) so we can
    // send them back to the same view after successful verification.
    const currentPath = location.pathname + location.search;
    setReturnPathAfterVerification(currentPath);
    if (workplaceToVerify) {
      setVerifyingWorkplace(workplaceToVerify);
    }
    setShowSecurityModal(true);
  };

  // Prevent page scroll on small devices when sidebar is open
  useEffect(() => {
    const isMobile = window.innerWidth < 768;
    if (isMobile) {
      document.body.style.overflow = isSidebarOpen ? "hidden" : "";
    } else {
      document.body.style.overflow = "";
    }

    return () => {
      document.body.style.overflow = "";
    };
  }, [isSidebarOpen]);

  // --- DERIVED STATE ---
  const currentWorkplace = workplaces.find((w) => w.id === currentWorkplaceId);
  const isWorkplaceVerified =
    profile?.is_staff || verifiedWorkplaces.includes(currentWorkplaceId);

  // --- EFFECTS ---

  const fetchWorkplaces = useCallback(async () => {
    try {
      setIsLoading(true);

      // Only Super Admin/Staff can use all-workplaces API (cross-tenant access)
      // Tenant Admin should use regular workplaces API (tenant-scoped)
      const isSuperAdmin =
        profile?.is_superuser ||
        profile?.is_staff ||
        ["Super Admin", "Support Staff"].includes(profile?.role);

      let fetchedWorkplaces = [];

      // Use the unified workplaces API for both admin and regular users
      // For super admins, it returns workplaces from all tenant schemas + public schema
      // For regular users, it returns workplaces from current schema
      const response = await getWorkplaces();
      const workplacesData = response.data || [];

      if (isSuperAdmin) {
        // Use a Map to deduplicate workplaces by composite_id
        const workplacesMap = new Map();

        workplacesData.forEach((wp) => {
          // Use backend's composite_id if available, otherwise create one
          const tenantId = wp.tenant_id || null;
          const tenantSchema = wp.tenant_schema || "public";
          const workplaceId = wp.id;

          // Create unique composite ID (string) for React keys and selection
          const compositeId =
            wp.composite_id ||
            (tenantId ? `${tenantId}_${workplaceId}` : String(workplaceId));

          // Only add if we haven't seen this composite_id before
          // This handles cases where the same workplace might appear in multiple schemas
          if (!workplacesMap.has(compositeId)) {
            workplacesMap.set(compositeId, {
              // First spread the original data, then override with our stable fields
              ...wp,
              // Stable, unique ID used by React keys and currentWorkplaceId
              id: compositeId,
              // Store original IDs and tenant info for API calls
              workplace_id: workplaceId,
              tenant_id: tenantId,
              tenant_schema: tenantSchema,
              // Display name with tenant schema for clarity (only if it's a tenant schema)
              displayName:
                tenantId && tenantSchema !== "public"
                  ? `${wp.name} (${tenantSchema})`
                  : wp.name,
            });
          }
        });

        // Convert Map to array
        fetchedWorkplaces = Array.from(workplacesMap.values());
      } else {
        // Regular users - use response as-is
        fetchedWorkplaces = workplacesData;
      }

      setWorkplaces(fetchedWorkplaces);

      if (fetchedWorkplaces.length > 0) {
        const savedWorkplaceId = localStorage.getItem("currentWorkplaceId");
        // For admin, try to match by saved ID (could be old format or new format)
        let lastWorkplace = null;
        if (savedWorkplaceId) {
          // Try exact match first (for new format like "33_1")
          lastWorkplace = fetchedWorkplaces.find(
            (wp) => wp.id === savedWorkplaceId,
          );
          // If not found and it's a number, try matching by workplace_id (for old format)
          if (!lastWorkplace && !isNaN(savedWorkplaceId)) {
            const savedIdNum = parseInt(savedWorkplaceId, 10);
            lastWorkplace = fetchedWorkplaces.find(
              (wp) => wp.workplace_id === savedIdNum || wp.id === savedIdNum,
            );
          }
        }

        if (lastWorkplace) {
          setCurrentWorkplaceId(lastWorkplace.id);
          // Update localStorage with new format if needed
          if (lastWorkplace.id !== savedWorkplaceId) {
            localStorage.setItem("currentWorkplaceId", lastWorkplace.id);
          }
        } else {
          const firstWorkplaceId = fetchedWorkplaces[0].id;
          setCurrentWorkplaceId(firstWorkplaceId);
          localStorage.setItem("currentWorkplaceId", firstWorkplaceId);
        }
      }
    } catch {
      // If admin endpoint fails, don't fall back to regular endpoint
    } finally {
      setIsLoading(false);
    }
  }, [profile, isAdmin]); // Include profile to re-fetch when profile loads/changes

  useEffect(() => {
    fetchWorkplaces();
  }, [fetchWorkplaces]);

  // Set up global session expiry handler
  useEffect(() => {
    const handleSessionExpiry = (workplace) => {
      // For admin users, don't show the security modal; instead, force
      // a clean logout so they can re-auth via the appropriate login page.
      if (isAdmin) {
        localStorage.removeItem("accessToken");
        localStorage.removeItem("refreshToken");
        localStorage.removeItem("currentWorkplaceId");
        localStorage.removeItem("verifiedWorkplaces");
        window.location.href = "/admin/login";
        return;
      }

      setIsSessionExpired(true);
      // Use the provided workplace, or currentWorkplace, or try to find from workplaces array
      const workplaceToUse =
        workplace ||
        currentWorkplace ||
        (workplaces.length > 0 ? workplaces[0] : null);

      setVerifyingWorkplace(workplaceToUse);
      // Capture the current path so we can restore it after verification
      const currentPath = window.location.pathname + window.location.search;
      setReturnPathAfterVerification(currentPath);
      setShowSecurityModal(true);

      // Clear verified workplaces since session/verification expired
      // Only clear the specific workplace that expired, not all workplaces
      if (workplaceToUse?.id) {
        setVerifiedWorkplaces((prev) =>
          prev.filter((id) => id !== workplaceToUse.id),
        );
        const currentVerified = JSON.parse(
          localStorage.getItem("verifiedWorkplaces") || "[]",
        );
        const updatedVerified = currentVerified.filter(
          (id) => id !== workplaceToUse.id,
        );
        localStorage.setItem(
          "verifiedWorkplaces",
          JSON.stringify(updatedVerified),
        );
      } else {
        // If no specific workplace, clear all
        setVerifiedWorkplaces([]);
        localStorage.removeItem("verifiedWorkplaces");
      }
    };

    setGlobalSessionExpiryHandler(handleSessionExpiry);
    setHandlerReady(true); // Mark handler as ready

    // Cleanup
    return () => {
      setGlobalSessionExpiryHandler(null);
      setHandlerReady(false);
    };
  }, [currentWorkplace, isAdmin, workplaces]);

  useEffect(() => {
    if (selectedPatientForNote) {
      localStorage.setItem(
        "selectedPatientForNote",
        JSON.stringify(selectedPatientForNote),
      );
    } else {
      localStorage.removeItem("selectedPatientForNote");
    }
  }, [selectedPatientForNote]);

  useEffect(() => {
    localStorage.setItem("generatedNoteContent", generatedNoteContent);
  }, [generatedNoteContent]);

  useEffect(() => {
    localStorage.setItem(
      "verifiedWorkplaces",
      JSON.stringify(verifiedWorkplaces),
    );
  }, [verifiedWorkplaces]);

  const fetchPatients = useCallback(
    async (workplaceId, page = 1) => {
      if (!workplaceId) return;
      try {
        // setIsLoading(true); // Optional: for patient-specific loading
        // For admin users, extract the actual workplace_id and tenant_schema
        let actualWorkplaceId = workplaceId;
        let tenantSchema = null;

        // Convert to string for comparison if it's a number
        const workplaceIdStr = String(workplaceId);

        if (isAdmin) {
          // For admin, always try to find the workplace in the workplaces array
          // This handles both composite IDs (e.g., "33_1") and numeric IDs
          const workplace = workplaces.find((wp) => {
            // Match by composite ID (string)
            if (String(wp.id) === workplaceIdStr) return true;
            // Match by workplace_id (for backward compatibility)
            if (wp.workplace_id && String(wp.workplace_id) === workplaceIdStr)
              return true;
            return false;
          });

          if (workplace) {
            // Use the workplace_id from the workplace object (handles both formats)
            actualWorkplaceId = workplace.workplace_id || workplace.id;
            // Always pass tenant_schema if available (for admin cross-schema queries)
            tenantSchema = workplace.tenant_schema || null;
          } else if (workplaceIdStr.includes("_")) {
            // If workplace not found but ID contains '_', it's a composite ID
            // Extract workplace_id from composite format "tenant_id_workplace_id"
            const parts = workplaceIdStr.split("_");
            if (parts.length >= 2) {
              actualWorkplaceId = parseInt(parts[parts.length - 1], 10);
              // Try to find tenant_schema from workplaces array
              const matchedWorkplace = workplaces.find(
                (wp) =>
                  String(wp.id) === workplaceIdStr ||
                  (wp.workplace_id &&
                    String(wp.workplace_id) === String(actualWorkplaceId)),
              );
              tenantSchema = matchedWorkplace?.tenant_schema || null;
            }
          }
        }

        const response = await getWorkplacePatients(
          actualWorkplaceId,
          page,
          13,
          tenantSchema,
        );
        const data = response.data;

        if (data.results) {
          // Paginated response
          setPatients(data.results);
          setTotalPatients(data.count);
          setTotalPages(Math.ceil(data.count / 13));
          setCurrentPage(page);
        } else {
          // Non-paginated response (fallback)
          setPatients(data);
          setTotalPatients(data.length);
          setTotalPages(1);
          setCurrentPage(1);
        }
        setIsSearchResults(false); // Reset search results flag
      } catch (err) {
        const statusCode = err.response?.status;
        const errorDetail =
          err.response?.data?.detail || err.response?.data?.error || "";
        const isVerificationRequired =
          errorDetail.includes(
            "Workplace access requires security verification",
          ) ||
          errorDetail.includes("verification has expired") ||
          errorDetail.includes("verification_required");

        // Handle 401, 403, or 419 with verification message
        if (
          (statusCode === 401 || statusCode === 403 || statusCode === 419) &&
          (isVerificationRequired || statusCode === 401) &&
          !isAdmin
        ) {
          // This indicates verification is required for non-admins
          setPatients([]); // Clear patients

          // Remove the workplace from the verified list as its session has expired
          setVerifiedWorkplaces((prev) =>
            prev.filter((id) => id !== workplaceId),
          );
          // Also update localStorage
          const updatedVerified = verifiedWorkplaces.filter(
            (id) => id !== workplaceId,
          );
          localStorage.setItem(
            "verifiedWorkplaces",
            JSON.stringify(updatedVerified),
          );

          const workplaceToVerify = workplaces.find(
            (w) => w.id === workplaceId,
          );
          if (workplaceToVerify) {
            const currentPath =
              window.location.pathname + window.location.search;
            setReturnPathAfterVerification(currentPath);
            setVerifyingWorkplace(workplaceToVerify);
            setShowSecurityModal(true);
            setIsSessionExpired(true); // Mark as session expired
          }
        } else {
          setPatients([]); // Clear patients on other errors too
        }
      }
    },
    [isAdmin, workplaces, setVerifyingWorkplace, setShowSecurityModal],
  );

  useEffect(() => {
    if (!currentWorkplaceId || !workplaces.length || isAdmin || !handlerReady)
      return;

    const checkVerificationExpiry = () => {
      const verificationTimestamp = localStorage.getItem(
        `verification_timestamp_${currentWorkplaceId}`,
      );

      // If no timestamp, verification is not valid
      if (!verificationTimestamp) {
        // Only clear if it's currently marked as verified (avoid unnecessary updates)
        if (verifiedWorkplaces.includes(currentWorkplaceId)) {
          console.log(
            "[Dashboard] Verification timestamp missing, clearing verification",
          );
          setVerifiedWorkplaces((prev) =>
            prev.filter((id) => id !== currentWorkplaceId),
          );
          const updatedVerified = verifiedWorkplaces.filter(
            (id) => id !== currentWorkplaceId,
          );
          localStorage.setItem(
            "verifiedWorkplaces",
            JSON.stringify(updatedVerified),
          );

          // Trigger modal if not already showing
          if (!showSecurityModal) {
            const workplaceToVerify = workplaces.find(
              (w) => w.id === currentWorkplaceId,
            );
            if (workplaceToVerify) {
              console.log(
                "[Dashboard] Showing security modal due to missing timestamp",
              );
              setVerifyingWorkplace(workplaceToVerify);
              setShowSecurityModal(true);
              setIsSessionExpired(true);
            }
          }
        }
        return;
      }

      // Check if verification has expired (older than 24 hours)
      try {
        const timestamp = new Date(verificationTimestamp);
        const now = new Date();
        const minutesSinceVerification = (now - timestamp) / (1000 * 60);
        const hoursSinceVerification = minutesSinceVerification / 60;

        // If more than 24 hours has passed, verification has expired
        if (hoursSinceVerification > 24) {
          console.log("[Dashboard] Verification expired:", {
            hoursSinceVerification: hoursSinceVerification.toFixed(2),
            minutesSinceVerification: minutesSinceVerification.toFixed(2),
            timestamp,
            now,
          });

          // Clear verification
          if (verifiedWorkplaces.includes(currentWorkplaceId)) {
            setVerifiedWorkplaces((prev) =>
              prev.filter((id) => id !== currentWorkplaceId),
            );
            const updatedVerified = verifiedWorkplaces.filter(
              (id) => id !== currentWorkplaceId,
            );
            localStorage.setItem(
              "verifiedWorkplaces",
              JSON.stringify(updatedVerified),
            );
            localStorage.removeItem(
              `verification_timestamp_${currentWorkplaceId}`,
            );
          }

          // Trigger modal if not already showing
          if (!showSecurityModal) {
            const workplaceToVerify = workplaces.find(
              (w) => w.id === currentWorkplaceId,
            );
            if (workplaceToVerify) {
              console.log(
                "[Dashboard] Showing security modal due to expired verification",
              );
              setVerifyingWorkplace(workplaceToVerify);
              setShowSecurityModal(true);
              setIsSessionExpired(true);
              const currentPath =
                window.location.pathname + window.location.search;
              setReturnPathAfterVerification(currentPath);
            }
          }
        }
      } catch (error) {
        console.error(
          "[Dashboard] Error checking verification timestamp:",
          error,
        );
        // If timestamp is invalid, treat as expired
        if (verifiedWorkplaces.includes(currentWorkplaceId)) {
          setVerifiedWorkplaces((prev) =>
            prev.filter((id) => id !== currentWorkplaceId),
          );
          localStorage.removeItem(
            `verification_timestamp_${currentWorkplaceId}`,
          );
        }
      }
    };

    // Check immediately
    checkVerificationExpiry();

    // Then check every 5 seconds for responsive detection
    const checkVerificationInterval = setInterval(
      checkVerificationExpiry,
      5000,
    );

    return () => {
      clearInterval(checkVerificationInterval);
    };
  }, [
    currentWorkplaceId,
    workplaces.length,
    isAdmin,
    verifiedWorkplaces,
    workplaces,
    showSecurityModal,
    handlerReady,
    setVerifyingWorkplace,
    setShowSecurityModal,
    setIsSessionExpired,
  ]);

  // For admins: Fetch patients when workplace changes (no verification needed)
  useEffect(() => {
    if (!currentWorkplaceId || !workplaces.length || !isAdmin) return;

    // Fetch patients for the selected workplace
    fetchPatients(currentWorkplaceId, 1)
      .then(() => {
        // Patients loaded successfully
      })
      .catch(() => {
        // Set empty patients array on error
        setPatients([]);
        setTotalPatients(0);
        setTotalPages(1);
        setCurrentPage(1);
      });
  }, [
    currentWorkplaceId,
    workplaces.length,
    isAdmin,
    fetchPatients,
    workplaces,
  ]);

  // Check verification status on page load/refresh (skip for admins)
  useEffect(() => {
    if (
      !currentWorkplaceId ||
      !workplaces.length ||
      isAdmin ||
      showSecurityModal
    ) {
      // Admins don't need verification, so skip all checks
      return;
    }

    // Check if workplace is in verified list
    const isVerifiedInStorage = verifiedWorkplaces.includes(currentWorkplaceId);

    if (isVerifiedInStorage) {
      fetchPatients(currentWorkplaceId, 1)
        .then(() => {
          // Verification still valid
        })
        .catch((err) => {
          if (
            err.response &&
            (err.response.status === 401 || err.response.status === 403)
          ) {
            const errorDetail =
              err.response?.data?.detail || err.response?.data?.error || "";
            const isVerificationRequired =
              errorDetail.includes(
                "Workplace access requires security verification",
              ) ||
              errorDetail.includes("verification has expired") ||
              errorDetail.includes("verification_required");

            if (isVerificationRequired) {
              // Clear from verified list since verification expired
              setVerifiedWorkplaces((prev) =>
                prev.filter((id) => id !== currentWorkplaceId),
              );
              localStorage.setItem(
                "verifiedWorkplaces",
                JSON.stringify(
                  verifiedWorkplaces.filter((id) => id !== currentWorkplaceId),
                ),
              );
            }
          }
        });
    } else {
      // Not verified, fetch patients will trigger the modal via error handler
      fetchPatients(currentWorkplaceId, 1);
    }
    setCurrentPage(1);
  }, [
    currentWorkplaceId,
    fetchPatients,
    workplaces.length,
    isAdmin,
    verifiedWorkplaces,
    showSecurityModal,
  ]);

  // --- EVENT HANDLERS ---

  const handleEditClick = (patient) => {
    setEditingPatient({ ...patient });
    setPatientModalMode("edit");
    setShowPatientModal(true);
  };

  // Modal success handlers
  const handleWorkplaceModalSuccess = async (workplaceData) => {
    try {
      if (workplaceData.action === "delete") {
        // Prevent deleting a workplace that has not been verified yet
        const isVerifiedForDeletion =
          isAdmin || verifiedWorkplaces.includes(workplaceData.workplaceId);

        if (!isVerifiedForDeletion) {
          toast.error(
            "Please complete the security verification for this workplace before deleting it.",
          );
          return;
        }

        // Handle delete action once verification is confirmed
        await deleteWorkplace(workplaceData.workplaceId);

        // Check if we're deleting the currently selected workplace
        const isCurrentWorkplace =
          currentWorkplaceId === workplaceData.workplaceId;

        // Remove from local state
        setWorkplaces((prev) => {
          const updatedWorkplaces = prev.filter(
            (wp) => wp.id !== workplaceData.workplaceId,
          );

          // If we deleted the current workplace, switch to the first available one
          if (isCurrentWorkplace && updatedWorkplaces.length > 0) {
            const firstWorkplace = updatedWorkplaces[0];
            setCurrentWorkplaceId(firstWorkplace.id);
            localStorage.setItem("currentWorkplaceId", firstWorkplace.id);

            // If the deleted workplace was verified, automatically verify the new one
            const wasDeletedWorkplaceVerified = verifiedWorkplaces.includes(
              workplaceData.workplaceId,
            );
            setVerifiedWorkplaces((prevVerified) => {
              const newVerified = prevVerified.filter(
                (id) => id !== workplaceData.workplaceId,
              );
              if (
                wasDeletedWorkplaceVerified &&
                !newVerified.includes(firstWorkplace.id)
              ) {
                newVerified.push(firstWorkplace.id);
              }
              return newVerified;
            });
          } else if (isCurrentWorkplace && updatedWorkplaces.length === 0) {
            // No workplaces left, clear current workplace
            setCurrentWorkplaceId(null);
            localStorage.removeItem("currentWorkplaceId");
            setVerifiedWorkplaces([]);
          } else {
            // Just remove from verified workplaces if it was there
            setVerifiedWorkplaces((prevVerified) =>
              prevVerified.filter((id) => id !== workplaceData.workplaceId),
            );
          }

          return updatedWorkplaces;
        });

        toast.success("Workplace deleted successfully!");
      } else if (workplaceModalMode === "add") {
        const response = await createWorkplace(workplaceData);
        const newWorkplace = response.data;
        const updatedWorkplaces = [...workplaces, newWorkplace];
        setWorkplaces(updatedWorkplaces);

        // Always select the newly created workplace
        setCurrentWorkplaceId(newWorkplace.id);
        localStorage.setItem("currentWorkplaceId", newWorkplace.id);
        setShowWorkplaceModal(false);

        // Clear any patients from the previously selected workplace so
        // we don't show old data behind the security modal.
        setPatients([]);
        setTotalPatients(0);
        setTotalPages(1);
        setCurrentPage(1);

        // Always show the security challenge for the new workplace
        setVerifyingWorkplace(newWorkplace);
        setShowSecurityModal(true);
        toast.success("Workplace created successfully!");
      } else if (workplaceModalMode === "edit") {
        // Prepare data for update - convert assistants to assistant_names format
        const updateData = {
          ...workplaceData,
          assistant_names: (workplaceData.assistant_names || []).filter(
            (name) => name.trim(),
          ), // Remove empty names
        };

        const updatedWorkplace = await updateWorkplace(
          editingWorkplace.id,
          updateData,
        );
        setWorkplaces((prevWorkplaces) =>
          prevWorkplaces.map((wp) =>
            wp.id === editingWorkplace.id ? updatedWorkplace.data : wp,
          ),
        );
        toast.success("Workplace updated successfully!");
      }
    } catch (error) {
      // Extract meaningful error message
      let errorMessage = "Failed to save workplace. Please try again.";

      if (error.response && error.response.data) {
        if (error.response.data.detail) {
          errorMessage = error.response.data.detail;
        } else if (typeof error.response.data === "string") {
          errorMessage = error.response.data;
        } else if (error.response.data.message) {
          errorMessage = error.response.data.message;
        }
      } else if (error.message) {
        errorMessage = error.message;
      }

      toast.error(errorMessage);

      // Re-throw the error so the WorkplaceModal can also handle it
      throw error;
    }
  };

  const handlePatientModalSuccess = async (patientData) => {
    try {
      if (patientData.mode === "bulk-upload") {
        // Handle bulk upload results
        const results = patientData.results;
        if (results.successful > 0) {
          // Refresh the patient list to show newly added patients
          await fetchPatients(currentWorkplaceId, currentPage);
          toast.success(
            `Bulk upload completed! ${results.successful} patients added successfully.`,
          );
          if (results.failed > 0) {
            toast.warn(
              `${results.failed} patients failed to upload. Check the upload results for details.`,
            );
          }
        } else {
          toast.error(
            "No patients were successfully uploaded. Please check your CSV file and try again.",
          );
        }
      } else if (patientModalMode === "add" || patientData.mode === "add") {
        // Extract actual workplace_id for admin users with composite IDs
        let actualWorkplaceId = currentWorkplaceId;
        if (currentWorkplace && isAdmin) {
          actualWorkplaceId =
            currentWorkplace.workplace_id || currentWorkplace.id;
        }
        const response = await createPatient(actualWorkplaceId, patientData);
        setPatients((prev) => [...prev, response.data]);
        toast.success("Patient added successfully!");
      } else if (patientModalMode === "edit") {
        // Extract actual workplace_id for admin users with composite IDs
        let actualWorkplaceId = currentWorkplaceId;
        if (currentWorkplace && isAdmin) {
          actualWorkplaceId =
            currentWorkplace.workplace_id || currentWorkplace.id;
        }
        const response = await updatePatient(
          actualWorkplaceId,
          editingPatient.id,
          patientData,
        );
        // Update the patient list with the new data
        setPatients((prevPatients) =>
          prevPatients.map((p) =>
            p.id === editingPatient.id ? response.data : p,
          ),
        );
        toast.success("Patient updated successfully!");
      }
    } catch (error) {
      // Extract specific validation errors
      let errorMessage = "Failed to save patient. Please try again.";

      if (error.response?.data) {
        const errorData = error.response.data;

        // Handle field-specific validation errors
        if (errorData.patient_id) {
          errorMessage = errorData.patient_id[0] || errorData.patient_id;
        } else if (errorData.patient_name) {
          errorMessage = errorData.patient_name[0] || errorData.patient_name;
        } else if (errorData.email) {
          errorMessage = errorData.email[0] || errorData.email;
        } else if (errorData.non_field_errors) {
          errorMessage =
            errorData.non_field_errors[0] || errorData.non_field_errors;
        } else if (errorData.detail) {
          errorMessage = errorData.detail;
        } else if (typeof errorData === "string") {
          errorMessage = errorData;
        }
      }

      toast.error(errorMessage);
    }
  };

  const handleFindPatientSuccess = (result) => {
    if (result.mode === "search-results") {
      // Clear previous search results and display new ones in the main table area
      setPatients([]); // Clear previous results first
      setTimeout(() => {
        setPatients(result.patients);
        setIsSearchResults(true);
        setCurrentPage(1);
        setTotalPages(1);
        setTotalPatients(result.patients.length);
      }, 0); // Use setTimeout to ensure state update happens after clearing
    } else if (result.mode === "patient-selected") {
      // Patient was selected from search results
      setSelectedPatientForNote(result.patient);
      toast.success(`Selected patient: ${result.patient.patient_name}`);
    } else if (result.mode === "switch-to-add") {
      // User wants to add a new patient, pre-fill with search term
      setPatientInitialData({
        patient_id: result.searchTerm || "",
        patient_name: "",
        email: "",
        date_of_birth: "",
        year_of_birth: "",
        age: "",
        gender: "MALE",
      });
      setPatientModalMode("add");
      setShowFindPatientModal(false);
      setShowPatientModal(true);
    }
  };

  const handleModalOpen = (modalId, data = null) => {
    if (modalId === "edit-workplace-modal" && data) {
      // Pass a fresh copy to avoid mutating references and initialize assistants
      const workplaceWithAssistants = {
        ...data,
        assistants:
          data.assistants && data.assistants.length > 0
            ? data.assistants.map((assistant) => ({
                name: assistant.name || assistant,
              }))
            : [{ name: "" }], // Default to one empty assistant if none exist
      };
      setEditingWorkplace(workplaceWithAssistants);
      setWorkplaceModalMode("edit");
      setShowWorkplaceModal(true);
    } else if (modalId === "add-workplace-modal") {
      setWorkplaceModalMode("add");
      setShowWorkplaceModal(true);
    } else if (modalId === "find-patient-modal") {
      setShowFindPatientModal(true);
    }
  };

  const handleWorkplaceClick = async (workplace) => {
    // if (workplace.id === currentWorkplaceId) return; // Avoid re-clicking the same workplace

    const selectWorkplace = (workplace) => {
      setCurrentWorkplaceId(workplace.id);
      localStorage.setItem("currentWorkplaceId", workplace.id);
      localStorage.setItem(`workplace_${workplace.id}_name`, workplace.name);
      // Redirect to patients page (home page) when switching workplaces
      navigate("patients");
    };

    if (isAdmin) {
      // Admins can switch workplaces directly without verification.
      selectWorkplace(workplace);
      return;
    }

    // For non-admin users, check if workplace is already verified
    if (verifiedWorkplaces.includes(workplace.id)) {
      selectWorkplace(workplace);
    } else {
      // Set the workplace to be verified and show the modal
      openSecurityModal(workplace);
    }
  };

  const handleSecurityChallengeSuccess = (workplaceId) => {
    const updatedVerified = [...verifiedWorkplaces, workplaceId];
    const verificationTimestamp = new Date().toISOString();

    // Store verification timestamp for client-side expiry checking
    localStorage.setItem(
      `verification_timestamp_${workplaceId}`,
      verificationTimestamp,
    );

    setVerifiedWorkplaces(updatedVerified);
    setCurrentWorkplaceId(workplaceId);
    localStorage.setItem("currentWorkplaceId", workplaceId);
    localStorage.setItem("verifiedWorkplaces", JSON.stringify(updatedVerified));

    setShowSecurityModal(false);
    setVerifyingWorkplace(null);
    setIsSessionExpired(false); // Reset session expiry flag

    // Re-fetch workplaces to ensure the new one (and its patients) is loaded
    fetchWorkplaces().then(() => {
      // Re-fetch patients for the newly verified workplace
      fetchPatients(workplaceId, 1);
      // If we have a stored return path, send the user back there;
      // otherwise, fall back to the patients view.
      const targetPath = returnPathAfterVerification || "patients";
      setReturnPathAfterVerification(null);
      navigate(targetPath);
    });
  };

  // Show workplace selection modal immediately after login if no verified workplace
  // Also check verification status on page load/refresh
  useEffect(() => {
    // Wait for global handler to be set and workplaces to load
    if (
      isAdmin ||
      workplaces.length === 0 ||
      showSecurityModal ||
      !handlerReady
    )
      return;

    // If no verified workplace, show modal immediately
    if (!isWorkplaceVerified && !hasShownInitialModal) {
      console.log("[Dashboard] No verified workplace, showing security modal");
      setVerifyingWorkplace(null); // Clear any specific workplace
      openSecurityModal(null); // Show the modal with workplace selection
      setHasShownInitialModal(true); // Mark as shown to prevent repeated triggers
      return;
    }

    // If workplace is marked as verified in localStorage, validate it with backend
    // This handles the case where verification expired but localStorage still says verified
    // We proactively make an API call that requires verification to trigger the modal if needed
    if (isWorkplaceVerified && currentWorkplaceId && !hasShownInitialModal) {
      console.log(
        "[Dashboard] Workplace marked as verified, validating with backend:",
        {
          workplaceId: currentWorkplaceId,
          verifiedWorkplaces,
        },
      );

      // Make an API call that requires verification - this will trigger 401 if verification expired
      // The fetchPatients call will validate verification, and if it fails, the error handler will show the modal
      // We mark as checked to prevent duplicate checks, but the API call will still validate
      setHasShownInitialModal(true);

      // Explicitly trigger a verification check by fetching patients
      // This will fail with 401 if verification is expired, triggering the modal via API interceptor
      fetchPatients(currentWorkplaceId, 1).catch(() => {
        // Error is handled by API interceptor and fetchPatients error handler
        console.log(
          "[Dashboard] Verification check failed, modal should be triggered by interceptor",
        );
      });
    }
  }, [
    isAdmin,
    workplaces.length,
    hasShownInitialModal,
    isWorkplaceVerified,
    showSecurityModal,
    currentWorkplaceId,
    verifiedWorkplaces,
    fetchPatients,
  ]);

  const handlePageChange = (newPage) => {
    if (newPage >= 1 && newPage <= totalPages && !isSearchResults) {
      fetchPatients(currentWorkplaceId, newPage);
    }
  };

  const handleClearSearch = () => {
    setIsSearchResults(false); // Reset search results flag
    setCurrentPage(1); // Reset to first page
    fetchPatients(currentWorkplaceId, 1); // Fetch first page of all patients
  };

  const handleAddNewPatientClick = () => {
    setPatientModalMode("add");
    setShowPatientModal(true);
  };

  const handleStartNewNote = (patient) => {
    setSelectedPatientForNote(patient);
    navigate("/dashboard/new-note");
  };

  const handleGenerateUnassignedNote = () => {
    // Check if workplace is verified before allowing unassigned note generation
    if (!isWorkplaceVerified) {
      toast.error(
        "Please verify workplace access before generating an unassigned note.",
      );
      // Show security modal to allow verification
      openSecurityModal(currentWorkplace);
      return;
    }
    // Clear any selected patient and navigate to new note in unassigned mode
    setSelectedPatientForNote(null);
    navigate("/dashboard/new-note", { state: { isUnassigned: true } });
  };

  const handleNoteGenerated = (noteContent, patient) => {
    setGeneratedNoteContent(noteContent);
    setSelectedPatientForNote(patient);
    navigate("/dashboard/review-note");
  };

  if (isLoading && workplaces.length === 0) {
    return <div>Loading...</div>;
  }

  return (
    <div className="flex h-screen bg-gray-100 font-sans">
      <Sidebar
        workplaces={workplaces}
        currentWorkplaceId={currentWorkplaceId}
        handleWorkplaceClick={handleWorkplaceClick}
        handleModalOpen={handleModalOpen}
        handleLogout={handleLogout}
        isSidebarOpen={isSidebarOpen}
        toggleSidebar={toggleSidebar}
      />
      <div
        className={`${isSidebarOpen && window.innerWidth < 768 ? "active" : ""}`}
        onClick={toggleSidebar}
      ></div>
      <main
        className={`flex-grow bg-gray-50 transition-all duration-300 ${
          isSidebarOpen ? "ml-62" : "ml-0"
        } ${
          isSidebarOpen && window.innerWidth < 768
            ? "overflow-hidden"
            : "overflow-y-auto"
        }`}
      >
        <div
          id="main-content"
          className="flex-1 flex flex-col p-2 sm:p-[30px] overflow-x-hidden"
        >
          {shouldShowTrialBanner && (
            <div className="mb-4 flex items-center justify-between gap-4 rounded-2xl bg-gradient-to-r from-teal-500 to-teal-600 px-4 py-3 sm:px-6 sm:py-3.5 text-sm text-white shadow-sm">
              {/* Left: icon + text */}
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15 text-base">
                  ⏱
                </div>
                <div className="flex flex-wrap items-baseline gap-x-1 gap-y-0.5 text-[13px] sm:text-sm">
                  <span className="font-semibold text-white text-base sm:text-[15px]">
                    {trialDaysRemaining} day
                    {trialDaysRemaining === 1 ? "" : "s"}
                  </span>
                  <span className="opacity-90">
                    remaining in your free trial. Subscribe to continue.
                  </span>
                </div>
              </div>

              {/* Right: CTA button */}
              <button
                type="button"
                onClick={handleTrialSubscribeClick}
                className="shrink-0 rounded-full bg-white px-4 py-2 text-xs sm:text-sm font-semibold text-teal-600 shadow-sm hover:bg-teal-50 transition-colors"
              >
                Subscribe Now
              </button>
            </div>
          )}
          <Outlet
            context={{
              patients,
              currentWorkplace,
              currentUser: profile,
              isWorkplaceVerified,
              onEditClick: handleEditClick,
              onViewHistory: handleViewHistory,
              onStartNewNote: handleStartNewNote,
              onGenerateUnassignedNote: handleGenerateUnassignedNote,
              isSearchResults,
              onClearSearch: handleClearSearch,
              onFindPatientClick: () => handleModalOpen("find-patient-modal"),
              onAddNewPatientClick: handleAddNewPatientClick,
              selectedPatientForNote,
              onNoteGenerated: handleNoteGenerated,
              generatedNoteContent,
              setSelectedPatientForNote,
              setGeneratedNoteContent,
              // Pagination context
              currentPage,
              totalPages,
              totalPatients,
              onPageChange: handlePageChange,
            }}
          />
        </div>
      </main>
      {/* New Modal Components */}
      <WorkplaceModal
        isOpen={showWorkplaceModal}
        mode={workplaceModalMode}
        workplace={editingWorkplace}
        onClose={() => {
          setShowWorkplaceModal(false);
          setEditingWorkplace(null);
        }}
        onSuccess={handleWorkplaceModalSuccess}
      />

      <PatientModal
        isOpen={showPatientModal}
        mode={patientModalMode}
        patient={editingPatient}
        currentWorkplaceId={currentWorkplaceId}
        actualWorkplaceId={
          currentWorkplace && isAdmin
            ? currentWorkplace.workplace_id || currentWorkplace.id
            : currentWorkplaceId
        }
        tenantSchema={
          currentWorkplace && isAdmin
            ? currentWorkplace.tenant_schema || null
            : null
        }
        initialData={patientInitialData}
        onClose={() => {
          setShowPatientModal(false);
          setEditingPatient(null);
          setPatientInitialData(null);
        }}
        onSuccess={handlePatientModalSuccess}
        onDelete={handlePatientDelete}
      />

      <FindPatientModal
        isOpen={showFindPatientModal}
        currentWorkplaceId={currentWorkplaceId}
        actualWorkplaceId={
          currentWorkplace && isAdmin
            ? currentWorkplace.workplace_id || currentWorkplace.id
            : currentWorkplaceId
        }
        tenantSchema={
          currentWorkplace && isAdmin
            ? currentWorkplace.tenant_schema || null
            : null
        }
        onClose={() => setShowFindPatientModal(false)}
        onSuccess={handleFindPatientSuccess}
      />

      {/* Security Challenge Modal */}
      <SecurityChallengeModal
        show={showSecurityModal && !isAdmin}
        onClose={() => {
          if (!isSessionExpired) {
            // Only allow closing if not session expired
            setShowSecurityModal(false);
          }
        }}
        workplace={verifyingWorkplace}
        workplaces={workplaces}
        showWorkplaceSelection={true} // Always show the new combined workflow
        isSessionExpired={isSessionExpired} // Pass session expiry flag
        onVerifySuccess={handleSecurityChallengeSuccess}
      />
    </div>
  );
};
export default Dashboard;
