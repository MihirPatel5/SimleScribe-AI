import React from "react";
import { NavLink } from "react-router-dom";
import { useProfile } from "../../../context/ProfileContext";
import {
  BarChart2,
  Users,
  UserCog,
  FileText,
  PackagePlus,
  Gauge,
  BookText,
  Activity,
  Code,
  CheckCircle,
  HelpCircle,
  Menu,
  LayoutGrid,
} from "lucide-react";

const Sidebar = ({ isSidebarOpen, toggleSidebar }) => {
  const { profile } = useProfile();
  // Prefer role from profile when available, but fall back to value
  // stored in localStorage (set during admin login) so that the
  // sidebar renders correctly on first navigation after login.
  const userRole = profile?.role || localStorage.getItem("userRole");

  // All available nav items
  const allNavItems = [
    {
      icon: <BarChart2 size={20} />,
      name: "Analytics",
      path: "/admin",
      roles: ["Super Admin", "Tenant Admin"],
    },
    {
      icon: <Users size={20} />,
      name: "User Management",
      path: "/admin/user-management",
      roles: ["Super Admin"],
    },
    {
      icon: <UserCog size={20} />,
      name: "Admin Management",
      path: "/admin/admin-management",
      roles: ["Super Admin"],
    },
    {
      icon: <FileText size={20} />,
      name: "Templates",
      path: "/admin/templates",
      roles: ["Super Admin", "Tenant Admin"],
    },
    {
      icon: <FileText size={20} />,
      name: "Template Wizard",
      path: "/admin/template-wizard",
      roles: ["Super Admin"],
    },
    {
      icon: <HelpCircle size={20} />,
      name: "Template Wizard Help",
      path: "/admin/template-wizard-help",
      roles: ["Super Admin"],
    },
    {
      icon: <CheckCircle size={20} />,
      name: "Template Validator",
      path: "/admin/template-validator",
      roles: ["Super Admin"],
    },
    {
      icon: <PackagePlus size={20} />,
      name: "Add Products",
      path: "/admin/add-products",
      roles: ["Super Admin"],
    },
    {
      icon: <PackagePlus size={20} />,
      name: "Products",
      path: "/admin/add-products",
      roles: ["Tenant Admin"],
    },
    {
      icon: <Gauge size={20} />,
      name: "API Rate Limiter",
      path: "/admin/api-rate-limiter",
      roles: ["Super Admin"],
    },
    {
      icon: <BookText size={20} />,
      name: "Custom Vocabulary",
      path: "/admin/custom-vocabulary",
      roles: ["Super Admin"],
    },
    {
      icon: <Code size={20} />,
      name: "Placeholders",
      path: "/admin/placeholders",
      roles: ["Super Admin", "Tenant Admin"],
    },
    {
      icon: <Activity size={20} />,
      name: "Uptime",
      path: "/admin/uptime",
      roles: ["Super Admin"],
    },
  ];

  // Filter nav items based on user role
  const navItems = allNavItems.filter((item) => {
    if (!userRole) return false; // Don't show items until role is known
    return item.roles.includes(userRole);
  });

  return (
    <div
      className={`bg-white border-r border-gray-100 flex-shrink-0 transition-all duration-300 ${
        isSidebarOpen ? "w-64" : "w-20"
      }`}
    >
      <div
        className={`flex items-center h-20 px-4 ${
          isSidebarOpen ? "justify-between" : "justify-center"
        }`}
      >
        <h1
          className={`text-2xl font-bold text-teal-600 transition-opacity duration-300 ${
            isSidebarOpen ? "opacity-100" : "opacity-0 hidden"
          }`}
        >
          DentalNote.AI
        </h1>
        <button
          type="button"
          onClick={toggleSidebar}
          className="inline-flex items-center justify-center rounded-md border border-gray-200 bg-white p-1.5 text-gray-500 hover:bg-gray-50 hover:text-gray-700"
          aria-label={isSidebarOpen ? "Collapse sidebar" : "Expand sidebar"}
        >
          {isSidebarOpen ? (
            <LayoutGrid className="h-4 w-4" />
          ) : (
            <Menu className="h-4 w-4" />
          )}
        </button>
      </div>
      <nav className="mt-4">
        <ul className="space-y-1">
          {navItems.map((item, index) => (
            <li key={index} className="px-2">
              <NavLink
                to={item.path}
                end={item.path === "/admin"}
                className={({ isActive }) =>
                  `px-3 py-2.5 flex items-center gap-3 cursor-pointer rounded-lg text-sm ${
                    isActive
                      ? "bg-teal-50 text-teal-700"
                      : "text-gray-500 hover:bg-gray-100 hover:text-gray-900"
                  } ${isSidebarOpen ? "justify-start" : "justify-center"}`
                }
              >
                {item.icon}
                <span
                  className={`font-medium transition-opacity duration-200 ${
                    isSidebarOpen ? "opacity-100" : "opacity-0 hidden"
                  }`}
                >
                  {item.name}
                </span>
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
};

export default Sidebar;
