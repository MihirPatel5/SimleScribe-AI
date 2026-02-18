import React, { useState, useEffect } from "react";
import { toast } from "react-toastify";
import { getUserProfile, updateUserProfile } from "../api";

const DENTIST_CATEGORY_CHOICES = [
  "General Dentist",
  "Periodontist",
  "Endodontist",
  "Orthodontist",
  "Prosthodontist",
  "Oral Surgeon",
];

const ProfilePage = () => {
  const [isEditing, setIsEditing] = useState(false);
  const [formData, setFormData] = useState({});
  const [profileData, setProfileData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchProfile = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await getUserProfile();
      const profile = response.data;
      setProfileData(profile);
      setFormData({
        username: profile.username || "",
        full_name: profile.full_name || "",
        preferred_salutation: profile.preferred_salutation || "",
        dentist_category: profile.dentist_category || "",
        mobile_phone_number: profile.mobile_phone_number || "",
      });
    } catch (err) {
      setError(err);
      toast.error("Failed to fetch profile.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchProfile();
  }, []);

  const handleSave = async () => {
    try {
      await updateUserProfile(formData);
      toast.success("Profile updated successfully!");
      setIsEditing(false);
      fetchProfile(); // Refetch profile data
    } catch (err) {
      const errorMessage =
        err.response?.data?.detail || "An unexpected error occurred.";
      toast.error(`Update failed: ${errorMessage}`);
    }
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleCancel = () => {
    if (profileData) {
      setFormData({
        username: profileData.username || "",
        full_name: profileData.full_name || "",
        preferred_salutation: profileData.preferred_salutation || "",
        dentist_category: profileData.dentist_category || "",
        mobile_phone_number: profileData.mobile_phone_number || "",
      });
    }
    setIsEditing(false);
  };

  if (isLoading) {
    return <div className="p-8 text-center">Loading profile...</div>;
  }

  if (error || !profileData) {
    return <div className="p-8 text-red-500">Error loading profile data.</div>;
  }

  const renderProfileField = (label, value) => (
    <div>
      <label className="block text-sm font-medium text-gray-500">{label}</label>
      <div className="mt-1 p-3 bg-gray-100 rounded-md text-gray-800">
        {value || "N/A"}
      </div>
    </div>
  );

  const renderEditableField = (label, name, value) => {
    if (name === "dentist_category") {
      return (
        <div>
          <label
            htmlFor={name}
            className="block text-sm font-medium text-gray-700"
          >
            {label}
          </label>
          <select
            id={name}
            name={name}
            value={value}
            onChange={handleInputChange}
            className="mt-1 block w-full pl-3 pr-10 py-2 text-base border-gray-300 focus:outline-none focus:ring-teal-500 focus:border-teal-500 sm:text-sm rounded-md"
          >
            {DENTIST_CATEGORY_CHOICES.map((category) => (
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </select>
        </div>
      );
    }

    return (
      <div>
        <label
          htmlFor={name}
          className="block text-sm font-medium text-gray-700"
        >
          {label}
        </label>
        <input
          type="text"
          id={name}
          name={name}
          value={value}
          onChange={handleInputChange}
          className="mt-1 block w-full px-3 py-2 bg-white border border-gray-300 rounded-md shadow-sm placeholder-gray-400 focus:outline-none focus:ring-teal-500 focus:border-teal-500 sm:text-sm"
        />
      </div>
    );
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8">
      <header className="mb-8 flex flex-wrap gap-y-2 justify-between items-center">
        <div>
          <h1 className="text-4xl font-bold text-gray-800">Your Profile</h1>
          <p className="text-gray-500 mt-1">
            Review and manage your account details.
          </p>
        </div>
        <div className="flex items-center gap-4">
          {isEditing ? (
            <>
              <button
                onClick={handleSave}
                className="px-4 py-2 font-bold bg-teal-600 text-white rounded-md hover:bg-teal-700"
              >
                Save Changes
              </button>
              <button
                onClick={handleCancel}
                className="px-4 py-2 font-bold bg-gray-200 text-gray-700 rounded-md hover:bg-gray-300"
              >
                Cancel
              </button>
            </>
          ) : (
            <button
              onClick={() => setIsEditing(true)}
              className="px-4 py-2 font-bold bg-teal-600 text-white rounded-md hover:bg-teal-700"
            >
              Edit Profile
            </button>
          )}
        </div>
      </header>

      <div className="bg-white p-6 sm:p-8 rounded-xl shadow-md">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-6">
          {isEditing ? (
            <>
              <div className="md:col-span-2">
                {renderEditableField(
                  "Full Name",
                  "full_name",
                  formData.full_name,
                )}
              </div>
              <div>
                {renderEditableField(
                  "Preferred Salutation",
                  "preferred_salutation",
                  formData.preferred_salutation,
                )}
              </div>
              <div>
                {renderEditableField(
                  "Dentist Category",
                  "dentist_category",
                  formData.dentist_category,
                )}
              </div>
              <div>
                {renderEditableField(
                  "Mobile Phone Number",
                  "mobile_phone_number",
                  formData.mobile_phone_number,
                )}
              </div>
            </>
          ) : (
            <>
              <div className="md:col-span-2">
                {renderProfileField("Full Name", profileData.full_name)}
              </div>
              <div>
                {renderProfileField(
                  "Preferred Salutation",
                  profileData.preferred_salutation,
                )}
              </div>
              <div>
                {renderProfileField(
                  "Dentist Category",
                  profileData.dentist_category,
                )}
              </div>
              <div>
                {renderProfileField(
                  "Mobile Phone Number",
                  profileData.mobile_phone_number,
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default ProfilePage;
