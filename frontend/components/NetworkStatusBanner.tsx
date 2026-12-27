"use client";

import { useEffect, useRef, useState } from "react";
import { Wifi, WifiOff, RefreshCw } from "lucide-react";
import { useNetworkStatus } from "@/lib/useNetworkStatus";

export default function NetworkStatusBanner() {
  const { isOnline, browserOffline, isRetrying, retryConnection } =
    useNetworkStatus();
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
        className="w-full bg-rose-50 border-b border-rose-200 text-rose-800 px-4 py-2 text-xs sm:text-sm font-medium flex flex-wrap items-center justify-between gap-2"
      >
        <span className="inline-flex items-center gap-2">
          <WifiOff size={15} className="shrink-0 text-rose-600" />
          <span>
            {browserOffline
              ? "Lost connection — you are offline. Unsaved form entries are preserved."
              : "Lost connection — unable to reach the server. Unsaved form entries are preserved."}
          </span>
        </span>
        <button
          type="button"
          disabled={isRetrying}
          onClick={() => void retryConnection()}
          className="inline-flex items-center justify-center gap-1.5 h-7 px-3 bg-white hover:bg-rose-100 border border-rose-200 text-rose-700 rounded-md text-xs font-semibold leading-none whitespace-nowrap transition cursor-pointer disabled:opacity-60"
        >
          <RefreshCw size={12} />
          {isRetrying ? "Checking..." : "Retry"}
        </button>
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="w-full bg-emerald-50 border-b border-emerald-200 text-emerald-800 px-4 py-2 text-xs sm:text-sm font-medium flex items-center justify-center gap-2"
    >
      <Wifi size={15} className="shrink-0 text-emerald-600" />
      <span>Connection restored. Syncing latest data...</span>
    </div>
  );
}
