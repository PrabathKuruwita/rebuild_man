"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  checkServerConnectivity,
  isLoopbackEnvironment,
  setOfflineMode,
} from "@/lib/api";

const ONLINE_HEARTBEAT_MS = 10000;
const OFFLINE_HEARTBEAT_MS = 2500;
const FAILURE_CONFIRM_DELAY_MS = 1200;
const FOCUS_PROBE_DELAY_MS = 600;
const PROBE_TIMEOUT_MS = 5000;
const CONSECUTIVE_FAILURES_TO_GO_OFFLINE = 2;

let serverReachable =
  typeof navigator === "undefined" ? true : navigator.onLine;
let consecutiveFailures = 0;
let probeInFlight: Promise<boolean> | null = null;
let heartbeatTimer: ReturnType<typeof setTimeout> | null = null;
let wakeProbeTimer: ReturnType<typeof setTimeout> | null = null;
let heartbeatActive = false;
const listeners = new Set<() => void>();

function notifyListeners() {
  listeners.forEach((listener) => listener());
}

export function dispatchRetryConnection() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent("app:retry_connection"));
}

function scheduleNextHeartbeat(customDelayMs?: number) {
  if (typeof window === "undefined" || !heartbeatActive) return;
  if (heartbeatTimer) {
    clearTimeout(heartbeatTimer);
    heartbeatTimer = null;
  }
  const delay =
    customDelayMs ??
    (serverReachable ? ONLINE_HEARTBEAT_MS : OFFLINE_HEARTBEAT_MS);
  heartbeatTimer = setTimeout(() => {
    heartbeatTimer = null;
    if (document.visibilityState === "hidden") {
      scheduleNextHeartbeat();
      return;
    }
    // When browser reports offline, stay offline without firing unnecessary requests
    if (!navigator.onLine) {
      consecutiveFailures = CONSECUTIVE_FAILURES_TO_GO_OFFLINE;
      if (serverReachable) {
        serverReachable = false;
        setOfflineMode(true);
        notifyListeners();
      }
      scheduleNextHeartbeat();
      return;
    }
    void verifyAndRecoverConnection(false).finally(() => {
      const nextDelay =
        serverReachable && consecutiveFailures > 0
          ? FAILURE_CONFIRM_DELAY_MS
          : undefined;
      scheduleNextHeartbeat(nextDelay);
    });
  }, delay);
}

function scheduleWakeProbe() {
  if (typeof window === "undefined") return;
  if (wakeProbeTimer) {
    clearTimeout(wakeProbeTimer);
  }
  // Brief grace period lets browser sockets/DNS settle after waking a background tab
  wakeProbeTimer = setTimeout(() => {
    wakeProbeTimer = null;
    if (document.visibilityState === "visible" && navigator.onLine) {
      void verifyAndRecoverConnection(false);
    }
  }, FOCUS_PROBE_DELAY_MS);
}

function startHeartbeat() {
  if (typeof window === "undefined" || heartbeatActive) return;
  heartbeatActive = true;
  if (document.visibilityState === "visible") {
    void verifyAndRecoverConnection(false);
  }
  scheduleNextHeartbeat();
}

function stopHeartbeat() {
  heartbeatActive = false;
  if (heartbeatTimer) {
    clearTimeout(heartbeatTimer);
    heartbeatTimer = null;
  }
  if (wakeProbeTimer) {
    clearTimeout(wakeProbeTimer);
    wakeProbeTimer = null;
  }
}

async function verifyAndRecoverConnection(
  dispatchOnAlreadyOnline = false,
): Promise<boolean> {
  if (probeInFlight) return probeInFlight;

  probeInFlight = (async () => {
    try {
      const wasOffline = !serverReachable;
      const reachable = await checkServerConnectivity(PROBE_TIMEOUT_MS);

      if (reachable) {
        consecutiveFailures = 0;
        const changed = !serverReachable;
        serverReachable = true;
        setOfflineMode(false);
        if (changed) {
          notifyListeners();
        }
        if (wasOffline || dispatchOnAlreadyOnline) {
          dispatchRetryConnection();
        }
        return true;
      }

      // Immediate transition when the browser itself confirms offline
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        consecutiveFailures = CONSECUTIVE_FAILURES_TO_GO_OFFLINE;
        const changed = serverReachable;
        serverReachable = false;
        setOfflineMode(true);
        if (changed) {
          notifyListeners();
        }
        return false;
      }

      // Already offline: stay offline cleanly
      if (!serverReachable) {
        return false;
      }

      // Require consecutive probe failures before flipping Online -> Offline
      // so transient DNS/jitter spikes or dev-server reloads never flash the UI.
      consecutiveFailures += 1;
      if (consecutiveFailures >= CONSECUTIVE_FAILURES_TO_GO_OFFLINE) {
        serverReachable = false;
        setOfflineMode(true);
        notifyListeners();
        return false;
      }

      // Schedule a fast confirmation check instead of waiting for the full online interval
      scheduleNextHeartbeat(FAILURE_CONFIRM_DELAY_MS);
      return true;
    } finally {
      probeInFlight = null;
    }
  })();

  return probeInFlight;
}

