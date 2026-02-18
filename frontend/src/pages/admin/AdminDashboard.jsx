import React, { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import Sidebar from "./components/Sidebar";
import Header from "./components/Header";
import { Outlet } from "react-router-dom";
import { useSessionMonitor } from "../../hooks/useSessionMonitor";
import SessionWarningModal from "../../components/SessionWarningModal";
import { logout } from "../../api";

const AdminDashboard = () => {
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const navigate = useNavigate();

  // Session monitoring for admin dashboard
  const { timeRemaining, showWarning, sessionExpired, extendSession } =
    useSessionMonitor();

  const toggleSidebar = () => {
    setIsSidebarOpen((prev) => !prev);
  };

  // Handle session expiration
  const handleLogout = useCallback(async () => {
    try {
      const refreshToken = localStorage.getItem("refreshToken");
      if (refreshToken) {
        await logout(refreshToken);
      }
    } catch (error) {
      console.error("Logout failed", error);
    } finally {
      localStorage.removeItem("accessToken");
      localStorage.removeItem("refreshToken");
      localStorage.removeItem("userRole");
      navigate("/admin/login");
    }
  }, [navigate]);

  // Auto-logout when session expires
  useEffect(() => {
    if (sessionExpired) {
      handleLogout();
    }
  }, [sessionExpired, handleLogout]);

  return (
    <>
      <SessionWarningModal
        isOpen={showWarning}
        timeRemaining={timeRemaining}
        onExtend={extendSession}
        onLogout={handleLogout}
      />
      <div className="flex h-screen overflow-hidden bg-gray-100 text-gray-800">
        <Sidebar isSidebarOpen={isSidebarOpen} toggleSidebar={toggleSidebar} />
        <div className="flex-1 flex flex-col overflow-hidden">
          <Header />
          <main className="flex-1 overflow-x-hidden overflow-y-auto bg-gray-100 p-4 md:p-8">
            <Outlet />
          </main>
        </div>
      </div>
    </>
  );
};

export default AdminDashboard;
