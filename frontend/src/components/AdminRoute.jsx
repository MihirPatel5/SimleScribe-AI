import React from "react";
import { Navigate, Outlet } from "react-router-dom";
import { jwtDecode } from "jwt-decode";

const AdminRoute = () => {
  const token = localStorage.getItem("accessToken");
  const userRole = localStorage.getItem("userRole");

  const adminRoles = [
    "Super Admin",
    "Support Staff",
    "Content Manager",
    "Billing Manager",
  ];

  if (!token || !adminRoles.includes(userRole)) {
    // If there's no token or the user's role is not in the admin list, redirect.
    return <Navigate to="/admin/login" replace />;
  }

  // Optional: Check if the token is expired
  try {
    const decodedToken = jwtDecode(token);
    if (decodedToken.exp * 1000 < Date.now()) {
      // Token is expired, clear storage and redirect
      localStorage.removeItem("accessToken");
      localStorage.removeItem("refreshToken");
      localStorage.removeItem("userRole");
      return <Navigate to="/admin/login" replace />;
    }
  } catch (error) {
    // If token is invalid, clear storage and redirect
    localStorage.removeItem("accessToken");
    localStorage.removeItem("refreshToken");
    localStorage.removeItem("userRole");
    return <Navigate to="/admin/login" replace />;
  }

  return <Outlet />;
};

export default AdminRoute;
