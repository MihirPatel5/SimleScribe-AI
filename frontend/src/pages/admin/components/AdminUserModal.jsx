import React, { useEffect, useState } from "react";
import { User, X, Edit3, AtSign, Key } from "lucide-react";

export default function AdminUserModal({
  isOpen,
  mode = "create", // "create" | "edit"
  initialData,
  onCancel,
  onSave,
}) {
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    mobilePhoneNumber: "",
    preferredSalutation: "",
    role: "Support Staff",
    temporaryPassword: "",
  });

  useEffect(() => {
    if (!isOpen) return;
    if (initialData) {
      setFormData({
        name: initialData.name || "",
        email: initialData.email || "",
        mobilePhoneNumber: initialData.mobilePhoneNumber || "",
        preferredSalutation: initialData.preferredSalutation || "",
        role: initialData.role || "Support Staff",
        temporaryPassword: initialData.temporaryPassword || "",
      });
    } else {
      setFormData({
        name: "",
        email: "",
        mobilePhoneNumber: "",
        preferredSalutation: "",
        role: "Support Staff",
        temporaryPassword: "",
      });
    }
  }, [isOpen, initialData]);

  if (!isOpen) return null;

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

  const title = mode === "edit" ? "Edit Admin" : "Create New Admin";
  const primaryLabel = mode === "edit" ? "Save Changes" : "Create New Admin";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-lg rounded-2xl bg-white shadow-xl max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between border-b px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-teal-50 text-teal-600">
              <User className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-lg font-semibold text-slate-900">{title}</h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="text-slate-400 transition hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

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
              htmlFor="admin-full-name"
              className="block text-sm font-medium text-slate-700"
            >
              Full Name (Username)
            </label>
            <div className="relative mt-1">
              <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-slate-400">
                <User className="h-4 w-4" />
              </span>
              <input
                id="admin-full-name"
                name="name"
                type="text"
                placeholder="e.g., Jane Doe"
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
              htmlFor="admin-email"
              className="block text-sm font-medium text-slate-700"
            >
              Email Address
            </label>
            <div className="relative mt-1">
              <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-slate-400">
                <AtSign className="h-4 w-4" />
              </span>
              <input
                id="admin-email"
                name="email"
                type="email"
                placeholder="e.g., jane.doe@company.com"
                value={formData.email}
                onChange={handleChange}
                required
                className="block w-full rounded-lg border border-slate-300 py-2.5 pl-9 pr-3 text-sm shadow-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
              />
            </div>
          </div>

          {/* Mobile Number */}
          <div className="space-y-1.5">
            <label
              htmlFor="admin-mobile"
              className="block text-sm font-medium text-slate-700"
            >
              Mobile Number
            </label>
            <div className="relative mt-1">
              <input
                id="admin-mobile"
                name="mobilePhoneNumber"
                type="tel"
                placeholder="e.g., +1 555 123 4567"
                value={formData.mobilePhoneNumber}
                onChange={handleChange}
                className="block w-full rounded-lg border border-slate-300 py-2.5 px-3 text-sm shadow-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
              />
            </div>
          </div>

          {/* Preferred Salutation */}
          <div className="space-y-1.5">
            <label
              htmlFor="admin-salutation"
              className="block text-sm font-medium text-slate-700"
            >
              Preferred Salutation
            </label>
            <div className="relative mt-1">
              <input
                id="admin-salutation"
                name="preferredSalutation"
                type="text"
                placeholder="e.g., Dr., Mr., Ms."
                value={formData.preferredSalutation}
                onChange={handleChange}
                className="block w-full rounded-lg border border-slate-300 py-2.5 px-3 text-sm shadow-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
              />
            </div>
          </div>

          {/* Temporary Password */}
          <div className="space-y-1.5">
            <label
              htmlFor="admin-temp-password"
              className="block text-sm font-medium text-slate-700"
            >
              Temporary Password
            </label>
            <div className="relative mt-1">
              <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-slate-400">
                <Key className="h-4 w-4" />
              </span>
              <input
                id="admin-temp-password"
                name="temporaryPassword"
                type="text"
                placeholder="Set initial password"
                value={formData.temporaryPassword}
                onChange={handleChange}
                className="block w-full rounded-lg border border-slate-300 py-2.5 pl-9 pr-3 text-sm shadow-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
              />
            </div>
          </div>

          {/* Role */}
          <div className="space-y-1.5">
            <label
              htmlFor="admin-role"
              className="block text-sm font-medium text-slate-700"
            >
              Role
            </label>
            <div className="relative mt-1">
              <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-slate-400">
                <Edit3 className="h-4 w-4" />
              </span>
              <select
                id="admin-role"
                name="role"
                value={formData.role}
                onChange={handleChange}
                className="block w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-9 pr-8 text-sm shadow-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
              >
                <option value="Super Admin">Super Admin</option>
                <option value="Content Manager">Content Manager</option>
                <option value="Support Staff">Support Staff</option>
                <option value="Billing Manager">Billing Manager</option>
              </select>
            </div>
          </div>

          {/* Footer */}
          <div className="mt-4 flex items-center justify-end gap-3 border-t pt-4">
            <button
              type="button"
              onClick={onCancel}
              className="rounded-lg bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-sm ring-1 ring-slate-300 transition hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex items-center rounded-lg bg-teal-600 px-5 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-700"
            >
              {primaryLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
