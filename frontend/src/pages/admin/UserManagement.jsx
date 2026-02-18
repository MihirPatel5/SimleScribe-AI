import React from "react";
import { useState } from "react";
import { X } from "lucide-react";

const confirmDelete = async (email) => {
  const confirmed = await new Promise((resolve) => {
    const result = window.confirm(
      "Are you sure you want to delete this user? This action cannot be undone.",
    );
    resolve(result);
  });
  return confirmed;
};

const users = [
  {
    name: "Dr. Casey Miller",
    email: "casey.m@example.com",
    category: "General Dentist",
    plan: "Pro",
    status: "Active",
  },
  {
    name: "Jordan Smith",
    email: "jordan.s@example.com",
    category: "Hygienist",
    plan: "Basic",
    status: "Active",
  },
  {
    name: "Dr. Taylor Green",
    email: "taylor.g@example.com",
    category: "Orthodontist",
    plan: "Enterprise",
    status: "Blocked",
  },
  {
    name: "Jamie Brown",
    email: "jamie.b@example.com",
    category: "Dental Assistant",
    plan: "Pro",
    status: "Active",
  },
];

const UserCard = ({ user, onBlock, onUnblock, onEdit, onDelete }) => {
  return (
    <div className="bg-white p-3 sm:p-6 rounded-lg shadow-sm">
      <div className="flex flex-wrap gap-y-2 items-center justify-between mb-4">
        <h3 className="text-lg font-bold text-gray-800">{user.name}</h3>
        <span
          className={`px-2 py-1 text-xs font-semibold rounded-full ${user.status === "Active" ? "bg-green-100 text-green-800" : "bg-red-100 text-red-800"}`}
        >
          {user.status}
        </span>
      </div>
      <p className="text-sm text-gray-600">{user.email}</p>
      <p className="text-sm text-gray-600 mt-1">Category: {user.category}</p>
      <p className="text-sm text-gray-600 mt-1">Plan: {user.plan}</p>
      <div className="mt-6 flex flex-wrap items-center justify-end gap-4">
        <button
          onClick={() => onEdit(user)}
          className="text-sm font-medium text-blue-600 hover:text-blue-800 hover:bg-blue-50 px-2 py-1 rounded-md transition-colors duration-200"
        >
          Edit
        </button>
        <button
          onClick={() =>
            user.status === "Active"
              ? onBlock(user.email)
              : onUnblock(user.email)
          }
          className={`text-sm font-medium ${user.status === "Active" ? "text-yellow-400 hover:text-yellow-800 hover:bg-yellow-100" : "text-green-600 hover:text-green-800 hover:bg-green-50"} px-2 py-1 rounded-md transition-colors duration-200`}
        >
          {user.status === "Active" ? "Block" : "Unblock"}
        </button>
        <button
          onClick={() => onDelete(user.email)}
          className="text-sm font-medium text-red-600 hover:text-red-800 hover:bg-red-50 px-2 py-1 rounded-md transition-colors duration-200"
        >
          Delete
        </button>
      </div>
    </div>
  );
};

