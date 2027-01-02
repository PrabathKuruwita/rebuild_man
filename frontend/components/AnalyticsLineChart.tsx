"use client";

import React, { useSyncExternalStore } from "react";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { Activity } from "lucide-react";
import { useTheme } from "@/lib/ThemeContext";
import { msg, useT, type TextKey } from "@/lib/i18n";

interface ChartData {
  month: string;
  donations: number;
  fulfilled?: number;
}

interface AnalyticsLineChartProps {
  data?: ChartData[];
  title?: string;
  subtitle?: string;
  compact?: boolean;
}

type TooltipEntry = {
  color?: string;
  name?: string;
  value?: number | string;
};

interface CustomTooltipProps {
  active?: boolean;
  payload?: TooltipEntry[];
  label?: string;
}

const MONTHS: TextKey[] = [
  msg("Jan"),
  msg("Feb"),
  msg("Mar"),
  msg("Apr"),
  msg("May"),
  msg("Jun"),
  msg("Jul"),
  msg("Aug"),
  msg("Sep"),
  msg("Oct"),
  msg("Nov"),
  msg("Dec"),
];

const emptySubscribe = () => () => {};
const getClientSnapshot = () => true;
const getServerSnapshot = () => false;

const CustomTooltip = ({ active, payload, label }: CustomTooltipProps) => {
  const t = useT();
  if (active && payload && payload.length) {
    return (
      <div className="bg-white p-2.5 rounded-lg shadow-sm border border-slate-200 min-w-[155px]">
        <div className="flex items-center justify-between mb-1.5 border-b border-slate-100 pb-1">
          <p className="font-label text-slate-500 text-xs font-semibold uppercase">
            {label}
          </p>
          <span className="text-xs font-semibold text-primary bg-teal-50 px-1.5 py-0.5 rounded border border-teal-200/70 uppercase">
            {t("Units")}
          </span>
        </div>
        {payload.map((entry, index: number) => (
          <div
            key={`item-${index}`}
            className="flex items-center justify-between mb-1 last:mb-0 gap-3"
          >
            <span className="text-xs font-medium text-slate-700 capitalize flex items-center gap-1.5">
              <span
                className="w-2 h-2 rounded-full inline-block shrink-0"
                style={{ backgroundColor: entry.color }}
              />
              {entry.name}
            </span>
            <span className="font-semibold text-xs text-slate-900 ml-3 whitespace-nowrap tabular-nums">
              {typeof entry.value === "number"
                ? t(entry.value === 1 ? "{n} unit" : "{n} units", {
                    n: entry.value.toLocaleString(),
                  })
                : itemValueText(entry.value)}
            </span>
          </div>
        ))}
      </div>
    );
  }
  return null;
};

function itemValueText(value: number | string | undefined): string {
  if (value === undefined || value === null) return "0 units";
  return String(value);
}

