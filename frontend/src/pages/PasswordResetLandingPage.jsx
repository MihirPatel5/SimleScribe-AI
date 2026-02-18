import React, { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { validatePasswordResetToken } from "../api";
import api from "../api";

const PasswordResetLandingPage = () => {
  const [params] = useSearchParams();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const navigate = useNavigate();
  const token = params.get("token");
  const uidb64 = params.get("uidb64");

  useEffect(() => {
    const validateToken = async () => {
      try {
        await validatePasswordResetToken(uidb64, token);
        setLoading(false);
      } catch (err) {
        console.error("Token validation failed:", err);
        setError("Invalid or expired reset link.");
        setLoading(false);
      }
    };
    validateToken();
  }, [token, uidb64]);

  // Modal state and handlers
  const [showModal, setShowModal] = useState(false);
  const [modalLoading, setModalLoading] = useState(false);
  const [modalError, setModalError] = useState("");

  const handleSendOTP = async () => {
    setModalError("");
    setModalLoading(true);
    try {
      await api.post(`/api/auth/password-reset/send-otp/${uidb64}/${token}/`);
      setModalLoading(false);
      setShowModal(false);
      navigate(
        `/reset-password/otp-validation?token=${token}&uidb64=${uidb64}`,
      );
    } catch (err) {
      setModalError(
        err.response?.data?.detail ||
          err.response?.data?.error ||
          "Failed to send OTP. Please try again.",
      );
      setModalLoading(false);
    }
  };

  if (loading)
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="bg-white rounded-xl shadow-md p-8 w-full max-w-md text-center">
          <div className="text-gray-600">Validating...</div>
        </div>
      </div>
    );
  if (error)
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="bg-white rounded-xl shadow-md p-8 w-full max-w-md text-center">
          <div className="bg-red-100 text-red-700 px-4 py-2 rounded mb-4">
            {error}
          </div>
        </div>
      </div>
    );

  return (
    <div className="min-h-screen flex items-center justify-center bg-teal-600">
      <div className="bg-white rounded-xl shadow-md p-8 w-full max-w-md text-center">
        <h2 className="text-2xl font-bold mb-2">Reset Your Password</h2>
        <p className="text-gray-600 mb-6">
          You have successfully followed the reset link. For your security,
          please complete one final verification step.
        </p>
        <button
          className="w-full bg-teal-600 text-white font-semibold py-2 rounded-md hover:bg-teal-700 transition"
          onClick={() => setShowModal(true)}
        >
          Proceed to Final Verification
        </button>
        {/* Security Challenge Modal */}
        {showModal && (
          <div className="fixed inset-0 bg-black bg-opacity-40 flex items-center justify-center z-50">
            <div className="bg-white rounded-xl shadow-lg p-8 w-full max-w-md relative">
              <button
                className="absolute top-2 right-2 text-gray-400 hover:text-gray-600"
                onClick={() => setShowModal(false)}
              >
                &times;
              </button>
              <h2 className="text-xl font-bold text-center mb-2">
                Final Verification
              </h2>
              <p className="text-gray-600 text-center mb-6">
                To protect your account, please complete this security check.
              </p>
              <div className="mb-4">
                <div className="bg-green-50 border border-green-100 rounded-md p-4 text-left mb-2">
                  <div className="font-semibold">One-Time PIN via SMS</div>
                  <div className="text-sm text-gray-600">
                    A code will be sent to your mobile.
                  </div>
                </div>
                <div className="bg-gray-100 border border-gray-200 rounded-md p-4 text-left opacity-60 cursor-not-allowed">
                  <div className="font-semibold flex items-center">
                    Biometric Challenge{" "}
                    <span className="ml-2 inline-block bg-gray-300 text-xs px-2 py-0.5 rounded-full">
                      Coming Soon
                    </span>
                  </div>
                  <div className="text-sm text-gray-600">
                    Use Face Recognition via the mobile app.
                  </div>
                </div>
              </div>
              {modalError && (
                <div className="text-red-600 text-sm text-center mb-2">
                  {modalError}
                </div>
              )}
              <button
                className="w-full bg-teal-600 text-white font-semibold py-2 rounded-md hover:bg-teal-700 transition mb-2"
                onClick={handleSendOTP}
                disabled={modalLoading}
              >
                {modalLoading ? "Sending OTP..." : "Send OTP"}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default PasswordResetLandingPage;
