"use client";
import React from "react";
import {
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  LineChart,
  Line,
} from "recharts";
import { BarChart3 } from "lucide-react";
import { useTheme } from "@/lib/ThemeContext";

interface DonationAnalytics {
  name: string;
  donations: number;
  confirmed: number;
  fulfilled: number;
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

const GraphTooltip = ({ active, payload, label }: CustomTooltipProps) => {
  if (active && payload && payload.length) {
    return (
      <div className="bg-white p-2.5 rounded-lg shadow-sm border border-slate-200 min-w-[155px]">
        <div className="flex items-center justify-between mb-1.5 border-b border-slate-100 pb-1">
          <p className="font-label text-slate-500 text-[11px] font-semibold uppercase">
            {label}
          </p>
          <span className="text-[10px] font-semibold text-primary bg-teal-50 px-1.5 py-0.5 rounded border border-teal-200/70 uppercase">
            Requests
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
                ? `${entry.value.toLocaleString()} requests`
                : entry.value}
            </span>
          </div>
        ))}
      </div>
    );
  }
  return null;
};

interface GraphsViewProps {
  monthlyData: DonationAnalytics[];
  yearlyData: DonationAnalytics[];
  mode?: "both" | "monthly" | "yearly";
  compact?: boolean;
}

export default function GraphsView({
  monthlyData,
  yearlyData,
  mode = "both",
  compact = false,
}: GraphsViewProps) {
  const { theme } = useTheme();
  const isDark = theme === "dark";

  const isMonthlyEmpty = monthlyData.every(
    (d) => d.donations === 0 && d.confirmed === 0 && d.fulfilled === 0
  );
  const isYearlyEmpty = yearlyData.every(
    (d) => d.donations === 0 && d.confirmed === 0 && d.fulfilled === 0
  );

  const [isMounted, setIsMounted] = React.useState(false);
  React.useEffect(() => {
    const t = setTimeout(() => setIsMounted(true), 0);
    return () => clearTimeout(t);
  }, []);

  if (!isMounted) {
    return (
      <div
        className={`w-full ${
          compact ? "flex-1 min-h-[340px] mt-9" : "h-[280px]"
        } flex items-center justify-center bg-slate-50 rounded-xl border border-slate-200`}
      >
        <BarChart3 className="text-slate-300 w-6 h-6" />
      </div>
    );
  }

  const renderLegend = (compactMode: boolean) => (
    <div
      className={`flex items-center gap-3 ${
        compactMode
          ? "text-[11px] font-semibold text-slate-600"
          : "bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-200 shrink-0 text-[11px] font-semibold text-slate-600"
      }`}
    >
      <div className="flex items-center gap-1.5">
        <span className="w-3.5 h-[2.5px] rounded-full bg-[#f59e0b] inline-block" />
        <span>Pledges</span>
      </div>
      <div className="flex items-center gap-1.5">
        <span
          className="w-3.5 h-[2.5px] rounded-full inline-block"
          style={{ backgroundColor: "var(--color-primary, #0d9488)" }}
        />
        <span>Confirmed</span>
      </div>
      <div className="flex items-center gap-1.5">
        <span className="w-3.5 h-[2.5px] rounded-full bg-[#6366f1] inline-block" />
        <span>Fulfilled</span>
      </div>
    </div>
  );

  const renderLineChart = (data: DonationAnalytics[], xLabel: string) => (
    <ResponsiveContainer width="100%" height="100%" minWidth={1} minHeight={compact ? 340 : 280}>
      <LineChart
        data={data}
        margin={{ top: 10, right: 16, left: 10, bottom: 20 }}
      >
        <CartesianGrid
          vertical={false}
          stroke={isDark ? "#1e293b" : "#e2e8f0"}
        />
        <XAxis
          dataKey="name"
          axisLine={{ stroke: isDark ? "#475569" : "#94a3b8", strokeWidth: 1.25 }}
          tickLine={false}
          tick={{
            fill: isDark ? "#94a3b8" : "#64748b",
            fontSize: 11,
            fontWeight: 500,
          }}
          dy={6}
          label={{
            value: xLabel,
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
          tickFormatter={(val) =>
            val >= 1000 ? `${(val / 1000).toFixed(1)}k` : String(val)
          }
          label={{
            value: "Requests",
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
          content={<GraphTooltip />}
          cursor={{
            stroke: isDark ? "#334155" : "#cbd5e1",
            strokeWidth: 1,
            strokeDasharray: "4 4",
          }}
        />
        <Line
          type="linear"
          dataKey="donations"
          name="Pledges"
          stroke="#f59e0b"
          strokeWidth={2}
          dot={{
            r: 3,
            fill: "#f59e0b",
            strokeWidth: 0,
          }}
          activeDot={{
            r: 4.5,
            fill: "#f59e0b",
            stroke: isDark ? "#0f172a" : "#ffffff",
            strokeWidth: 2,
          }}
          isAnimationActive={false}
        />
        <Line
          type="linear"
          dataKey="confirmed"
          name="Confirmed"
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
          dataKey="fulfilled"
          name="Fulfilled"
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
  );

  const monthlyChart = (
    <div
      className={
        compact
          ? "w-full flex-1 flex flex-col h-full"
          : "bg-white p-5 rounded-xl border border-slate-200"
      }
    >
      {compact ? (
        <div className="flex items-center justify-between gap-2 mb-3 min-h-[24px] overflow-x-auto">
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="px-2 py-0.5 bg-teal-50 text-primary text-[10px] font-semibold rounded border border-teal-200/70 uppercase tracking-wide whitespace-nowrap">
              Metric: Requests
            </span>
            <span className="px-2 py-0.5 bg-slate-100 text-slate-600 text-[10px] font-semibold rounded uppercase tracking-wider whitespace-nowrap">
              Last 6 Months
            </span>
          </div>
          {renderLegend(true)}
        </div>
      ) : (
        <div className="mb-4">
          <h3 className="font-semibold text-slate-900 text-base whitespace-nowrap">
            Monthly Donation Trends
          </h3>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1.5">
              <span className="px-2 py-0.5 bg-teal-50 text-primary text-[10px] font-semibold rounded border border-teal-200/70 uppercase tracking-wide">
                Metric: Requests
              </span>
              <span className="px-2 py-0.5 bg-slate-100 text-slate-600 text-[10px] font-semibold rounded uppercase tracking-wider">
                Last 6 Months
              </span>
            </div>
            {renderLegend(false)}
          </div>
        </div>
      )}

      <div className={`${compact ? "flex-1 min-h-[340px]" : "h-[280px]"} w-full`}>
        {isMonthlyEmpty ? (
          <div className="h-full w-full flex flex-col items-center justify-center text-slate-400 bg-slate-50 rounded-xl border border-dashed border-slate-200">
            <BarChart3 className="w-7 h-7 text-slate-300 mb-2" />
            <p className="text-xs font-semibold text-slate-600">
              No donation activity yet
            </p>
            <p className="text-[11px] text-slate-400 text-center mt-0.5">
              Data will appear here once donations are recorded.
            </p>
          </div>
        ) : (
          renderLineChart(monthlyData, "Month")
        )}
      </div>
    </div>
  );

  const yearlyChart = (
    <div
      className={
        compact
          ? "w-full flex-1 flex flex-col h-full"
          : "bg-white p-5 rounded-xl border border-slate-200"
      }
    >
      {compact ? (
        <div className="flex items-center justify-between gap-2 mb-3 min-h-[24px] overflow-x-auto">
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="px-2 py-0.5 bg-teal-50 text-primary text-[10px] font-semibold rounded border border-teal-200/70 uppercase tracking-wide whitespace-nowrap">
              Metric: Requests
            </span>
            <span className="px-2 py-0.5 bg-slate-100 text-slate-600 text-[10px] font-semibold rounded uppercase tracking-wider whitespace-nowrap">
              Last 3 Years
            </span>
          </div>
          {renderLegend(true)}
        </div>
      ) : (
        <div className="mb-4">
          <h3 className="font-semibold text-slate-900 text-base whitespace-nowrap">
            Yearly Fulfillment Analysis
          </h3>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1.5">
              <span className="px-2 py-0.5 bg-teal-50 text-primary text-[10px] font-semibold rounded border border-teal-200/70 uppercase tracking-wide">
                Metric: Requests
              </span>
              <span className="px-2 py-0.5 bg-slate-100 text-slate-600 text-[10px] font-semibold rounded uppercase tracking-wider">
                Last 3 Years
              </span>
            </div>
            {renderLegend(false)}
          </div>
        </div>
      )}

      <div className={`${compact ? "flex-1 min-h-[340px]" : "h-[280px]"} w-full`}>
        {isYearlyEmpty ? (
          <div className="h-full w-full flex flex-col items-center justify-center text-slate-400 bg-slate-50 rounded-xl border border-dashed border-slate-200">
            <BarChart3 className="w-7 h-7 text-slate-300 mb-2" />
            <p className="text-xs font-semibold text-slate-600">
              No donation activity yet
            </p>
            <p className="text-[11px] text-slate-400 text-center mt-0.5">
              Data will appear here once donations are recorded.
            </p>
          </div>
        ) : (
          renderLineChart(yearlyData, "Year")
        )}
      </div>
    </div>
  );

  if (mode === "monthly") return monthlyChart;
  if (mode === "yearly") return yearlyChart;

  return (
    <div className="space-y-6 mt-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {monthlyChart}
        {yearlyChart}
      </div>
    </div>
  );
}