const UserManagement = () => {
  const [users, setUsers] = useState([
    {
      id: 1,
      name: "Dr. Casey Miller",
      email: "casey.m@example.com",
      category: "General Dentist",
      salutation: "Dr.",
      phone: "+1 555-1234",
      address: "123 Dental Street, City, State",
      plan: "Pro",
      status: "Active",
    },
    {
      id: 2,
      name: "Jordan Smith",
      email: "jordan.s@example.com",
      category: "Hygienist",
      salutation: "Mr.",
      phone: "+1 555-5678",
      address: "456 Dental Lane, City, State",
      plan: "Basic",
      status: "Active",
    },
    {
      id: 3,
      name: "Dr. Taylor Green",
      email: "taylor.g@example.com",
      category: "Orthodontist",
      salutation: "Dr.",
      phone: "+1 555-9012",
      address: "789 Dental Road, City, State",
      plan: "Enterprise",
      status: "Blocked",
    },
    {
      id: 4,
      name: "Jamie Brown",
      email: "jamie.b@example.com",
      category: "Dental Assistant",
      salutation: "Ms.",
      phone: "+1 555-3456",
      address: "321 Dental Avenue, City, State",
      plan: "Pro",
      status: "Active",
    },
  ]);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedUser, setSelectedUser] = useState(null);
  const [formData, setFormData] = useState({
    name: "",
    salutation: "",
    category: "",
    address: "",
    phone: "",
    email: "",
  });

  const handleBlock = (email) => {
    setUsers((prev) =>
      prev.map((user) =>
        user.email === email ? { ...user, status: "Blocked" } : user,
      ),
    );
  };

  const handleUnblock = (email) => {
    setUsers((prev) =>
      prev.map((user) =>
        user.email === email ? { ...user, status: "Active" } : user,
      ),
    );
  };

  const handleDelete = async (email) => {
    const confirmed = await confirmDelete(email);
    if (confirmed) {
      setUsers((prev) => prev.filter((user) => user.email !== email));
    }
  };

  const handleEdit = (user) => {
    setSelectedUser(user);
    setFormData({
      name: user.name,
      salutation: user.salutation,
      category: user.category,
      address: user.address,
      phone: user.phone,
      email: user.email,
    });
    setIsModalOpen(true);
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleSave = () => {
    if (!selectedUser) return;

    const updatedUser = {
      ...selectedUser,
      ...formData,
    };

    setUsers((prev) =>
      prev.map((user) =>
        user.email === selectedUser.email ? updatedUser : user,
      ),
    );

    setIsModalOpen(false);
    setSelectedUser(null);
  };

  const handleCancel = () => {
    setIsModalOpen(false);
    setSelectedUser(null);
    setFormData({
      name: "",
      salutation: "",
      category: "",
      address: "",
      phone: "",
      email: "",
    });
  };

  return (
    <div className="bg-gray-50 p-3 sm:p-6">
      <div className="flex flex-wrap gap-y-2 items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-gray-800">
          Subscriber Management
        </h1>
        <div className="w-full sm:w-1/3">
          <input
            type="text"
            placeholder="Search by name or email..."
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
          />
        </div>
      </div>

      {/* Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white p-8 rounded-lg shadow max-w-md w-full max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-6">
              <h3 className="text-2xl font-bold">Edit Subscriber Profile</h3>
              <button
                onClick={handleCancel}
                className="text-gray-400 hover:text-gray-500"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={(e) => e.preventDefault()} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-4">
                <div className="md:col-span-2">
                  <label
                    htmlFor="user-name-input"
                    className="block text-sm font-medium text-slate-700"
                  >
                    Full Name
                  </label>
                  <input
                    type="text"
                    id="user-name-input"
                    name="name"
                    value={formData.name}
                    onChange={handleInputChange}
                    required
                    className="mt-1 block w-full p-2 border rounded-md border-slate-300 shadow-sm"
                  />
                </div>

                <div>
                  <label
                    htmlFor="user-salutation-input"
                    className="block text-sm font-medium text-slate-700"
                  >
                    Preferred Salutation
                  </label>
                  <input
                    type="text"
                    id="user-salutation-input"
                    name="salutation"
                    value={formData.salutation}
                    onChange={handleInputChange}
                    className="mt-1 block w-full p-2 border rounded-md border-slate-300 shadow-sm"
                  />
                </div>

                <div>
                  <label
                    htmlFor="user-category-input"
                    className="block text-sm font-medium text-slate-700"
                  >
                    Dentist Category
                  </label>
                  <input
                    type="text"
                    id="user-category-input"
                    name="category"
                    value={formData.category}
                    onChange={handleInputChange}
                    className="mt-1 block w-full p-2 border rounded-md border-slate-300 shadow-sm"
                  />
                </div>

                <div className="md:col-span-2">
                  <label
                    htmlFor="user-address-input"
                    className="block text-sm font-medium text-slate-700"
                  >
                    Home Address
                  </label>
                  <textarea
                    id="user-address-input"
                    name="address"
                    rows="2"
                    value={formData.address}
                    onChange={handleInputChange}
                    className="mt-1 block w-full p-2 border rounded-md border-slate-300 shadow-sm"
                  />
                </div>

                <div>
                  <label
                    htmlFor="user-phone-input"
                    className="block text-sm font-medium text-slate-700"
                  >
                    Mobile Phone
                  </label>
                  <input
                    type="tel"
                    id="user-phone-input"
                    name="phone"
                    value={formData.phone}
                    onChange={handleInputChange}
                    className="mt-1 block w-full p-2 border rounded-md border-slate-300 shadow-sm"
                  />
                </div>

                <div>
                  <label
                    htmlFor="user-email-input"
                    className="block text-sm font-medium text-slate-700"
                  >
                    Personal Email
                  </label>
                  <input
                    type="email"
                    id="user-email-input"
                    name="email"
                    value={formData.email}
                    onChange={handleInputChange}
                    required
                    className="mt-1 block w-full p-2 border rounded-md border-slate-300 shadow-sm"
                  />
                </div>
              </div>

              <div className="pt-4 flex justify-end space-x-4">
                <button
                  type="button"
                  onClick={handleCancel}
                  className="rounded-md bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-900 shadow-sm ring-1 ring-inset ring-slate-300 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  onClick={handleSave}
                  className="inline-flex items-center rounded-md bg-teal-600 px-6 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-teal-700"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {users.map((user) => (
          <UserCard
            key={user.id}
            user={user}
            onBlock={handleBlock}
            onUnblock={handleUnblock}
            onEdit={handleEdit}
            onDelete={handleDelete}
          />
        ))}
      </div>
    </div>
  );
};

export default UserManagement;
