import React, { useState, useEffect } from "react";
import { Plus, Pencil, Trash2, LogIn, Check } from "lucide-react";
import BillingAuthorizationModal from "../components/BillingAuthorizationModal";
import {
  dentistApi,
  getWorkplacePreferences,
  getWorkplaceAssistants,
} from "../api";
import OtpVerificationModal from "../components/OtpVerificationModal";
import DentistEditModal from "../components/DentistEditModal";
import DeleteConfirmationModal from "../components/DeleteConfirmationModal";

const maskMobile = (raw) => {
  if (!raw) return "Not set";
  const digits = String(raw);
  const last3 = digits.slice(-3);
  return `XX-XXX-XXX-${last3}`;
};

const DentistManagement = () => {
  const [dentists, setDentists] = useState([]);
  const [activeProfileId, setActiveProfileId] = useState(null);
  const [loadingAction, setLoadingAction] = useState(null);

  const [isOtpModalOpen, setIsOtpModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [isManagerOtpOpen, setIsManagerOtpOpen] = useState(false);

  const [modalDentist, setModalDentist] = useState(null);
  const [pendingAction, setPendingAction] = useState(null);
  const [managerAuthorizationId, setManagerAuthorizationId] = useState(null);

  const [assistantOptions, setAssistantOptions] = useState([]);

  const categoryOptions = [
    "General Dentist",
    "Periodontist",
    "Endodontist",
    "Orthodontist",
    "Prosthodontist",
    "Oral Surgeon",
  ];

  const currentWorkplaceId = Number(localStorage.getItem("currentWorkplaceId"));

  // Load dentists from backend
  const loadDentists = async () => {
    try {
      const res = await dentistApi.getDentists(currentWorkplaceId);
      setDentists(res.data || []);
    } catch (e) {
      // eslint-disable-next-line no-console
      console.error("Failed to fetch dentists", e);
    }
  };

  useEffect(() => {
    loadDentists();

    // Check if returning from Stripe checkout success
    const urlParams = new URLSearchParams(window.location.search);
    const sessionId = urlParams.get("session_id");
    if (sessionId) {
      // Payment was successful, refresh dentist list after a short delay
      // to allow webhook to process
      setTimeout(() => {
        loadDentists();
      }, 2000);
    }

    // Load assistant names from workplace assistants endpoint,
    // with fallback to workplace preferences JSON if needed.
    const fetchAssistants = async () => {
      if (!currentWorkplaceId) return;
      try {
        // Primary source: assistants endpoint
        const assistantsRes = await getWorkplaceAssistants(currentWorkplaceId);
        const rawAssistantData = assistantsRes?.data || [];
        const assistantList = Array.isArray(rawAssistantData)
          ? rawAssistantData
          : rawAssistantData.results || [];

        let assistants = assistantList
          .map((a) => a && a.name)
          .filter((name) => typeof name === "string" && name.trim().length > 0);

        // Fallback: preferences.dental_assistants if assistants list is empty
        if (!assistants.length) {
          const prefsRes = await getWorkplacePreferences(currentWorkplaceId);
          const prefs = prefsRes?.data || {};
          const rawAssistants = prefs.dental_assistants || [];
          assistants = rawAssistants
            .map((item) => {
              if (!item) return null;
              if (typeof item === "string") return item;
              if (typeof item === "object") {
                return item.name || item.label || null;
              }
              return null;
            })
            .filter(
              (name) => typeof name === "string" && name.trim().length > 0,
            );
        }

        setAssistantOptions(assistants);
      } catch (e) {
        // eslint-disable-next-line no-console
        console.error("Failed to fetch workplace assistants", e);
      }
    };

    fetchAssistants();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const refreshAndCloseEdit = async () => {
    await loadDentists();
    setIsEditModalOpen(false);
    setModalDentist(null);
  };

  // --- Manager Authorization Flow ---

  const handleManagerAuthorizationStart = async (actionType, dentist) => {
    setPendingAction({ type: actionType, dentist });
    setLoadingAction("manager");

    try {
      const payload = {
        action: actionType,
        workplace_id: currentWorkplaceId,
        target_dentist_id: dentist?.id ?? null,
      };
      const res = await dentistApi.requestManagerOtp(payload);
      setManagerAuthorizationId(res?.data?.authorization_id ?? null);
      setIsManagerOtpOpen(true);
      setModalDentist(dentist || null);
    } catch (e) {
      // eslint-disable-next-line no-console
      console.error("Failed to request manager OTP", e);
    }

    setLoadingAction(null);
  };

  const handleManagerOtpVerified = () => {
    setIsManagerOtpOpen(false);
    setManagerAuthorizationId(null);
    if (!pendingAction) return;
    const { type, dentist } = pendingAction;

    if (type === "ADD") {
      setModalDentist(null);
      setIsEditModalOpen(true);
    } else if (type === "EDIT") {
      setModalDentist(dentist);
      setIsEditModalOpen(true);
    } else if (type === "DELETE") {
      setModalDentist(dentist);
      setIsDeleteModalOpen(true);
    }
    setPendingAction(null);
  };

  // --- UI Handlers ---

  const handleAddClick = () => {
    handleManagerAuthorizationStart("ADD", null);
  };

  const handleEditClick = (dentist) => {
    handleManagerAuthorizationStart("EDIT", dentist);
  };

  const handleDeleteClick = (dentist) => {
    handleManagerAuthorizationStart("DELETE", dentist);
  };

  // --- Save / Delete with backend integration ---

  const handleSaveDentist = async (formDentist) => {
    console.log(
      "[DentistManagement] handleSaveDentist called with:",
      formDentist,
    );

    // Join country code and mobile number
    const fullMobile = formDentist.countryCode
      ? `${formDentist.countryCode} ${formDentist.mobile}`.trim()
      : formDentist.mobile;

    const payload = {
      full_name: formDentist.name,
      email: formDentist.email,
      mobile_phone_number: fullMobile,
      dentist_category: formDentist.category,
      preferred_salutation: "Dr.",
      password: formDentist.password || "",
    };

    console.log("[DentistManagement] Final payload prepared:", payload);

    try {
      if (formDentist.id) {
        console.log(
          "[DentistManagement] Calling updateDentist (PUT) for ID:",
          formDentist.id,
        );
        await dentistApi.updateDentist(formDentist.id, payload);
      } else {
        console.log("[DentistManagement] Calling addDentist (POST)");
        const response = await dentistApi.addDentist(payload);
        console.log(
          "[DentistManagement] POST response success:",
          response.data,
        );
      }
    } catch (e) {
      console.error(
        "[DentistManagement] API Error:",
        e.response?.data || e.message,
      );
    }
    console.log("[DentistManagement] Refreshing dentist list...");
    await refreshAndCloseEdit();
  };

  const handleConfirmDeletion = async () => {
    if (!modalDentist) return;
    try {
      await dentistApi.deleteDentist(modalDentist.id);
      await loadDentists();
    } catch (e) {
      // eslint-disable-next-line no-console
      console.error("Failed to delete dentist", e);
    }
    setIsDeleteModalOpen(false);
    setModalDentist(null);
  };

  // --- Dentist Login OTP ---

  const handleLogInAsDentist = async (dentist) => {
    setLoadingAction(dentist.id);
    await new Promise((resolve) => setTimeout(resolve, 1200));
    setLoadingAction(null);
    setModalDentist({
      id: dentist.id,
      name: dentist.full_name,
      mobile: maskMobile(dentist.mobile_phone_number),
    });
    setIsOtpModalOpen(true);
  };

  const handleOtpVerified = (id) => {
    setActiveProfileId(id);
    setIsOtpModalOpen(false);
  };

  return (
    <div className="flex h-full bg-gray-50">
      {/* Main content only; outer Dashboard already provides sidebar */}
      <div className="flex-1 p-8 overflow-auto">
        <div className="flex flex-wrap gap-y-2 justify-between items-center mb-6">
          <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">
            Dentist Profile Management
          </h1>
          <button
            type="button"
            onClick={handleAddClick}
            disabled={loadingAction === "manager"}
            className="flex items-center space-x-2 px-4 py-2 bg-teal-600 text-white font-semibold rounded-lg shadow-md hover:bg-teal-700 disabled:bg-gray-400"
          >
            {loadingAction === "manager" ? (
              "Authorizing..."
            ) : (
              <>
                <Plus className="w-5 h-5" />
                <span>Add Dentist</span>
              </>
            )}
          </button>
        </div>

        <p className="text-sm text-gray-600 mb-6">
          Review and manage all Dentist profiles associated with your workplace.
          Use the
          <span className="font-semibold"> "Log In as Dentist" </span>
          button to select a profile for generating patient notes (requires
          mobile verification).
        </p>

        <div className="space-y-4">
          {dentists.map((dentist) => (
            <div
              key={dentist.id}
              className="bg-white p-6 rounded-xl shadow-lg border border-gray-200 flex items-center justify-between"
            >
              <div className="flex-1 min-w-0">
                <p className="text-xl font-semibold text-gray-800">
                  {dentist.full_name}
                </p>
                <div className="text-sm text-gray-500 mt-1 space-y-0.5">
                  <p>Category: {dentist.dentist_category}</p>
                  <p>
                    Mobile (for OTP): {maskMobile(dentist.mobile_phone_number)}
                  </p>
                </div>
                {activeProfileId === dentist.id && (
                  <span className="mt-2 inline-flex items-center px-3 py-1 text-xs font-medium bg-green-100 text-green-700 rounded-full">
                    <Check className="w-4 h-4 mr-1" /> ACTIVE FOR NOTE
                    GENERATION
                  </span>
                )}
              </div>

              <div className="flex space-x-3 items-center">
                <button
                  type="button"
                  onClick={() => handleLogInAsDentist(dentist)}
                  disabled={loadingAction === dentist.id}
                  className="flex items-center space-x-2 px-4 py-2 bg-indigo-600 text-white text-sm font-medium rounded-lg hover:bg-indigo-700 disabled:bg-indigo-400"
                  title="Select this profile for note generation (requires OTP)."
                >
                  {loadingAction === dentist.id
                    ? "Sending OTP..."
                    : activeProfileId === dentist.id
                      ? "Re-Verify"
                      : "Log In as Dentist"}
                  {loadingAction !== dentist.id && (
                    <LogIn className="w-4 h-4" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => handleEditClick(dentist)}
                  className="p-3 bg-gray-100 text-gray-600 rounded-lg hover:bg-gray-200"
                  title="Edit Profile Details (Requires Manager Auth)"
                >
                  <Pencil className="w-5 h-5" />
                </button>

                <button
                  type="button"
                  onClick={() => handleDeleteClick(dentist)}
                  className="p-3 bg-red-100 text-red-600 rounded-lg hover:bg-red-200"
                  title="Delete Profile (Requires Manager Auth)"
                >
                  <Trash2 className="w-5 h-5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* OTP Modal for Dentist Login */}
      {isOtpModalOpen && modalDentist && (
        <OtpVerificationModal
          isOpen={isOtpModalOpen}
          onClose={() => setIsOtpModalOpen(false)}
          onVerified={handleOtpVerified}
          dentistName={modalDentist.name}
          mobileNumber={modalDentist.mobile}
          dentistId={modalDentist.id}
          mode="login"
        />
      )}

      {/* OTP Modal for Manager Authorization */}
      {isManagerOtpOpen && (
        <OtpVerificationModal
          isOpen={isManagerOtpOpen}
          onClose={() => setIsManagerOtpOpen(false)}
          onVerified={handleManagerOtpVerified}
          dentistName={modalDentist?.full_name || "Practice Manager"}
          mobileNumber={maskMobile(modalDentist?.mobile_phone_number || "")}
          dentistId={modalDentist?.id || 0}
          mode="manager_auth"
          managerAction={pendingAction?.type || "ADD"}
          workplaceId={currentWorkplaceId}
          authorizationId={managerAuthorizationId}
        />
      )}

      {/* Edit / Add Dentist Modal */}
      {isEditModalOpen && (
        <DentistEditModal
          isOpen={isEditModalOpen}
          onClose={() => setIsEditModalOpen(false)}
          onSubmit={handleSaveDentist}
          currentDentist={modalDentist}
          dentistCount={dentists.length}
          BillingAuthorizationModal={BillingAuthorizationModal}
          categoryOptions={categoryOptions}
          assistantOptions={assistantOptions}
        />
      )}

      {/* Delete Confirmation Modal */}
      {isDeleteModalOpen && modalDentist && (
        <DeleteConfirmationModal
          isOpen={isDeleteModalOpen}
          onClose={() => setIsDeleteModalOpen(false)}
          onConfirm={handleConfirmDeletion}
          dentistName={modalDentist.full_name}
          dentistCount={dentists.length}
        />
      )}
    </div>
  );
};

export default DentistManagement;
