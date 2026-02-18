import React from "react";
import { X, MinusCircle, CreditCard } from "lucide-react";

const DeleteConfirmationModal = ({
  isOpen,
  onClose,
  onConfirm,
  dentistName,
  dentistCount,
}) => {
  if (!isOpen) return null;

  const baseFee = 290;
  const additionalFee = 100;
  const isReducingSubscription = dentistCount > 1;
  const newSubscriptionTotal = baseFee + additionalFee * (dentistCount - 2);

  const handleConfirm = async () => {
    const payload = {
      workplaceId: "mock-workplace-id",
      pmproSubscriptionId: "mock-subscription-id",
      action: "REMOVE_DENTIST",
      newDentistCount: dentistCount - 1,
      subscriptionReduction: isReducingSubscription ? additionalFee : 0,
    };
    // eslint-disable-next-line no-console
    console.log("[MOCK] PMPro REMOVE_DENTIST webhook payload", payload);
    await new Promise((resolve) => setTimeout(resolve, 800));
    onConfirm();
  };

  return (
    <div className="fixed inset-0 bg-gray-900/70 flex items-center justify-center p-4 z-50 backdrop-blur-sm">
      <div className="bg-white rounded-xl shadow-2xl w-fulhl max-w-md p-8">
        <div className="flex justify-between items-center border-b pb-4 mb-4">
          <h2 className="text-2xl font-bold text-red-600 flex items-center space-x-2">
            <MinusCircle className="w-6 h-6" />
            <span>Delete Profile Confirmation</span>
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 p-1"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        <p className="text-gray-700 mb-4">
          Are you sure you want to delete the profile for
          <strong> {dentistName}</strong>? This action cannot be undone.
        </p>

        <div className="p-3 bg-indigo-50 border border-indigo-200 rounded-lg mb-6">
          <h3 className="font-semibold text-indigo-800 flex items-center mb-2">
            <CreditCard className="w-4 h-4 mr-2" /> Billing Impact
          </h3>
          {isReducingSubscription ? (
            <>
              <p className="text-sm text-indigo-700">
                Deleting this profile will trigger a webhook to reduce your
                monthly subscription by <strong>$100.00</strong>.
              </p>
              <div className="flex justify-between text-sm font-bold mt-2 pt-2 border-t border-indigo-200">
                <span>New Monthly Subscription:</span>
                <span>${newSubscriptionTotal}.00</span>
              </div>
            </>
          ) : (
            <p className="text-sm text-indigo-700">
              You will retain the base subscription fee of
              <strong> $290.00</strong> as this is the only profile remaining.
            </p>
          )}
        </div>

        <div className="flex justify-end space-x-3">
          <button
            type="button"
            onClick={onClose}
            className="px-6 py-2 text-gray-600 bg-gray-100 hover:bg-gray-200 rounded-lg"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            className="px-6 py-2 bg-red-600 text-white font-semibold rounded-lg hover:bg-red-700"
          >
            Delete Profile
          </button>
        </div>
      </div>
    </div>
  );
};

export default DeleteConfirmationModal;
