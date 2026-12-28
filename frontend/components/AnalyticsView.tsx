"use client";

import { useState } from "react";
import { BarChart3 } from "lucide-react";
import AnalyticsLineChart from "./AnalyticsLineChart";
import GraphsView from "./GraphsView";

interface AnalyticsMetric {
  label: string;
  value: number | string;
  total?: number;
  percentage?: number;
  status?: "critical" | "warning" | "success" | "neutral";
}

interface TrendDataPoint {
  month: string;
  donations: number;
  fulfilled?: number;
}

interface ChartDataPoint {
  name: string;
  donations: number;
  confirmed: number;
  fulfilled: number;
}

interface AnalyticsViewProps {
  fulfillmentRate: number;
  donationRate: number;
  sectionMetrics: AnalyticsMetric[];
  trendData?: TrendDataPoint[];
  monthlyData?: ChartDataPoint[];
  yearlyData?: ChartDataPoint[];
}

export default function AnalyticsView({
  trendData,
  monthlyData = [],
  yearlyData = [],
}: AnalyticsViewProps) {
  const [activeTab, setActiveTab] = useState<"volume" | "monthly" | "yearly">(
    "volume"
  );

  return (
    <div className="bg-white rounded-xl border border-slate-200 flex flex-col h-full">
      {/* Header with Fixed-Position Segmented Pill Control */}
      <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-teal-50 text-primary border border-teal-200/70 flex items-center justify-center shrink-0">
            <BarChart3 className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-slate-900 truncate">
              Organization Analytics
            </h2>
            <p className="text-xs text-slate-500 truncate">
              {activeTab === "volume"
                ? "Pledged vs fulfilled item volume over time"
                : activeTab === "monthly"
                  ? "Monthly request & pledge progression"
                  : "Multi-year fulfillment comparison"}
            </p>
          </div>
        </div>

        {/* Segmented Control (locked font-weight & shrink-0 so tabs never shift) */}
        <div className="inline-flex bg-slate-100 p-0.5 rounded-lg border border-slate-200 shrink-0 self-start sm:self-center whitespace-nowrap">
          <button
            type="button"
            onClick={() => setActiveTab("volume")}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === "volume"
                ? "bg-white text-slate-900 shadow-2xs"
                : "text-slate-500 hover:text-slate-800"
            }`}
          >
            Volume Trends
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("monthly")}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === "monthly"
                ? "bg-white text-slate-900 shadow-2xs"
                : "text-slate-500 hover:text-slate-800"
            }`}
          >
            Monthly Requests
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("yearly")}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === "yearly"
                ? "bg-white text-slate-900 shadow-2xs"
                : "text-slate-500 hover:text-slate-800"
            }`}
          >
            Yearly Analysis
          </button>
        </div>
      </div>

      {/* Unified Full-Area Chart Body */}
      <div className="p-4 flex-1 flex flex-col justify-start min-h-[396px]">
        {activeTab === "volume" ? (
          <AnalyticsLineChart data={trendData} compact />
        ) : activeTab === "monthly" ? (
          <GraphsView
            monthlyData={monthlyData}
            yearlyData={yearlyData}
            mode="monthly"
            compact
          />
        ) : (
          <GraphsView
            monthlyData={monthlyData}
            yearlyData={yearlyData}
            mode="yearly"
            compact
          />
        )}
      </div>
    </div>
  );
}
