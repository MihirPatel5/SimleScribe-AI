import React from "react";
import { Navigate, Outlet } from "react-router-dom";

const LoggedInRedirect = () => {
  const token = localStorage.getItem("accessToken");
  const role = localStorage.getItem("userRole");

  if (token) {
    const isAdmin = [
      "Super Admin",
      "Support Staff",
      "Content Manager",
      "Billing Manager",
    ].includes(role);
    if (isAdmin) {
      return <Navigate to="/admin" replace />;
    } else {
      // Assuming non-admins are regular users and should go to a different dashboard
      return <Navigate to="/dashboard" replace />;
    }
  }

  return <Outlet />;
};

export default LoggedInRedirect;
