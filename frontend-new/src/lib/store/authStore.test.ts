import { describe, it, expect, beforeEach, vi } from 'vitest';
import { useAuthStore } from './authStore';

// Mock jwt-decode
vi.mock('jwt-decode', () => ({
    jwtDecode: vi.fn(() => ({
        user_id: 123,
        exp: Math.floor(Date.now() / 1000) + 3600,
        email: 'test@example.com',
        role: 'dentist'
    }))
}));

describe('authStore', () => {
    beforeEach(() => {
        useAuthStore.getState().logout();
    });

    it('should initialize with no user', () => {
        const state = useAuthStore.getState();
        expect(state.user).toBeNull();
        expect(state.isAuthenticated).toBe(false);
    });

    it('should login and set user info', () => {
        useAuthStore.getState().login('access-token', 'refresh-token');
        const state = useAuthStore.getState();
        expect(state.isAuthenticated).toBe(true);
        expect(state.user?.user_id).toBe(123);
        expect(localStorage.getItem('accessToken')).toBe('access-token');
    });

    it('should logout and clear state', () => {
        useAuthStore.getState().login('access-token', 'refresh-token');
        useAuthStore.getState().logout();
        const state = useAuthStore.getState();
        expect(state.isAuthenticated).toBe(false);
        expect(state.user).toBeNull();
        expect(localStorage.getItem('accessToken')).toBeNull();
    });
});
