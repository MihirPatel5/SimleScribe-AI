import React, { useEffect, useState } from "react";

const SessionWarningModal = ({ isOpen, timeRemaining, onExtend, onLogout }) => {
  const [countdown, setCountdown] = useState(timeRemaining || 120);

  useEffect(() => {
    if (!isOpen) return;

    setCountdown(timeRemaining || 120);

    const timer = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          onLogout();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [isOpen, timeRemaining, onLogout]);

  if (!isOpen) return null;

  const minutes = Math.floor(countdown / 60);
  const seconds = countdown % 60;

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        backgroundColor: "rgba(0, 0, 0, 0.5)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 9999,
        backdropFilter: "blur(4px)",
      }}
    >
      <div
        style={{
          backgroundColor: "white",
          borderRadius: "12px",
          boxShadow: "0 20px 25px -5px rgba(0, 0, 0, 0.1)",
          padding: "24px",
          maxWidth: "400px",
          width: "90%",
          textAlign: "center",
        }}
      >
        <div
          style={{
            backgroundColor: "#FEF3C7",
            borderRadius: "50%",
            width: "50px",
            height: "50px",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            margin: "0 auto 16px",
          }}
        >
          <svg
            style={{ width: "30px", height: "30px", color: "#D97706" }}
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
            />
          </svg>
        </div>

        <h3
          style={{
            fontSize: "20px",
            fontWeight: "600",
            color: "#111827",
            marginBottom: "8px",
          }}
        >
          Session Expiring Soon
        </h3>

        <p
          style={{ color: "#4B5563", marginBottom: "20px", lineHeight: "1.5" }}
        >
          Your session will expire in{" "}
          <span style={{ fontWeight: "700", color: "#EF4444" }}>
            {minutes}:{seconds.toString().padStart(2, "0")}
          </span>{" "}
          due to inactivity.
        </p>

        <div
          style={{
            backgroundColor: "#EFF6FF",
            border: "1px solid #DBEAFE",
            borderRadius: "8px",
            padding: "12px",
            marginBottom: "24px",
            fontSize: "13px",
            color: "#1E40AF",
          }}
        >
          <strong>Security Note:</strong> For your protection, DentalNote AI
          automatically logs you out after 30 minutes of inactivity to comply
          with healthcare safety standards.
        </div>

        <div style={{ display: "flex", gap: "12px" }}>
          <button
            onClick={onExtend}
            style={{
              flex: 1,
              backgroundColor: "#2563EB",
              color: "white",
              fontWeight: "500",
              padding: "10px",
              borderRadius: "6px",
              border: "none",
              cursor: "pointer",
            }}
          >
            Stay Logged In
          </button>
          <button
            onClick={onLogout}
            style={{
              flex: 1,
              backgroundColor: "#F3F4F6",
              color: "#374151",
              fontWeight: "500",
              padding: "10px",
              borderRadius: "6px",
              border: "none",
              cursor: "pointer",
            }}
          >
            Logout Now
          </button>
        </div>
      </div>
    </div>
  );
};

export default SessionWarningModal;
