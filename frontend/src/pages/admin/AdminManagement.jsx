import React, { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import AdminUserModal from "./components/AdminUserModal";
import AdminEditModal from "./components/AdminEditModal";
import api from "../../api";

const confirmDelete = async () => {
  const confirmed = await new Promise((resolve) => {
    const result = window.confirm(
      "Are you sure you want to delete this admin? This action cannot be undone.",
    );
    resolve(result);
  });
  return confirmed;
};

const AdminCard = ({ admin, onBlock, onUnblock, onDelete, onEdit }) => {
  const { id, name, email, role, status } = admin;

  return (
    <div className="bg-white p-6 rounded-lg shadow-md border border-gray-200">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <h3 className="text-lg font-bold text-gray-800 truncate">{name}</h3>
        <span
          className={`flex-shrink-0 px-3 py-1 text-sm font-medium rounded-full ${
            status === "Active"
              ? "bg-green-100 text-green-800"
              : "bg-red-100 text-red-800"
          }`}
        >
          {status}
        </span>
      </div>
      <div className="text-gray-600 space-y-2 mb-6">
        <p className="break-words text-sm" title={email}>
          {email}
        </p>
        <p>Role: {role}</p>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm font-medium">
        <button
          onClick={() => onEdit(admin)}
          className="text-blue-600 hover:underline"
        >
          Edit
        </button>
        {status === "Active" ? (
          <button
            onClick={() => onBlock(id)}
            className="text-yellow-600 hover:underline"
          >
            Block
          </button>
        ) : (
          <button
            onClick={() => onUnblock(id)}
            className="text-green-600 hover:underline"
          >
            Unblock
          </button>
        )}
        <button
          onClick={() => onDelete(id)}
          className="text-red-600 hover:underline"
        >
          Delete
        </button>
      </div>
    </div>
  );
};

const AdminManagement = () => {
  const [admins, setAdmins] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionMessage, setActionMessage] = useState("");
  const [selectedAdmin, setSelectedAdmin] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    mobilePhoneNumber: "",
    preferredSalutation: "",
    role: "Super Admin",
    temporaryPassword: "",
  });

  const handleEdit = (admin) => {
    setSelectedAdmin(admin);
    setFormData({
      name: admin.name,
      email: admin.email,
      mobilePhoneNumber: admin.mobilePhoneNumber || "",
      preferredSalutation: admin.preferredSalutation || "",
      role: admin.role,
      temporaryPassword: admin.temporaryPassword || "",
    });
    setIsModalOpen(true);
  };

  const handleOpenCreateModal = () => {
    setActionMessage("");
    setSelectedAdmin(null);
    setFormData({
      name: "",
      email: "",
      mobilePhoneNumber: "",
      preferredSalutation: "",
      role: "Super Admin",
      temporaryPassword: "",
    });
    setIsModalOpen(true);
  };

  const handleBlock = async (id) => {
    try {
      await api.patch(`/api/auth/admin/super-admins/${id}/`, {
        status: "Inactive",
      });
      await fetchAdmins();
      setActionMessage("User has been blocked.");
    } catch (err) {
      console.error("Failed to block admin", err);
      setError("Failed to block admin. Please try again.");
    }
  };

  const handleUnblock = async (id) => {
    try {
      await api.patch(`/api/auth/admin/super-admins/${id}/`, {
        status: "Active",
      });
      await fetchAdmins();
      setActionMessage("User has been unblocked.");
    } catch (err) {
      console.error("Failed to unblock admin", err);
      setError("Failed to unblock admin. Please try again.");
    }
  };

  const handleDelete = async (id) => {
    const confirmed = await confirmDelete(id);
    if (!confirmed) return;

    try {
      await api.delete(`/api/auth/admin/super-admins/${id}/`);
      await fetchAdmins();
      setActionMessage("Admin user deleted.");
    } catch (err) {
      console.error("Failed to delete admin", err);
      setError("Failed to delete admin. Please try again.");
    }
  };

  const fetchAdmins = async () => {
    setLoading(true);
    setError("");
    try {
      const resp = await api.get("/api/auth/admin/super-admins/");
      const data = Array.isArray(resp.data)
        ? resp.data
        : resp.data.results || [];

      const mapped = data.map((u) => ({
        id: u.id,
        name: u.full_name || u.email,
        email: u.email,
        role: u.role,
        // Backend status is typically "Active" / "Inactive"; map others to "Blocked" for UI
        status: u.status === "Active" ? "Active" : "Blocked",
      }));
      setAdmins(mapped);
    } catch (err) {
      console.error("Failed to load admins", err);
      setError("Failed to load admins. Please refresh the page.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAdmins();
  }, []);

  const handleSave = async (dataFromModal) => {
    const payload = dataFromModal || formData;

    try {
      if (!selectedAdmin) {
        // Create new super admin via dedicated backend endpoint
        await api.post("/api/auth/admin/super-admins/", {
          full_name: payload.name,
          email: payload.email,
          mobile_phone_number: payload.mobilePhoneNumber || undefined,
          preferred_salutation: payload.preferredSalutation || undefined,
          role: payload.role,
          status: "Active",
          password: payload.temporaryPassword || undefined,
        });
      } else {
        // Update existing super admin
        await api.patch(`/api/auth/admin/super-admins/${selectedAdmin.id}/`, {
          full_name: payload.name,
          email: payload.email,
          mobile_phone_number: payload.mobilePhoneNumber || undefined,
          preferred_salutation: payload.preferredSalutation || undefined,
          role: payload.role,
        });
      }

      await fetchAdmins();

      setFormData({
        name: "",
        email: "",
        mobilePhoneNumber: "",
        preferredSalutation: "",
        role: "Super Admin",
        temporaryPassword: "",
      });
      setIsModalOpen(false);
      setSelectedAdmin(null);
      setActionMessage("");
    } catch (err) {
      console.error("Failed to save admin", err);
      const msg =
        err?.response?.data?.detail ||
        err?.response?.data?.error ||
        "Failed to save admin user. Please try again.";
      setError(msg);
    }
  };

  const handleCancel = () => {
    setIsModalOpen(false);
    setSelectedAdmin(null);
    setActionMessage("");
    setFormData({
      name: "",
      email: "",
      mobilePhoneNumber: "",
      preferredSalutation: "",
      role: "Super Admin",
      temporaryPassword: "",
    });
  };

  return (
    <div className="p-3 sm:p-6">
      <h2 className="text-3xl font-bold text-gray-800 mb-8">
        Admin Management
      </h2>
      {error && <p className="mb-4 text-sm text-red-600">{error}</p>}
      <div className="flex justify-end mb-6">
        <button
          onClick={handleOpenCreateModal}
          className="bg-teal-600 text-white px-4 py-2 rounded-lg flex items-center gap-2 hover:bg-teal-700"
        >
          <Plus size={20} />
          <span>Add New Admin</span>
        </button>
      </div>

      {/* Create Admin Modal */}
      <AdminUserModal
        isOpen={isModalOpen && !selectedAdmin}
        mode="create"
        initialData={formData}
        onCancel={handleCancel}
        onSave={handleSave}
      />

      {/* Edit Admin Modal with security actions */}
      <AdminEditModal
        isOpen={!!selectedAdmin && isModalOpen}
        admin={selectedAdmin}
        onCancel={handleCancel}
        onSave={(updated) => handleSave(updated)}
        actionMessage={actionMessage}
        onAddNewAdmin={handleOpenCreateModal}
        onResetPassword={async (admin) => {
          try {
            setError("");
            setActionMessage("");
            await api.post("/api/auth/password-reset/", {
              email: admin.email,
            });
            setActionMessage(`Password reset link sent to ${admin.email}.`);
          } catch (err) {
            console.error("Failed to send password reset link", err);
            const msg =
              err?.response?.data?.detail ||
              err?.response?.data?.error ||
              "Failed to send password reset link. Please try again.";
            setError(msg);
          }
        }}
        onDisableForced2FA={(admin) => {
          console.log("Disable forced 2FA for", admin);
        }}
        onBlockUser={(admin) => {
          handleBlock(admin.id);
        }}
      />

      {/* Admin Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {loading ? (
          <p className="text-gray-500">Loading admins...</p>
        ) : (
          admins.map((admin) => (
            <AdminCard
              key={admin.id}
              admin={admin}
              onBlock={handleBlock}
              onUnblock={handleUnblock}
              onDelete={handleDelete}
              onEdit={handleEdit}
            />
          ))
        )}
      </div>
    </div>
  );
};

export default AdminManagement;
