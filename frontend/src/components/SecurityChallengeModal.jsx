import React, { useState, useEffect, useCallback } from "react";
import { requestWorkplaceAccess, verifyWorkplaceAccess } from "../api";

const SecurityChallengeModal = ({
  show,
  workplace,
  workplaces = [], // Add workplaces prop for selection
  onVerifySuccess,
  onClose,
  showWorkplaceSelection = false, // New prop to control if workplace selection is shown
  isSessionExpired = false, // New prop to indicate if triggered by session expiry
}) => {
  const [currentStep, setCurrentStep] = useState(
    showWorkplaceSelection ? "workplace-selection" : "challenge",
  );
  const [selectedWorkplace, setSelectedWorkplace] = useState(null);
  const [selectedChallengeMethod, setSelectedChallengeMethod] = useState(null);
  const [showDropdown, setShowDropdown] = useState(false);
  const [otp, setOtp] = useState(new Array(6).fill(""));
  const [isVerifying, setIsVerifying] = useState(false);
  const [modalError, setModalError] = useState("");
  const [resendCooldown, setResendCooldown] = useState(0);
  // Reset state when modal opens/closes
  useEffect(() => {
    if (show) {
      // UX Enhancement: If user has only 1 workplace, auto-select it and skip to challenge
      const hasOnlyOneWorkplace = workplaces && workplaces.length === 1;
      const autoSelectedWorkplace = hasOnlyOneWorkplace
        ? workplaces[0]
        : workplace || null;

      // Skip workplace selection if only one workplace exists
      // But if session expired and no workplaces loaded yet, show workplace selection
      const initialStep =
        showWorkplaceSelection && !hasOnlyOneWorkplace
          ? "workplace-selection"
          : isSessionExpired && workplaces.length === 0
            ? "workplace-selection" // Show selection if session expired and no workplaces
            : "challenge";

      setCurrentStep(initialStep);
      setSelectedWorkplace(autoSelectedWorkplace);
      setSelectedChallengeMethod(null);
      setShowDropdown(false);
      setOtp(new Array(6).fill(""));
      setIsVerifying(false);
      setModalError("");
      setResendCooldown(0);
    }
  }, [show, showWorkplaceSelection, workplace, workplaces, isSessionExpired]);

  // Hide modal when photo is taken (camera access)
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.hidden && show) {
        // User likely switched to camera app, hide modal
        onClose();
      }
    };

    const handleDeviceMotion = () => {
      // Device motion might indicate camera usage
      if (show) {
        setTimeout(() => {
          if (document.hidden) {
            onClose();
          }
        }, 1000);
      }
    };

    if (show) {
      document.addEventListener("visibilitychange", handleVisibilityChange);
      window.addEventListener("devicemotion", handleDeviceMotion);
    }

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("devicemotion", handleDeviceMotion);
    };
  }, [show, onClose]);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (showDropdown && !event.target.closest(".dropdown-container")) {
        setShowDropdown(false);
      }
    };

    if (showDropdown) {
      document.addEventListener("mousedown", handleClickOutside);
    }

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [showDropdown]);

  // Cooldown timer effect
  useEffect(() => {
    if (resendCooldown > 0) {
      const timer = setTimeout(
        () => setResendCooldown(resendCooldown - 1),
        1000,
      );
      return () => clearTimeout(timer);
    }
  }, [resendCooldown]);

  // Prevent ESC key from closing modal during OTP verification or session expiry
  useEffect(() => {
    const handleKeyDown = (event) => {
      if (
        event.key === "Escape" &&
        (currentStep === "otp" || isSessionExpired)
      ) {
        // Prevent ESC from closing during:
        // 1. OTP verification - user must complete
        // 2. Session expiry - user MUST re-authenticate
        event.preventDefault();
        event.stopPropagation();
      }
    };

    if (show) {
      document.addEventListener("keydown", handleKeyDown);
    }

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [show, currentStep, isSessionExpired]);

  const handleVerifyOtp = useCallback(
    async (e) => {
      if (e) e.preventDefault(); // Allow calling without an event
      const workplaceToUse = selectedWorkplace || workplace;
      if (!workplaceToUse || isVerifying) return;

      const otpString = otp.join("");
      if (otpString.length !== 6) {
        setModalError("Please enter a 6-digit code.");
        return;
      }

      setModalError("");
      setIsVerifying(true);

      try {
        const response = await verifyWorkplaceAccess(
          workplaceToUse.id,
          otpString,
        );

        // Wait for 2 seconds to show verifying state
        setTimeout(() => {
          onVerifySuccess(workplaceToUse.id);
          onClose(); // Close modal after successful verification
        }, 2000);
      } catch (error) {
        console.error("Failed to verify OTP:", error);

        // Wait for 2 seconds to show verifying state (same as success flow)
        setTimeout(() => {
          setModalError("Invalid or expired OTP. Please try again.");
          setOtp(new Array(6).fill("")); // Clear OTP fields on error
          const firstInput = document.querySelector('input[name="otp"]');
          if (firstInput) firstInput.focus();
          setIsVerifying(false); // Stop verifying on error
        }, 2000);
      }
    },
    [selectedWorkplace, workplace, isVerifying, otp, onVerifySuccess, onClose],
  );

  // Auto-submit OTP when all fields are filled
  useEffect(() => {
    if (otp.join("").length === 6 && currentStep === "otp") {
      handleVerifyOtp();
    }
  }, [otp, currentStep, handleVerifyOtp]);

  const handleSmsSelect = async () => {
    const workplaceToUse = selectedWorkplace || workplace;

    if (!workplaceToUse) {
      setModalError("Please select a workplace first.");
      return;
    }

    setSelectedChallengeMethod("sms");
    setModalError("");

    try {
      const response = await requestWorkplaceAccess(workplaceToUse.id);
      setResendCooldown(60); // Start cooldown
      setCurrentStep("otp"); // Move to OTP step on success
    } catch (error) {
      console.error("[SecurityChallengeModal] OTP request failed:", {
        workplaceId: workplaceToUse.id,
        error: error.response?.data || error.message,
        timestamp: new Date().toISOString(),
      });
      const errorMessage =
        error.response?.data?.error ||
        "An unexpected error occurred. Please try again.";
      setModalError(errorMessage);
    }
  };

  const handleRequestOtp = async () => {
    const workplaceToUse = selectedWorkplace || workplace;
    if (!workplaceToUse) return;
    setModalError("");
    try {
      await requestWorkplaceAccess(workplaceToUse.id);
      setResendCooldown(60); // Start cooldown timer
    } catch (error) {
      console.error("Failed to request OTP:", error);
      const errorMessage =
        error.response?.data?.error ||
        "An unexpected error occurred. Please try again.";
      setModalError(errorMessage);
    }
  };

  const handleOtpInputChange = (e, index) => {
    const { value } = e.target;
    if (isNaN(value)) return; // Only allow numbers

    const newOtp = [...otp];
    newOtp[index] = value;
    setOtp(newOtp);

    // Move to next input
    if (value && e.target.nextSibling) {
      e.target.nextSibling.focus();
    }
  };

  const handleOtpKeyDown = (e, index) => {
    // Move focus to previous input on backspace
    if (e.key === "Backspace" && !otp[index] && e.target.previousSibling) {
      e.target.previousSibling.focus();
    }
  };

  // Allow pasting the entire OTP (e.g., "123456") into any box
  const handleOtpPaste = (e, startIndex) => {
    if (!e || typeof startIndex !== "number") return;
    e.preventDefault();
    const raw =
      (e.clipboardData || window.clipboardData)?.getData("text") || "";
    const digits = raw.replace(/\D/g, "").slice(0, otp.length);
    if (!digits.length) return;

    const newOtp = [...otp];
    let i = startIndex;
    for (const d of digits) {
      if (i >= newOtp.length) break;
      newOtp[i] = d;
      i += 1;
    }
    setOtp(newOtp);

    // Focus next input after the last filled one
    const container = e.target?.parentElement;
    if (container) {
      const inputs = container.querySelectorAll('input[name="otp"]');
      const nextIndex = Math.min(i, newOtp.length - 1);
      if (inputs[nextIndex]) inputs[nextIndex].focus();
    }
  };

  const handleResendOtp = () => {
    if (resendCooldown === 0) {
      handleRequestOtp();
    }
  };

  if (!show) return null;
  // Allow modal to show if showWorkplaceSelection is true OR if workplace is provided OR if session expired
  // This ensures the modal shows even when session expires and workplace might not be loaded yet
  if (!showWorkplaceSelection && !workplace && !isSessionExpired) return null;

  // Handle modal overlay click - prevent closing during OTP verification or session expiry
  const handleOverlayClick = () => {
    // Don't allow closing if:
    // 1. Currently in OTP step - user must complete verification
    // 2. Session expired - user MUST re-authenticate
    if (currentStep !== "otp" && !isSessionExpired) {
      onClose();
    }
  };

  return (
    <div className="modal-overlay" onClick={handleOverlayClick}>
      <div
        className="modal-content security-challenge-modal"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Only show close button when not in OTP verification step AND not session expired */}
        {currentStep !== "otp" && !isSessionExpired && (
          <button className="modal-close-button" onClick={onClose}>
            &times;
          </button>
        )}

        {currentStep === "workplace-selection" && (
          <div className="h-full flex flex-col">
            <div className="modal-body">
              <h2 className="text-center text-2xl font-bold mb-4 text-gray-800">
                {isSessionExpired
                  ? "Session Expired - Re-authentication Required"
                  : "Select Workplace & Verify"}
              </h2>
              {workplaces.length === 0 ? (
                <div className="text-center mb-6">
                  <p className="text-red-600 font-semibold mb-2">
                    Unable to load workplaces. Please refresh the page.
                  </p>
                  <p className="text-sm text-gray-500">
                    If the problem persists, please contact support.
                  </p>
                </div>
              ) : (
                <>
                  <p className="text-center text-gray-500 mb-2">
                    You have access to{" "}
                    <span className="font-semibold text-gray-700">
                      {workplaces.length} workplaces
                    </span>
                    .
                  </p>
                  <p className="text-center text-gray-500 mb-6">
                    {isSessionExpired
                      ? "Your session has expired. Please select your workplace and verify your access to continue."
                      : "Choose your workplace to continue and verify your access."}
                  </p>
                </>
              )}

              <div className="space-y-6">
                {/* Step 1: Select Workplace */}
                <div className="relative">
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    1. Select Workplace
                  </label>
                  <div className="relative dropdown-container">
                    <button
                      type="button"
                      onClick={() => setShowDropdown(!showDropdown)}
                      className={`block w-full pl-3 pr-10 py-2 text-base border-gray-300 border focus:outline-none focus:ring-teal-500 focus:border-teal-500 sm:text-sm rounded-md text-left ${
                        selectedWorkplace ? "bg-gray-200" : "bg-white"
                      }`}
                    >
                      <span
                        className={
                          selectedWorkplace ? "text-gray-900" : "text-gray-500"
                        }
                      >
                        {selectedWorkplace
                          ? selectedWorkplace.name
                          : "Please select a workplace..."}
                      </span>
                      <span className="absolute inset-y-0 right-0 flex items-center pr-2 pointer-events-none">
                        <svg
                          className="h-5 w-5 text-gray-400"
                          viewBox="0 0 20 20"
                          fill="currentColor"
                        >
                          <path
                            fillRule="evenodd"
                            d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z"
                            clipRule="evenodd"
                          />
                        </svg>
                      </span>
                    </button>

                    {showDropdown && (
                      <div className="absolute z-10 mt-1 w-full bg-white shadow-lg max-h-60 rounded-md py-1 text-base ring-1 ring-black ring-opacity-5 overflow-auto focus:outline-none sm:text-sm">
                        <div className="py-1">
                          <div className="px-3 py-2 text-xs font-medium text-gray-500 uppercase tracking-wide bg-gray-50">
                            Please select a workplace...
                          </div>
                          {workplaces.map((wp) => (
                            <button
                              key={wp.id}
                              type="button"
                              onClick={() => {
                                setSelectedWorkplace(wp);
                                setShowDropdown(false);
                                setModalError(""); // Clear any previous errors
                              }}
                              className={`w-full text-left px-3 py-2 focus:outline-none focus:bg-teal-300 ${
                                selectedWorkplace?.id === wp.id
                                  ? "bg-teal-500 font-medium text-white hover:bg-teal-700"
                                  : "text-gray-900 hover:bg-gray-200"
                              }`}
                            >
                              {wp.name}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Step 2: Security Challenge */}
                <div
                  className={`transition-opacity ${!selectedWorkplace ? "opacity-40" : ""}`}
                >
                  <p className="block text-sm font-medium text-gray-700 mb-2">
                    2. Security Challenge
                  </p>
                  <div className="space-y-3">
                    <button
                      onClick={handleSmsSelect}
                      disabled={!selectedWorkplace}
                      className={`w-full text-left p-4 border rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 disabled:cursor-not-allowed disabled:opacity-50 ${
                        selectedChallengeMethod === "sms"
                          ? "border-teal-400 bg-teal-50 ring-2 ring-teal-400"
                          : "bg-teal-50 hover:bg-teal-100 border-teal-300 hover:border-teal-300"
                      }`}
                    >
                      <p className="font-semibold text-gray-800">
                        One-Time PIN via SMS
                      </p>
                      <p className="text-sm text-gray-500">
                        {selectedWorkplace
                          ? `A 6-digit code will be sent for ${selectedWorkplace.name}.`
                          : "A 6-digit code will be sent to your registered mobile number."}
                      </p>
                    </button>
                    <div className="w-full text-left p-4 border border-gray-200 rounded-lg bg-gray-50 cursor-not-allowed">
                      <p className="font-semibold text-gray-400">
                        Biometric Challenge{" "}
                        <span className="text-xs font-bold bg-gray-200 text-gray-500 px-2 py-1 rounded-full ml-2">
                          Coming Soon
                        </span>
                      </p>
                      <p className="text-sm text-gray-400">
                        Use Face Recognition via the mobile app to authenticate.
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {modalError && (
                <p className="text-red-600 mt-4 text-center">{modalError}</p>
              )}
            </div>
          </div>
        )}

        {currentStep === "challenge" && (
          <div className="h-full flex flex-col">
            <div className="modal-body">
              <h2 className="text-center text-2xl font-bold mb-3 text-gray-800">
                Security Challenge
              </h2>
              {/* Show workplace name prominently, especially for auto-selected single workplace */}
              <div className="text-center mb-4">
                <p className="text-gray-500 text-sm mb-2">
                  Verifying access to:
                </p>
                <p className="text-lg font-semibold text-teal-600 bg-teal-50 py-2 px-4 rounded-lg inline-block">
                  {(selectedWorkplace || workplace)?.name}
                </p>
              </div>
              <p className="text-center text-gray-500 text-sm mb-6">
                Please choose a verification method below.
              </p>
              <div className="space-y-3">
                <button
                  onClick={handleSmsSelect}
                  disabled={!selectedWorkplace && !workplace}
                  className={`w-full text-left p-3 border rounded-lg cursor-pointer transition-colors focus:outline-none focus:ring-2 focus:ring-teal-600 disabled:cursor-not-allowed disabled:opacity-50 ${
                    selectedChallengeMethod === "sms"
                      ? "border-teal-500 bg-teal-100 ring-2 ring-teal-500"
                      : "border-teal-400 bg-teal-50 hover:bg-teal-100"
                  }`}
                >
                  <h3 className="text-lg font-bold text-gray-800 mb-1">
                    One-Time PIN via SMS
                  </h3>
                  <p className="text-sm text-gray-600">
                    A 6-digit code will be sent to your registered mobile
                    number.
                  </p>
                </button>
                <div className="p-3 border border-gray-50 bg-gray-100 rounded-lg cursor-not-allowed">
                  <h3 className="text-lg font-bold text-gray-400 mb-1">
                    Biometric Challenge{" "}
                    <span className="text-xs bg-gray-200 text-gray-500 font-semibold px-2 py-1 rounded-full ml-1">
                      Coming Soon
                    </span>
                  </h3>
                  <p className="text-sm text-gray-600">
                    Use Face Recognition via the mobile app to authenticate.
                  </p>
                </div>
              </div>

              {modalError && (
                <p className="text-red-600 mt-4 text-center">{modalError}</p>
              )}
            </div>
          </div>
        )}

        {currentStep === "otp" && (
          <form onSubmit={handleVerifyOtp} className="h-full flex flex-col">
            <div className="modal-body">
              <h2 className="text-center text-2xl font-bold mb-2 text-gray-800">
                Enter Security Code
              </h2>
              <p className="text-center text-gray-500 mb-6">
                A 6-digit code was sent to your mobile to access{" "}
                {(selectedWorkplace || workplace)?.name}.
              </p>
              <div className="flex items-center justify-center gap-2 sm:gap-3 mb-6">
                {otp.map((data, index) => {
                  return (
                    <input
                      key={index}
                      type="tel"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      name="otp"
                      autoComplete="one-time-code"
                      maxLength="1"
                      className="w-12 h-14 sm:w-14 sm:h-16 text-center text-2xl sm:text-3xl font-bold text-gray-700 bg-gray-100 border-2 border-gray-200 rounded-lg focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500 transition"
                      value={data}
                      onChange={(e) => handleOtpInputChange(e, index)}
                      onKeyDown={(e) => handleOtpKeyDown(e, index)}
                      onFocus={(e) => e.target.select()}
                      onPaste={(e) => handleOtpPaste(e, index)}
                    />
                  );
                })}
              </div>
              {modalError && (
                <p className="text-red-600 text-center mb-4">{modalError}</p>
              )}
            </div>

            <div className="modal-footer">
              <button
                type="submit"
                className="w-full bg-teal-500 hover:bg-teal-600 text-white font-bold py-2.5 px-6 rounded-lg shadow-sm disabled:bg-teal-400 disabled:cursor-not-allowed flex items-center justify-center text-sm"
                disabled={isVerifying}
              >
                {isVerifying ? (
                  <>
                    <svg
                      className="animate-spin -ml-1 mr-3 h-5 w-5 text-white"
                      xmlns="http://www.w3.org/2000/svg"
                      fill="none"
                      viewBox="0 0 24 24"
                    >
                      <circle
                        className="opacity-25"
                        cx="12"
                        cy="12"
                        r="10"
                        stroke="currentColor"
                        strokeWidth="4"
                      ></circle>
                      <path
                        className="opacity-75"
                        fill="currentColor"
                        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                      ></path>
                    </svg>
                    Verifying...
                  </>
                ) : (
                  "Verify"
                )}
              </button>
              <p className="text-center text-sm text-gray-500 mt-4">
                Don't receive the code?{" "}
                <span
                  className={`font-semibold cursor-pointer ${
                    resendCooldown > 0
                      ? "text-gray-400 cursor-not-allowed"
                      : "text-teal-500 hover:text-teal-600"
                  }`}
                  onClick={handleResendOtp}
                >
                  {resendCooldown > 0
                    ? `Resend (${resendCooldown}s)`
                    : "Resend"}
                </span>
              </p>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

export default SecurityChallengeModal;
