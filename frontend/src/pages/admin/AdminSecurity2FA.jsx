import { useEffect, useState } from "react";
import {
  Shield,
  Check,
  X,
  Key,
  Smartphone,
  RefreshCw,
  AlertCircle,
  Lock,
  Unlock,
  QrCode,
} from "lucide-react";
import api from "../../api";

export default function AdminSecurity2FA() {
  const [loading, setLoading] = useState(true);
  const [enabled, setEnabled] = useState(false);
  const [otpauthUri, setOtpauthUri] = useState("");
  const [qrImage, setQrImage] = useState("");
  const [otp, setOtp] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [isVerifying, setIsVerifying] = useState(false);
  const [showSetup, setShowSetup] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);

  const fetchStatus = async () => {
    setLoading(true);
    setError("");
    try {
      const resp = await api.get("/api/auth/admin/2fa/status/");
      const isEnabled = !!resp.data.enabled;
      setEnabled(isEnabled);
      setShowSetup(false);
    } catch (err) {
      console.error("Failed to load 2FA status", err);
      setError("Failed to load 2FA status. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleDownloadBackupCodes = async () => {
    setError("");
    setMessage("");
    setIsDownloading(true);
    try {
      const resp = await api.get("/api/auth/admin/2fa/backup/download/");
      if (resp.data && Array.isArray(resp.data.codes)) {
        const text = resp.data.codes.join("\n");
        const blob = new Blob([text], { type: "text/plain" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = "admin-backup-codes.txt";
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        setMessage("Backup codes file downloaded.");
      }
    } catch (err) {
      console.error("Failed to download backup codes", err);
      const data = err.response?.data;
      setError(
        data?.error || "Failed to download backup codes. Please try again.",
      );
    } finally {
      setIsDownloading(false);
    }
  };

  const handleRegenerateBackupCodes = async () => {
    setError("");
    setMessage("");
    try {
      const resp = await api.post("/api/auth/admin/2fa/backup/regenerate/");
      if (resp.data && resp.data.success) {
        setMessage("New backup codes have been emailed to you.");
      }
    } catch (err) {
      console.error("Failed to regenerate backup codes", err);
      setError("Failed to regenerate backup codes. Please try again.");
    }
  };

  const handleDisable = async () => {
    setError("");
    setMessage("");
    try {
      const resp = await api.post("/api/auth/admin/2fa/disable/");
      if (resp.data && resp.data.enabled === false) {
        setEnabled(false);
        setOtpauthUri("");
        setQrImage("");
        setOtp("");
        setMessage("Two-factor authentication has been disabled.");
        setShowSetup(false);
      }
    } catch (err) {
      console.error("Failed to disable 2FA", err);
      setError("Failed to disable 2FA. Please try again.");
    }
  };

  useEffect(() => {
    fetchStatus();
  }, []);

  const handleInitSetup = async () => {
    setError("");
    setMessage("");
    setOtpauthUri("");
    setQrImage("");
    setOtp("");
    try {
      const resp = await api.post("/api/auth/admin/2fa/setup/init/");
      if (resp.data.enabled) {
        setEnabled(true);
        setMessage("Two-factor authentication is already enabled.");
        setShowSetup(false);
      } else {
        setEnabled(false);
        setOtpauthUri(resp.data.otpauth_uri || "");
        setQrImage(resp.data.qr_image || "");
        setMessage(
          "Scan the QR code (generated from the URL below) with your authenticator app, then enter the 6-digit code to confirm.",
        );
        setShowSetup(true);
      }
    } catch (err) {
      console.error("Failed to initialise 2FA setup", err);
      setError("Failed to start 2FA setup. Please try again.");
    }
  };

  const handleVerify = async (e) => {
    e.preventDefault();
    if (!otp) {
      setError("Please enter the OTP from your authenticator app.");
      return;
    }
    setIsVerifying(true);
    setError("");
    setMessage("");
    try {
      const resp = await api.post("/api/auth/admin/2fa/setup/verify/", { otp });
      if (resp.data.enabled) {
        setEnabled(true);
        setOtpauthUri("");
        setMessage(
          "Two-factor authentication has been enabled. Backup codes have been emailed to you. Please store them safely.",
        );
        setShowSetup(false);
      } else {
        setMessage("Verification complete.");
      }
    } catch (err) {
      console.error("Failed to verify 2FA setup", err);
      const data = err.response?.data;
      setError(data?.error || "Invalid or expired code. Please try again.");
    } finally {
      setIsVerifying(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto p-4 md:p-6">
      <div className="bg-white rounded-lg shadow-md border border-gray-200 overflow-hidden">
        {/* Card Header */}
        <div className="bg-gradient-to-r from-teal-500 to-teal-600 p-6">
          <div className="flex items-center gap-4">
            <div
              className={`w-14 h-14 rounded-lg flex items-center justify-center shadow-lg transition-all duration-300 ${
                enabled ? "bg-white" : "bg-white/90"
              }`}
            >
              {enabled ? (
                <Lock className="w-7 h-7 text-teal-600" />
              ) : (
                <Unlock className="w-7 h-7 text-gray-500" />
              )}
            </div>
            <div>
              <h2 className="text-2xl font-bold text-white mb-1">
                Two-Factor Authentication
              </h2>
              <p className="text-teal-50 text-sm">
                Protect your superadmin account with an extra layer of security
              </p>
            </div>
          </div>
        </div>

        <div className="p-6">
          {loading ? (
            <p className="text-gray-500">Loading status...</p>
          ) : (
            <>
              {/* Status bar */}
              <div
                className={`flex items-center justify-between p-4 rounded-lg mb-6 border transition-all duration-300 ${
                  enabled
                    ? "bg-teal-50 border-teal-200"
                    : "bg-gray-50 border-gray-200"
                }`}
              >
                <div className="flex items-center gap-3">
                  <span className="text-gray-700 font-medium">Status:</span>
                  <span
                    className={`font-bold ${
                      enabled ? "text-teal-600" : "text-gray-500"
                    }`}
                  >
                    {enabled ? "Enabled" : "Disabled"}
                  </span>
                </div>
                {enabled && (
                  <div className="flex items-center gap-2 text-teal-600 text-sm font-medium">
                    <Check className="w-4 h-4" />
                    <span>Protected</span>
                  </div>
                )}
              </div>

              {error && (
                <div className="mb-4 p-3 bg-red-100 border border-red-400 text-red-700 rounded-md text-sm">
                  {error}
                </div>
              )}
              {message && (
                <div className="mb-4 p-3 bg-teal-50 border border-teal-200 text-teal-800 rounded-md text-sm">
                  {message}
                </div>
              )}

              {/* When 2FA disabled and not yet in setup */}
              {!enabled && !showSetup && (
                <div className="space-y-6">
                  <div className="bg-gray-50 rounded-lg p-5 border border-gray-200">
                    <div className="flex items-start gap-3">
                      <div className="w-10 h-10 bg-teal-100 rounded-lg flex items-center justify-center flex-shrink-0">
                        <AlertCircle className="w-5 h-5 text-teal-600" />
                      </div>
                      <div>
                        <h3 className="text-gray-900 font-semibold mb-2">
                          About Two-Factor Authentication
                        </h3>
                        <p className="text-gray-600 text-sm leading-relaxed">
                          After enabling 2FA, you will need an authenticator app
                          code (or a backup code) when logging in to the admin
                          dashboard. This adds an extra layer of security to
                          protect your account from unauthorized access.
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="grid md:grid-cols-3 gap-4">
                    <div className="bg-white rounded-lg p-5 border-2 border-gray-200 hover:border-teal-300 transition-all">
                      <div className="w-12 h-12 bg-teal-100 rounded-lg flex items-center justify-center mb-3">
                        <Shield className="w-6 h-6 text-teal-600" />
                      </div>
                      <h4 className="text-gray-900 font-semibold mb-2">
                        Enhanced Security
                      </h4>
                      <p className="text-gray-600 text-sm">
                        Protect against unauthorized access attempts
                      </p>
                    </div>
                    <div className="bg-white rounded-lg p-5 border-2 border-gray-200 hover:border-teal-300 transition-all">
                      <div className="w-12 h-12 bg-teal-100 rounded-lg flex items-center justify-center mb-3">
                        <Smartphone className="w-6 h-6 text-teal-600" />
                      </div>
                      <h4 className="text-gray-900 font-semibold mb-2">
                        Easy to Use
                      </h4>
                      <p className="text-gray-600 text-sm">
                        Works with popular authenticator apps
                      </p>
                    </div>
                    <div className="bg-white rounded-lg p-5 border-2 border-gray-200 hover:border-teal-300 transition-all">
                      <div className="w-12 h-12 bg-teal-100 rounded-lg flex items-center justify-center mb-3">
                        <Key className="w-6 h-6 text-teal-600" />
                      </div>
                      <h4 className="text-gray-900 font-semibold mb-2">
                        Backup Codes
                      </h4>
                      <p className="text-gray-600 text-sm">
                        Access account if you lose your device
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleInitSetup}
                    className="w-full bg-teal-600 hover:bg-teal-700 text-white font-semibold py-4 px-6 rounded-lg transition-all duration-300 shadow-md hover:shadow-lg flex items-center justify-center gap-3"
                  >
                    <Shield className="w-5 h-5" />
                    Start 2FA Setup
                  </button>
                </div>
              )}

              {/* Setup flow when starting 2FA */}
              {!enabled && showSetup && (
                <div className="space-y-6 mt-4">
                  {/* Step 1 - Install app */}
                  <div className="bg-gray-50 rounded-lg p-6 border border-gray-200">
                    <div className="flex items-start gap-4 mb-4">
                      <div className="w-10 h-10 bg-teal-600 text-white rounded-lg flex items-center justify-center font-bold flex-shrink-0">
                        1
                      </div>
                      <div className="flex-1">
                        <h3 className="text-gray-900 font-semibold mb-2">
                          Install Authenticator App
                        </h3>
                        <p className="text-gray-600 text-sm mb-3">
                          Download an authenticator app like Google
                          Authenticator, Authy, or Microsoft Authenticator from
                          your app store.
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Step 2 - QR */}
                  {(qrImage || otpauthUri) && (
                    <div className="bg-gray-50 rounded-lg p-6 border border-gray-200">
                      <div className="flex items-start gap-4 mb-4">
                        <div className="w-10 h-10 bg-teal-600 text-white rounded-lg flex items-center justify-center font-bold flex-shrink-0">
                          2
                        </div>
                        <div className="flex-1">
                          <h3 className="text-gray-900 font-semibold mb-4">
                            Scan QR Code
                          </h3>
                          <div className="flex flex-col md:flex-row gap-6 items-start">
                            <div className="bg-white p-6 rounded-lg border-2 border-gray-300 shadow-sm">
                              <div className="w-48 h-48 bg-white rounded-lg flex items-center justify-center border border-gray-200">
                                {qrImage ? (
                                  <img
                                    src={qrImage}
                                    alt="2FA QR code"
                                    className="w-44 h-44 object-contain"
                                  />
                                ) : (
                                  <div className="text-center">
                                    <QrCode className="w-40 h-40 text-gray-300 mx-auto mb-2" />
                                    <p className="text-xs text-gray-500">
                                      Scan with your app
                                    </p>
                                  </div>
                                )}
                              </div>
                            </div>
                            <div className="flex-1">
                              <p className="text-gray-600 text-sm mb-4">
                                Open your authenticator app and scan this QR
                                code to add your account.
                              </p>
                              {otpauthUri && (
                                <div className="bg-white rounded-lg p-4 border border-gray-300">
                                  <p className="text-xs text-gray-500 mb-2 font-medium">
                                    Or enter this key manually:
                                  </p>
                                  <code className="text-gray-900 font-mono text-xs bg-gray-50 px-3 py-2 rounded border border-gray-200 inline-block break-all">
                                    {otpauthUri}
                                  </code>
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Step 3 - Verify OTP */}
                  {(qrImage || otpauthUri) && (
                    <div className="bg-gray-50 rounded-lg p-6 border border-gray-200">
                      <div className="flex items-start gap-4">
                        <div className="w-10 h-10 bg-teal-600 text-white rounded-lg flex items-center justify-center font-bold flex-shrink-0">
                          3
                        </div>
                        <div className="flex-1">
                          <h3 className="text-gray-900 font-semibold mb-2">
                            Enter Verification Code
                          </h3>
                          <p className="text-gray-600 text-sm mb-4">
                            Enter the 6-digit code from your authenticator app
                            to verify setup.
                          </p>
                          <form
                            onSubmit={handleVerify}
                            className="space-y-3 max-w-xs"
                          >
                            <label
                              htmlFor="otp"
                              className="block text-sm font-medium text-gray-700 mb-1"
                            >
                              6-digit code
                            </label>
                            <input
                              id="otp"
                              name="otp"
                              type="text"
                              value={otp}
                              onChange={(e) => setOtp(e.target.value)}
                              placeholder="123456"
                              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-teal-500 focus:border-transparent text-gray-900 text-sm tracking-widest text-center"
                            />
                            <button
                              type="submit"
                              disabled={isVerifying}
                              className="w-full bg-teal-600 hover:bg-teal-700 text-white font-semibold py-3 px-6 rounded-lg transition-all duration-300 shadow-md hover:shadow-lg disabled:opacity-50"
                            >
                              {isVerifying
                                ? "Verifying..."
                                : "Verify and Enable 2FA"}
                            </button>
                          </form>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Enabled state */}
              {enabled && (
                <div className="space-y-4 mt-4">
                  <div className="bg-teal-50 border border-teal-200 rounded-lg p-5">
                    <div className="flex items-center gap-3 mb-2">
                      <Check className="w-6 h-6 text-teal-600" />
                      <h3 className="text-gray-900 font-semibold">
                        Two-Factor Authentication is Active
                      </h3>
                    </div>
                    <p className="text-gray-600 text-sm">
                      Your account is now protected with two-factor
                      authentication. You'll need your authenticator app code or
                      a backup code when logging in to the admin dashboard.
                    </p>
                  </div>

                  <div className="grid md:grid-cols-2 gap-4">
                    <button
                      type="button"
                      onClick={handleDownloadBackupCodes}
                      disabled={isDownloading}
                      className="bg-white hover:bg-gray-50 border-2 border-teal-600 text-teal-600 font-semibold py-3 px-6 rounded-lg transition-all duration-300 flex items-center justify-center gap-2 disabled:opacity-60"
                    >
                      <Key className="w-5 h-5" />
                      {isDownloading
                        ? "Downloading..."
                        : "Download backup codes"}
                    </button>
                    <button
                      type="button"
                      onClick={handleRegenerateBackupCodes}
                      className="bg-gray-100 hover:bg-gray-200 border-2 border-gray-300 text-gray-700 font-semibold py-3 px-6 rounded-lg transition-all duration-300 flex items-center justify-center gap-2"
                    >
                      <RefreshCw className="w-5 h-5" />
                      Regenerate Backup Codes
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={handleDisable}
                    className="w-full bg-white hover:bg-gray-50 border-2 border-gray-400 text-gray-700 font-semibold py-3 px-6 rounded-lg transition-all duration-300 flex items-center justify-center gap-2"
                  >
                    <X className="w-5 h-5" />
                    Disable 2FA
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Security tips card (always visible below main card) */}
      <div className="mt-6 bg-white rounded-lg shadow-md border border-gray-200 p-6 max-w-6xl mx-auto">
        <h3 className="text-gray-900 font-semibold mb-4 flex items-center gap-2">
          <Shield className="w-5 h-5 text-teal-600" />
          Security Tips
        </h3>
        <div className="space-y-3">
          <div className="flex items-start gap-3">
            <div className="w-6 h-6 bg-teal-100 rounded flex items-center justify-center flex-shrink-0 mt-0.5">
              <Check className="w-4 h-4 text-teal-600" />
            </div>
            <p className="text-gray-600 text-sm">
              Use Google Authenticator, Authy, or similar apps.
            </p>
          </div>
          <div className="flex items-start gap-3">
            <div className="w-6 h-6 bg-teal-100 rounded flex items-center justify-center flex-shrink-0 mt-0.5">
              <Check className="w-4 h-4 text-teal-600" />
            </div>
            <p className="text-gray-600 text-sm">
              Save backup codes in a secure location.
            </p>
          </div>
          <div className="flex items-start gap-3">
            <div className="w-6 h-6 bg-teal-100 rounded flex items-center justify-center flex-shrink-0 mt-0.5">
              <Check className="w-4 h-4 text-teal-600" />
            </div>
            <p className="text-gray-600 text-sm">
              Each backup code can only be used once.
            </p>
          </div>
          <div className="flex items-start gap-3">
            <div className="w-6 h-6 bg-teal-100 rounded flex items-center justify-center flex-shrink-0 mt-0.5">
              <Check className="w-4 h-4 text-teal-600" />
            </div>
            <p className="text-gray-600 text-sm">
              Keep your authenticator app updated.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
