import { create } from 'zustand';
import { jwtDecode } from 'jwt-decode';

interface User {
  user_id: number;
  email: string;
  full_name?: string;
  is_staff?: boolean;
  role: string;
  exp: number;
  iat: number;
}

export interface UserProfile {
  id: number;
  email: string;
  full_name: string;
  subscription_active: boolean;
  tenant_subscription_plan: string;
  tenant_subscription_status: string;
  tenant_subscription_renews_at: string | null;
  role: string;
}

interface AuthState {
  isAuthenticated: boolean;
  user: User | null;
  profile: UserProfile | null;
  login: (accessToken: string, refreshToken: string) => void;
  logout: () => void;
  checkAuth: () => boolean;
  fetchProfile: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  isAuthenticated: false,
  user: null,
  profile: null,

  login: (accessToken: string, refreshToken: string) => {
    localStorage.setItem('accessToken', accessToken);
    localStorage.setItem('refreshToken', refreshToken);

    try {
      const decoded = jwtDecode<User>(accessToken);
      localStorage.setItem('userRole', decoded.role);
      set({ isAuthenticated: true, user: decoded });
    } catch (error) {
      console.error('Invalid token:', error);
    }
  },

  logout: () => {
    localStorage.removeItem('accessToken');
    localStorage.removeItem('refreshToken');
    localStorage.removeItem('userRole');
    localStorage.removeItem('verifiedWorkplaces');
    localStorage.removeItem('currentWorkplaceId');
    set({ isAuthenticated: false, user: null });
  },

  checkAuth: () => {
    const token = localStorage.getItem('accessToken');
    if (!token) return false;

    try {
      const decoded = jwtDecode<User>(token);
      if (decoded.exp * 1000 < Date.now()) {
        get().logout();
        return false;
      }
      set({ isAuthenticated: true, user: decoded });
      return true;
    } catch (error) {
      get().logout();
      return false;
    }
  },

  fetchProfile: async () => {
    try {
      const { authApi } = await import('../api/auth');
      const response = await authApi.getProfile();
      set({ profile: response.data });
    } catch (error) {
      console.error('Failed to fetch profile:', error);
    }
  },
}));
