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

interface AuthState {
  isAuthenticated: boolean;
  user: User | null;
  login: (accessToken: string, refreshToken: string) => void;
  logout: () => void;
  checkAuth: () => boolean;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  isAuthenticated: false,
  user: null,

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
}));
