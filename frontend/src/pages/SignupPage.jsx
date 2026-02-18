import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import PhoneInput from "react-phone-number-input";
import "react-phone-number-input/style.css";
import api from "../api";
import { Eye, EyeOff, Check, X } from "lucide-react";

const SignupPage = () => {
  const navigate = useNavigate();
  React.useEffect(() => {
    if (localStorage.getItem("accessToken")) {
      navigate("/dashboard", { replace: true });
    }
  }, [navigate]);
  const [formData, setFormData] = useState({
    fullName: "",
    salutation: "",
    dentistCategory: "General Dentist",
    address: "",
    phone: "",
    email: "",
    password: "",
    passwordConfirm: "",
    clinicName: "",
    subdomain: "",
    ahpraNumber: "",
    country: "Australia",
  });
  const [currentStep, setCurrentStep] = useState(1); // 1 = personal, 2 = clinic
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [retryAfter, setRetryAfter] = useState(0);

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

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prevState) => ({
      ...prevState,
      [name]: value,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    // Simple front-end validation for required fields
    if (currentStep === 1) {
      if (
        !formData.fullName ||
        !formData.email ||
        !formData.phone ||
        !formData.address
      ) {
        setError("Please fill in all required personal details.");
        return;
      }
      if (formData.password !== formData.passwordConfirm) {
        setError("Passwords do not match.");
        return;
      }

      // Password strength validation: at least 8 characters and one digit
      const passwordRegex = /^(?=.*\d).{8,}$/;
      if (!passwordRegex.test(formData.password)) {
        // We don't show an explicit error message here because the
        // "Password must contain" hint box already highlights the errors.
        return;
      }

      setCurrentStep(2);
      return;
    }

    // Final submit on step 2
    if (
      !formData.clinicName ||
      !formData.subdomain ||
      !formData.ahpraNumber ||
      !formData.country
    ) {
      setError("Please fill in all required clinic details.");
      return;
    }

    setLoading(true);

    const payload = {
      // User fields
      email: formData.email,
      password: formData.password,
      full_name: formData.fullName,
      preferred_salutation: formData.salutation,
      dentist_category: formData.dentistCategory,
      home_address: formData.address,
      mobile_phone_number: formData.phone,
      // Tenant / clinic fields
      clinic_name: formData.clinicName,
      subdomain: formData.subdomain,
      ahpra_registration_number: formData.ahpraNumber,
      country: formData.country,
    };

    try {
      const response = await api.post("/api/auth/register/", payload);

      // New backend flow returns tenant + domain + login_url and mobile_verification_token
      const {
        login_url: loginUrl,
        mobile_verification_token: mobileVerificationToken,
        // Keep backward compatibility with old field names
        user_id: userId,
      } = response.data;

      // After registration, go to mobile OTP verification rather than
      // logging in immediately. Pass token, mobile number, and loginUrl
      // through router state so the OTP pages can complete verification
      // and finally redirect to the correct tenant login URL.
      navigate("/verify-mobile", {
        state: {
          token: mobileVerificationToken, // New flow: use token
          mobileVerificationToken, // Also pass with explicit name
          userId, // Keep for backward compatibility
          mobileNumber: formData.phone,
          loginUrl,
        },
      });
    } catch (err) {
      const responseData = err.response?.data || {};
      const statusCode = err.response?.status;

      if (statusCode === 429) {
        const waitTime = responseData.retry_after || 60;
        setRetryAfter(waitTime);
        setError(
          responseData.detail ||
            `Too many requests. Please wait ${waitTime} seconds before trying again.`,
        );
      } else if (err.response && responseData) {
        if (responseData.detail && typeof responseData.detail === "string") {
          setError(responseData.detail);
        } else {
          const errorMessages = Object.keys(responseData).map((key) => {
            const messages = Array.isArray(responseData[key])
              ? responseData[key].join(", ")
              : responseData[key];
            return `${key.replace("_", " ")}: ${messages}`;
          });
          setError(errorMessages.join(" | "));
        }
      } else {
        setError("An unexpected error occurred. Please try again.");
      }
      console.error("Registration failed:", err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-teal-600 flex items-center justify-center py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-4xl w-full bg-white p-8 rounded-lg shadow-md">
        {/* Step indicator */}
        <div className="mb-6 flex items-center justify-center space-x-8">
          <div className="flex items-center space-x-2">
            <div
              className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-semibold border ${
                currentStep === 1 || currentStep === 2
                  ? "bg-teal-600 text-white border-teal-600"
                  : "bg-white text-gray-500 border-gray-300"
              }`}
            >
              1
            </div>
            <span
              className={`text-sm font-medium ${
                currentStep === 1 ? "text-teal-700" : "text-gray-600"
              }`}
            >
              Personal Details
            </span>
          </div>
          <div className="flex items-center space-x-2">
            <div className="w-10 h-px bg-gray-300" />
            <div
              className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-semibold border ${
                currentStep === 2
                  ? "bg-teal-600 text-white border-teal-600"
                  : "bg-white text-gray-500 border-gray-300"
              }`}
            >
              2
            </div>
            <span
              className={`text-sm font-medium ${
                currentStep === 2 ? "text-teal-700" : "text-gray-600"
              }`}
            >
              Clinic Details
            </span>
          </div>
        </div>

        <div className="mb-8">
          <h2 className="text-3xl font-bold text-gray-800">
            Create Your Account
          </h2>
          <p className="text-gray-600">
            {currentStep === 1
              ? "Please fill in your personal details to get started."
              : "Complete your clinic details to finish registration."}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Step 1: Personal details */}
          {currentStep === 1 && (
            <>
              <div>
                <label
                  htmlFor="fullName"
                  className="block text-sm font-medium text-gray-700"
                >
                  Full Name *
                </label>
                <input
                  type="text"
                  name="fullName"
                  id="fullName"
                  value={formData.fullName}
                  onChange={handleChange}
                  className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm placeholder-gray-400 focus:outline-none focus:ring-teal-500 focus:border-teal-500 sm:text-sm"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label
                    htmlFor="email"
                    className="block text-sm font-medium text-gray-700"
                  >
                    Personal Email Address *
                  </label>
                  <input
                    type="email"
                    name="email"
                    id="email"
                    value={formData.email}
                    onChange={handleChange}
                    className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm placeholder-gray-400 focus:outline-none focus:ring-teal-500 focus:border-teal-500 sm:text-sm"
                  />
                </div>
                <div>
                  <label
                    htmlFor="phone"
                    className="block text-sm font-medium text-gray-700"
                  >
                    Mobile Phone Number *
                  </label>
                  <PhoneInput
                    international
                    defaultCountry="AU"
                    value={formData.phone}
                    onChange={(value) =>
                      setFormData({ ...formData, phone: value })
                    }
                    className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm placeholder-gray-400 focus:outline-none focus:ring-teal-500 focus:border-teal-500 sm:text-sm"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="address"
                  className="block text-sm font-medium text-gray-700"
                >
                  Home Address *
                </label>
                <input
                  type="text"
                  name="address"
                  id="address"
                  value={formData.address}
                  onChange={handleChange}
                  className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm placeholder-gray-400 focus:outline-none focus:ring-teal-500 focus:border-teal-500 sm:text-sm"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label
                    htmlFor="password"
                    className="block text-sm font-medium text-gray-700"
                  >
                    Password *
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? "text" : "password"}
                      name="password"
                      id="password"
                      autoComplete="new-password"
                      value={formData.password}
                      onChange={handleChange}
                      required
                      placeholder="••••••••"
                      className="mt-1 block w-full px-3 py-2 pr-10 border border-gray-300 rounded-md shadow-sm placeholder-gray-400 focus:outline-none focus:ring-teal-500 focus:border-teal-500 sm:text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute inset-y-0 right-0 pr-3 flex items-center text-gray-400 hover:text-gray-600 focus:outline-none"
                    >
                      {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                </div>
                <div>
                  <label
                    htmlFor="passwordConfirm"
                    className="block text-sm font-medium text-gray-700"
                  >
                    Confirm Password *
                  </label>
                  <div className="relative">
                    <input
                      type={showConfirmPassword ? "text" : "password"}
                      name="passwordConfirm"
                      id="passwordConfirm"
                      autoComplete="new-password"
                      value={formData.passwordConfirm}
                      onChange={handleChange}
                      required
                      placeholder="••••••••"
                      className="mt-1 block w-full px-3 py-2 pr-10 border border-gray-300 rounded-md shadow-sm placeholder-gray-400 focus:outline-none focus:ring-teal-500 focus:border-teal-500 sm:text-sm"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setShowConfirmPassword(!showConfirmPassword)
                      }
                      className="absolute inset-y-0 right-0 pr-3 flex items-center text-gray-400 hover:text-gray-600 focus:outline-none"
                    >
                      {showConfirmPassword ? (
                        <EyeOff size={18} />
                      ) : (
                        <Eye size={18} />
                      )}
                    </button>
                  </div>
                </div>
              </div>

              {/* Password Requirements Box */}
              <div className="mt-4 p-4 bg-blue-50 border border-blue-200 rounded-lg text-sm">
                <p className="font-semibold text-blue-900 mb-2">
                  Password must contain:
                </p>
                <div className="space-y-2">
                  <div className="flex items-center">
                    {formData.password.length >= 8 ? (
                      <Check className="w-4 h-4 text-green-500 mr-2" />
                    ) : (
                      <X className="w-4 h-4 text-red-400 mr-2" />
                    )}
                    <span
                      className={
                        formData.password.length >= 8
                          ? "text-green-700"
                          : "text-blue-700"
                      }
                    >
                      At least 8 characters
                    </span>
                  </div>
                  <div className="flex items-center">
                    {/\d/.test(formData.password) ? (
                      <Check className="w-4 h-4 text-green-500 mr-2" />
                    ) : (
                      <X className="w-4 h-4 text-red-400 mr-2" />
                    )}
                    <span
                      className={
                        /\d/.test(formData.password)
                          ? "text-green-700"
                          : "text-blue-700"
                      }
                    >
                      One digit (0-9)
                    </span>
                  </div>
                </div>
              </div>
            </>
          )}

          {/* Step 2: Clinic / Tenant details */}
          {currentStep === 2 && (
            <>
              <div>
                <h3 className="text-lg font-semibold text-gray-800 mb-4">
                  Clinic Information
                </h3>
              </div>

              <div className="space-y-4">
                <div>
                  <label
                    htmlFor="clinicName"
                    className="block text-sm font-medium text-gray-700"
                  >
                    Clinic / Practice Name *
                  </label>
                  <input
                    type="text"
                    name="clinicName"
                    id="clinicName"
                    value={formData.clinicName}
                    onChange={handleChange}
                    className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm placeholder-gray-400 focus:outline-none focus:ring-teal-500 focus:border-teal-500 sm:text-sm"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <label
                      htmlFor="subdomain"
                      className="block text-sm font-medium text-gray-700"
                    >
                      Clinic Subdomain *
                    </label>
                    <div className="mt-1 flex rounded-md shadow-sm">
                      <span className="inline-flex items-center px-3 rounded-l-md border border-r-0 border-gray-300 bg-gray-50 text-gray-500 text-sm">
                        https://
                      </span>
                      <input
                        type="text"
                        name="subdomain"
                        id="subdomain"
                        placeholder="your-clinic"
                        value={formData.subdomain}
                        onChange={handleChange}
                        className="flex-1 min-w-0 block w-full px-3 py-2 border border-gray-300 rounded-r-md shadow-sm placeholder-gray-400 focus:outline-none focus:ring-teal-500 focus:border-teal-500 sm:text-sm"
                      />
                    </div>
                    <p className="mt-1 text-xs text-gray-500">
                      Lowercase letters, numbers, and hyphens only. This becomes
                      your clinic URL.
                    </p>
                  </div>
                  <div>
                    <label
                      htmlFor="ahpraNumber"
                      className="block text-sm font-medium text-gray-700"
                    >
                      AHPRA Registration Number *
                    </label>
                    <input
                      type="text"
                      name="ahpraNumber"
                      id="ahpraNumber"
                      value={formData.ahpraNumber}
                      onChange={handleChange}
                      className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm placeholder-gray-400 focus:outline-none focus:ring-teal-500 focus:border-teal-500 sm:text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <label
                      htmlFor="country"
                      className="block text-sm font-medium text-gray-700"
                    >
                      Country / Region *
                    </label>
                    <input
                      type="text"
                      name="country"
                      id="country"
                      value={formData.country}
                      onChange={handleChange}
                      className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm placeholder-gray-400 focus:outline-none focus:ring-teal-500 focus:border-teal-500 sm:text-sm"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="salutation"
                      className="block text-sm font-medium text-gray-700"
                    >
                      Preferred Salutation
                    </label>
                    <input
                      type="text"
                      name="salutation"
                      id="salutation"
                      placeholder="e.g., Dr."
                      value={formData.salutation}
                      onChange={handleChange}
                      className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm placeholder-gray-400 focus:outline-none focus:ring-teal-500 focus:border-teal-500 sm:text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <label
                      htmlFor="dentistCategory"
                      className="block text-sm font-medium text-gray-700"
                    >
                      Dentist Category *
                    </label>
                    <select
                      name="dentistCategory"
                      id="dentistCategory"
                      value={formData.dentistCategory}
                      onChange={handleChange}
                      className="mt-1 block w-full px-3 py-2 border border-gray-300 bg-white rounded-md shadow-sm focus:outline-none focus:ring-teal-500 focus:border-teal-500 sm:text-sm"
                    >
                      <option>General Dentist</option>
                      <option>Periodontist</option>
                      <option>Endodontist</option>
                      <option>Orthodontist</option>
                      <option>Prosthodontist</option>
                      <option>Oral Surgeon</option>
                    </select>
                  </div>
                </div>
              </div>
            </>
          )}
          {error && (
            <div className="p-3 my-4 bg-red-100 border border-red-400 text-red-700 rounded-md text-center">
              {error}
            </div>
          )}

          {/* Action buttons */}
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mt-4">
            {currentStep === 2 && (
              <button
                type="button"
                onClick={() => setCurrentStep(1)}
                className="w-full md:w-40 flex justify-center py-3 px-4 border border-gray-300 rounded-md shadow-sm text-sm font-medium text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-gray-300"
              >
                Back
              </button>
            )}
            <button
              type="submit"
              disabled={loading || retryAfter > 0}
              className="w-full md:flex-1 flex justify-center py-3 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-teal-600 hover:bg-teal-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-teal-500 disabled:bg-teal-400 disabled:cursor-not-allowed"
            >
              {currentStep === 1
                ? "Next: Clinic Details"
                : loading
                  ? "Creating Account..."
                  : retryAfter > 0
                    ? `Wait ${retryAfter}s`
                    : "Create Account & Verify"}
            </button>
          </div>

          <p className="mt-6 text-center text-gray-600">
            Already have an account?{" "}
            <button
              type="button"
              onClick={() => navigate("/login")}
              className="text-teal-600 hover:text-teal-700 font-medium transition-colors"
            >
              Sign In
            </button>
          </p>
        </form>
      </div>
    </div>
  );
};

export default SignupPage;
