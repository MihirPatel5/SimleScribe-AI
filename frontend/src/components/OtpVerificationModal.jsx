import React, { useEffect, useState } from "react";
import { X, Lock, AlertTriangle } from "lucide-react";
import { dentistApi } from "../api";

const OtpVerificationModal = ({
  isOpen,
  onClose,
  onVerified,
  dentistName,
  mobileNumber,
  dentistId,
  mode = "login",
  managerAction = "ADD", // ADD | EDIT | DELETE for manager auth
  workplaceId = null,
  authorizationId = null,
}) => {
  const [otp, setOtp] = useState(["", "", "", "", "", ""]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [resendCount, setResendCount] = useState(0);

  // Reset OTP state whenever the modal is opened
  useEffect(() => {
    if (isOpen) {
      setOtp(["", "", "", "", "", ""]);
      setError("");
      setResendCount(0);
      setLoading(false);
    }
  }, [isOpen, mode, dentistId]);

  if (!isOpen) return null;

  const isManagerAuth = mode === "manager_auth";

  const handleOtpChange = (e, index) => {
    const value = e.target.value;
    if (/[0-9]/.test(value) || value === "") {
      const next = [...otp];
      next[index] = value;
      setOtp(next);
      if (value !== "" && index < otp.length - 1) {
        const el = document.getElementById(`otp-input-${index + 1}`);
        if (el) el.focus();
      }
    }
  };

  const handleVerify = async () => {
    setError("");
    const fullOtp = otp.join("");
    if (fullOtp.length !== 6) {
      setError("Please enter the complete 6-digit code.");
      return;
    }
    setLoading(true);
    try {
      if (isManagerAuth) {
        // Real backend verification for manager authorization
        await dentistApi.verifyManagerOtp({
          otp: fullOtp,
          action: managerAction,
          workplace_id: workplaceId,
        });
        setOtp(["", "", "", "", "", ""]);
        setError("");
        // Keep the modal in a verifying state briefly so the user sees feedback
        setTimeout(() => {
          setLoading(false);
          onVerified(dentistId);
        }, 1200);
      } else {
        // Existing mock behavior for dentist login OTP
        await new Promise((resolve) => setTimeout(resolve, 1200));
        if (fullOtp === "123456") {
          setOtp(["", "", "", "", "", ""]);
          setError("");
          // Mirror manager flow: brief verifying state before closing
          setTimeout(() => {
            setLoading(false);
            onVerified(dentistId);
          }, 1200);
        } else {
          setLoading(false);
          setError("Invalid code. Please try again.");
        }
      }
    } catch (err) {
      setLoading(false);
      console.error("Failed to verify OTP", err);
      const apiMessage = err?.response?.data?.error;
      setError(apiMessage || "Unable to verify code. Please try again.");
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

    const next = [...otp];
    let i = startIndex;
    for (const d of digits) {
      if (i >= next.length) break;
      next[i] = d;
      i += 1;
    }
    setOtp(next);
  };

  // Auto-verify when all 6 digits are filled (supports paste or typing)
  useEffect(() => {
    const fullOtp = otp.join("");
    if (isOpen && fullOtp.length === 6 && !loading) {
      // Trigger verification without requiring button click
      // Errors/loading are handled inside handleVerify
      handleVerify();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [otp, isOpen, loading]);

  const handleResend = async () => {
    setLoading(true);
    setError("");
    setResendCount((c) => c + 1);

    try {
      if (isManagerAuth) {
        // Resend via manager OTP endpoint
        const payload = authorizationId
          ? { authorization_id: authorizationId }
          : { action: managerAction, workplace_id: workplaceId };
        await dentistApi.resendManagerOtp(payload);
      } else {
        // Mock resend delay for dentist login OTP
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }
    } catch (err) {
      // eslint-disable-next-line no-console
      console.error("Failed to resend OTP", err);
      const apiMessage = err?.response?.data?.error;
      setError(apiMessage || "Unable to resend code. Please try again.");
    }
    setLoading(false);
  };

  return (
    <div className="fixed inset-0 bg-gray-900/70 flex items-center justify-center p-4 z-50 backdrop-blur-sm">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-md p-8 text-center">
        <div className="flex justify-end mb-4">
          <button
            type="button"
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 p-1"
          >
            <X className="w-5 h-6" />
          </button>
        </div>

        <div className="flex flex-col items-center">
          <Lock className="w-12 h-12 text-indigo-600 mb-4 bg-indigo-100 p-2 rounded-full" />
          <h2 className="text-2xl font-bold text-gray-800 mb-2">
            {isManagerAuth
              ? "Manager Authorization Required"
              : "Verify Dentist Profile"}
          </h2>
          <p className="text-sm text-gray-600 mb-6">
            {isManagerAuth
              ? `Enter the code sent to the Practice Manager, ${dentistName} (${mobileNumber}), to authorize administrative action.`
              : `Enter the 6-digit code sent to the mobile phone linked to ${dentistName} (${mobileNumber}).`}
          </p>
        </div>

        <div className="flex justify-center space-x-2 mb-6">
          {otp.map((digit, index) => (
            <input
              key={index}
              id={`otp-input-${index}`}
              type="text"
              maxLength={1}
              value={digit}
              onChange={(e) => handleOtpChange(e, index)}
              onPaste={(e) => handleOtpPaste(e, index)}
              onKeyUp={(e) => {
                if (e.key === "Backspace" && digit === "" && index > 0) {
                  const el = document.getElementById(`otp-input-${index - 1}`);
                  if (el) el.focus();
                }
              }}
              className="w-10 h-12 text-center text-xl font-bold border-2 border-gray-300 rounded-lg focus:ring-indigo-500 focus:border-indigo-500"
              disabled={loading}
            />
          ))}
        </div>

        {error && (
          <p className="text-sm text-red-500 mb-4 flex items-center justify-center">
            <AlertTriangle className="w-4 h-4 mr-1" /> {error}
          </p>
        )}

        <button
          type="button"
          onClick={handleVerify}
          disabled={loading || otp.join("").length !== 6}
          className="w-full px-6 py-3 bg-indigo-600 text-white font-semibold rounded-lg hover:bg-indigo-700 disabled:bg-gray-400 mb-3"
        >
          {loading ? "Verifying..." : "Verify & Continue"}
        </button>

        <div className="text-sm text-gray-600">
          Didn&apos;t receive the code?
          <button
            type="button"
            onClick={handleResend}
            disabled={loading}
            className="ml-2 font-medium text-indigo-600 hover:text-indigo-800 disabled:text-gray-400"
          >
            {loading ? "Sending..." : "Resend Code"}
          </button>
          {resendCount > 0 && (
            <span className="ml-2 text-xs text-gray-500">
              ({resendCount} attempts)
            </span>
          )}
        </div>
      </div>
    </div>
  );
};

export default OtpVerificationModal;
