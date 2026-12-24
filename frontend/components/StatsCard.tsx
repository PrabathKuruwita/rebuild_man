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
  // Soft tinted executive badge map for KPI icons
  const gradientMap: Record<string, string> = {
    critical: "bg-rose-50 text-rose-600 border border-rose-200/70",
    rose: "bg-rose-50 text-rose-600 border border-rose-200/70",
    warning: "bg-amber-50 text-amber-600 border border-amber-200/70",
    amber: "bg-amber-50 text-amber-600 border border-amber-200/70",
    orange: "bg-orange-50 text-orange-600 border border-orange-200/70",
    success: "bg-emerald-50 text-emerald-700 border border-emerald-200/70",
    emerald: "bg-emerald-50 text-emerald-700 border border-emerald-200/70",
    purple: "bg-purple-50 text-purple-600 border border-purple-200/70",
    indigo: "bg-indigo-50 text-indigo-600 border border-indigo-200/70",
    blue: "bg-blue-50 text-blue-600 border border-blue-200/70",
    teal: "bg-teal-50 text-teal-700 border border-teal-200/70",
    slate: "bg-slate-100 text-slate-600 border border-slate-200/70",
    neutral: "bg-slate-100 text-slate-600 border border-slate-200/70",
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
      className={`h-full p-4 rounded-xl bg-white shadow-xs border ${
        isDominant
          ? "border-emerald-200/80 ring-1 ring-emerald-500/10"
          : status === "critical"
            ? "border-slate-200/80 border-t-2 border-t-rose-500"
            : "border-slate-200/80"
      } hover:shadow-md hover:border-slate-300/90 transition-all duration-200 group flex flex-col justify-between ${className}`}
    >
      <div className="flex items-center justify-between gap-3">
        {/* Left column: uppercase label, metric value, inline footer */}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 truncate font-label">
              {label}
            </span>
            {status === "critical" && (
              <span className="flex h-2 w-2 relative shrink-0" title="Critical Status">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-rose-500"></span>
              </span>
            )}
          </div>
          <div className="text-2xl font-extrabold text-slate-900 my-1 tracking-tight leading-tight font-heading tabular-nums truncate">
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

        {/* Right column: soft tinted executive icon container */}
        <div
          className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105 [&>svg]:w-4 [&>svg]:h-4 ${gradientClass}`}
        >
          {icon}
        </div>
      </div>

      {children && <div className="mt-2 pt-2 border-t border-slate-100">{children}</div>}
    </div>
  );
}