if (typeof window !== "undefined") {
  window.addEventListener("online", () => {
    consecutiveFailures = 0;
    // Verify with a real backend probe before clearing offline mode
    void verifyAndRecoverConnection(true);
  });
  window.addEventListener("offline", () => {
    consecutiveFailures = CONSECUTIVE_FAILURES_TO_GO_OFFLINE;
    serverReachable = false;
    setOfflineMode(true);
    notifyListeners();
  });
  window.addEventListener("focus", () => {
    if (navigator.onLine) {
      scheduleWakeProbe();
    }
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && navigator.onLine) {
      scheduleWakeProbe();
    }
  });
  window.addEventListener("api:network_suspect", () => {
    if (
      document.visibilityState === "hidden" ||
      !serverReachable ||
      probeInFlight
    ) {
      return;
    }
    void verifyAndRecoverConnection(false);
  });
  window.addEventListener("api:network_status", (event: Event) => {
    const customEvent = event as CustomEvent<{ reachable: boolean }>;
    if (typeof customEvent.detail?.reachable === "boolean") {
      const nextReachable = customEvent.detail.reachable;
      if (nextReachable) {
        consecutiveFailures = 0;
      }
      if (nextReachable && isLoopbackEnvironment() && !serverReachable) {
        // On loopback dev hosts, always verify external internet before lifting offline mode
        void verifyAndRecoverConnection(true);
        return;
      }
      if (!nextReachable && navigator.onLine && serverReachable) {
        // Confirm via probe before switching offline when navigator still reports online
        void verifyAndRecoverConnection(false);
        return;
      }
      if (serverReachable !== nextReachable) {
        serverReachable = nextReachable;
        setOfflineMode(!nextReachable);
        notifyListeners();
        if (nextReachable && navigator.onLine) {
          dispatchRetryConnection();
        }
      }
    }
  });
}

function subscribe(callback: () => void) {
  listeners.add(callback);
  if (listeners.size === 1) {
    startHeartbeat();
  }
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    listeners.delete(callback);
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
    if (listeners.size === 0) {
      stopHeartbeat();
    }
  };
}

function getClientSnapshot() {
  if (typeof navigator === "undefined") return true;
  return navigator.onLine && serverReachable;
}

function getServerSnapshot() {
  return true;
}

export async function retryNetworkConnection(): Promise<boolean> {
  return verifyAndRecoverConnection(true);
}

export function useNetworkStatus() {
  const isOnline = useSyncExternalStore(
    subscribe,
    getClientSnapshot,
    getServerSnapshot,
  );
  const [browserOffline, setBrowserOffline] = useState(false);
  const [isRetrying, setIsRetrying] = useState(false);

  useEffect(() => {
    const update = () =>
      setBrowserOffline(typeof navigator !== "undefined" && !navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  const retryConnection = useCallback(async () => {
    setIsRetrying(true);
    try {
      return await retryNetworkConnection();
    } finally {
      setIsRetrying(false);
    }
  }, []);

  return {
    isOnline,
    isOffline: !isOnline,
    browserOffline,
    isRetrying,
    retryConnection,
  };
}

/**
 * Automatically invokes `onRecover` when connectivity is genuinely restored
 * (after `online`/heartbeat + successful probe or successful manual retry).
 * Never auto-submits forms; use only to refresh read-only view data.
 */
export function useConnectionRecovery(onRecover: () => void, enabled = true) {
  const callbackRef = useRef(onRecover);

  useEffect(() => {
    callbackRef.current = onRecover;
  }, [onRecover]);

  useEffect(() => {
    if (!enabled || typeof window === "undefined") return;
    const handler = () => {
      callbackRef.current();
    };
    window.addEventListener("app:retry_connection", handler);
    return () => {
      window.removeEventListener("app:retry_connection", handler);
    };
  }, [enabled]);
}
