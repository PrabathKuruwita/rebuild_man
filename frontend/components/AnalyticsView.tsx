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
    <div className="bg-white rounded-xl border border-slate-100 shadow-sm flex flex-col h-full">
      {/* Header with Segmented Pill Control */}
      <div className="px-5 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-teal-50 text-teal-700 border border-teal-100 flex items-center justify-center shrink-0">
            <BarChart3 className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900">
              Organization Analytics
            </h2>
            <p className="text-xs sm:text-sm text-slate-500">
              {activeTab === "volume"
                ? "Pledged vs fulfilled item volume over time"
                : activeTab === "monthly"
                  ? "Monthly request & pledge progression"
                  : "Multi-year fulfillment comparison"}
            </p>
          </div>
        </div>

        {/* Segmented Control */}
        <div className="inline-flex bg-slate-100 p-1 rounded-lg border border-slate-200/70">
          <button
            type="button"
            onClick={() => setActiveTab("volume")}
            className={`px-3 py-1.5 text-xs sm:text-sm font-semibold rounded-md transition-colors cursor-pointer ${
              activeTab === "volume"
                ? "bg-white text-teal-700 shadow-xs"
                : "text-slate-500 hover:text-slate-800"
            }`}
          >
            Volume Trends
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("monthly")}
            className={`px-3 py-1.5 text-xs sm:text-sm font-semibold rounded-md transition-colors cursor-pointer ${
              activeTab === "monthly"
                ? "bg-white text-teal-700 shadow-xs"
                : "text-slate-500 hover:text-slate-800"
            }`}
          >
            Monthly Requests
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("yearly")}
            className={`px-3 py-1.5 text-xs sm:text-sm font-semibold rounded-md transition-colors cursor-pointer ${
              activeTab === "yearly"
                ? "bg-white text-teal-700 shadow-xs"
                : "text-slate-500 hover:text-slate-800"
            }`}
          >
            Yearly Analysis
          </button>
        </div>
      </div>

      {/* Unified Chart Body */}
      <div className="p-4 flex-1 flex flex-col justify-center">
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
