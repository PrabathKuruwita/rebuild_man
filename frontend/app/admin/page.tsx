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
  isNetworkApiError,
  isCurrentlyOffline,
} from "@/lib/api";
import StandardLoader from "@/components/StandardLoader";
import LostConnectionState from "@/components/LostConnectionState";
import LoadErrorState from "@/components/LoadErrorState";
import { useConnectionRecovery } from "@/lib/useNetworkStatus";
import {
  Building2,
  Layers,
  ClipboardList,
  AlertTriangle,
  Users,
  ArrowRight,
  Map as MapIcon,
  Send,
  CheckCircle2,
  BarChart3,
  Inbox,
  HeartHandshake,
  PackageCheck,
  TrendingUp,
  Eye,
} from "lucide-react";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";
import { useTheme } from "@/lib/ThemeContext";
import { useRouter } from "next/navigation";
import Link from "next/link";
import BroadcastModal from "@/components/BroadcastModal";
import ModalCloseButton from "@/components/ModalCloseButton";
import { useEscapeKey } from "@/lib/useEscapeKey";
import { popupProps } from "@/lib/popup";

export default function AdminDashboard() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const { theme } = useTheme();
  const isDark = theme === "dark";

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
  const [stories, setStories] = useState<
    {
      id: number;
      title: string;
      body: string;
      progress: number;
      dateLabel: string;
    }[]
  >([]);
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
  const [networkError, setNetworkError] = useState(false);
  const [retryTick, setRetryTick] = useState(0);
  const [error, setError] = useState("");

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
    const fetchDashboardData = async (silent = false) => {
      if (authLoading || !user || user.role !== "ADMIN") return;
      if (silent && isCurrentlyOffline()) return;

      const token = typeof window !== "undefined" ? localStorage.getItem("accessToken") : null;
      const refreshToken = typeof window !== "undefined" ? localStorage.getItem("refreshToken") : null;
      if (!token && !refreshToken) return;

      try {
        if (!silent) {
          setIsLoading(true);
        }
        const [orgs, sections, allNeeds, allDonations, allDonors] =
          await Promise.all([
            getOrganizations(),
            getSections(),
            getNeeds(),
            getDonations(),
            getDonors(),
          ]);
        // Cleared only now, so a background refresh cannot briefly show an empty page
        setError("");
        setNetworkError(false);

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
          .sort(
            (a, b) =>
              b.received - a.received ||
              a.district.localeCompare(b.district),
          );
        setDistrictImpact(district);

        // 3. Impact Stories (dynamically derived from real needs & latest FULFILLED donations)
        const lastFulfilledByNeed = new Map<number, number>();
        const donorTypesByNeed = new Map<number, Set<string>>();
        for (const donation of successfulDonations) {
          const ts = new Date(donation.created_at).getTime();
          const prevTs = lastFulfilledByNeed.get(donation.need_item) || 0;
          if (!Number.isNaN(ts) && ts > prevTs) {
            lastFulfilledByNeed.set(donation.need_item, ts);
          }
          const types = donorTypesByNeed.get(donation.need_item) || new Set<string>();
          if (donation.donor_type) {
            types.add(donation.donor_type);
          }
          donorTypesByNeed.set(donation.need_item, types);
        }

        const topNeeds = allNeeds
          .filter((n) => n.quantity_required > 0 && n.quantity_received > 0)
          .map((n) => {
            const progress = Math.round(
              (n.quantity_received / n.quantity_required) * 100,
            );
            const fallbackTs = new Date(n.created_at).getTime();
            const lastFulfilledAt =
              lastFulfilledByNeed.get(n.id) ||
              (Number.isNaN(fallbackTs) ? 0 : fallbackTs);
            const types = donorTypesByNeed.get(n.id);
            const hasPrivate = types?.has("private") ?? false;
            const hasOrg = types?.has("organization") ?? false;
            const sourceText =
              hasPrivate && hasOrg
                ? "community and institutional donations"
                : hasOrg
                  ? "institutional donations"
                  : "community donations";
            return {
              id: n.id,
              name: n.name,
              progress,
              received: n.quantity_received,
              required: n.quantity_required,
              orgName: n.section_detail?.organization_name || "the community",
              lastFulfilledAt,
              sourceText,
            };
          })
          .sort((a, b) => {
            // Prioritize completed (>=100%) needs first, then newest fulfillment activity, then highest progress
            const aDone = a.progress >= 100 ? 1 : 0;
            const bDone = b.progress >= 100 ? 1 : 0;
            if (bDone !== aDone) return bDone - aDone;
            if (b.lastFulfilledAt !== a.lastFulfilledAt) {
              return b.lastFulfilledAt - a.lastFulfilledAt;
            }
            return b.progress - a.progress;
          })
          .slice(0, 5);

        const storiesList = topNeeds.map((item) => ({
          id: item.id,
          title: item.name,
          body: `${item.received.toLocaleString()}/${item.required.toLocaleString()} units fulfilled for ${item.orgName} through ${item.sourceText}.`,
          progress: item.progress,
          dateLabel:
            item.lastFulfilledAt > 0
              ? new Date(item.lastFulfilledAt).toLocaleDateString()
              : "",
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
        if (!silent) {
          if (isNetworkApiError(err)) {
            setNetworkError(true);
          }
          setError(
            err instanceof Error ? err.message : "Failed to fetch dashboard data",
          );
          console.error("Dashboard error:", err);
        }
      } finally {
        if (!silent) {
          setIsLoading(false);
        }
      }
    };

    void fetchDashboardData(false);

    // Periodically refresh live stats & success stories while tab is visible and online
    const interval = setInterval(() => {
      if (
        typeof document !== "undefined" &&
        document.visibilityState === "visible" &&
        !isCurrentlyOffline()
      ) {
        void fetchDashboardData(true);
      }
    }, 30000);

    return () => clearInterval(interval);
  }, [user, authLoading, retryTick]);

  useConnectionRecovery(() => {
    setRetryTick((t) => t + 1);
  });

  useEscapeKey(quickViewNeed !== null, () => setQuickViewNeed(null));

  if (authLoading || isLoading) {
    return <StandardLoader />;
  }

  if (networkError) {
    return (
      <LostConnectionState
        variant="page"
        onRetry={() => setRetryTick((t) => t + 1)}
      />
    );
  }

  if (error) {
    return (
      <LoadErrorState
        message={error}
        onRetry={() => setRetryTick((t) => t + 1)}
      />
    );
  }

  const coverageDenominator =
    impactStats.baseReceived + impactStats.totalRemaining + impactStats.totalOverAllocated;
  const coveragePercentage =
    impactStats.totalRequired > 0
      ? Math.round((impactStats.totalReceived / impactStats.totalRequired) * 100)
      : 0;

  return (
    <div className="admin-flat min-h-screen bg-slate-50 pb-10 font-sans">
      {/* Enterprise Page Header */}
      <div className="bg-white border-b border-slate-200 px-5 sm:px-6 lg:px-8 py-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
                Admin Dashboard
              </h1>
              <span className="text-xs font-medium px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 border border-slate-200">
                System Admin
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              Platform-wide overview of registered facilities, hospital needs, and fulfillment activity.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {stats.criticalNeeds > 0 && (
              <Link
                href="/needs?priority=CRITICAL"
                className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-semibold leading-none whitespace-nowrap transition-colors"
              >
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>{stats.unfulfilledCriticalNeeds} Critical Needs</span>
                <ArrowRight className="w-3.5 h-3.5 shrink-0" />
              </Link>
            )}
            <button
              type="button"
              onClick={() => setIsBroadcastModalOpen(true)}
              className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 bg-primary hover:bg-teal-700 text-white text-xs font-semibold leading-none whitespace-nowrap rounded-lg transition-colors cursor-pointer"
            >
              <Send className="w-3.5 h-3.5 shrink-0" />
              <span>Broadcast Notification</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Workspace Container */}
      <div className="w-full px-5 sm:px-6 lg:px-8 py-6 space-y-6">
        {/* Structured KPI Section */}
        <div className="space-y-4">
          {/* Row A: 4 Primary Operational KPIs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col justify-between">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Total Needs
                </span>
                <span className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 border border-blue-200/70 flex items-center justify-center shrink-0">
                  <ClipboardList className="w-4 h-4" />
                </span>
              </div>
              <div className="mt-2">
                <div className="text-2xl font-bold text-slate-900 tracking-tight tabular-nums">
                  {stats.totalNeeds.toLocaleString()}
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  {stats.activeNeeds.toLocaleString()} active
                </p>
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col justify-between">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Supplies Delivered
                </span>
                <span className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 border border-emerald-200/70 flex items-center justify-center shrink-0">
                  <PackageCheck className="w-4 h-4" />
                </span>
              </div>
              <div className="mt-2">
                <div className="text-2xl font-bold text-slate-900 tracking-tight tabular-nums">
                  {impactStats.totalReceived.toLocaleString()}
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  of {impactStats.totalRequired.toLocaleString()} units
                </p>
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Fulfillment Rate
                  </span>
                  <span className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 border border-amber-200/70 flex items-center justify-center shrink-0">
                    <TrendingUp className="w-4 h-4" />
                  </span>
                </div>
                <div className="mt-2">
                  <div className="text-2xl font-bold text-slate-900 tracking-tight tabular-nums">
                    {impactStats.fulfillmentRate}%
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    {impactStats.fulfilledNeedsCount}/{impactStats.totalNeedsCount} needs
                  </p>
                </div>
              </div>
              <div className="mt-3 h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="h-full bg-primary rounded-full"
                  style={{ width: `${Math.min(100, impactStats.fulfillmentRate)}%` }}
                />
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col justify-between">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Total Pledges
                </span>
                <span className="w-8 h-8 rounded-lg bg-rose-50 text-rose-600 border border-rose-200/70 flex items-center justify-center shrink-0">
                  <HeartHandshake className="w-4 h-4" />
                </span>
              </div>
              <div className="mt-2">
                <div className="text-2xl font-bold text-slate-900 tracking-tight tabular-nums">
                  {impactStats.totalDonations.toLocaleString()}
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  {impactStats.totalSuccessfulDonations.toLocaleString()} fulfilled
                </p>
              </div>
            </div>
          </div>

          {/* Row B: 3 Infrastructure & Network Metrics Strip */}
          <div className="bg-white rounded-xl border border-slate-200 grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
            <div className="px-5 py-3.5 flex items-center justify-between gap-3">
              <div>
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 block">
                  Organizations
                </span>
                <div className="flex items-baseline gap-2 mt-0.5">
                  <span className="text-lg font-bold text-slate-900 tabular-nums">
                    {stats.organizations.toLocaleString()}
                  </span>
                  <span className="text-xs text-slate-500">Registered facilities</span>
                </div>
              </div>
              <span className="w-8 h-8 rounded-lg bg-cyan-50 text-cyan-600 border border-cyan-200/70 flex items-center justify-center shrink-0">
                <Building2 className="w-4 h-4" />
              </span>
            </div>

            <div className="px-5 py-3.5 flex items-center justify-between gap-3">
              <div>
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 block">
                  Sections
                </span>
                <div className="flex items-baseline gap-2 mt-0.5">
                  <span className="text-lg font-bold text-slate-900 tabular-nums">
                    {stats.sections.toLocaleString()}
                  </span>
                  <span className="text-xs text-slate-500">Departments tracked</span>
                </div>
              </div>
              <span className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 border border-indigo-200/70 flex items-center justify-center shrink-0">
                <Layers className="w-4 h-4" />
              </span>
            </div>

            <div className="px-5 py-3.5 flex items-center justify-between gap-3">
              <div>
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 block">
                  Active Donors
                </span>
                <div className="flex items-baseline gap-2 mt-0.5">
                  <span className="text-lg font-bold text-slate-900 tabular-nums">
                    {impactStats.uniqueDonors.toLocaleString()}
                  </span>
                  <span className="text-xs text-slate-500">
                    Across {impactStats.totalOrganizations} orgs
                  </span>
                </div>
              </div>
              <span className="w-8 h-8 rounded-lg bg-violet-50 text-violet-600 border border-violet-200/70 flex items-center justify-center shrink-0">
                <Users className="w-4 h-4" />
              </span>
            </div>
          </div>
        </div>

        {/* First Content Row: Critical Needs List (8 Cols) + Network Activity Overview (4 Cols) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Critical Needs List */}
          <div className="lg:col-span-8 bg-white rounded-xl border border-slate-200 flex flex-col">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 flex-wrap">
                <h2 className="text-sm font-semibold text-slate-900">
                  Critical Needs Requiring Attention
                </h2>
                <span
                  className={`text-xs font-medium px-2 py-0.5 rounded-md border ${
                    stats.unfulfilledCriticalNeeds > 0
                      ? "bg-rose-50 text-rose-700 border-rose-200"
                      : "bg-slate-100 text-slate-600 border-slate-200"
                  }`}
                >
                  {stats.unfulfilledCriticalNeeds} remaining
                </span>
              </div>
              <Link
                href="/needs?priority=CRITICAL"
                className="text-xs font-semibold text-primary hover:text-teal-700 flex items-center gap-1 shrink-0"
              >
                View all ({stats.unfulfilledCriticalNeeds})
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {criticalNeeds.length > 0 && (
              <div className="hidden sm:grid sm:grid-cols-12 gap-3 px-5 py-2 bg-slate-50 border-b border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-400">
                <div className="sm:col-span-5">Need &amp; Facility</div>
                <div className="sm:col-span-3">Fulfillment</div>
                <div className="sm:col-span-2">Remaining</div>
                <div className="sm:col-span-2 text-right">Action</div>
              </div>
            )}

            <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 flex-1">
              {criticalNeeds.length === 0 ? (
                <div className="py-10 px-4 flex flex-col items-center justify-center text-center">
                  <Inbox className="w-7 h-7 text-slate-300 mb-2" />
                  <h4 className="font-semibold text-slate-800 text-sm">
                    No Critical Needs Reported
                  </h4>
                  <p className="text-xs text-slate-500 mt-1">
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
          <div className="lg:col-span-4 bg-white rounded-xl border border-slate-200 flex flex-col justify-between">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">
                Network Activity
              </h2>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                Live sync
              </span>
            </div>

            <div className="p-5 space-y-4 flex-1 flex flex-col justify-between">
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 block">
                    Total Donors
                  </span>
                  <div className="flex items-center justify-between mt-1.5">
                    <span className="text-xl font-bold text-slate-900 tabular-nums">
                      {stats.activeDonors.toLocaleString()}
                    </span>
                    <span className="w-8 h-8 rounded-lg bg-sky-50 text-sky-600 border border-sky-200/70 flex items-center justify-center shrink-0">
                      <Users className="w-4 h-4" />
                    </span>
                  </div>
                </div>
                <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 block">
                    Transactions
                  </span>
                  <div className="flex items-center justify-between mt-1.5">
                    <span className="text-xl font-bold text-slate-900 tabular-nums">
                      {impactStats.totalDonations.toLocaleString()}
                    </span>
                    <span className="w-8 h-8 rounded-lg bg-orange-50 text-orange-600 border border-orange-200/70 flex items-center justify-center shrink-0">
                      <HeartHandshake className="w-4 h-4" />
                    </span>
                  </div>
                </div>
              </div>

              <div className="divide-y divide-slate-100 border-t border-slate-200 pt-1">
                <div className="py-2.5 flex items-center justify-between gap-2 text-xs">
                  <span className="text-slate-600 font-medium">Delivery Success Rate</span>
                  <div className="flex items-center gap-2">
                    <div className="w-24 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-primary rounded-full"
                        style={{ width: `${stats.successfulDeliveriesRate}%` }}
                      />
                    </div>
                    <span className="font-semibold text-slate-900 tabular-nums">
                      {stats.successfulDeliveriesRate}%
                    </span>
                  </div>
                </div>
                <div className="py-2.5 flex items-center justify-between gap-2 text-xs">
                  <span className="text-slate-600 font-medium flex items-center gap-1.5">
                    <span className="w-6 h-6 rounded-md bg-teal-50 text-teal-600 border border-teal-200/70 flex items-center justify-center shrink-0">
                      <MapIcon className="w-3.5 h-3.5" />
                    </span>
                    Provinces Monitored
                  </span>
                  <span className="font-semibold text-slate-800 tabular-nums">
                    {stats.provincesCount} {stats.provincesCount === 1 ? "Province" : "Provinces"}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Second Content Row: Tabbed Analytics (Left 7 Cols) + Tabbed Community Impact (Right 5 Cols) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left 7 Columns: Tabbed Trend / Regional Distribution + Coverage Footer */}
          <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 flex flex-col justify-between">
            <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900">
                Donation Impact Analytics
              </h2>

              <div className="inline-flex bg-slate-100 p-0.5 rounded-lg border border-slate-200 shrink-0 whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => setActiveAnalyticsTab("trend")}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    activeAnalyticsTab === "trend"
                      ? "bg-white text-slate-900 shadow-2xs"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  Donation Trend
                </button>
                <button
                  type="button"
                  onClick={() => setActiveAnalyticsTab("regional")}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    activeAnalyticsTab === "regional"
                      ? "bg-white text-slate-900 shadow-2xs"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  Regional Distribution
                </button>
              </div>
            </div>

            <div className="p-5 flex-1 flex flex-col">
              <div className="flex-1 min-h-[256px] flex flex-col">
              {activeAnalyticsTab === "trend" ? (
                monthlyImpact.length === 0 || monthlyImpact.every((m) => m.value === 0) ? (
                  <div className="flex-1 min-h-[256px] flex flex-col items-center justify-center text-center p-4 bg-slate-50 rounded-lg border border-dashed border-slate-200">
                    <BarChart3 className="w-7 h-7 text-slate-300 mb-2" />
                    <p className="font-semibold text-slate-800 text-sm">No Donation Trends Yet</p>
                    <p className="text-xs text-slate-500 mt-1">
                      Monthly trend bars appear once units are fulfilled.
                    </p>
                  </div>
                ) : (
                  <div className="flex-1 min-h-[256px] w-full">
                    <ResponsiveContainer width="100%" height="100%" minWidth={1} minHeight={256}>
                      <LineChart
                        data={monthlyImpact}
                        margin={{ top: 10, right: 16, left: 10, bottom: 20 }}
                      >
                        <CartesianGrid
                          vertical={false}
                          stroke={isDark ? "#1e293b" : "#e2e8f0"}
                        />
                        <XAxis
                          dataKey="label"
                          axisLine={{
                            stroke: isDark ? "#475569" : "#94a3b8",
                            strokeWidth: 1.25,
                          }}
                          tickLine={false}
                          tick={{
                            fill: isDark ? "#94a3b8" : "#64748b",
                            fontSize: 11,
                          }}
                          dy={6}
                          label={{
                            value: "Month",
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
                          axisLine={{
                            stroke: isDark ? "#475569" : "#94a3b8",
                            strokeWidth: 1.25,
                          }}
                          tickLine={false}
                          tick={{
                            fill: isDark ? "#94a3b8" : "#64748b",
                            fontSize: 11,
                          }}
                          label={{
                            value: "Units",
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
                          cursor={{
                            stroke: isDark ? "#334155" : "#cbd5e1",
                            strokeWidth: 1,
                            strokeDasharray: "4 4",
                          }}
                          contentStyle={{
                            backgroundColor: isDark ? "#0f172a" : "#ffffff",
                            borderColor: isDark ? "#1e293b" : "#e2e8f0",
                            borderRadius: "8px",
                            boxShadow: "none",
                            fontSize: "12px",
                            color: isDark ? "#f8fafc" : "#0f172a",
                          }}
                          formatter={(val: unknown) => [
                            `${Number(val ?? 0).toLocaleString()} units`,
                            "Fulfilled",
                          ]}
                        />
                        <Line
                          type="linear"
                          dataKey="value"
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
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                )
              ) : districtImpact.length === 0 ||
                districtImpact.every((d) => d.received === 0 && d.requested === 0) ? (
                <div className="flex-1 min-h-[256px] flex flex-col items-center justify-center text-center p-4 bg-slate-50 rounded-lg border border-dashed border-slate-200">
                  <MapIcon className="w-7 h-7 text-slate-300 mb-2" />
                  <p className="font-semibold text-slate-800 text-sm">No Regional Distribution Data</p>
                  <p className="text-xs text-slate-500 mt-1">
                    District-level impact appears as donations increase.
                  </p>
                </div>
              ) : (
                <div className="flex-1 min-h-[256px] max-h-[300px] overflow-y-auto pr-2">
                  <div
                    className={`grid grid-cols-1 gap-y-3.5 ${
                      districtImpact.length > 6 ? "md:grid-cols-2 md:gap-x-6" : ""
                    }`}
                  >
                    {districtImpact.map((item) => {
                      const actualPercent =
                        item.requested > 0
                          ? Math.round((item.received / item.requested) * 100)
                          : 0;
                      const barWidth = Math.min(100, actualPercent);
                      return (
                        <div key={item.district} className="min-w-0">
                          <div className="mb-1 flex items-center justify-between gap-2 text-xs">
                            <span
                              className="font-medium text-slate-700 truncate"
                              title={item.district}
                            >
                              {item.district}
                            </span>
                            <span className="text-slate-500 font-medium tabular-nums whitespace-nowrap shrink-0">
                              {item.received.toLocaleString()} / {item.requested.toLocaleString()} units ({actualPercent}%)
                            </span>
                          </div>
                          <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                            <div
                              className="h-full rounded-full bg-primary"
                              style={{ width: `${barWidth}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
              </div>
            </div>

            {/* Overall Platform Needs Coverage Compact Footer Bar */}
            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 rounded-b-xl">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 whitespace-nowrap">
                    Overall Platform Needs Coverage
                  </span>
                  <span
                    className={`text-xs font-bold tabular-nums ${
                      impactStats.totalReceived > impactStats.totalRequired
                        ? "text-rose-700"
                        : "text-slate-900"
                    }`}
                  >
                    {coveragePercentage}%
                  </span>
                </div>

                {impactStats.totalRequired > 0 && coverageDenominator > 0 ? (
                  <div className="flex items-center gap-3 flex-1 min-w-[180px] max-w-md">
                    <div className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden flex">
                      {impactStats.baseReceived > 0 && (
                        <div
                          className="h-full bg-primary"
                          style={{
                            width: `${(impactStats.baseReceived / coverageDenominator) * 100}%`,
                          }}
                        />
                      )}
                      {impactStats.totalRemaining > 0 && (
                        <div
                          className="h-full bg-slate-200"
                          style={{
                            width: `${(impactStats.totalRemaining / coverageDenominator) * 100}%`,
                          }}
                        />
                      )}
                      {impactStats.totalOverAllocated > 0 && (
                        <div
                          className="h-full bg-rose-500"
                          style={{
                            width: `${(impactStats.totalOverAllocated / coverageDenominator) * 100}%`,
                          }}
                        />
                      )}
                    </div>
                    <span className="text-xs text-slate-600 font-semibold whitespace-nowrap tabular-nums">
                      {impactStats.totalReceived.toLocaleString()} / {impactStats.totalRequired.toLocaleString()}
                    </span>
                  </div>
                ) : (
                  <span className="text-xs text-slate-400">No requirements registered</span>
                )}
              </div>
            </div>
          </div>

          {/* Right 5 Columns: Tabbed Recent Top Donors / Success Stories */}
          <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200 flex flex-col">
            <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900">
                Impact &amp; Donors
              </h2>

              <div className="inline-flex bg-slate-100 p-0.5 rounded-lg border border-slate-200 shrink-0 whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => setActiveImpactTab("donors")}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    activeImpactTab === "donors"
                      ? "bg-white text-slate-900 shadow-2xs"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  Recent Top Donors
                </button>
                <button
                  type="button"
                  onClick={() => setActiveImpactTab("stories")}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    activeImpactTab === "stories"
                      ? "bg-white text-slate-900 shadow-2xs"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  Success Stories
                </button>
              </div>
            </div>

            <div className="p-4 h-72 overflow-y-auto flex-1">
              {activeImpactTab === "donors" ? (
                latestSuccessfulDonations.length === 0 ? (
                  <div className="h-48 flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50 p-4 text-center">
                    <p className="text-xs font-medium text-slate-500">
                      No fulfilled donations yet.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {latestSuccessfulDonations.map((entry) => {
                      const displayName =
                        entry.donor_type === "private"
                          ? entry.donor_name || "Private Donor"
                          : entry.organization_name || entry.government_department || "Organization Donor";
                      const initial = displayName.charAt(0).toUpperCase() || "D";

                      return (
                        <div
                          key={entry.id}
                          className="py-2.5 px-2 flex items-center justify-between gap-3 hover:bg-slate-50 rounded-lg transition-colors"
                        >
                          <div className="flex items-center gap-3 min-w-0 flex-1">
                            <span className="w-8 h-8 rounded-full bg-slate-100 border border-slate-200 text-slate-600 text-xs font-semibold flex items-center justify-center shrink-0">
                              {initial}
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-semibold text-slate-900 truncate">
                                {displayName}
                              </p>
                              <p className="text-xs text-slate-500 truncate mt-0.5">
                                {entry.need_item_detail?.name || `Need #${entry.need_item}`} •{" "}
                                {new Date(entry.created_at).toLocaleDateString()}
                              </p>
                            </div>
                          </div>
                          <span className="px-2 py-0.5 bg-slate-100 text-slate-700 border border-slate-200 rounded-md text-xs font-semibold shrink-0 tabular-nums">
                            {entry.quantity} units
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )
              ) : stories.length === 0 ? (
                <div className="h-48 flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50 p-4 text-center">
                  <CheckCircle2 className="w-7 h-7 text-slate-300 mb-2" />
                  <p className="text-sm font-semibold text-slate-800">No Success Stories Yet</p>
                  <p className="text-xs text-slate-500 mt-1">
                    Success stories populate once needs receive donations.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {stories.map((story) => (
                    <div
                      key={story.id}
                      className="rounded-lg border border-slate-200 bg-slate-50 p-3.5"
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <h4 className="font-semibold text-slate-900 text-sm truncate">
                          {story.title}
                        </h4>
                        <span className="text-xs font-semibold text-slate-700 tabular-nums shrink-0">
                          {story.progress}%
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 leading-snug mb-2">
                        {story.body}
                      </p>
                      <div className="h-1.5 overflow-hidden rounded-full bg-slate-200">
                        <div
                          className="h-full rounded-full bg-primary"
                          style={{ width: `${Math.min(100, story.progress)}%` }}
                        />
                      </div>
                      {story.dateLabel && (
                        <p className="text-xs text-slate-400 mt-1.5 tabular-nums">
                          Latest fulfillment: {story.dateLabel}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Quick-View Need Modal */}
      {quickViewNeed && (
        <div
          className="fixed inset-0 bg-slate-900/50 z-[1200] flex items-center justify-center p-4"
          onClick={() => setQuickViewNeed(null)}
        >
          <div
            {...popupProps(quickViewNeed.name)}
            className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  {quickViewNeed.name}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {quickViewNeed.section_detail?.organization_name}
                  {quickViewNeed.section_detail?.name ? ` • ${quickViewNeed.section_detail.name}` : ""}
                </p>
              </div>
              <ModalCloseButton onClick={() => setQuickViewNeed(null)} />
            </div>
            <div className="p-5 space-y-4 text-sm">
              {quickViewNeed.description && (
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed bg-slate-50 p-3 rounded-lg border border-slate-200">
                  {quickViewNeed.description}
                </p>
              )}
              <div className="grid grid-cols-3 gap-2.5 text-center">
                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                  <span className="text-xs uppercase tracking-wider text-slate-500 font-semibold block">
                    Required
                  </span>
                  <span className="text-sm font-bold text-slate-900 tabular-nums mt-0.5 block">
                    {quickViewNeed.quantity_required} {unitLabels[quickViewNeed.unit]}
                  </span>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                  <span className="text-xs uppercase tracking-wider text-slate-500 font-semibold block">
                    Confirmed
                  </span>
                  <span className="text-sm font-bold text-slate-900 tabular-nums mt-0.5 block">
                    {quickViewNeed.quantity_confirmed}
                  </span>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                  <span className="text-xs uppercase tracking-wider text-slate-500 font-semibold block">
                    Remaining
                  </span>
                  <span className="text-sm font-bold text-rose-700 tabular-nums mt-0.5 block">
                    {Math.max(0, quickViewNeed.quantity_required - quickViewNeed.quantity_confirmed)}
                  </span>
                </div>
              </div>
              <div className="pt-1 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setQuickViewNeed(null)}
                  className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg transition-colors cursor-pointer"
                >
                  Close
                </button>
                <Link
                  href="/needs?priority=CRITICAL"
                  className="h-9 px-3.5 text-xs font-semibold leading-none whitespace-nowrap text-white bg-primary hover:bg-teal-700 rounded-lg inline-flex items-center justify-center gap-1.5 transition-colors"
                >
                  Manage in Needs <ArrowRight className="w-3.5 h-3.5" />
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
      ? Math.round((need.quantity_confirmed / need.quantity_required) * 100)
      : 0;
  const remaining = Math.max(0, need.quantity_required - need.quantity_confirmed);

  return (
    <div className="grid grid-cols-1 sm:grid-cols-12 items-center gap-3 px-5 py-3.5 hover:bg-slate-50 transition-colors">
      {/* Title & Facility */}
      <div className="sm:col-span-5 min-w-0">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-slate-900 text-sm truncate">
            {need.name}
          </span>
          <span className="inline-flex items-center px-1.5 py-0.5 bg-rose-50 text-rose-700 rounded text-xs font-semibold uppercase border border-rose-200 shrink-0">
            Critical
          </span>
        </div>
        <p className="text-xs text-slate-500 truncate mt-0.5">
          {need.section_detail?.organization_name}
          {need.section_detail?.name ? ` • ${need.section_detail.name}` : ""}
        </p>
      </div>

      {/* Slim Progress Bar */}
      <div className="sm:col-span-3 flex items-center gap-2">
        <div className="h-1.5 flex-1 bg-slate-100 rounded-full overflow-hidden">
          <div
            className="h-full bg-rose-500 rounded-full"
            style={{ width: `${Math.min(100, percent)}%` }}
          />
        </div>
        <span className="text-xs font-medium text-slate-600 tabular-nums min-w-[2.5rem] text-right shrink-0">
          {percent}%
        </span>
      </div>

      {/* Remaining Text */}
      <div className="sm:col-span-2">
        <span className="text-xs font-medium text-slate-600 tabular-nums whitespace-nowrap">
          {need.quantity_confirmed} / {remaining} left
        </span>
      </div>

      {/* Action */}
      <div className="sm:col-span-2 flex sm:justify-end">
        <button
          type="button"
          onClick={onInspect}
          className="inline-flex items-center justify-center gap-1.5 h-8 px-2.5 text-xs font-medium leading-none whitespace-nowrap text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg transition-colors cursor-pointer"
          title="Quick Inspect"
        >
          <Eye className="w-3.5 h-3.5 text-slate-500" />
          View
        </button>
      </div>
    </div>
  );
}
