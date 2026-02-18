import { useEffect, useState } from 'react';

const INACTIVITY_TIMEOUT = 15 * 60 * 1000; // 15 minutes
const WARNING_TIME = 2 * 60 * 1000; // 2 minutes before expiry

export function useSessionMonitor(isAuthenticated: boolean) {
  const [lastActivity, setLastActivity] = useState(Date.now());
  const [showWarning, setShowWarning] = useState(false);
  const [sessionExpired, setSessionExpired] = useState(false);
  const [timeRemaining, setTimeRemaining] = useState(0);

  const resetActivity = () => {
    setLastActivity(Date.now());
    setShowWarning(false);
  };

  const extendSession = () => {
    resetActivity();
    setShowWarning(false);
  };

  useEffect(() => {
    if (!isAuthenticated) {
      return;
    }

    const events = ['mousedown', 'keydown', 'scroll', 'touchstart'];

    events.forEach((event) => {
      window.addEventListener(event, resetActivity);
    });

    const interval = setInterval(() => {
      const now = Date.now();
      const elapsed = now - lastActivity;
      const remaining = INACTIVITY_TIMEOUT - elapsed;

      setTimeRemaining(Math.max(0, Math.floor(remaining / 1000)));

      if (remaining <= 0) {
        setSessionExpired(true);
        setShowWarning(false);
      } else if (remaining <= WARNING_TIME) {
        setShowWarning(true);
      }
    }, 1000);

    // Listen for session expiry from API
    const handleSessionExpired = () => {
      setSessionExpired(true);
      setShowWarning(false);
    };

    window.addEventListener('session-expired', handleSessionExpired);

    return () => {
      events.forEach((event) => {
        window.removeEventListener(event, resetActivity);
      });
      clearInterval(interval);
      window.removeEventListener('session-expired', handleSessionExpired);
    };
  }, [isAuthenticated, lastActivity]);

  return {
    timeRemaining,
    showWarning,
    sessionExpired,
    extendSession,
  };
}
