"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/lib/AuthContext";
import {
  getOrganizations,
  NeedItem,
  getNeeds,
  getSections,
  getDonations,
  getDonors,
  Donation,
  unitLabels,
} from "@/lib/api";
import LoadingSpinner from "@/components/LoadingSpinner";
import StatsCard from "@/components/StatsCard";
import {
  Building2,
  Layers,
  ClipboardList,
  AlertTriangle,
  Users,
  ArrowRight,
  Activity,
  Map as MapIcon,
  Send,
  CheckCircle2,
  BarChart3,
  Inbox,
  HeartHandshake,
  PackageCheck,
  TrendingUp,
  Eye,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import BroadcastModal from "@/components/BroadcastModal";
import CommunityIssuesTable from "@/components/CommunityIssuesTable";

export default function AdminDashboard() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();

  const [isBroadcastModalOpen, setIsBroadcastModalOpen] = useState(false);
  const [activeAnalyticsTab, setActiveAnalyticsTab] = useState<"trend" | "regional">("trend");
  const [activeImpactTab, setActiveImpactTab] = useState<"donors" | "stories">("donors");
  const [quickViewNeed, setQuickViewNeed] = useState<NeedItem | null>(null);

  const [stats, setStats] = useState({
    organizations: 0,
    sections: 0,
    totalNeeds: 0,
    criticalNeeds: 0,
    activeNeeds: 0,
    unfulfilledCriticalNeeds: 0,
    activeDonors: 0,
    successfulDeliveriesRate: 0,
    provincesCount: 0,
  });
  const [criticalNeeds, setCriticalNeeds] = useState<NeedItem[]>([]);
  const [monthlyImpact, setMonthlyImpact] = useState<{ label: string; value: number }[]>([]);
  const [districtImpact, setDistrictImpact] = useState<{ district: string; received: number; requested: number }[]>([]);
  const [stories, setStories] = useState<{ title: string; body: string; progress: number }[]>([]);
  const [latestSuccessfulDonations, setLatestSuccessfulDonations] = useState<Donation[]>([]);
  const [impactStats, setImpactStats] = useState({
    totalDonations: 0,
    totalSuccessfulDonations: 0,
    totalReceived: 0,
    totalRequired: 0,
    fulfillmentRate: 0,
    fulfilledNeedsCount: 0,
    totalNeedsCount: 0,
    uniqueDonors: 0,
    totalOrganizations: 0,
    totalRemaining: 0,
    totalOverAllocated: 0,
    baseReceived: 0,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [, setError] = useState("");

  useEffect(() => {
    if (!authLoading) {
      if (user?.role === "ADMIN") {
        // Continue rendering admin page
      } else if (user?.role === "ORG_ADMIN") {
        // Redirect to org-admin
        router.push("/org-admin");
      } else {
        // Redirect non-admin users to home
        router.push("/");
      }
    }
  }, [user, authLoading, router]);

  useEffect(() => {
    const fetchDashboardData = async () => {
      if (authLoading || !user || user.role !== "ADMIN") return;

      const token = typeof window !== "undefined" ? localStorage.getItem("accessToken") : null;
      const refreshToken = typeof window !== "undefined" ? localStorage.getItem("refreshToken") : null;
      if (!token && !refreshToken) return;

      try {
        setIsLoading(true);
        setError("");

        const [orgs, sections, allNeeds, allDonations, allDonors] =
          await Promise.all([
            getOrganizations(),
            getSections(),
            getNeeds(),
            getDonations(),
            getDonors(),
          ]);

        const critical = allNeeds.filter((n) => n.priority === "CRITICAL");

        const unfulfilledNeeds = allNeeds.filter(
          (n) => n.quantity_confirmed < n.quantity_required,
        );

        const unfulfilledCritical = critical
          .filter((n) => n.quantity_confirmed < n.quantity_required)
          .sort(
            (a, b) =>
              new Date(b.created_at).getTime() -
              new Date(a.created_at).getTime(),
          );

        // Calculate dynamic delivery rate
        const validDonations = allDonations.filter(
          (d) => d.status === "CONFIRMED" || d.status === "FULFILLED",
        );
        const fulfilledDonations = allDonations.filter(
          (d) => d.status === "FULFILLED",
        );
        const deliveryRate =
          validDonations.length > 0
            ? Math.round(
              (fulfilledDonations.length / validDonations.length) * 100,
            )
            : 0;

        // Calculate dynamic analytical items from impact page
        const successfulDonations = allDonations.filter(
          (d) => d.status === "FULFILLED",
        );

        // 1. Donation Trend (Last 6 Months)
        const monthTotals = new Map<string, number>();
        const monthLabels: string[] = [];
        const now = new Date();
        for (let i = 5; i >= 0; i -= 1) {
          const date = new Date(now.getFullYear(), now.getMonth() - i, 1);
          const key = `${date.getFullYear()}-${date.getMonth()}`;
          monthLabels.push(key);
          monthTotals.set(key, 0);
        }

        for (const donation of successfulDonations) {
          const date = new Date(donation.created_at);
          const key = `${date.getFullYear()}-${date.getMonth()}`;
          if (monthTotals.has(key)) {
            monthTotals.set(key, (monthTotals.get(key) || 0) + donation.quantity);
          }
        }

        const monthly = monthLabels.map((key) => {
          const [year, month] = key.split("-").map(Number);
          const labelDate = new Date(year, month, 1);
          return {
            label: labelDate.toLocaleString("en", { month: "short" }),
            value: monthTotals.get(key) || 0,
          };
        });
        setMonthlyImpact(monthly);

        // 2. Regional Distribution
        const orgIdToDistrict = new Map<number, string>();
        for (const org of orgs) {
          orgIdToDistrict.set(org.id, org.district || "Unknown");
        }

        const districtMap = new Map<string, { received: number; requested: number }>();
        for (const need of allNeeds) {
          const orgId = need.section_detail?.organization;
          const district = orgId ? orgIdToDistrict.get(orgId) || "Unknown" : "Unknown";
          const current = districtMap.get(district) || { received: 0, requested: 0 };
          districtMap.set(district, {
            received: current.received + need.quantity_received,
            requested: current.requested + need.quantity_required,
          });
        }

        const district = Array.from(districtMap.entries())
          .map(([dName, data]) => ({
            district: dName,
            received: data.received,
            requested: data.requested,
          }))
          .sort((a, b) => b.received - a.received)
          .slice(0, 6);
        setDistrictImpact(district);

        // 3. Impact Stories (only with real donor support)
        const topNeeds = allNeeds
          .filter((n) => n.quantity_required > 0 && n.quantity_received > 0)
          .map((n) => ({
            name: n.name,
            progress: Math.min(
              100,
              Math.round((n.quantity_received / n.quantity_required) * 100),
            ),
            orgName: n.section_detail?.organization_name || "the community",
          }))
          .sort((a, b) => b.progress - a.progress)
          .slice(0, 3);

        const storiesList = topNeeds.map((item, index) => ({
          title: `Success Story ${index + 1}`,
          body: `${item.name} for ${item.orgName} reached ${item.progress}% coverage through community and institutional donations.`,
          progress: item.progress,
        }));

        setStories(storiesList);

        // 4. Recent Successful Donations (Only Fulfilled records)
        const latest = allDonations
          .filter((d) => d.status === "FULFILLED")
          .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
          .slice(0, 5);
        setLatestSuccessfulDonations(latest);

        const activeDonorsCount = allDonors.filter(
          (d) => d.donations_count > 0
        ).length;

        const totalRequired = allNeeds.reduce(
          (sum, n) => sum + n.quantity_required,
          0,
        );
        const totalReceived = allNeeds.reduce(
          (sum, n) => sum + n.quantity_received,
          0,
        );
        const totalRemaining = allNeeds.reduce(
          (sum, n) => sum + Math.max(0, n.quantity_required - n.quantity_received),
          0
        );
        const totalOverAllocated = allNeeds.reduce(
          (sum, n) => sum + Math.max(0, n.quantity_received - n.quantity_required),
          0
        );
        const baseReceived = allNeeds.reduce(
          (sum, n) => sum + Math.min(n.quantity_received, n.quantity_required),
          0
        );
        const fulfilledNeedsCount = allNeeds.filter(
          (n) =>
            n.quantity_required > 0 && n.quantity_confirmed >= n.quantity_required,
        ).length;

        setImpactStats({
          totalDonations: allDonations.length,
          totalSuccessfulDonations: successfulDonations.length,
          totalReceived,
          totalRequired,
          fulfillmentRate:
            allNeeds.length > 0
              ? Math.round((fulfilledNeedsCount / allNeeds.length) * 100)
              : 0,
          fulfilledNeedsCount,
          totalNeedsCount: allNeeds.length,
          uniqueDonors: activeDonorsCount,
          totalOrganizations: orgs.length,
          totalRemaining,
          totalOverAllocated,
          baseReceived,
        });

        // Calculate dynamic provinces count based on organization districts
        const districtToProvinceMap: Record<string, string> = {
          colombo: "Western", gampaha: "Western", kalutara: "Western",
          kandy: "Central", matale: "Central", nuwara_eliya: "Central", nuwaraeliya: "Central",
          galle: "Southern", matara: "Southern", hambantota: "Southern",
          jaffna: "Northern", kilinochchi: "Northern", mannar: "Northern", vavuniya: "Northern", mullaitivu: "Northern",
          batticaloa: "Eastern", ampara: "Eastern", trincomalee: "Eastern",
          kurunegala: "North Western", puttalam: "North Western",
          anuradhapura: "North Central", polonnaruwa: "North Central",
          badulla: "Uva", moneragala: "Uva",
          ratnapura: "Sabaragamuwa", kegalle: "Sabaragamuwa"
        };
        const activeProvinces = new Set(
          orgs
            .map((o) => {
              const dNorm = o.district?.trim().toLowerCase().replace(/\s+/g, "_") || "";
              return districtToProvinceMap[dNorm] || o.district?.trim();
            })
            .filter(Boolean)
        );

        setStats({
          organizations: orgs.length,
          sections: sections.length,
          totalNeeds: allNeeds.length,
          criticalNeeds: critical.length,
          activeNeeds: unfulfilledNeeds.length,
          unfulfilledCriticalNeeds: unfulfilledCritical.length,
          activeDonors: allDonors.length,
          successfulDeliveriesRate: deliveryRate,
          provincesCount: activeProvinces.size || 1,
        });

        setCriticalNeeds(unfulfilledCritical.slice(0, 2)); // Show top 2 critical unfulfilled
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : "";
        if (msg.includes("Authentication required") || msg.includes("Session expired")) {
          return;
        }
        setError(
          err instanceof Error ? err.message : "Failed to fetch dashboard data",
        );
        console.error("Dashboard error:", err);
      } finally {
        setIsLoading(false);
      }
    };

    fetchDashboardData();
  }, [user, authLoading]);

  if (authLoading || isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-slate-50">
        <LoadingSpinner />
      </div>
    );
  }

  const coverageDenominator =
    impactStats.baseReceived + impactStats.totalRemaining + impactStats.totalOverAllocated;
  const coveragePercentage =
    impactStats.totalRequired > 0
      ? Math.round((impactStats.totalReceived / impactStats.totalRequired) * 100)
      : 0;

  return (
    <div className="min-h-screen bg-slate-50 pb-10">
      {/* Argon Top Header Wrapper */}
      <div className="bg-gradient-to-r from-emerald-600 to-teal-700 pb-16 pt-5 px-4 sm:px-6 lg:px-8 text-white font-sans">
        <div className="w-full">
          <div className="min-h-12 flex flex-wrap items-center justify-between gap-3">
            {/* Title, Role Pill & System Online Badge */}
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white font-heading">
                Admin Dashboard
              </h1>
              <span className="text-xs font-bold uppercase tracking-wider px-2.5 py-1 rounded-none bg-white/15 border border-white/25 text-white">
                SYSTEM ADMIN
              </span>
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider px-2.5 py-1 rounded-none bg-emerald-950/35 border border-emerald-300/30 text-emerald-100">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-300 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-400"></span>
                </span>
                SYSTEM ONLINE
              </span>
            </div>

            {/* Inline Critical Needs Alert Pill + Primary CTA */}
            <div className="flex flex-wrap items-center gap-2.5">
              {stats.criticalNeeds > 0 && (
                <Link
                  href="/needs?priority=CRITICAL"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-none bg-rose-500/90 hover:bg-rose-500 border border-rose-300/40 text-white text-xs sm:text-sm font-semibold shadow-xs transition-colors"
                >
                  <AlertTriangle className="w-4 h-4 shrink-0 animate-pulse" />
                  <span>
                    {stats.unfulfilledCriticalNeeds} Critical Needs Attention
                  </span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </Link>
              )}
              <button
                onClick={() => setIsBroadcastModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-white text-teal-700 hover:bg-emerald-50 text-xs sm:text-sm font-semibold rounded-none shadow-sm transition-colors cursor-pointer"
              >
                <Send className="w-4 h-4" />
                Broadcast Notification
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Main Dashboard Container overlapping Header */}
      <div className="w-full px-4 sm:px-6 lg:px-8 -mt-12 space-y-5 font-sans">
        {/* Unified KPI Stat Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 xl:grid-cols-7 gap-3.5 items-stretch">
          <StatsCard
            label="Organizations"
            value={stats.organizations}
            subtext="Registered facilities"
            icon={<Building2 />}
            color="blue"
          />
          <StatsCard
            label="Sections"
            value={stats.sections}
            subtext="Departments tracked"
            icon={<Layers />}
            color="amber"
          />
          <StatsCard
            label="Total Needs"
            value={stats.totalNeeds}
            subtext={`${stats.activeNeeds} active`}
            icon={<ClipboardList />}
            color="emerald"
          />
          <StatsCard
            label="Total Pledges"
            value={impactStats.totalDonations.toLocaleString()}
            subtext={`${impactStats.totalSuccessfulDonations} fulfilled`}
            icon={<HeartHandshake />}
            color="indigo"
          />
          <StatsCard
            label="Supplies Delivered"
            value={impactStats.totalReceived.toLocaleString()}
            subtext={`of ${impactStats.totalRequired.toLocaleString()} units`}
            icon={<PackageCheck />}
            color="teal"
          />
          <StatsCard
            label="Fulfillment Rate"
            value={`${impactStats.fulfillmentRate}%`}
            subtext={`${impactStats.fulfilledNeedsCount}/${impactStats.totalNeedsCount} needs`}
            icon={<TrendingUp />}
            color="purple"
          />
          <StatsCard
            label="Active Donors"
            value={impactStats.uniqueDonors.toLocaleString()}
            subtext={`Across ${impactStats.totalOrganizations} orgs`}
            icon={<Users />}
            color="rose"
          />
        </div>

        {/* First Content Row: Critical Needs List (8 Cols) + Network Activity Overview (4 Cols) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Critical Needs List */}
          <div className="lg:col-span-8 bg-white rounded-xl border border-slate-100 shadow-sm flex flex-col">
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-base sm:text-lg font-bold text-slate-900">
                    Critical Needs Requiring Attention
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-500">
                    {stats.unfulfilledCriticalNeeds} urgent items remaining
                  </p>
                </div>
              </div>
              <Link
                href="/needs?priority=CRITICAL"
                className="text-xs sm:text-sm font-semibold text-teal-700 hover:text-teal-800 flex items-center gap-1"
              >
                View All ({stats.unfulfilledCriticalNeeds})
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>

            <div className="p-3 max-h-72 overflow-y-auto divide-y divide-slate-100 flex-1">
              {criticalNeeds.length === 0 ? (
                <div className="py-8 px-4 flex flex-col items-center justify-center text-center bg-slate-50/60 rounded-lg border border-dashed border-slate-200 m-2">
                  <Inbox className="w-8 h-8 text-slate-300 mb-2" />
                  <h4 className="font-semibold text-slate-800 text-sm">
                    No Critical Needs Reported
                  </h4>
                  <p className="text-xs sm:text-sm text-slate-500 mt-1">
                    All emergency and critical needs across organizations are satisfied.
                  </p>
                </div>
              ) : (
                criticalNeeds.map((need) => (
                  <CriticalNeedRow
                    key={need.id}
                    need={need}
                    onInspect={() => setQuickViewNeed(need)}
                  />
                ))
              )}
            </div>
          </div>

          {/* Network Activity Overview */}
          <div className="lg:col-span-4 bg-white rounded-xl border border-slate-100 shadow-sm flex flex-col justify-between">
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <h2 className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
                <Activity className="w-4 h-4 text-teal-600" />
                Network Activity Overview
              </h2>
              <span className="text-xs font-semibold uppercase tracking-wider px-2.5 py-0.5 rounded-none bg-emerald-50 text-emerald-700 border border-emerald-200/70">
                Live Sync
              </span>
            </div>

            <div className="p-4 space-y-3 flex-1 flex flex-col justify-between">
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 rounded-none bg-slate-50/80 border border-slate-100">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500 block">
                    Total Donors
                  </span>
                  <div className="flex items-center justify-between mt-1">
                    <span className="text-2xl font-bold text-slate-900">{stats.activeDonors}</span>
                    <Users className="w-5 h-5 text-sky-600" />
                  </div>
                </div>
                <div className="p-3 rounded-none bg-slate-50/80 border border-slate-100">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500 block">
                    Transactions
                  </span>
                  <div className="flex items-center justify-between mt-1">
                    <span className="text-2xl font-bold text-slate-900">{impactStats.totalDonations}</span>
                    <Activity className="w-5 h-5 text-amber-600" />
                  </div>
                </div>
              </div>

              <div className="divide-y divide-slate-100 border-t border-slate-100">
                <div className="py-2.5 flex items-center justify-between gap-2 text-xs sm:text-sm">
                  <span className="text-slate-600 font-medium">Delivery Success Rate</span>
                  <div className="flex items-center gap-2">
                    <div className="w-24 h-1.5 bg-slate-100 rounded-none overflow-hidden">
                      <div
                        className="h-full bg-emerald-500 rounded-none"
                        style={{ width: `${stats.successfulDeliveriesRate}%` }}
                      />
                    </div>
                    <span className="font-bold text-slate-900 tabular-nums">
                      {stats.successfulDeliveriesRate}%
                    </span>
                  </div>
                </div>
                <div className="py-2.5 flex items-center justify-between gap-2 text-xs sm:text-sm">
                  <span className="text-slate-600 font-medium flex items-center gap-1.5">
                    <MapIcon className="w-4 h-4 text-indigo-500" />
                    Provinces Monitored
                  </span>
                  <span className="font-semibold text-slate-800">
                    {stats.provincesCount} {stats.provincesCount === 1 ? "Province" : "Provinces"}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Second Content Row: Tabbed Analytics (Left 7 Cols) + Tabbed Community Impact (Right 5 Cols) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Left 7 Columns: Tabbed Trend / Regional Distribution + Coverage Footer */}
          <div className="lg:col-span-7 bg-white rounded-xl border border-slate-100 shadow-sm flex flex-col justify-between">
            <div className="px-5 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BarChart3 className="w-5 h-5 text-teal-600" />
                <h2 className="text-base sm:text-lg font-bold text-slate-900">
                  Donation Impact Analytics
                </h2>
              </div>

              <div className="inline-flex bg-slate-100 p-1 rounded-lg border border-slate-200/70">
                <button
                  type="button"
                  onClick={() => setActiveAnalyticsTab("trend")}
                  className={`px-3 py-1.5 text-xs sm:text-sm font-semibold rounded-md transition-colors cursor-pointer ${
                    activeAnalyticsTab === "trend"
                      ? "bg-white text-teal-700 shadow-xs"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  Donation Trend
                </button>
                <button
                  type="button"
                  onClick={() => setActiveAnalyticsTab("regional")}
                  className={`px-3 py-1.5 text-xs sm:text-sm font-semibold rounded-md transition-colors cursor-pointer ${
                    activeAnalyticsTab === "regional"
                      ? "bg-white text-teal-700 shadow-xs"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  Regional Distribution
                </button>
              </div>
            </div>

            <div className="p-5 flex-1">
              {activeAnalyticsTab === "trend" ? (
                monthlyImpact.length === 0 || monthlyImpact.every((m) => m.value === 0) ? (
                  <div className="h-48 flex flex-col items-center justify-center text-center p-4 bg-slate-50/70 rounded-lg border border-dashed border-slate-200">
                    <BarChart3 className="w-8 h-8 text-slate-300 mb-2" />
                    <p className="font-semibold text-slate-800 text-sm">No Donation Trends Yet</p>
                    <p className="text-xs sm:text-sm text-slate-500 mt-1">
                      Monthly trend bars appear once units are fulfilled.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-6 items-end gap-3 h-48 pt-4">
                    {monthlyImpact.map((month) => {
                      const maxVal = Math.max(...monthlyImpact.map((m) => m.value), 1);
                      const height = Math.max(8, Math.round((month.value / maxVal) * 120));
                      return (
                        <div key={month.label} className="flex flex-col items-center group">
                          <div className="mb-1.5 text-xs font-semibold text-slate-600 group-hover:text-teal-700 transition-colors">
                            {month.value.toLocaleString()}
                          </div>
                          <div
                            className="w-full max-w-[48px] rounded-t-md bg-gradient-to-t from-teal-600 to-emerald-400 group-hover:from-teal-700 group-hover:to-emerald-500 transition-all duration-300"
                            style={{ height: `${height}px` }}
                          />
                          <div className="mt-2 text-xs sm:text-sm font-medium text-slate-600">
                            {month.label}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )
              ) : districtImpact.length === 0 ||
                districtImpact.every((d) => d.received === 0 && d.requested === 0) ? (
                <div className="h-48 flex flex-col items-center justify-center text-center p-4 bg-slate-50/70 rounded-lg border border-dashed border-slate-200">
                  <MapIcon className="w-8 h-8 text-slate-300 mb-2" />
                  <p className="font-semibold text-slate-800 text-sm">No Regional Distribution Data</p>
                  <p className="text-xs sm:text-sm text-slate-500 mt-1">
                    District-level impact appears as donations increase.
                  </p>
                </div>
              ) : (
                <div className="space-y-3 max-h-48 overflow-y-auto pr-1">
                  {districtImpact.map((item) => {
                    const width =
                      item.requested > 0
                        ? Math.min(100, Math.round((item.received / item.requested) * 100))
                        : 0;
                    return (
                      <div key={item.district}>
                        <div className="mb-1 flex items-center justify-between text-xs sm:text-sm">
                          <span className="font-semibold text-slate-700">{item.district}</span>
                          <span className="text-slate-500 text-xs font-medium">
                            {item.received.toLocaleString()} / {item.requested.toLocaleString()} units ({width}%)
                          </span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-500 transition-all duration-500"
                            style={{ width: `${width}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Overall Platform Needs Coverage Compact Footer Bar */}
            <div className="px-5 py-3 bg-slate-50/80 border-t border-slate-100 rounded-b-xl">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-600 whitespace-nowrap">
                    Overall Platform Needs Coverage
                  </span>
                  <span
                    className={`text-sm font-bold ${
                      impactStats.totalReceived > impactStats.totalRequired
                        ? "text-rose-600"
                        : "text-emerald-600"
                    }`}
                  >
                    {coveragePercentage}%
                  </span>
                </div>

                {impactStats.totalRequired > 0 && coverageDenominator > 0 ? (
                  <div className="flex items-center gap-3 flex-1 min-w-[180px] max-w-md">
                    <div className="h-2 w-full rounded-full bg-slate-200 overflow-hidden flex">
                      {impactStats.baseReceived > 0 && (
                        <div
                          className="h-full bg-emerald-500 transition-all duration-700"
                          style={{
                            width: `${(impactStats.baseReceived / coverageDenominator) * 100}%`,
                          }}
                        />
                      )}
                      {impactStats.totalRemaining > 0 && (
                        <div
                          className="h-full bg-slate-300 transition-all duration-700"
                          style={{
                            width: `${(impactStats.totalRemaining / coverageDenominator) * 100}%`,
                          }}
                        />
                      )}
                      {impactStats.totalOverAllocated > 0 && (
                        <div
                          className="h-full bg-rose-500 transition-all duration-700"
                          style={{
                            width: `${(impactStats.totalOverAllocated / coverageDenominator) * 100}%`,
                          }}
                        />
                      )}
                    </div>
                    <span className="text-xs text-slate-600 font-semibold whitespace-nowrap">
                      {impactStats.totalReceived.toLocaleString()}/{impactStats.totalRequired.toLocaleString()}
                    </span>
                  </div>
                ) : (
                  <span className="text-xs sm:text-sm text-slate-400">No requirements registered</span>
                )}
              </div>
            </div>
          </div>

          {/* Right 5 Columns: Tabbed Recent Top Donors / Success Stories */}
          <div className="lg:col-span-5 bg-white rounded-xl border border-slate-100 shadow-sm flex flex-col">
            <div className="px-5 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                <h2 className="text-base sm:text-lg font-bold text-slate-900">
                  Impact & Donors
                </h2>
              </div>

              <div className="inline-flex bg-slate-100 p-1 rounded-lg border border-slate-200/70">
                <button
                  type="button"
                  onClick={() => setActiveImpactTab("donors")}
                  className={`px-3 py-1.5 text-xs sm:text-sm font-semibold rounded-md transition-colors cursor-pointer ${
                    activeImpactTab === "donors"
                      ? "bg-white text-teal-700 shadow-xs"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  Recent Top Donors
                </button>
                <button
                  type="button"
                  onClick={() => setActiveImpactTab("stories")}
                  className={`px-3 py-1.5 text-xs sm:text-sm font-semibold rounded-md transition-colors cursor-pointer ${
                    activeImpactTab === "stories"
                      ? "bg-white text-teal-700 shadow-xs"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  Success Stories
                </button>
              </div>
            </div>

            <div className="p-4 max-h-72 overflow-y-auto flex-1">
              {activeImpactTab === "donors" ? (
                latestSuccessfulDonations.length === 0 ? (
                  <div className="h-48 flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/70 p-4 text-center">
                    <p className="text-xs sm:text-sm font-medium text-slate-500">
                      No fulfilled donations yet.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {latestSuccessfulDonations.map((entry) => (
                      <div
                        key={entry.id}
                        className="py-2.5 px-2 flex items-center justify-between gap-2 hover:bg-slate-50 rounded-lg transition-colors"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold text-slate-900 truncate">
                            {entry.donor_type === "private"
                              ? entry.donor_name || "Private Donor"
                              : entry.organization_name || entry.government_department || "Organization Donor"}
                          </p>
                          <p className="text-xs text-slate-500 truncate mt-0.5">
                            {entry.need_item_detail?.name || `Need #${entry.need_item}`} •{" "}
                            {new Date(entry.created_at).toLocaleDateString()}
                          </p>
                        </div>
                        <span className="px-2.5 py-1 bg-emerald-50 text-emerald-700 border border-emerald-200/70 rounded-none text-xs font-semibold shrink-0">
                          {entry.quantity} units
                        </span>
                      </div>
                    ))}
                  </div>
                )
              ) : stories.length === 0 ? (
                <div className="h-48 flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/70 p-4 text-center">
                  <CheckCircle2 className="w-8 h-8 text-slate-300 mb-2" />
                  <p className="text-sm font-semibold text-slate-800">No Success Stories Yet</p>
                  <p className="text-xs sm:text-sm text-slate-500 mt-1">
                    Success stories populate once needs receive donations.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {stories.map((story) => (
                    <div
                      key={story.title}
                      className="rounded-lg border border-amber-100 bg-gradient-to-r from-amber-50/60 to-white p-3"
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <h4 className="font-semibold text-slate-900 text-sm">{story.title}</h4>
                        <span className="text-xs font-bold text-amber-700">
                          {story.progress}%
                        </span>
                      </div>
                      <p className="text-xs sm:text-sm text-slate-600 leading-snug mb-2">
                        {story.body}
                      </p>
                      <div className="h-2 overflow-hidden rounded-full bg-amber-100">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-amber-500 to-orange-500 transition-all duration-500"
                          style={{ width: `${story.progress}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Platform-Wide Community Issue Reports Table (All Organizations) */}
        <div id="community-issues" className="mt-6">
          <CommunityIssuesTable roleView="ADMIN" />
        </div>
      </div>

      {/* Quick-View Need Modal */}
      {quickViewNeed && (
        <div
          className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-[1200] flex items-center justify-center p-4 animate-fade-in"
          onClick={() => setQuickViewNeed(null)}
        >
          <div
            className="bg-white rounded-xl max-w-md w-full shadow-2xl border border-slate-100 overflow-hidden animate-scale-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {quickViewNeed.name}
                </h3>
                <p className="text-xs sm:text-sm text-slate-500">
                  {quickViewNeed.section_detail?.organization_name}
                  {quickViewNeed.section_detail?.name ? ` • ${quickViewNeed.section_detail.name}` : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setQuickViewNeed(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 rounded-lg transition cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3.5 text-sm">
              {quickViewNeed.description && (
                <p className="text-slate-600 leading-relaxed bg-slate-50 p-3 rounded-lg border border-slate-100">
                  {quickViewNeed.description}
                </p>
              )}
              <div className="grid grid-cols-3 gap-2.5 text-center">
                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                  <span className="text-xs uppercase tracking-wider text-slate-500 font-semibold block">
                    Required
                  </span>
                  <span className="text-base font-bold text-slate-900">
                    {quickViewNeed.quantity_required} {unitLabels[quickViewNeed.unit]}
                  </span>
                </div>
                <div className="p-2.5 rounded-lg bg-emerald-50/70 border border-emerald-100">
                  <span className="text-xs uppercase tracking-wider text-emerald-600 font-semibold block">
                    Confirmed
                  </span>
                  <span className="text-base font-bold text-emerald-700">
                    {quickViewNeed.quantity_confirmed}
                  </span>
                </div>
                <div className="p-2.5 rounded-lg bg-rose-50/70 border border-rose-100">
                  <span className="text-xs uppercase tracking-wider text-rose-600 font-semibold block">
                    Remaining
                  </span>
                  <span className="text-base font-bold text-rose-700">
                    {Math.max(0, quickViewNeed.quantity_required - quickViewNeed.quantity_confirmed)}
                  </span>
                </div>
              </div>
              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setQuickViewNeed(null)}
                  className="px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                >
                  Close
                </button>
                <Link
                  href="/needs?priority=CRITICAL"
                  className="px-3.5 py-2 text-xs sm:text-sm font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg inline-flex items-center gap-1"
                >
                  Manage in Needs <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}

      <BroadcastModal
        isOpen={isBroadcastModalOpen}
        onClose={() => setIsBroadcastModalOpen(false)}
      />
    </div>
  );
}

function CriticalNeedRow({
  need,
  onInspect,
}: {
  need: NeedItem;
  onInspect: () => void;
}) {
  const percent =
    need.quantity_required > 0
      ? Math.min(100, Math.round((need.quantity_confirmed / need.quantity_required) * 100))
      : 0;
  const remaining = Math.max(0, need.quantity_required - need.quantity_confirmed);

  return (
    <div className="py-3 px-3.5 hover:bg-slate-50/90 transition-colors flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 rounded-lg">
      {/* Title & Hospital/Dept Badge */}
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-slate-900 text-sm truncate">
            {need.name}
          </span>
          <span className="inline-flex items-center gap-0.5 px-2 py-0.5 bg-rose-50 text-rose-700 rounded text-xs font-bold uppercase border border-rose-200/70 shrink-0">
            Critical
          </span>
        </div>
        <p className="text-xs sm:text-sm text-slate-500 truncate mt-0.5">
          {need.section_detail?.organization_name}
          {need.section_detail?.name ? ` • ${need.section_detail.name}` : ""}
        </p>
      </div>

      {/* Slim Progress Bar */}
      <div className="flex items-center gap-2 shrink-0 w-36">
        <div className="h-1.5 w-full bg-slate-100 rounded-none overflow-hidden">
          <div
            className="h-full bg-rose-500 rounded-none transition-all duration-700"
            style={{ width: `${percent}%` }}
          />
        </div>
        <span className="text-xs font-semibold text-slate-700 tabular-nums w-9 text-right">
          {percent}%
        </span>
      </div>

      {/* Confirmed vs Needed Pill + Action */}
      <div className="flex items-center gap-2 shrink-0">
        <span className="px-2.5 py-1 rounded-none bg-rose-50 text-rose-700 border border-rose-200/70 text-xs font-semibold whitespace-nowrap">
          {need.quantity_confirmed} / {remaining} left
        </span>
        <button
          type="button"
          onClick={onInspect}
          className="inline-flex items-center gap-1 px-3 py-1 text-xs font-semibold text-teal-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200/70 rounded-lg transition-colors cursor-pointer"
          title="Quick Inspect"
        >
          <Eye className="w-3.5 h-3.5" />
          View
        </button>
      </div>
    </div>
  );
}
