"use client";

import { useEffect, useRef, useState } from "react";
import { Wifi, WifiOff, RefreshCw } from "lucide-react";
import { useNetworkStatus } from "@/lib/useNetworkStatus";

export default function NetworkStatusBanner() {
  const { isOnline, browserOffline } = useNetworkStatus();
  const [justRestored, setJustRestored] = useState(false);
  const wasOfflineRef = useRef(false);

  useEffect(() => {
    if (!isOnline) {
      wasOfflineRef.current = true;
      return;
    }

    if (wasOfflineRef.current) {
      wasOfflineRef.current = false;
      const showTimer = setTimeout(() => setJustRestored(true), 0);
      const hideTimer = setTimeout(() => setJustRestored(false), 3500);
      return () => {
        clearTimeout(showTimer);
        clearTimeout(hideTimer);
      };
    }
  }, [isOnline]);

  if (isOnline && !justRestored) return null;

  if (!isOnline) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="w-full bg-rose-600 text-white px-4 py-2.5 text-xs sm:text-sm font-medium flex flex-wrap items-center justify-center gap-3 shadow-md z-[1500] relative"
      >
        <span className="inline-flex items-center gap-2">
          <WifiOff size={16} className="shrink-0" />
          {browserOffline
            ? "You are currently offline. Some actions may fail until your internet connection returns."
            : "Unable to reach the server. Please check your connection or retry."}
        </span>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="inline-flex items-center gap-1.5 bg-white/15 hover:bg-white/25 text-white px-2.5 py-1 rounded-md text-xs font-semibold transition cursor-pointer"
        >
          <RefreshCw size={12} />
          Retry
        </button>
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="w-full bg-emerald-600 text-white px-4 py-2 text-xs sm:text-sm font-medium flex items-center justify-center gap-2 shadow-sm z-[1500] relative"
    >
      <Wifi size={16} className="shrink-0" />
      <span>Connection restored.</span>
    </div>
  );
}
