import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import api from "../api";
import { getTenantInfo } from "../utils/tenant";
import { ArrowLeft, Eye, EyeOff } from "lucide-react";
import ReCAPTCHA from "react-google-recaptcha";

export default function LoginPage({ onLogin, onBackToLanding }) {
  const navigate = useNavigate();
  const captchaRef = useRef(null);
  const [formData, setFormData] = useState({
    email: "",
    password: "",
  });
  const [error, setError] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [retryAfter, setRetryAfter] = useState(0);
  const [captchaRequired, setCaptchaRequired] = useState(false);
  const [recaptchaToken, setRecaptchaToken] = useState(null);
  const [recaptchaSiteKey, setRecaptchaSiteKey] = useState(null);

  // Fetch frontend config (including reCAPTCHA site key) on mount
  useEffect(() => {
    // Ensure CSRF cookie is set
    api.get("/api/auth/csrf/").catch(() => {});

    api
      .get("/api/auth/config/frontend/")
      .then((res) => {
        if (res.data.recaptcha_site_key) {
          setRecaptchaSiteKey(res.data.recaptcha_site_key);
        }
      })
      .catch((err) => {
        console.error("Failed to load frontend config:", err);
      });
  }, []);

  // Timer for rate limiting countdown
  useEffect(() => {
    let timer;
    if (retryAfter > 0) {
      timer = setInterval(() => {
        setRetryAfter((prev) => Math.max(0, prev - 1));
      }, 1000);
    }
    return () => clearInterval(timer);
  }, [retryAfter]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsLoading(true);
    setError("");

    if (captchaRequired && !recaptchaToken) {
      setError("Please complete the reCAPTCHA.");
      setIsLoading(false);
      return;
    }

    const payload = {
      email: formData.email,
      password: formData.password,
    };
    if (recaptchaToken) {
      payload.recaptcha_token = recaptchaToken;
    }

    try {
      const response = await api.post("/api/auth/login/", payload);
      // Store the access and refresh tokens
      localStorage.setItem("accessToken", response.data.access);
      localStorage.setItem("refreshToken", response.data.refresh);
      localStorage.setItem("userRole", response.data.role); // Store user role

      // Set the authorization header for subsequent requests
      api.defaults.headers.common.Authorization = `Bearer ${response.data.access}`;

      // Notify the App component to update state and redirect
      onLogin();
    } catch (err) {
      const responseData = err.response?.data || {};
      const statusCode = err.response?.status;

      // Always reset recaptcha token on failure as they are one-time use
      setRecaptchaToken(null);
      if (captchaRef.current) {
        captchaRef.current.reset();
      }

      if (statusCode === 429) {
        const waitTime = responseData.retry_after || 60;
        setRetryAfter(waitTime);
        setError(
          responseData.detail ||
            `Too many requests. Please wait ${waitTime} seconds before trying again.`,
        );
      } else if (err.response && responseData) {
        if (responseData.error === "captcha_required") {
          setCaptchaRequired(true);
          setError(
            responseData.detail ||
              "Multiple failed attempts detected. Please complete the CAPTCHA.",
          );
        } else if (responseData.error) {
          setError(responseData.error);
        } else if (responseData.detail) {
          setError(responseData.detail);
        } else {
          // Handle other DRF validation errors (which are often objects)
          const messages = Object.values(responseData).flat().join(" ");
          setError(messages || "Invalid username or password.");
        }
      } else {
        setError("An unexpected error occurred. Please try again.");
      }
      console.error("Login failed:", err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value,
    });
  };

  const handleRecaptchaChange = (token) => {
    setRecaptchaToken(token);
    if (token) setError("");
  };

  return (
    <div className="min-h-screen bg-teal-600 flex items-center justify-center py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-md w-full">
        {/* Back to Landing */}
        <button
          onClick={onBackToLanding}
          className="flex items-center text-gray-600 hover:text-gray-900 mb-8 transition-colors"
        >
          <ArrowLeft className="w-4 h-4 mr-2" />
          Back to Home
        </button>

        {/* Login Card */}
        <div className="bg-white rounded-2xl shadow-lg p-8">
          {/* Header */}
          <div className="text-center mb-8">
            <div className="w-12 h-12 bg-teal-600 rounded-xl flex items-center justify-center mx-auto mb-4">
              <span className="text-white font-bold text-xl">D</span>
            </div>
            {error && (
              <div className="p-3 mb-4 bg-red-100 border border-red-400 text-red-700 rounded-md text-center">
                {error === "captcha_required"
                  ? "Verification required"
                  : typeof error === "string"
                    ? error
                    : "An error occurred"}
              </div>
            )}
            <h2 className="text-2xl font-bold text-gray-900 mb-2">
              Welcome Back
            </h2>
            <p className="text-gray-600">Please sign in to your account.</p>
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Email Field */}
            <div>
              <label
                htmlFor="email"
                className="block text-sm font-medium text-gray-700 mb-2"
              >
                Email Address
              </label>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                required
                value={formData.email}
                onChange={handleChange}
                placeholder="you@example.com"
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-teal-500 focus:border-transparent transition-all duration-200 text-gray-900 placeholder-gray-500"
              />
            </div>

            {/* Password Field */}
            <div>
              <label
                htmlFor="password"
                className="block text-sm font-medium text-gray-700 mb-2"
              >
                Password
              </label>
              <div className="relative">
                <input
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  value={formData.password}
                  onChange={handleChange}
                  placeholder="••••••••"
                  className="w-full px-4 py-3 pr-12 border border-gray-300 rounded-lg focus:ring-2 focus:ring-teal-500 focus:border-transparent transition-all duration-200 text-gray-900 placeholder-gray-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute inset-y-0 right-3 flex items-center text-gray-500 hover:text-gray-700"
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            {/* Forgot Password */}
            <div className="text-right">
              <button
                type="button"
                className="text-sm text-teal-600 hover:text-teal-700 font-medium transition-colors"
                onClick={() => navigate("/forgot-password")}
              >
                Forgot your password?
              </button>
            </div>

            {/* reCAPTCHA */}
            {captchaRequired && recaptchaSiteKey && (
              <div className="flex justify-center">
                <ReCAPTCHA
                  ref={captchaRef}
                  sitekey={recaptchaSiteKey}
                  onChange={handleRecaptchaChange}
                />
              </div>
            )}
            {captchaRequired && !recaptchaSiteKey && (
              <div className="p-3 mb-4 bg-orange-100 border border-orange-400 text-orange-700 rounded-md text-sm text-center">
                reCAPTCHA is not configured. Please contact support.
              </div>
            )}

            {/* Sign In Button */}
            <button
              type="submit"
              disabled={isLoading || retryAfter > 0}
              className="w-full bg-teal-600 text-white py-3 px-4 rounded-lg font-semibold hover:bg-teal-700 focus:ring-2 focus:ring-teal-500 focus:ring-offset-2 transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isLoading
                ? "Signing In..."
                : retryAfter > 0
                  ? `Wait ${retryAfter}s`
                  : "Sign In"}
            </button>
          </form>
          {/* Sign Up link - Hide on tenant pages */}
          {!getTenantInfo().isTenant && (
            <div className="mt-4 text-center">
              <span className="text-sm text-gray-600">
                New to DentalNote AI?
              </span>
              <button
                type="button"
                onClick={() => navigate("/signup")}
                className="ml-1 text-sm font-semibold text-teal-600 hover:text-teal-700 focus:outline-none"
              >
                Sign Up
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
