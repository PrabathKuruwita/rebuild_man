"use client";

import React from "react";
import LostConnectionPlaceholder from "@/components/LostConnectionPlaceholder";
import { useNetworkStatus } from "@/lib/useNetworkStatus";
import { msg, useT } from "@/lib/i18n";

export type StandardLoaderVariant = "page" | "section";

export const STANDARD_LOADER_LABEL = msg("Loading data...");

export interface StandardLoaderProps {
  /**
   * Controls container vertical sizing only.
   * The spinner, label text, colors, typography, spacing, and alignment
   * are strictly locked and identical everywhere in the application.
   *
   * - "page": Full-viewport centered loader for routes, Suspense fallbacks, and page-level data fetches.
   * - "section": Container-centered padded loader for cards, modals, tabs, tables, and overlays.
   */
  variant?: StandardLoaderVariant;
}

/**
 * Single canonical loading indicator used across the entire application.
 * Do not add size, tone, label, showLabel/showText, or className overrides.
 * Automatically transitions to LostConnectionPlaceholder when offline or unreachable.
 */
export default function StandardLoader({
  variant = "page",
}: StandardLoaderProps) {
  const t = useT();
  const { isOnline, retryConnection } = useNetworkStatus();

  if (!isOnline) {
    return (
      <LostConnectionPlaceholder variant={variant} onRetry={retryConnection} />
    );
  }

  const containerHeightClass = variant === "section" ? "py-12" : "min-h-screen";

  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className={`w-full flex flex-col items-center justify-center bg-slate-50/50 px-4 ${containerHeightClass}`}
    >
      <svg
        className="animate-spin shrink-0 text-primary w-12 h-12"
        fill="none"
        viewBox="0 0 24 24"
        aria-hidden="true"
      >
        <circle
          className="opacity-25"
          cx="12"
          cy="12"
          r="10"
          stroke="currentColor"
          strokeWidth="4"
        />
        <path
          className="opacity-75"
          fill="currentColor"
          d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
        />
      </svg>
      <p className="mt-4 font-medium text-sm animate-pulse text-center text-slate-500">
        {t(STANDARD_LOADER_LABEL)}
      </p>
    </div>
  );
}
