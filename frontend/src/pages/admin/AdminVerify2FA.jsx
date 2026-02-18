import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import api from "../../api";

export default function AdminVerify2FA({ onLogin }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { email, password } = location.state || {};

  const [otp, setOtp] = useState("");
  const [backupCode, setBackupCode] = useState("");
  const [showBackup, setShowBackup] = useState(false);
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  if (!email || !password) {
    // If we don't have credentials (e.g., direct navigation), send back to login.
    navigate("/admin/login");
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsLoading(true);
    setError("");

    try {
      const payload = {
        email,
        password,
      };

      if (otp) {
        payload.otp = otp;
      }
      if (!otp && backupCode) {
        payload.backup_code = backupCode;
      }

      const response = await api.post("/api/auth/admin/login/", payload);
      localStorage.setItem("accessToken", response.data.access);
      localStorage.setItem("refreshToken", response.data.refresh);
      localStorage.setItem("userRole", response.data.role);
      api.defaults.headers.common.Authorization = `Bearer ${response.data.access}`;

      if (onLogin) {
        onLogin();
      }
      navigate("/admin");
    } catch (err) {
      const data = err.response?.data;
      if (data?.error || data?.detail) {
        setError(data.error || data.detail);
      } else {
        setError("Invalid code. Please try again.");
      }
      console.error("2FA verification failed:", err);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-teal-600 flex items-center justify-center py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-md w-full">
        <div className="bg-white rounded-2xl shadow-lg p-8">
          <div className="text-center mb-8">
            <h2 className="text-2xl font-bold text-gray-900 mb-2">
              Admin Access
            </h2>
            <p className="text-gray-600">
              Enter your two-factor code to continue.
            </p>
            {error && (
              <div className="p-3 mt-4 bg-red-100 border border-red-400 text-red-700 rounded-md text-center text-sm">
                {error}
              </div>
            )}
          </div>

          <form onSubmit={handleSubmit} className="space-y-6">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Email
              </label>
              <div className="w-full px-4 py-3 border border-gray-200 rounded-lg bg-gray-50 text-gray-700 text-sm">
                {email}
              </div>
            </div>

            <div>
              <label
                htmlFor="otp"
                className="block text-sm font-medium text-gray-700 mb-2"
              >
                Authenticator App Code
              </label>
              <input
                id="otp"
                name="otp"
                type="text"
                value={otp}
                onChange={(e) => setOtp(e.target.value)}
                placeholder="6-digit code"
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-teal-500 focus:border-transparent transition-all duration-200 text-gray-900 placeholder-gray-500"
              />
              <p className="mt-1 text-xs text-gray-500">
                Enter the 6-digit code from your authenticator app.
              </p>
            </div>

            <div className="text-right">
              <button
                type="button"
                onClick={() => setShowBackup((prev) => !prev)}
                className="text-xs font-medium text-teal-700 hover:text-teal-800"
              >
                {showBackup
                  ? "Hide backup code field"
                  : "Use a backup code instead"}
              </button>
            </div>

            {showBackup && (
              <div>
                <label
                  htmlFor="backupCode"
                  className="block text-sm font-medium text-gray-700 mb-2"
                >
                  Backup Code
                </label>
                <input
                  id="backupCode"
                  name="backupCode"
                  type="text"
                  value={backupCode}
                  onChange={(e) => setBackupCode(e.target.value)}
                  placeholder="One of your backup codes"
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-teal-500 focus:border-transparent transition-all duration-200 text-gray-900 placeholder-gray-500"
                />
                <p className="mt-1 text-xs text-gray-500">
                  Use a backup code only if you can't access your authenticator
                  app.
                </p>
              </div>
            )}

            <button
              type="submit"
              disabled={isLoading}
              className="w-full bg-teal-600 text-white py-3 px-4 rounded-lg font-semibold hover:bg-teal-700 focus:ring-2 focus:ring-teal-500 focus:ring-offset-2 transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isLoading ? "Verifying..." : "Verify & Continue"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
