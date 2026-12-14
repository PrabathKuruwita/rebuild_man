"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

let serverReachable = true;
const listeners = new Set<() => void>();

function notifyListeners() {
  listeners.forEach((listener) => listener());
}

if (typeof window !== "undefined") {
  window.addEventListener("online", () => {
    serverReachable = true;
    notifyListeners();
  });
  window.addEventListener("offline", () => {
    serverReachable = false;
    notifyListeners();
  });
  window.addEventListener("api:network_status", (event: Event) => {
    const customEvent = event as CustomEvent<{ reachable: boolean }>;
    if (typeof customEvent.detail?.reachable === "boolean") {
      if (serverReachable !== customEvent.detail.reachable) {
        serverReachable = customEvent.detail.reachable;
        notifyListeners();
      }
    }
  });
}

function subscribe(callback: () => void) {
  listeners.add(callback);
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    listeners.delete(callback);
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

function getClientSnapshot() {
  if (typeof navigator === "undefined") return true;
  return navigator.onLine && serverReachable;
}

function getServerSnapshot() {
  return true;
}

export function useNetworkStatus() {
  const isOnline = useSyncExternalStore(
    subscribe,
    getClientSnapshot,
    getServerSnapshot,
  );
  const [browserOffline, setBrowserOffline] = useState(false);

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

  return { isOnline, browserOffline };
}
