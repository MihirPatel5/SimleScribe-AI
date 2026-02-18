import React, { useEffect, useState } from "react";
import {
  User,
  X,
  AtSign,
  ShieldAlert,
  Key,
  Slash,
  UserX,
  PlusCircle,
} from "lucide-react";

export default function AdminEditModal({
  isOpen,
  admin,
  onCancel,
  onSave,
  onResetPassword,
  onDisableForced2FA,
  onBlockUser,
  onAddNewAdmin,
  actionMessage,
}) {
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    role: "Super Admin",
    status: "Active",
  });

  useEffect(() => {
    if (!isOpen) return;
    if (admin) {
      setFormData({
        name: admin.name || "",
        email: admin.email || "",
        role: admin.role || "Super Admin",
        status: admin.status || "Active",
      });
    }
  }, [isOpen, admin]);

  if (!isOpen || !admin) return null;

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (onSave) {
      onSave(formData);
    }
  };

  const isActive = formData.status === "Active";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-lg rounded-2xl bg-white shadow-xl max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between border-b px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-teal-50 text-teal-600">
              <User className="h-5 w-5" />
            </div>
            <div className="space-y-0.5">
              <h3 className="text-lg font-semibold text-slate-900">
                Edit Admin: {admin.name}
              </h3>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span
              className={`rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-wide ${
                isActive
                  ? "bg-emerald-50 text-emerald-700"
                  : "bg-rose-50 text-rose-700"
              }`}
            >
              {isActive ? "Active" : "Blocked"}
            </span>
            <button
              type="button"
              onClick={() => onAddNewAdmin && onAddNewAdmin()}
              className="flex h-7 w-7 items-center justify-center rounded-full bg-violet-50 text-violet-500 hover:bg-violet-100 focus:outline-none focus:ring-2 focus:ring-violet-300"
              aria-label="Add new admin"
            >
              <PlusCircle className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onCancel}
              className="ml-1 text-slate-400 transition hover:text-slate-600"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {actionMessage && (
          <div className="mx-6 mt-3 rounded-lg bg-blue-50 px-4 py-2 text-sm text-blue-800">
            {actionMessage}
          </div>
        )}

        {/* Body */}
        <form onSubmit={handleSubmit} className="px-6 py-5 space-y-5">
          <div>
            <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
              User Profile
            </p>
            <div className="h-px w-full bg-slate-200" />
          </div>

          {/* Full Name */}
          <div className="space-y-1.5">
            <label
              htmlFor="edit-admin-full-name"
              className="block text-sm font-medium text-slate-700"
            >
              Full Name (Username)
            </label>
            <div className="relative mt-1">
              <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-slate-400">
                <User className="h-4 w-4" />
              </span>
              <input
                id="edit-admin-full-name"
                name="name"
                type="text"
                value={formData.name}
                onChange={handleChange}
                required
                className="block w-full rounded-lg border border-slate-300 py-2.5 pl-9 pr-3 text-sm shadow-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
              />
            </div>
          </div>

          {/* Email */}
          <div className="space-y-1.5">
            <label
              htmlFor="edit-admin-email"
              className="block text-sm font-medium text-slate-700"
            >
              Email Address
            </label>
            <div className="relative mt-1">
              <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-slate-400">
                <AtSign className="h-4 w-4" />
              </span>
              <input
                id="edit-admin-email"
                name="email"
                type="email"
                value={formData.email}
                onChange={handleChange}
                required
                className="block w-full rounded-lg border border-slate-300 py-2.5 pl-9 pr-3 text-sm shadow-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
              />
            </div>
          </div>

          {/* Role */}
          <div className="space-y-1.5">
            <label
              htmlFor="edit-admin-role"
              className="block text-sm font-medium text-slate-700"
            >
              Role
            </label>
            <input
              id="edit-admin-role"
              name="role"
              type="text"
              value={formData.role}
              onChange={handleChange}
              className="block w-full rounded-lg border border-slate-300 bg-slate-50 py-2.5 px-3 text-sm shadow-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
            />
          </div>

          {/* Security & Advanced Actions */}
          <div className="pt-1 space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold text-slate-800">
                Security & Advanced Actions
              </p>
              <ShieldAlert className="h-4 w-4 text-slate-400" />
            </div>
            <div className="h-px w-full bg-slate-200" />

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <button
                type="button"
                onClick={() => onResetPassword && onResetPassword(admin)}
                className="inline-flex items-center justify-center rounded-lg bg-indigo-500 px-3 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-indigo-700"
              >
                <Key className="mr-1.5 h-4 w-4" />
                Reset Password
              </button>

              <button
                type="button"
                onClick={() => onDisableForced2FA && onDisableForced2FA(admin)}
                className="inline-flex items-center justify-center rounded-lg bg-blue-500 px-3 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-blue-700"
              >
                <Slash className="mr-1.5 h-4 w-4" />
                Disable Forced 2FA
              </button>

              <button
                type="button"
                onClick={() => onBlockUser && onBlockUser(admin)}
                className="inline-flex items-center justify-center rounded-lg bg-rose-500 px-3 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-rose-700"
              >
                <UserX className="mr-1.5 h-4 w-4" />
                Block User
              </button>
            </div>

            <p className="pt-1 text-xs text-slate-500">
              *These actions are irreversible and affect the user's immediate
              access and security settings.
            </p>
          </div>

          {/* Footer */}
          <div className="mt-4 flex flex-wrap items-center justify-end gap-3 border-t pt-4">
            <button
              type="button"
              onClick={onCancel}
              className="rounded-lg bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-sm ring-1 ring-slate-300 transition hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex items-center rounded-lg bg-emerald-600 px-5 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700"
            >
              Save Profile Changes
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
