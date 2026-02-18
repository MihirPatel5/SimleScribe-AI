import { useState, useRef, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import api from "../../api";
import ReCAPTCHA from "react-google-recaptcha";

export default function AdminLoginPage({ onLogin }) {
  const navigate = useNavigate();
  const captchaRef = useRef(null);
  const [formData, setFormData] = useState({
    email: "",
    password: "",
  });
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [captchaRequired, setCaptchaRequired] = useState(false);
  const [recaptchaToken, setRecaptchaToken] = useState(null);
  const [recaptchaSiteKey, setRecaptchaSiteKey] = useState(null);
  const [retryAfter, setRetryAfter] = useState(0);

  // Fetch frontend config (including reCAPTCHA site key) on mount
  useEffect(() => {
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
      const response = await api.post("/api/auth/admin/login/", payload);
      localStorage.setItem("accessToken", response.data.access);
      localStorage.setItem("refreshToken", response.data.refresh);
      localStorage.setItem("userRole", response.data.role); // Store user role
      api.defaults.headers.common.Authorization = `Bearer ${response.data.access}`;

      onLogin();
      navigate("/admin");
    } catch (err) {
      const responseData = err.response?.data || {};
      const statusCode = err.response?.status;

      // Always reset recaptcha token on failure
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
            "Multiple failed attempts detected. Please complete the CAPTCHA.",
          );
        } else if (responseData.two_factor_required) {
          // Redirect to dedicated 2FA verification page.
          navigate("/admin/verify-2fa", {
            state: {
              email: formData.email,
              password: formData.password,
            },
          });
          return;
        } else {
          setError(
            responseData.error ||
              responseData.detail ||
              "Invalid credentials. Please try again.",
          );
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
        <div className="bg-white rounded-2xl shadow-lg p-8">
          <div className="text-center mb-8">
            <h2 className="text-2xl font-bold text-gray-900 mb-2">
              Admin Access
            </h2>
            <p className="text-gray-600">
              Please sign in to the admin dashboard.
            </p>
            {error && (
              <div className="p-3 mt-4 bg-red-100 border border-red-400 text-red-700 rounded-md text-center">
                {error}
              </div>
            )}
          </div>

          <form onSubmit={handleSubmit} className="space-y-6">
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
                placeholder="admin@example.com"
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-teal-500 focus:border-transparent transition-all duration-200 text-gray-900 placeholder-gray-500"
              />
            </div>

            <div>
              <label
                htmlFor="password"
                className="block text-sm font-medium text-gray-700 mb-2"
              >
                Password
              </label>
              <input
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
                value={formData.password}
                onChange={handleChange}
                placeholder="••••••••"
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-teal-500 focus:border-transparent transition-all duration-200 text-gray-900 placeholder-gray-500"
              />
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
        </div>
      </div>
    </div>
  );
}
