"use client";

import React, { useState } from "react";
import { RefreshCw, WifiOff } from "lucide-react";
import { retryNetworkConnection } from "@/lib/useNetworkStatus";
import { useT } from "@/lib/i18n";

export interface LostConnectionPlaceholderProps {
  /**
   * - "page": Centers the placeholder inside the main content viewport (keeping sidebar and top header intact).
   * - "section": Centers the placeholder inside a card, table, tab, or modal section.
   */
  variant?: "page" | "section";
  title?: string;
  description?: string;
  onRetry?: () => void | Promise<unknown>;
  showRetry?: boolean;
}

function LostConnectionIllustration() {
  return (
    <svg
      viewBox="0 0 280 180"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="w-56 sm:w-64 h-auto select-none"
      aria-hidden="true"
    >
      {/* Soft ambient backdrop */}
      <ellipse cx="140" cy="96" rx="108" ry="68" fill="#EEF2FF" />
      <ellipse cx="140" cy="150" rx="76" ry="10" fill="#E2E8F0" opacity="0.7" />

      {/* Soft cloud */}
      <path
        d="M96 86C84.954 86 76 77.046 76 66C76 55.891 83.496 47.532 93.24 46.192C96.764 34.487 107.619 26 120.5 26C135.425 26 147.669 37.386 148.9 51.984C150.22 51.668 151.592 51.5 153 51.5C162.665 51.5 170.5 59.335 170.5 69C170.5 78.389 162.889 86 153.5 86H96Z"
        fill="#FFFFFF"
        fillOpacity="0.92"
      />

      {/* Dashed connector lines */}
      <path
        d="M170 68H206V102"
        stroke="#94A3B8"
        strokeWidth="2"
        strokeLinecap="round"
        strokeDasharray="4 5"
      />
      <path
        d="M78 122H58V94"
        stroke="#94A3B8"
        strokeWidth="2"
        strokeLinecap="round"
        strokeDasharray="4 5"
      />

      {/* Server stack */}
      <rect
        x="88"
        y="68"
        width="84"
        height="22"
        rx="6"
        fill="#FFFFFF"
        stroke="#CBD5E1"
        strokeWidth="1.5"
      />
      <rect x="96" y="75" width="8" height="8" rx="4" fill="#14B8A6" />
      <rect x="110" y="76" width="38" height="6" rx="3" fill="#E2E8F0" />
      <circle cx="159" cy="79" r="3" fill="#94A3B8" />

      <rect
        x="88"
        y="96"
        width="84"
        height="22"
        rx="6"
        fill="#FFFFFF"
        stroke="#CBD5E1"
        strokeWidth="1.5"
      />
      <rect x="96" y="103" width="8" height="8" rx="4" fill="#F59E0B" />
      <rect x="110" y="104" width="38" height="6" rx="3" fill="#E2E8F0" />
      <circle cx="159" cy="107" r="3" fill="#94A3B8" />

      <rect
        x="88"
        y="124"
        width="84"
        height="22"
        rx="6"
        fill="#FFFFFF"
        stroke="#CBD5E1"
        strokeWidth="1.5"
      />
      <rect x="96" y="131" width="8" height="8" rx="4" fill="#F43F5E" />
      <rect x="110" y="132" width="38" height="6" rx="3" fill="#E2E8F0" />
      <circle cx="159" cy="135" r="3" fill="#F43F5E" />

      {/* Lock badge (operations paused) */}
      <rect
        x="182"
        y="46"
        width="26"
        height="22"
        rx="6"
        fill="#FFFFFF"
        stroke="#CBD5E1"
        strokeWidth="1.5"
      />
      <path
        d="M190 54V51.5C190 48.739 192.239 46.5 195 46.5C197.761 46.5 200 48.739 200 51.5V54"
        stroke="#475569"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <rect x="188" y="53.5" width="14" height="10" rx="2.5" fill="#475569" />
      <circle cx="195" cy="58.5" r="1.4" fill="#FFFFFF" />

      {/* Disconnected signal badge */}
      <circle
        cx="206"
        cy="116"
        r="24"
        fill="#FFFFFF"
        stroke="#E2E8F0"
        strokeWidth="1.5"
      />
      <circle cx="206" cy="116" r="18" fill="#FFF1F2" />
      <path
        d="M197 113.5C201.8 109.2 210.2 109.2 215 113.5"
        stroke="#E11D48"
        strokeWidth="2.2"
        strokeLinecap="round"
        opacity="0.45"
      />
      <path
        d="M200.5 118C203.4 115.4 208.6 115.4 211.5 118"
        stroke="#E11D48"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <circle cx="206" cy="123" r="2" fill="#E11D48" />
      <path
        d="M195 105L217 127"
        stroke="#E11D48"
        strokeWidth="2.4"
        strokeLinecap="round"
      />

      {/* Subtle decorative accents */}
      <path
        d="M68 146C68 134 57 127 57 127C57 127 56 140 68 146Z"
        fill="#0D9488"
        opacity="0.35"
      />
      <circle cx="58" cy="84" r="5" fill="#CBD5E1" />
      <circle cx="226" cy="70" r="3" fill="#CBD5E1" />
    </svg>
  );
}

/**
 * Single unified offline / lost-connection placeholder shown across all pages
 * (including data views, dashboards, tables, and static/form/settings pages).
 * Uses an inline SVG illustration so it loads reliably with zero internet access.
 */
export default function LostConnectionPlaceholder({
  variant = "page",
  title,
  description,
  onRetry,
  showRetry = true,
}: LostConnectionPlaceholderProps) {
  const t = useT();
  const [retrying, setRetrying] = useState(false);
  const [stillOffline, setStillOffline] = useState(false);

  const handleRetry = async () => {
    if (retrying) return;
    setRetrying(true);
    setStillOffline(false);
    try {
      const reachable = await retryNetworkConnection();
      if (reachable) {
        if (onRetry) {
          await onRetry();
        }
      } else {
        setStillOffline(true);
      }
    } finally {
      setRetrying(false);
    }
  };

  const containerClass =
    variant === "page"
      ? "min-h-[calc(100vh-5rem)] w-full flex flex-col items-center justify-center bg-slate-50 px-4 py-12 text-center"
      : "w-full flex flex-col items-center justify-center bg-slate-50/70 px-4 py-10 text-center rounded-xl";

  return (
    <div role="alert" aria-live="assertive" className={containerClass}>
      <div className="max-w-md w-full flex flex-col items-center">
        <span className="inline-flex items-center gap-1.5 px-3 py-1 mb-4 rounded-full bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
          <WifiOff className="w-3.5 h-3.5 shrink-0" />
          <span>{t("Offline • Operations paused")}</span>
        </span>

        <LostConnectionIllustration />

        <h2 className="mt-5 text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
          {title ?? t("Lost connection")}
        </h2>

        <p className="mt-2 text-sm text-slate-500 max-w-sm leading-relaxed">
          {description ??
            t(
              "Check your internet connection. Operations are paused until you are back online.",
            )}
        </p>

        {stillOffline && (
          <p className="mt-3 text-xs font-medium text-rose-600">
            {t("Still offline. Please check your connection and try again.")}
          </p>
        )}

        {showRetry && (
          <button
            type="button"
            onClick={() => void handleRetry()}
            disabled={retrying}
            aria-disabled={retrying}
            className="mt-6 btn btn-primary disabled:opacity-60 disabled:cursor-not-allowed"
          >
            <RefreshCw className="w-4 h-4" />
            <span>{retrying ? t("Checking connection...") : t("Retry")}</span>
          </button>
        )}
      </div>
    </div>
  );
}
