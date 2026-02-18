import React, { createContext, useState, useEffect, useContext } from "react";
import { getUserProfile, updateUserProfile } from "../api";

const ProfileContext = createContext(null);

export const useProfile = () => useContext(ProfileContext);

export const ProfileProvider = ({ children }) => {
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [currentWorkplace, setCurrentWorkplace] = useState(null);

  const fetchProfile = async () => {
    try {
      const response = await getUserProfile();
      const userProfile = response.data;
      setProfile(userProfile);
      if (userProfile.workplaces && userProfile.workplaces.length > 0) {
        setCurrentWorkplace(userProfile.workplaces[0]);
      }
    } catch (err) {
      if (err.response && err.response.status === 401) {
        // Clear session and redirect to login
        localStorage.removeItem("accessToken");
        localStorage.removeItem("refreshToken");
        localStorage.removeItem("currentWorkplaceId");
        if (window.location.pathname !== "/login") {
          window.location.href = "/login";
        }
      } else {
        setError(err);
        console.error("Failed to fetch profile:", err);
      }
    }
  };

  useEffect(() => {
    const accessToken = localStorage.getItem("accessToken");
    if (accessToken) {
      fetchProfile().finally(() => setLoading(false));
    } else {
      setLoading(false);
    }
  }, []);

  const updateProfile = async (profileData) => {
    try {
      const response = await updateUserProfile(profileData);
      setProfile(response.data);
      return response.data;
    } catch (err) {
      console.error("Failed to update profile:", err);
      throw err;
    }
  };

  const value = {
    profile,
    loading,
    error,
    fetchProfile,
    updateProfile,
    currentWorkplace,
    setCurrentWorkplace,
  };

  return (
    <ProfileContext.Provider value={value}>{children}</ProfileContext.Provider>
  );
};
