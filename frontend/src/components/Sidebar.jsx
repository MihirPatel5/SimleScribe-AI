import React from "react";
import { NavLink } from "react-router-dom";
import { Menu, LayoutGrid, Settings } from "lucide-react";

const Sidebar = ({
  workplaces,
  currentWorkplaceId,
  handleWorkplaceClick,
  handleModalOpen,
  handleLogout,
  isSidebarOpen,
  toggleSidebar,
}) => {
  return (
    <aside
      className={`bg-white shadow-md flex flex-col flex-shrink-0 transition-all duration-300 ${
        isSidebarOpen ? "w-62" : "w-14"
      }`}
    >
      <div
        className={`p-4 flex items-center ${isSidebarOpen ? "justify-between" : "justify-center"} border-b`}
      >
        <h2
          className={`text-xl font-bold text-teal-700 transition-opacity duration-300 ${isSidebarOpen ? "opacity-100" : "hidden"}`}
        >
          DentalNote.AI
        </h2>
        <button onClick={toggleSidebar} className=" hover:bg-gray-200">
          {isSidebarOpen ? (
            <LayoutGrid size={24} className="text-gray-400" />
          ) : (
            <Menu size={24} className="text-gray-400" />
          )}
        </button>
      </div>

      <div className="flex-grow p-2 space-y-6 overflow-y-auto">
        <div>
          <h3
            className={`px-2 text-sm font-semibold text-gray-500 uppercase tracking-wider ${!isSidebarOpen && "text-center"}`}
          >
            {isSidebarOpen ? "Workplaces" : "WP"}
          </h3>
          <nav
            id="workplace-nav"
            className={`mt-2 space-y-1 max-h-72 pr-2 ${
              workplaces.length > 5
                ? "overflow-y-scroll scrollbar-thin scrollbar-thumb-gray-300 scrollbar-track-gray-100"
                : "overflow-hidden"
            }`}
          >
            {workplaces.map((wp) => (
              <div
                key={wp.id}
                className={`sidebar-link flex items-center px-4 py-3 rounded-lg text-gray-600 ${currentWorkplaceId === wp.id ? "active" : ""}`}
              >
                <button
                  onClick={() => handleModalOpen("edit-workplace-modal", wp)}
                  className={`p-1 rounded text-gray-400 hover:bg-gray-200 hover:text-gray-700 ${!isSidebarOpen && "hidden"}`}
                  title="Edit Workplace Settings"
                >
                  <i className="fa-solid fa-gear w-5 text-center"></i>
                </button>
                <a
                  href="#"
                  onClick={(e) => {
                    e.preventDefault();
                    handleWorkplaceClick(wp);
                  }}
                  className={`ml-3 flex-grow truncate ${!isSidebarOpen && "justify-start"}`}
                  title={
                    wp.displayName ||
                    wp.name ||
                    `${wp.name} (${wp.tenant_schema})`
                  }
                >
                  <span className={`${!isSidebarOpen && "hidden"}`}>
                    {wp.name}
                  </span>
                </a>
              </div>
            ))}
          </nav>
          <button
            onClick={() => handleModalOpen("add-workplace-modal")}
            className={`mt-2 w-full flex items-center gap-3 px-4 py-3 rounded-lg text-gray-600 hover:bg-gray-100 ${!isSidebarOpen && "justify-center"}`}
          >
            <i className="fa-solid fa-plus w-5 text-center text-gray-400"></i>
            <span className={`${!isSidebarOpen && "hidden"}`}>
              Add Workplace
            </span>
          </button>
        </div>

        <div className="border-t pt-4">
          <h3
            className={`px-4 text-sm font-semibold text-gray-500 uppercase tracking-wider ${!isSidebarOpen && "text-center"}`}
          >
            {isSidebarOpen ? "MENU" : "M"}
          </h3>
          <nav id="main-menu-nav" className="mt-2 space-y-1">
            <NavLink
              to="patients"
              className={({ isActive }) =>
                `sidebar-link flex items-center gap-3 px-4 py-3 rounded-lg text-gray-600 ${isActive ? "active" : ""} ${!isSidebarOpen && "justify-center"}`
              }
            >
              <i className="fa-solid fa-users w-5 text-center text-gray-400"></i>
              <span className={`${!isSidebarOpen && "hidden"}`}>Patients</span>
            </NavLink>
            <NavLink
              to="preferences"
              className={({ isActive }) =>
                `sidebar-link flex items-center gap-3 px-4 py-3 rounded-lg text-gray-600 ${isActive ? "active" : ""} ${!isSidebarOpen && "justify-center"}`
              }
            >
              <i className="fa-solid fa-sliders w-5 text-center text-gray-400"></i>
              <span className={`${!isSidebarOpen && "hidden"}`}>
                Preferences
              </span>
            </NavLink>
            <NavLink
              to="dentists"
              className={({ isActive }) =>
                `sidebar-link flex items-center gap-3 px-4 py-3 rounded-lg text-gray-600 ${
                  isActive ? "active" : ""
                } ${!isSidebarOpen && "justify-center"}`
              }
            >
              <i className="fa-solid fa-user-md w-5 text-center text-gray-400"></i>
              <span className={`${!isSidebarOpen && "hidden"}`}>Dentists</span>
            </NavLink>
            <NavLink
              to="profile"
              className={({ isActive }) =>
                `sidebar-link flex items-center gap-3 px-4 py-3 rounded-lg text-gray-600 ${isActive ? "active" : ""} ${!isSidebarOpen && "justify-center"}`
              }
            >
              <i className="fa-solid fa-user-gear w-5 text-center text-gray-400"></i>
              <span className={`${!isSidebarOpen && "hidden"}`}>
                My Profile
              </span>
            </NavLink>
          </nav>
        </div>
      </div>

      {/* Footer Links */}
      <div className="p-2 mt-auto border-t">
        <nav className="space-y-1">
          <a
            href="#"
            className={`sidebar-link flex items-center gap-3 px-4 py-3 rounded-lg text-gray-600 hover:bg-gray-100 ${!isSidebarOpen && "justify-center"}`}
          >
            <i className="fa-solid fa-headset w-5 text-center text-gray-400"></i>
            <span className={`${!isSidebarOpen && "hidden"}`}>Contact Us</span>
          </a>
          <a
            href="#"
            onClick={handleLogout}
            className={`sidebar-link flex items-center gap-3 px-4 py-3 rounded-lg text-gray-600 hover:bg-gray-100 ${!isSidebarOpen && "justify-center"}`}
          >
            <i className="fa-solid fa-sign-out-alt w-5 text-center text-gray-400"></i>
            <span className={`${!isSidebarOpen && "hidden"}`}>Log Out</span>
          </a>
        </nav>
      </div>
    </aside>
  );
};

export default Sidebar;
