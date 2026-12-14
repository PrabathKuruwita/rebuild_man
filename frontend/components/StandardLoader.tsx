import React from "react";

export type StandardLoaderVariant = "page" | "section" | "inline";
export type StandardLoaderSize = "sm" | "md" | "lg";
export type StandardLoaderTone = "primary" | "light" | "current";

export interface StandardLoaderProps {
  /**
   * - "page": Full-viewport centered loader for route transitions, Suspense fallbacks, and page-level data fetches.
   * - "section": Centered padded loader for in-page cards, tabs, or overlays.
   * - "inline": Compact spinner SVG for buttons or inline status labels.
   */
  variant?: StandardLoaderVariant;
  size?: StandardLoaderSize;
  tone?: StandardLoaderTone;
  label?: string;
  showLabel?: boolean;
  className?: string;
}

const sizeClasses: Record<StandardLoaderSize, string> = {
  sm: "w-4 h-4",
  md: "w-8 h-8",
  lg: "w-12 h-12",
};

const toneClasses: Record<StandardLoaderTone, string> = {
  primary: "text-primary",
  light: "text-white",
  current: "text-current",
};

const labelToneClasses: Record<StandardLoaderTone, string> = {
  primary: "text-slate-500",
  light: "text-slate-200",
  current: "text-current",
};

function SpinnerRing({
  size,
  tone,
  className = "",
}: {
  size: StandardLoaderSize;
  tone: StandardLoaderTone;
  className?: string;
}) {
  return (
    <svg
      className={`animate-spin shrink-0 ${toneClasses[tone]} ${sizeClasses[size]} ${className}`}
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
  );
}

/**
 * Canonical loading indicator used across all routes, Suspense boundaries,
 * data-fetching views, section overlays, and inline submit actions.
 */
export default function StandardLoader({
  variant = "page",
  size,
  tone,
  label = "Loading data...",
  showLabel,
  className = "",
}: StandardLoaderProps) {
  const resolvedSize: StandardLoaderSize =
    size ?? (variant === "page" ? "lg" : variant === "section" ? "md" : "sm");
  const resolvedTone: StandardLoaderTone =
    tone ?? (variant === "inline" ? "current" : "primary");
  const resolvedShowLabel = showLabel ?? variant !== "inline";

  if (variant === "inline") {
    return (
      <SpinnerRing
        size={resolvedSize}
        tone={resolvedTone}
        className={className}
      />
    );
  }

  const containerClass =
    variant === "page"
      ? "min-h-screen w-full flex flex-col items-center justify-center bg-slate-50/50 px-4"
      : "w-full flex flex-col items-center justify-center py-12 px-4";

  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className={`${containerClass} ${className}`}
    >
      <SpinnerRing size={resolvedSize} tone={resolvedTone} />
      {resolvedShowLabel && label && (
        <p
          className={`mt-4 font-medium text-sm animate-pulse text-center ${labelToneClasses[resolvedTone]}`}
        >
          {label}
        </p>
      )}
    </div>
  );
}
