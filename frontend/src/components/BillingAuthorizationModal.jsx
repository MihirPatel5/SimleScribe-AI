import React, { useState } from "react";
import { CreditCard, AlertTriangle, UserPlus, Send, X } from "lucide-react";
import api from "../api";

const BillingAuthorizationModal = ({
  isOpen,
  onClose,
  onAuthorizeSuccess,
  mockNewDentistName,
  mockCurrentDentistCount,
  dentistData,
}) => {
  const [loading, setLoading] = useState(false);
  const [isAuthConfirmed, setIsAuthConfirmed] = useState(false);

  if (!isOpen) return null;

  // Provider plan pricing: base subscription + $110/month per additional dentist
  const additionalFee = 110;
  const baseFee = 290;
  const newDentistCount = mockCurrentDentistCount + 1;
  const newSubscriptionTotal = baseFee + additionalFee * (newDentistCount - 1);

  const handleAuthorizeAndSendWebhook = async () => {
    if (!isAuthConfirmed) {
      alert(
        "Please confirm the subscription change authorisation before proceeding.",
      );
      return;
    }

    setLoading(true);

    // Build payload for backend billing webhook proxy
    const currentWorkplaceId = Number(
      localStorage.getItem("currentWorkplaceId"),
    );

    const webhookPayload = {
      workplaceId: currentWorkplaceId || null,
      newDentistCount,
      additionalMonthlyFee: additionalFee,
      // Include dentist data so it can be stored and used after payment.
      // Note: DentistEditModal passes `formData`, where the selected category
      // is stored under `category`, not `dentist_category`, and the assistant
      // under `assistant`. We normalise these field names here.
      dentist_data: dentistData
        ? {
            name: dentistData.name,
            email: dentistData.email,
            mobile: dentistData.mobile,
            dentist_category:
              dentistData.dentist_category || dentistData.category,
            default_assistant:
              dentistData.default_assistant || dentistData.assistant || "",
          }
        : null,
      // action is enforced as "ADD_DENTIST" on the backend
      // pmproSubscriptionId can be added here once available from backend/tenant data
    };

    try {
      // Call dedicated billing endpoint: this will create Stripe checkout session
      const response = await api.post(
        "/webhooks/billing/add-dentist/",
        webhookPayload,
      );

      // Check if we got a checkout URL from the response
      const checkoutUrl = response.data?.checkout_url;

      if (checkoutUrl) {
        // Redirect user to Stripe checkout page
        window.location.href = checkoutUrl;
        // Note: onAuthorizeSuccess will be called after payment success redirect
      } else {
        // Fallback: if no checkout URL, show error
        setLoading(false);
        alert(
          "Payment checkout URL not received. Please try again or contact support.",
        );
      }
    } catch (error) {
      // eslint-disable-next-line no-console
      console.error("Failed to create payment checkout", error);
      setLoading(false);
      const errorMessage =
        error.response?.data?.message ||
        error.response?.data?.error ||
        "There was a problem creating the payment checkout. Please try again or contact support.";
      alert(errorMessage);
    }
  };

  return (
    <div className="fixed inset-0 bg-gray-900/60 flex items-center justify-center p-4 z-50 backdrop-blur-sm">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-xl transform transition-all duration-200 p-6 sm:p-8">
        {/* Header */}
        <div className="flex justify-between items-start mb-4">
          <div>
            <h2 className="text-2xl font-bold text-gray-900 flex items-center space-x-2">
              <CreditCard className="w-6 h-6 text-red-500" />
              <span>Subscription Change Authorisation</span>
            </h2>
            <p className="text-sm text-gray-500 mt-1">
              Review and authorise payment
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 p-1 rounded-full hover:bg-gray-100 transition-colors"
            disabled={loading}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Warning Block */}
        <div className="mt-4 mb-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3">
          <div className="flex items-start gap-3">
            <div className="mt-0.5">
              <AlertTriangle className="w-5 h-5 text-red-500" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-red-800">
                Action Required: External Billing Update
              </h3>
              <p className="mt-1 text-sm text-red-700 leading-relaxed">
                Adding the new Dentist profile (
                <strong>{mockNewDentistName}</strong>) requires an external API
                call (webhook) to your billing provider to authorize a
                subscription price increase.
              </p>
            </div>
          </div>
        </div>

        {/* Billing Details Summary */}
        <div className="mb-6 rounded-xl border border-gray-200 bg-gray-50 px-4 py-4 space-y-3">
          <div className="flex justify-between text-sm font-medium">
            <span className="text-gray-600">
              Current Dentists (Base Subscription)
            </span>
            <span className="text-gray-900">{mockCurrentDentistCount}</span>
          </div>
          <div className="flex justify-between items-center text-sm font-medium border-t border-gray-200 pt-3">
            <span className="flex items-center text-gray-700">
              <span className="w-2 h-2 rounded-full bg-emerald-500 mr-2" />
              <UserPlus className="w-4 h-4 mr-1 text-gray-500" />
              Additional Dentist Fee
            </span>
            <span className="text-red-600 font-semibold">
              +${additionalFee}.00 / month
            </span>
          </div>
          <div className="flex justify-between items-center text-base font-bold border-t border-indigo-200 pt-3">
            <span className="text-indigo-700">
              NEW Monthly Subscription Total
            </span>
            <span className="text-indigo-800">${newSubscriptionTotal}.00</span>
          </div>
          <p className="text-xs text-gray-500 italic pt-1">
            *The charge is applied and managed by your external billing
            provider.
          </p>
        </div>

        {/* Confirmation Checkbox */}
        <div className="mb-4 flex items-start gap-3">
          <input
            id="billing-confirm"
            type="checkbox"
            checked={isAuthConfirmed}
            onChange={(e) => setIsAuthConfirmed(e.target.checked)}
            className="mt-1 h-4 w-4 text-indigo-600 border-gray-300 rounded focus:ring-indigo-500"
            disabled={loading}
          />
          <label
            htmlFor="billing-confirm"
            className="text-sm text-gray-900 leading-relaxed"
          >
            I authorize updating my subscription to{" "}
            <span className="font-semibold">
              ${newSubscriptionTotal}.00/month
            </span>{" "}
            and proceeding to the secure payment page to complete this
            transaction.
          </label>
        </div>

        {/* Secure Payment Info */}
        <div className="mb-6 rounded-xl border border-indigo-100 bg-indigo-50 px-4 py-3 flex items-start gap-3">
          <div className="mt-0.5">
            <CreditCard className="w-5 h-5 text-indigo-600" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-indigo-900">
              Secure Payment Processing
            </h3>
            <p className="mt-1 text-xs sm:text-sm text-indigo-800 leading-relaxed">
              You’ll be redirected to our secure Django payment gateway to
              authorize this subscription change with your payment method.
            </p>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="mt-4 flex justify-between items-center border-t border-gray-200 pt-4 gap-3">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 px-4 py-2.5 text-sm font-medium text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors disabled:opacity-60"
            disabled={loading}
          >
            Cancel &amp; Keep {mockCurrentDentistCount} Dentist
            {mockCurrentDentistCount !== 1 && "s"}
          </button>
          <button
            type="button"
            onClick={handleAuthorizeAndSendWebhook}
            disabled={loading || !isAuthConfirmed}
            className="flex-1 px-4 py-2.5 text-sm font-semibold rounded-lg transition-colors flex items-center justify-center space-x-2 text-white bg-indigo-600 hover:bg-indigo-700 disabled:bg-gray-400 disabled:cursor-not-allowed"
          >
            <span>{loading ? "Processing..." : "Proceed to Payment"}</span>
            {!loading && <Send className="w-4 h-4" />}
          </button>
        </div>
      </div>
    </div>
  );
};

export default BillingAuthorizationModal;
