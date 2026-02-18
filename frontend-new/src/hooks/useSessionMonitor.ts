import { useState, useEffect, useCallback, useRef } from 'react';
import { authApi } from '@/lib/api/auth';
import { useAuthStore } from '@/lib/store/authStore';

const ACTIVE_POLL_INTERVAL = 60000; // 1 min
const INACTIVE_POLL_INTERVAL = 120000; // 2 min
const BACKGROUND_POLL_INTERVAL = 300000; // 5 min
const WARNING_THRESHOLD = 300; // 5 min warning
const ACTIVITY_DEBOUNCE = 30000; // 30 sec

export const useSessionMonitor = () => {
  const { isAuthenticated, logout } = useAuthStore();
  const [timeRemaining, setTimeRemaining] = useState<number | null>(null);
  const [showWarning, setShowWarning] = useState(false);
  const [sessionExpired, setSessionExpired] = useState(false);

  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastCheckTimeRef = useRef(Date.now());
  const isExpiredRef = useRef(false);

  const stateRef = useRef({
    showWarning,
    sessionExpired,
    timeRemaining,
    isAuthenticated,
  });

  useEffect(() => {
    stateRef.current = {
      showWarning,
      sessionExpired,
      timeRemaining,
      isAuthenticated,
    };
  }, [showWarning, sessionExpired, timeRemaining, isAuthenticated]);

  const handleExpiry = useCallback(() => {
    if (isExpiredRef.current) return;
    isExpiredRef.current = true;

    setTimeRemaining(0);
    setShowWarning(false);
    setSessionExpired(true);

    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    logout();
  }, [logout]);

  const pollSession = useCallback(async () => {
    if (!stateRef.current.isAuthenticated || isExpiredRef.current) return;

    try {
      lastCheckTimeRef.current = Date.now();
      const response = await authApi.getSessionStatus();
      const { time_remaining, warning } = response.data;

      if (typeof time_remaining !== 'number' || time_remaining <= 0) {
        handleExpiry();
        return;
      }

      setTimeRemaining(time_remaining);
      setShowWarning(warning);

      let delay = INACTIVE_POLL_INTERVAL;
      const isVisible = document.visibilityState === 'visible' && document.hasFocus();

      if (!isVisible) {
        delay = BACKGROUND_POLL_INTERVAL;
      } else if (time_remaining <= WARNING_THRESHOLD + 120) {
        delay = ACTIVE_POLL_INTERVAL;
      }

      if (timeoutRef.current) clearTimeout(timeoutRef.current);
      timeoutRef.current = setTimeout(pollSession, delay);
    } catch (error: any) {
      if (error.response?.status === 401) {
        handleExpiry();
      } else {
        timeoutRef.current = setTimeout(pollSession, INACTIVE_POLL_INTERVAL);
      }
    }
  }, [handleExpiry]);

  const extendSession = useCallback(async () => {
    try {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
      await authApi.extendSession();
      setShowWarning(false);
      pollSession();
    } catch (error) {
      console.error('Session extension failed', error);
    }
  }, [pollSession]);

  const handleActivity = useCallback(() => {
    const { showWarning: warn, sessionExpired: expired, isAuthenticated: auth } = stateRef.current;
    if (!auth || warn || expired || document.visibilityState === 'hidden') return;

    if (Date.now() - lastCheckTimeRef.current > ACTIVITY_DEBOUNCE) {
      pollSession();
    }
  }, [pollSession]);

  useEffect(() => {
    if (!isAuthenticated) {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
      setShowWarning(false);
      setSessionExpired(false);
      setTimeRemaining(null);
      isExpiredRef.current = false;
      return;
    }

    pollSession();

    const events = ['mousedown', 'keydown', 'scroll', 'touchstart'];
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible' && !isExpiredRef.current) {
        pollSession();
      }
    };

    events.forEach((e) => window.addEventListener(e, handleActivity));
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      events.forEach((e) => window.removeEventListener(e, handleActivity));
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, [isAuthenticated, handleActivity, pollSession]);

  return { timeRemaining, showWarning, sessionExpired, extendSession };
};
