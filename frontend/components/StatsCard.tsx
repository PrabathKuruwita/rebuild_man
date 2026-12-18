import React from "react";
import AnimatedStat from "./AnimatedStat";

export interface StatsCardProps {
  label: string;
  value: string | number;
  subtext?: string;
  icon: React.ReactNode;
  status?: "critical" | "warning" | "success" | "neutral";
  color?:
    | "indigo"
    | "purple"
    | "blue"
    | "teal"
    | "emerald"
    | "amber"
    | "rose"
    | "orange"
    | "slate"
    | "neutral"
    | "success"
    | "critical"
    | "warning";
  iconBg?: string;
  iconColor?: string;
  isDominant?: boolean;
  className?: string;
  children?: React.ReactNode;
}

export default function StatsCard({
  label,
  value,
  subtext,
  icon,
  status = "neutral",
  color,
  iconBg,
  iconColor,
  isDominant = false,
  className = "",
  children,
}: StatsCardProps) {
  // Argon circular gradient map for icons
  const gradientMap: Record<string, string> = {
    critical: "bg-gradient-to-br from-rose-500 to-red-600 text-white shadow-rose-500/20",
    rose: "bg-gradient-to-br from-rose-500 to-red-600 text-white shadow-rose-500/20",
    warning: "bg-gradient-to-br from-amber-500 to-orange-600 text-white shadow-amber-500/20",
    amber: "bg-gradient-to-br from-amber-500 to-orange-600 text-white shadow-amber-500/20",
    orange: "bg-gradient-to-br from-orange-500 to-amber-600 text-white shadow-orange-500/20",
    success: "bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-emerald-500/20",
    emerald: "bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-emerald-500/20",
    purple: "bg-gradient-to-br from-purple-500 to-violet-600 text-white shadow-purple-500/20",
    indigo: "bg-gradient-to-br from-indigo-500 to-blue-600 text-white shadow-indigo-500/20",
    blue: "bg-gradient-to-br from-blue-500 to-indigo-600 text-white shadow-blue-500/20",
    teal: "bg-gradient-to-br from-teal-500 to-emerald-600 text-white shadow-teal-500/20",
    slate: "bg-gradient-to-br from-slate-600 to-slate-700 text-white shadow-slate-500/20",
    neutral: "bg-gradient-to-br from-slate-600 to-slate-700 text-white shadow-slate-500/20",
  };

  const selectedKey = color || status || "neutral";
  const gradientClass =
    iconBg || iconColor
      ? `${iconBg || "bg-emerald-50"} ${iconColor || "text-emerald-600"}`
      : gradientMap[selectedKey] || gradientMap.neutral;

  // Parse numeric part for AnimatedStat
  let numValue: number | null = null;
  let prefix = "";
  let suffix = "";

  if (typeof value === "number") {
    numValue = value;
  } else if (typeof value === "string") {
    const match = value.match(/^([^0-9]*)([0-9.,]+)([^0-9]*)$/);
    if (match) {
      prefix = match[1];
      numValue = parseFloat(match[2].replace(/,/g, ""));
      suffix = match[3];
    }
  }

  return (
    <div
      className={`h-full px-3.5 py-3 rounded-none bg-white shadow-sm border ${
        isDominant ? "border-emerald-200/80 ring-1 ring-emerald-500/10" : "border-slate-200"
      } hover:shadow-md hover:border-slate-300 transition-all duration-200 group flex flex-col justify-between ${className}`}
    >
      <div className="flex items-center justify-between gap-2.5">
        {/* Left column: uppercase label, metric value, inline footer */}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-500 truncate font-label">
              {label}
            </span>
            {status === "critical" && (
              <span className="flex h-2 w-2 relative shrink-0" title="Critical Status">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-rose-500"></span>
              </span>
            )}
          </div>
          <div className="text-xl sm:text-2xl font-bold text-slate-900 my-0.5 tracking-tight leading-tight font-heading truncate">
            {numValue !== null && !isNaN(numValue) ? (
              <AnimatedStat value={numValue} prefix={prefix} suffix={suffix} />
            ) : (
              value
            )}
          </div>
          {subtext && (
            <div className="text-xs text-slate-500 font-medium truncate font-body">
              {subtext}
            </div>
          )}
        </div>

        {/* Right column: sharp square gradient icon container */}
        <div
          className={`w-9 h-9 rounded-none flex items-center justify-center shadow-xs shrink-0 transition-transform duration-200 group-hover:scale-105 [&>svg]:w-4 [&>svg]:h-4 ${gradientClass}`}
        >
          {icon}
        </div>
      </div>

      {children && <div className="mt-2 pt-2 border-t border-slate-100">{children}</div>}
    </div>
  );
}
