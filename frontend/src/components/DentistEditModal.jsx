import React, { useEffect, useState } from "react";
import { X, UserCircle, Eye, EyeOff } from "lucide-react";
import CustomDropdown from "./common/CustomDropdown";
import { useProfile } from "../context/ProfileContext";

const DentistEditModal = ({
  isOpen,
  onClose,
  onSubmit,
  currentDentist,
  dentistCount,
  BillingAuthorizationModal,
  categoryOptions = [
    "General Dentist",
    "Periodontist",
    "Endodontist",
    "Orthodontist",
    "Prosthodontist",
    "Oral Surgeon",
  ],
  assistantOptions = ["Ravina Moradiya (Default)", "Jake Smith", "None"],
}) => {
  const { profile } = useProfile();
  const isEditMode = Boolean(currentDentist);

  // List of common country codes with flags and dial codes
  const countryCodes = [
    { code: "US", name: "United States", dialCode: "+1" },
    { code: "GB", name: "United Kingdom", dialCode: "+44" },
    { code: "AU", name: "Australia", dialCode: "+61" },
    { code: "CA", name: "Canada", dialCode: "+1" },
    { code: "IN", name: "India", dialCode: "+91" },
    { code: "SG", name: "Singapore", dialCode: "+65" },
    { code: "AE", name: "UAE", dialCode: "+971" },
    { code: "SA", name: "Saudi Arabia", dialCode: "+966" },
    { code: "MY", name: "Malaysia", dialCode: "+60" },
    { code: "JP", name: "Japan", dialCode: "+81" },
    { code: "KR", name: "South Korea", dialCode: "+82" },
    { code: "CN", name: "China", dialCode: "+86" },
    { code: "FR", name: "France", dialCode: "+33" },
    { code: "DE", name: "Germany", dialCode: "+49" },
    { code: "IT", name: "Italy", dialCode: "+39" },
    { code: "ES", name: "Spain", dialCode: "+34" },
    { code: "BR", name: "Brazil", dialCode: "+55" },
    { code: "ZA", name: "South Africa", dialCode: "+27" },
    { code: "NZ", name: "New Zealand", dialCode: "+64" },
    { code: "RU", name: "Russia", dialCode: "+7" },
  ];

  // Initialize form data with useMemo to prevent unnecessary re-renders
  const initialFormData = React.useMemo(
    () => ({
      name: "",
      email: "",
      mobile: "",
      countryCode: "+61",
      category: "General Dentist",
      password: "",
      assistant: assistantOptions[0] || "",
    }),
    [assistantOptions],
  );

  const [formData, setFormData] = useState(initialFormData);
  const [loading, setLoading] = useState(false);
  const [showBillingAuth, setShowBillingAuth] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [nameError, setNameError] = useState("");
  const [emailError, setEmailError] = useState("");
  const [mobileError, setMobileError] = useState("");

  useEffect(() => {
    if (!isOpen) {
      // Reset form when modal is closed
      setFormData(initialFormData);
      return;
    }

    if (isEditMode && currentDentist) {
      // Extract mobile number and country code from the stored mobile number if it exists
      let mobileNumber = "";
      let countryCode = "+61"; // Default country code

      if (currentDentist.mobile_phone_number) {
        // If the mobile number starts with a +, try to extract the country code
        if (currentDentist.mobile_phone_number.startsWith("+")) {
          const firstSpace = currentDentist.mobile_phone_number.indexOf(" ");
          if (firstSpace > 0) {
            countryCode = currentDentist.mobile_phone_number.substring(
              0,
              firstSpace,
            );
            mobileNumber = currentDentist.mobile_phone_number
              .substring(firstSpace + 1)
              .trim();
          } else {
            // If no space, use default country code and the whole number as mobile
            mobileNumber = currentDentist.mobile_phone_number;
          }
        } else {
          mobileNumber = currentDentist.mobile_phone_number;
        }
      }

      setFormData({
        ...initialFormData, // Start with default values
        name: currentDentist.full_name || "",
        email: currentDentist.email || "",
        mobile: mobileNumber,
        countryCode: countryCode,
        category:
          currentDentist.dentist_category ||
          categoryOptions[0] ||
          "General Dentist",
        assistant: assistantOptions[0] || "",
      });
    } else {
      // Reset to initial form data for new dentist
      setFormData(initialFormData);
    }
  }, [
    isOpen,
    isEditMode,
    currentDentist,
    categoryOptions,
    assistantOptions,
    initialFormData,
  ]);

  if (!isOpen) return null;

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));

    // Clear field-specific errors when the user starts typing
    if (name === "name" && nameError) {
      setNameError("");
    }
    if (name === "email" && emailError) {
      setEmailError("");
    }
    if (name === "mobile" && mobileError) {
      setMobileError("");
    }
  };

  const handleSave = async () => {
    setLoading(true);

    // Reset errors
    setNameError("");
    setEmailError("");
    setMobileError("");

    // Basic required-field validation
    if (!formData.name) {
      setNameError("Please enter full name");
      setLoading(false);
      return;
    }

    if (!formData.email) {
      setEmailError("Please enter email address");
      setLoading(false);
      return;
    }

    if (!formData.mobile) {
      setMobileError("Mobile number is required");
      setLoading(false);
      return;
    }

    // Email validation
    if (!formData.email.includes("@")) {
      setEmailError("Please enter a valid email address with @ symbol.");
      setLoading(false);
      return;
    }

    // Ensure mobile is a valid number
    const mobileNumber = formData.mobile.replace(/\D/g, ""); // Remove non-numeric characters
    if (mobileNumber.length < 8) {
      setMobileError(
        "Please enter a valid mobile number with at least 8 digits.",
      );
      setLoading(false);
      return;
    }

    // Get subscription status from profile context
    const subscriptionStatus = profile?.tenant_subscription_status || "trial";
    const subPlan = profile?.tenant_subscription_plan || "";

    // If billing authorization modal is provided and user already has a dentist,
    // show that modal ONLY if subscription is active (not trial) AND plan is limited.
    // Trial users or users on unlimited plans can add dentists without extra payment.
    const limitedPlans = ["Solo Pro", "Solo Plan", "Dentist Pro"];
    const isLimitedPlan = limitedPlans.includes(subPlan);

    if (
      !isEditMode &&
      dentistCount >= 1 &&
      subscriptionStatus === "active" &&
      isLimitedPlan &&
      BillingAuthorizationModal
    ) {
      setShowBillingAuth(true);
      setLoading(false);
      return;
    }

    await new Promise((resolve) => setTimeout(resolve, 300));

    // Ensure we await the parent's submission before closing
    await onSubmit({
      id: isEditMode ? currentDentist.id : undefined,
      ...formData,
    });

    setLoading(false);
    onClose();
  };

  const handleBillingSuccess = async () => {
    await onSubmit({ id: undefined, ...formData });
    setShowBillingAuth(false);
    onClose();
  };

  return (
    <>
      <div className="fixed inset-0 bg-gray-900/70 flex items-center justify-center p-4 z-40 backdrop-blur-sm">
        <div className="bg-white rounded-xl shadow-2xl w-[650px] p-6 sm:p-8">
          <div className="flex justify-between items-center border-b pb-4 mb-6">
            <h2 className="text-2xl font-bold text-gray-800 flex items-center space-x-2">
              <UserCircle className="w-6 h-6 text-teal-600" />
              <span>
                {isEditMode ? "Edit Dentist Profile" : "Add New Dentist"}
              </span>
            </h2>
            <button
              type="button"
              onClick={onClose}
              className="text-gray-400 hover:text-gray-600 p-1"
            >
              <X className="w-6 h-6" />
            </button>
          </div>

          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700">
                Full Name
              </label>
              <input
                type="text"
                name="name"
                value={formData.name}
                onChange={handleChange}
                className={`mt-1 block w-full border ${nameError ? "border-red-500" : "border-gray-300"} rounded-lg py-2 px-3 focus:ring-teal-500 focus:border-teal-500`}
              />
              {nameError && (
                <p className="mt-1 text-sm text-red-600">{nameError}</p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700">
                  Email Address
                </label>
                <input
                  type="email"
                  name="email"
                  value={formData.email}
                  onChange={handleChange}
                  autoComplete="email"
                  className={`mt-1 block w-full border ${emailError ? "border-red-500" : "border-gray-300"} rounded-lg py-2 px-3 focus:ring-teal-500 focus:border-teal-500`}
                />
                {emailError && (
                  <p className="mt-1 text-sm text-red-600">{emailError}</p>
                )}
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Mobile Number (OTP Target)
                </label>
                <div className="flex rounded-lg shadow-sm">
                  <div className="relative">
                    <CustomDropdown
                      value={formData.countryCode}
                      onChange={(value) =>
                        setFormData((prev) => ({ ...prev, countryCode: value }))
                      }
                      options={countryCodes.map((cc) => ({
                        label: `${cc.flag || ""} ${cc.dialCode} (${cc.code})`,
                        value: cc.dialCode,
                      }))}
                      className="w-32 rounded-r-none border-r-0 focus:ring-teal-500 focus:border-teal-500"
                    />
                  </div>
                  <input
                    type="tel"
                    name="mobile"
                    value={formData.mobile}
                    onChange={handleChange}
                    autoComplete="tel"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    className={`flex-1 min-w-0 block w-full px-3 py-2 rounded-none rounded-r-lg border ${mobileError ? "border-red-500" : "border-gray-300"} focus:ring-teal-500 focus:border-teal-500 sm:text-sm`}
                    placeholder="Enter mobile number"
                  />
                </div>
                {mobileError && (
                  <p className="mt-1 text-sm text-red-600">{mobileError}</p>
                )}
              </div>
            </div>

            {!isEditMode && (
              <div>
                <label className="block text-sm font-medium text-gray-700">
                  Initial Password
                </label>
                <div className="mt-1 flex items-center border border-gray-300 rounded-lg px-3 py-2 focus-within:ring-teal-500 focus-within:border-teal-500">
                  <input
                    type={showPassword ? "text" : "password"}
                    name="password"
                    value={formData.password}
                    onChange={handleChange}
                    className="flex-1 border-none focus:ring-0 focus:outline-none"
                    placeholder="Set a temporary password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="ml-2 text-teal-600 hover:text-teal-800 flex items-center justify-center"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700">
                  Category
                </label>
                <CustomDropdown
                  value={formData.category}
                  onChange={(val) =>
                    setFormData((prev) => ({ ...prev, category: val }))
                  }
                  options={categoryOptions.map((role) => ({
                    label: role,
                    value: role,
                  }))}
                  placeholder="Select category..."
                  className="mt-1"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700">
                  Default Dental Assistant
                </label>
                <CustomDropdown
                  value={formData.assistant}
                  onChange={(val) =>
                    setFormData((prev) => ({ ...prev, assistant: val }))
                  }
                  options={assistantOptions.map((ass) => ({
                    label: ass,
                    value: ass,
                  }))}
                  placeholder="Select assistant..."
                  className="mt-1"
                  showSearch
                />
              </div>
            </div>
          </div>

          <div className="mt-8 pt-4 border-t flex justify-end space-x-3">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="px-6 py-2 text-gray-600 bg-gray-100 hover:bg-gray-200 rounded-lg"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={loading}
              className="px-6 py-2 bg-teal-600 text-white font-semibold rounded-lg hover:bg-teal-700 disabled:bg-gray-400"
            >
              {loading
                ? isEditMode
                  ? "Saving..."
                  : "Creating..."
                : isEditMode
                  ? "Save Profile"
                  : "Add Dentist"}
            </button>
          </div>
        </div>
      </div>

      {showBillingAuth && BillingAuthorizationModal && (
        <BillingAuthorizationModal
          isOpen={showBillingAuth}
          onClose={() => setShowBillingAuth(false)}
          onAuthorizeSuccess={handleBillingSuccess}
          mockNewDentistName={formData.name}
          mockCurrentDentistCount={dentistCount}
          dentistData={formData}
        />
      )}
    </>
  );
};

export default DentistEditModal;
