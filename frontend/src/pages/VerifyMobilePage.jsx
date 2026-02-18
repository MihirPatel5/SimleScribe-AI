import React, { useState, useRef, useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import api from "../api";

const VerifyMobilePage = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { userId, mobileNumber, loginUrl, token, mobileVerificationToken } =
    location.state || {};
  const [otp, setOtp] = useState(Array(6).fill(""));
  const inputsRef = useRef(Array(6).fill(null));
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);

  // Handle OTP paste from clipboard
  const handlePaste = (e) => {
    e.preventDefault();
    const pastedData = e.clipboardData.getData("text/plain").trim();
    const otpArray = pastedData
      .split("")
      .filter((char) => /^\d+$/.test(char))
      .slice(0, 6); // Take first 6 digits

    if (otpArray.length === 6) {
      const newOtp = [...otp];
      otpArray.forEach((digit, index) => {
        newOtp[index] = digit;
      });
      setOtp(newOtp);
      inputsRef.current[5]?.focus(); // Focus the last input
    }
  };

  const handleChange = (element, index) => {
    const value = element.value;
    if (value && isNaN(value)) return false;

    const newOtp = [...otp];
    newOtp[index] = value;
    setOtp(newOtp);

    // Auto-focus next input
    if (value !== "" && index < 5) {
      inputsRef.current[index + 1]?.focus();
    }
  };

  const handleKeyDown = (e, index) => {
    if (e.key === "Backspace") {
      if (!otp[index] && index > 0) {
        // Move to previous input on backspace if current is empty
        const prevInput = inputsRef.current[index - 1];
        if (prevInput) {
          prevInput.focus();
        }
      }
    } else if (e.key === "ArrowLeft" && index > 0) {
      e.preventDefault();
      inputsRef.current[index - 1]?.focus();
    } else if (e.key === "ArrowRight" && index < 5) {
      e.preventDefault();
      inputsRef.current[index + 1]?.focus();
    } else if (e.key === " " || (e.key === "v" && (e.ctrlKey || e.metaKey))) {
      // Handle Ctrl+V or Cmd+V
      e.preventDefault();
      navigator.clipboard.readText().then((text) => {
        const pastedData = text.trim();
        const otpArray = pastedData
          .split("")
          .filter((char) => /^\d+$/.test(char))
          .slice(0, 6);
        if (otpArray.length === 6) {
          const newOtp = [...otp];
          otpArray.forEach((digit, i) => {
            if (i < 6) newOtp[i] = digit;
          });
          setOtp(newOtp);
          inputsRef.current[5]?.focus();
        }
      });
    }
  };

  // Auto-submit when all OTP digits are entered
  useEffect(() => {
    if (otp.every((digit) => digit !== "") && otp.length === 6) {
      handleSubmit({ preventDefault: () => {} });
    }
  }, [otp]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (otp.some((digit) => digit === "")) return;

    setError(null);
    setLoading(true);

    // Use token from registration (new flow) or userId (old flow for backward compatibility)
    const verificationToken = mobileVerificationToken || token;

    if (!verificationToken) {
      setError("Verification token is missing. Please register again.");
      setLoading(false);
      return;
    }

    const payload = {
      token: verificationToken, // Backend expects 'token' not 'userId'
      otp: otp.join(""),
    };

    try {
      const response = await api.post("/api/auth/verify-mobile-otp/", payload);
      // Extract email verification token from response for next step
      const emailVerificationToken = response.data?.email_verification_token;
      navigate("/confirm-email", {
        state: {
          userId, // Keep for backward compatibility
          loginUrl,
          token: emailVerificationToken, // Pass email verification token
          emailVerificationToken, // Also pass with explicit name
        },
      });
    } catch (err) {
      setError(
        err.response?.data?.error ||
          "An unexpected error occurred. Please try again.",
      );
      console.error("Mobile verification failed:", err);
    } finally {
      setLoading(false);
    }
  };

  const handleResendCode = async () => {
    try {
      setLoading(true);
      // Use token for resend (new flow) or userId (old flow)
      const verificationToken = mobileVerificationToken || token;
      if (!verificationToken) {
        setError("Verification token is missing. Please register again.");
        return;
      }
      await api.post("/api/auth/resend-mobile-otp/", {
        token: verificationToken,
      });
      // Optionally show success message
    } catch (err) {
      setError("Failed to resend code. Please try again.");
      console.error("Resend OTP failed:", err);
    } finally {
      setLoading(false);
    }
  };

  const maskedMobile = mobileNumber ? `******${mobileNumber.slice(-3)}` : "";

  return (
    <div className="min-h-screen bg-teal-600 flex items-center justify-center py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-md w-full bg-white p-8 rounded-lg shadow-md text-center">
        <h2 className="text-2xl font-bold text-gray-800 mb-2">
          Verify Your Mobile
        </h2>
        <p className="text-gray-600 mb-8">
          We've sent a 6-digit code to your mobile number ending in{" "}
          {maskedMobile}.
        </p>
        <form onSubmit={handleSubmit}>
          {error && (
            <div className="p-3 mb-4 bg-red-100 border border-red-400 text-red-700 rounded-md text-center">
              {error}
            </div>
          )}
          <div
            className="flex justify-center items-center gap-2 mb-6"
            onPaste={handlePaste}
          >
            {otp.map((digit, index) => (
              <React.Fragment key={index}>
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={1}
                  className="w-12 h-12 text-center text-2xl border border-gray-300 rounded-md shadow-sm focus:ring-teal-500 focus:border-teal-500"
                  value={digit}
                  onChange={(e) => handleChange(e.target, index)}
                  onFocus={(e) => e.target.select()}
                  onKeyDown={(e) => handleKeyDown(e, index)}
                  ref={(el) => (inputsRef.current[index] = el)}
                  disabled={loading}
                />
                {index === 2 && (
                  <span className="text-2xl font-semibold">-</span>
                )}
              </React.Fragment>
            ))}
          </div>
          <button
            type="submit"
            disabled={loading || otp.some((digit) => digit === "")}
            className="w-full bg-teal-600 text-white py-3 px-4 rounded-lg font-semibold hover:bg-teal-700 focus:ring-2 focus:ring-teal-500 focus:ring-offset-2 transition-all duration-200 disabled:bg-teal-400 disabled:cursor-not-allowed"
          >
            {loading ? "Verifying..." : "Verify Mobile"}
          </button>
        </form>
        <div className="mt-4 text-sm">
          <span className="text-gray-600">Didn't receive a code? </span>
          <button
            type="button"
            onClick={handleResendCode}
            disabled={loading}
            className="text-teal-600 hover:text-teal-700 font-medium disabled:text-teal-400"
          >
            Resend PIN
          </button>
        </div>
      </div>
    </div>
  );
};

export default VerifyMobilePage;
