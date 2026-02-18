import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import api from "../api";
import { useProfile } from "../context/ProfileContext";

const SubscriptionPage = () => {
  const navigate = useNavigate();
  const [isLoading, setIsLoading] = useState(false);
  const { profile, loading } = useProfile();

  const handleGoToCheckout = async () => {
    setIsLoading(true);
    try {
      const response = await api.get("/api/auth/stripe/checkout/");
      const url = response.data?.checkout_url;
      if (!url) {
        toast.error("Unable to start checkout. Please contact support.");
        return;
      }
      window.location.href = url;
    } catch (error) {
      console.error("Failed to start Stripe checkout", error);
      toast.error(
        error.response?.data?.error ||
          "Could not start checkout. Please try again or contact support.",
      );
    } finally {
      setIsLoading(false);
    }
  };

  if (loading) {
    return null;
  }

  const hasActiveSubscription = profile?.subscription_active;

  const planLabel = profile?.tenant_subscription_plan || "Solo Pro";
  const statusLabel = profile?.tenant_subscription_status || "active";
  const renewsAtRaw = profile?.tenant_subscription_renews_at || null;
  const renewsAt = renewsAtRaw
    ? new Date(renewsAtRaw).toLocaleString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
      })
    : null;

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
      <div className="max-w-lg w-full bg-white rounded-xl shadow-md p-8 border border-gray-200">
        {hasActiveSubscription ? (
          <>
            <h1 className="text-2xl font-bold text-gray-900 mb-4 text-center">
              Active Subscription
            </h1>
            <p className="text-gray-700 mb-6 text-sm leading-relaxed text-center">
              Your DentalNote AI subscription is currently{" "}
              <strong>{statusLabel}</strong>. You can continue using the
              dashboard and generating notes.
            </p>
            <div className="mb-6 bg-gray-50 border border-gray-200 rounded-lg p-4 text-sm text-gray-800">
              <h2 className="font-semibold text-gray-900 mb-2 text-center">
                Current Plan Details
              </h2>
              <div className="space-y-1">
                <p>
                  <span className="font-medium">Plan:</span> {planLabel}
                </p>
                <p>
                  <span className="font-medium">Status:</span> {statusLabel}
                </p>
                {renewsAt && (
                  <p>
                    <span className="font-medium">Renews on:</span> {renewsAt}
                  </p>
                )}
              </div>
            </div>
            <div className="space-y-3">
              <button
                type="button"
                onClick={() => navigate("/dashboard")}
                className="w-full inline-flex justify-center items-center px-4 py-2 border border-gray-300 text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-teal-500"
              >
                Back to Dashboard
              </button>
            </div>
            <p className="mt-4 text-xs text-gray-500 text-center">
              Billing and plan management features will be available here in a
              future update. For now, please contact support if you need to
              change your subscription.
            </p>
          </>
        ) : (
          <>
            <h1 className="text-2xl font-bold text-gray-900 mb-4 text-center">
              Subscription Required
            </h1>
            <p className="text-gray-700 mb-6 text-sm leading-relaxed text-center">
              Your DentalNote AI subscription is not active yet. To access your
              dashboard and start generating notes, please complete your
              subscription using the secure checkout link below.
            </p>
            <div className="space-y-3">
              <button
                type="button"
                onClick={handleGoToCheckout}
                disabled={isLoading}
                className="w-full inline-flex justify-center items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-teal-600 hover:bg-teal-700 disabled:bg-teal-400 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-teal-500"
              >
                {isLoading
                  ? "Loading Checkout..."
                  : "Go to Subscription Checkout"}
              </button>
              <button
                type="button"
                onClick={() => navigate("/dashboard")}
                className="w-full inline-flex justify-center items-center px-4 py-2 border border-gray-300 text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-teal-500"
              >
                Back to Dashboard
              </button>
            </div>
            <p className="mt-4 text-xs text-gray-500 text-center">
              If you have already completed payment, please refresh this page
              after a few seconds. It can take a short time for Stripe to
              confirm your subscription.
            </p>
          </>
        )}
      </div>
    </div>
  );
};

export default SubscriptionPage;
