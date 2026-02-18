import React from "react";
import { useNavigate } from "react-router-dom";

const CheckEmailPage = () => {
  const navigate = useNavigate();
  return (
    <div className="min-h-screen flex items-center justify-center bg-teal-600">
      <div className="bg-white rounded-xl shadow-md p-8 w-full max-w-md flex flex-col items-center">
        <div className="flex items-center justify-center w-14 h-14 bg-green-100 rounded-full mb-4">
          <svg
            className="w-8 h-8 text-green-500"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M5 13l4 4L19 7"
            />
          </svg>
        </div>
        <h2 className="text-2xl font-bold text-center mb-2">
          Check your email
        </h2>
        <p className="text-gray-600 text-center mb-6">
          If an account with that email exists, we have sent a password reset
          link to it.
        </p>
        <button
          className="w-full bg-teal-600 text-white font-semibold py-2 rounded-md hover:bg-teal-700 transition"
          onClick={() => navigate("/login")}
        >
          Back to Login
        </button>
      </div>
    </div>
  );
};

export default CheckEmailPage;
