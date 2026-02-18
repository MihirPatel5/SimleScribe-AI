import React from "react";
import { Navigate, Outlet } from "react-router-dom";

const AdminProtectedRoute = () => {
  const token = localStorage.getItem("accessToken");
  const role = localStorage.getItem("userRole");

  const isAdmin =
    role &&
    [
      "Super Admin",
      "Support Staff",
      "Content Manager",
      "Billing Manager",
    ].includes(role);

  if (!token || !isAdmin) {
    return <Navigate to="/admin/login" replace />;
  }

  return <Outlet />;
};

export default AdminProtectedRoute;