export default function AnalyticsLineChart({
  data,
  title,
  subtitle,
  compact = false,
}: AnalyticsLineChartProps) {
  const t = useT();
  const { theme } = useTheme();
  const isDark = theme === "dark";
  const isMounted = useSyncExternalStore(
    emptySubscribe,
    getClientSnapshot,
    getServerSnapshot
  );

  if (!isMounted) {
    return (
      <div
        className={`w-full ${
          compact ? "flex-1 min-h-[340px]" : "h-80"
        } flex items-center justify-center bg-slate-50 rounded-xl border border-slate-200`}
      >
        <Activity className="text-slate-300 w-6 h-6" />
      </div>
    );
  }

  const chartData = (data || []).map((item) => {
    const month = MONTHS.find((name) => name === item.month);
    return month ? { ...item, month: t(month) } : item;
  });
  const hasActivity =
    chartData.length > 0 &&
    chartData.some((d) => (d.donations || 0) > 0 || (d.fulfilled || 0) > 0);

  if (!hasActivity) {
    return (
      <div className="w-full flex flex-col h-full">
        {!compact && (
          <div className="mb-4">
            <h3 className="font-semibold text-slate-900 text-base truncate">
              {title ?? t("Donation Volume Trends")}
            </h3>
            {subtitle && (
              <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>
            )}
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <span className="px-2 py-0.5 bg-teal-50 text-primary text-xs font-semibold rounded border border-teal-200/70 uppercase tracking-wide">
                {t("Metric: Donations")}
              </span>
              <span className="px-2 py-0.5 bg-slate-100 text-slate-600 text-xs font-semibold rounded uppercase tracking-wider">
                {t("Last 6 Months")}
              </span>
            </div>
          </div>
        )}
        <div
          className={`w-full ${
            compact ? "flex-1 min-h-[340px]" : "h-64 sm:h-72"
          } flex flex-col items-center justify-center bg-slate-50 rounded-xl border border-slate-200 border-dashed p-4`}
        >
          <div className="w-9 h-9 bg-white rounded-lg border border-slate-200 flex items-center justify-center mb-2">
            <Activity className="text-slate-400 w-4 h-4" />
          </div>
          <h4 className="font-semibold text-slate-800 text-xs sm:text-sm mb-0.5 text-center">
            {t("No Donation Activity Yet")}
          </h4>
          <p className="text-xs text-slate-500 text-center">
            {t("Wait for donations to start charting trends.")}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full flex flex-col h-full">
      {compact ? (
        <div className="flex items-center justify-between gap-2 mb-3 min-h-[24px] overflow-x-auto">
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="px-2 py-0.5 bg-teal-50 text-primary text-xs font-semibold rounded border border-teal-200/70 uppercase tracking-wide whitespace-nowrap">
              {t("Metric: Units Pledged vs Fulfilled")}
            </span>
            <span className="px-2 py-0.5 bg-slate-100 text-slate-600 text-xs font-semibold rounded uppercase tracking-wider whitespace-nowrap">
              {t("Last 6 Months")}
            </span>
          </div>
          <div className="flex items-center gap-3 text-xs font-semibold text-slate-600 shrink-0 whitespace-nowrap">
            <span className="flex items-center gap-1.5">
              <span className="w-3.5 h-[2.5px] rounded-full bg-[#6366f1] inline-block" />
              {t("Pledged")}
            </span>
            <span className="flex items-center gap-1.5">
              <span
                className="w-3.5 h-[2.5px] rounded-full inline-block"
                style={{ backgroundColor: "var(--color-primary, #0d9488)" }}
              />
              {t("Fulfilled")}
            </span>
          </div>
        </div>
      ) : (
        <div className="mb-4">
          <h3 className="font-semibold text-slate-900 text-base truncate">
            {title ?? t("Donation Volume Trends")}
          </h3>
          {subtitle && (
            <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>
          )}
          <div className="mt-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center flex-wrap gap-1.5">
              <span className="px-2 py-0.5 bg-teal-50 text-primary text-xs font-semibold rounded border border-teal-200/70 uppercase tracking-wide">
                {t("Metric: Donations")}
              </span>
              <span className="px-2 py-0.5 bg-slate-100 text-slate-600 text-xs font-semibold rounded uppercase tracking-wider">
                {t("Last 6 Months")}
              </span>
            </div>

            <div className="flex items-center flex-wrap gap-3 bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-200 w-fit text-xs font-semibold text-slate-600">
              <span className="flex items-center gap-1.5">
                <span className="w-3.5 h-[2.5px] rounded-full bg-[#6366f1] inline-block" />
                {t("Pledged Donations")}
              </span>
              <span className="flex items-center gap-1.5">
                <span
                  className="w-3.5 h-[2.5px] rounded-full inline-block"
                  style={{ backgroundColor: "var(--color-primary, #0d9488)" }}
                />
                {t("Fulfilled Donations")}
              </span>
            </div>
          </div>
        </div>
      )}

      <div
        className={`w-full ${
          compact ? "flex-1 min-h-[340px]" : "flex-grow h-[260px] sm:h-[300px]"
        }`}
      >
        <ResponsiveContainer width="100%" height="100%" minWidth={1} minHeight={compact ? 340 : 260}>
          <LineChart
            data={chartData}
            margin={{ top: 10, right: 16, left: 10, bottom: 20 }}
          >
            <CartesianGrid
              vertical={false}
              stroke={isDark ? "#1e293b" : "#e2e8f0"}
            />
            <XAxis
              dataKey="month"
              axisLine={{ stroke: isDark ? "#475569" : "#94a3b8", strokeWidth: 1.25 }}
              tickLine={false}
              tick={{
                fill: isDark ? "#94a3b8" : "#64748b",
                fontSize: 11,
                fontWeight: 500,
              }}
              dy={6}
              label={{
                value: t("Month"),
                position: "insideBottom",
                offset: -12,
                style: {
                  fill: isDark ? "#94a3b8" : "#475569",
                  fontSize: 11,
                  fontWeight: 600,
                },
              }}
            />
            <YAxis
              allowDecimals={false}
              axisLine={{ stroke: isDark ? "#475569" : "#94a3b8", strokeWidth: 1.25 }}
              tickLine={false}
              tick={{
                fill: isDark ? "#94a3b8" : "#64748b",
                fontSize: 11,
                fontWeight: 500,
              }}
              tickFormatter={(value) =>
                value >= 1000 ? `${(value / 1000).toFixed(1)}k` : String(value)
              }
              label={{
                value: t("Units"),
                angle: -90,
                position: "insideLeft",
                offset: 2,
                style: {
                  textAnchor: "middle",
                  fill: isDark ? "#94a3b8" : "#475569",
                  fontSize: 11,
                  fontWeight: 600,
                },
              }}
            />
            <Tooltip
              content={<CustomTooltip />}
              cursor={{
                stroke: isDark ? "#334155" : "#cbd5e1",
                strokeWidth: 1,
                strokeDasharray: "4 4",
              }}
            />

            <Line
              type="linear"
              dataKey="fulfilled"
              name={t("Fulfilled Donations")}
              stroke="var(--color-primary, #0d9488)"
              strokeWidth={2}
              dot={{
                r: 3,
                fill: "var(--color-primary, #0d9488)",
                strokeWidth: 0,
              }}
              activeDot={{
                r: 4.5,
                fill: "var(--color-primary, #0d9488)",
                stroke: isDark ? "#0f172a" : "#ffffff",
                strokeWidth: 2,
              }}
              isAnimationActive={false}
            />
            <Line
              type="linear"
              dataKey="donations"
              name={t("Pledged Donations")}
              stroke="#6366f1"
              strokeWidth={2}
              dot={{
                r: 3,
                fill: "#6366f1",
                strokeWidth: 0,
              }}
              activeDot={{
                r: 4.5,
                fill: "#6366f1",
                stroke: isDark ? "#0f172a" : "#ffffff",
                strokeWidth: 2,
              }}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
