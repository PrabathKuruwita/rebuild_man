"use client";

import { useId } from "react";

interface NeedMapMarkProps {
  size?: number;
  className?: string;
  variant?: "default" | "inverse";
}

/**
 * Bespoke NeedMap Heart-Pin Medical Emblem combining a compassionate heart crown,
 * hospital location pin, medical cross, and map coordinate beacon ring.
 */
export function NeedMapMark({
  size = 36,
  className = "",
  variant = "default",
}: NeedMapMarkProps) {
  const uid = useId().replace(/:/g, "");
  const gradId = `needmap-pin-grad-${uid}`;
  const ringId = `needmap-ring-grad-${uid}`;

  const startColor =
    variant === "inverse"
      ? "var(--color-teal-300, #5eead4)"
      : "var(--color-teal-400, #2dd4bf)";
  const endColor =
    variant === "inverse"
      ? "var(--color-teal-500, #14b8a6)"
      : "var(--color-primary, #0d9488)";

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 ${className}`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="12" y1="6" x2="52" y2="54" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={startColor} />
          <stop offset="100%" stopColor={endColor} />
        </linearGradient>
        <linearGradient id={ringId} x1="16" y1="52" x2="48" y2="59" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={startColor} />
          <stop offset="100%" stopColor={endColor} />
        </linearGradient>
      </defs>

      {/* Subtle Map Coordinate Beacon Rings */}
      <ellipse
        cx="32"
        cy="55.5"
        rx="15"
        ry="4.2"
        stroke={`url(#${ringId})`}
        strokeWidth="2.1"
        opacity="0.4"
      />
      <ellipse
        cx="32"
        cy="55.5"
        rx="7.5"
        ry="2.2"
        stroke={`url(#${ringId})`}
        strokeWidth="1.9"
        opacity="0.75"
      />

      {/* Sculpted Heart-Crowned Map Pin */}
      <path
        d="M32 13C26.5 6 17 5.5 12.5 12.5C8 19.5 10.5 30 32 52C53.5 30 56 19.5 51.5 12.5C47 5.5 37.5 6 32 13Z"
        fill={`url(#${gradId})`}
      />

      {/* Crisp Medical Cross Inside Emblem */}
      <rect x="29.75" y="17.5" width="4.5" height="13" rx="2" fill="#ffffff" />
      <rect x="25.5" y="21.75" width="13" height="4.5" rx="2" fill="#ffffff" />
    </svg>
  );
}

interface NeedMapLogoProps {
  variant?: "solid" | "inverse";
  size?: "sm" | "md" | "lg";
  collapsed?: boolean;
  subtitle?: string;
  subtitleClassName?: string;
  className?: string;
}

const SIZE_CONFIG = {
  sm: { mark: 32, text: "text-base", gap: "gap-2.5" },
  md: { mark: 38, text: "text-xl sm:text-2xl", gap: "gap-2.5 sm:gap-3" },
  lg: { mark: 44, text: "text-2xl sm:text-3xl", gap: "gap-3" },
};

export default function NeedMapLogo({
  variant = "solid",
  size = "md",
  collapsed = false,
  subtitle,
  subtitleClassName,
  className = "",
}: NeedMapLogoProps) {
  const cfg = SIZE_CONFIG[size];
  const primaryText = variant === "inverse" ? "text-white" : "text-slate-900";
  const accentText = variant === "inverse" ? "text-teal-300" : "text-primary";
  const defaultSubtitle =
    variant === "inverse" ? "text-slate-400" : "text-slate-500";

  return (
    <div className={`inline-flex items-center ${cfg.gap} ${className}`}>
      <NeedMapMark
        size={cfg.mark}
        variant={variant === "inverse" ? "inverse" : "default"}
      />
      {!collapsed && (
        <div className="flex flex-col">
          <span
            className={`font-brand font-extrabold leading-none whitespace-nowrap ${cfg.text}`}
          >
            <span className={primaryText}>Need</span>
            <span className={accentText}>Map</span>
          </span>
          {subtitle && (
            <span
              className={`text-[10px] font-semibold uppercase tracking-wider leading-tight mt-0.5 ${
                subtitleClassName || defaultSubtitle
              }`}
            >
              {subtitle}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
