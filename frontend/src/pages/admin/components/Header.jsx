import React, { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { Search, Moon, Bell, User, LogOut } from "lucide-react";
import { logout } from "../../../api";

const Header = () => {
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const navigate = useNavigate();
  const dropdownRef = useRef(null);
  const userRole = localStorage.getItem("userRole");

  const handleLogout = async () => {
    try {
      const refreshToken = localStorage.getItem("refreshToken");
      if (refreshToken) {
        await logout(refreshToken);
      }
    } catch (error) {
      console.error("Logout failed", error);
      // Even if API call fails, proceed with frontend logout
    } finally {
      localStorage.removeItem("accessToken");
      localStorage.removeItem("refreshToken");
      navigate("/admin/login");
    }
  };

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  return (
    <header className="flex items-center justify-between p-6 bg-white border-b border-gray-200">
      <div className="flex items-center">
        <h2 className="text-xl text-gray-600">Welcome back, Admin!</h2>
      </div>
      <div className="flex items-center gap-6">
        {/* <Search className="text-gray-500 cursor-pointer" />
        <Moon className="text-gray-500 cursor-pointer" />
        <Bell className="text-gray-500 cursor-pointer" /> */}
        <div className="relative" ref={dropdownRef}>
          <button
            onClick={() => setDropdownOpen(!dropdownOpen)}
            className="w-8 h-8 bg-gray-200 rounded-full flex items-center justify-center focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-teal-500"
          >
            <User className="text-gray-500" />
          </button>
          {dropdownOpen && (
            <div className="absolute right-0 mt-2 w-48 bg-white rounded-md shadow-lg py-1 ring-1 ring-black ring-opacity-5 z-50">
              {userRole === "Super Admin" && (
                <button
                  onClick={() => {
                    setDropdownOpen(false);
                    navigate("/admin/security");
                  }}
                  className="flex items-center w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 border-b border-gray-100"
                >
                  <span className="mr-2 h-4 w-4 rounded-full bg-teal-500" />
                  <span>Two-Factor Settings</span>
                </button>
              )}
              <button
                onClick={handleLogout}
                className="flex items-center w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
              >
                <LogOut className="mr-2 h-4 w-4" />
                <span>Logout</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};

export default Header;
