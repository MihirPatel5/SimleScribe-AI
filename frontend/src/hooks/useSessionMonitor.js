import { useState, useEffect, useCallback, useRef } from "react";
import api from "../api";

const ACTIVE_POLL_INTERVAL = 60000; // 1 min
const INACTIVE_POLL_INTERVAL = 120000; // 2 min
const BACKGROUND_POLL_INTERVAL = 300000; // 5 min
const WARNING_THRESHOLD = 300; // 5 min warning
const ACTIVITY_DEBOUNCE = 30000; // 30 sec

export const useSessionMonitor = (isAuthenticated = false) => {
  const [timeRemaining, setTimeRemaining] = useState(null);
  const [showWarning, setShowWarning] = useState(false);
  const [sessionExpired, setSessionExpired] = useState(false);

  // Refs for logic "memory" - these never trigger re-renders
  const timeoutRef = useRef(null);
  const lastCheckTimeRef = useRef(Date.now());
  const isExpiredRef = useRef(false);

  // Refs for state "sync" - allows stable handlers to see latest React state
  const stateRef = useRef({
    showWarning: false,
    sessionExpired: false,
    timeRemaining: null,
    isAuthenticated: false,
  });
  useEffect(() => {
    stateRef.current = {
      showWarning,
      sessionExpired,
      timeRemaining,
      isAuthenticated,
    };
  }, [showWarning, sessionExpired, timeRemaining, isAuthenticated]);

  // Central Expiry Handler
  const handleExpiry = useCallback(() => {
    if (isExpiredRef.current) return;
    isExpiredRef.current = true;

    setTimeRemaining(0);
    setShowWarning(false);
    setSessionExpired(true);

    if (timeoutRef.current) clearTimeout(timeoutRef.current);
  }, []);

  // Core polling function (Recursive setTimeout version)
  const pollSession = useCallback(async () => {
    if (!stateRef.current.isAuthenticated) return;
    if (isExpiredRef.current) return;

    try {
      lastCheckTimeRef.current = Date.now();
      const response = await api.get("/api/auth/session/status/");
      const { time_remaining, warning } = response.data;

      if (typeof time_remaining !== "number" || time_remaining <= 0) {
        handleExpiry();
        return;
      }

      setTimeRemaining(time_remaining);
      setShowWarning(warning);

      // Determine next poll delay
      let delay = INACTIVE_POLL_INTERVAL;
      const isVisible =
        document.visibilityState === "visible" && document.hasFocus();

      if (!isVisible) {
        delay = BACKGROUND_POLL_INTERVAL;
      } else if (time_remaining <= WARNING_THRESHOLD + 120) {
        delay = ACTIVE_POLL_INTERVAL;
      }

      // Schedule next check ONLY after this one is done
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
      timeoutRef.current = setTimeout(pollSession, delay);
    } catch (error) {
      if (error.response?.status === 401) {
        handleExpiry();
      } else {
        // Retry later on network error
        timeoutRef.current = setTimeout(pollSession, INACTIVE_POLL_INTERVAL);
      }
    }
  }, [handleExpiry]);

  const extendSession = useCallback(async () => {
    try {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
      await api.post("/api/auth/session/extend/");
      setShowWarning(false);
      pollSession(); // Immediate check after extension
    } catch (error) {
      console.error("Extension failed", error);
    }
  }, [pollSession]);

  // Stable activity handler - doesn't change when states update
  const handleActivity = useCallback(() => {
    const {
      showWarning: warn,
      sessionExpired: expired,
      isAuthenticated: auth,
    } = stateRef.current;
    if (!auth || warn || expired || document.visibilityState === "hidden")
      return;

    if (Date.now() - lastCheckTimeRef.current > ACTIVITY_DEBOUNCE) {
      pollSession();
    }
  }, [pollSession]);

  // Reset state when authentication status changes
  useEffect(() => {
    if (!isAuthenticated) {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
      setShowWarning(false);
      setSessionExpired(false);
      setTimeRemaining(null);
      isExpiredRef.current = false;
      return;
    }

    // Determine initial poll
    pollSession();

    const events = ["mousedown", "keydown", "scroll", "touchstart"];
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible" && !isExpiredRef.current) {
        pollSession();
      }
    };
    const onGlobalExpiry = () => handleExpiry();

    events.forEach((e) => window.addEventListener(e, handleActivity));
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("session-expired", onGlobalExpiry);

    return () => {
      events.forEach((e) => window.removeEventListener(e, handleActivity));
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("session-expired", onGlobalExpiry);
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, [isAuthenticated, handleActivity, handleExpiry, pollSession]);

  return { timeRemaining, showWarning, sessionExpired, extendSession };
};
