"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/lib/AuthContext";
import {
  Organization,
  getOrganizations,
  NeedItem,
  getNeeds,
  Donation,
  getDonations,
  unitLabels,
} from "@/lib/api";
import LoadingSpinner from "@/components/LoadingSpinner";
import AnalyticsView from "@/components/AnalyticsView";
import OrgLobbyMap from "@/components/OrgLobbyMap";
import CommunityIssuesTable from "@/components/CommunityIssuesTable";
import {
  Building2,
  Layers,
  ClipboardList,
  AlertTriangle,
  HeartHandshake,
  FileText,
  Inbox,
  TrendingUp,
  ArrowRight,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import Link from "next/link";

interface SectionMetric {
  label: string;
  value: number;
  total: number;
  percentage: number;
  status: "success" | "critical" | "warning";
}

interface ChartDataPoint {
  name: string;
  donations: number;
  confirmed: number;
  fulfilled: number;
}

export default function OrgAdminDashboard() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();

  const [organization, setOrganization] = useState<Organization | null>(null);
  const [quickViewNeed, setQuickViewNeed] = useState<NeedItem | null>(null);
  const [stats, setStats] = useState({
    sections: 0,
    totalNeeds: 0,
    criticalNeeds: 0,
    donations: 0,
    successfulDonationsThisMonth: 0,
  });
  const [analytics, setAnalytics] = useState({
    fulfillmentRate: 0,
    monthlyGrowth: 0,
    donationRate: 0,
    sectionMetrics: [] as SectionMetric[],
    monthlyData: [] as ChartDataPoint[],
    yearlyData: [] as ChartDataPoint[],
    volumeTrendData: [] as { month: string; donations: number; fulfilled: number }[],
  });
  const [criticalNeeds, setCriticalNeeds] = useState<NeedItem[]>([]);
  const [orgNeeds, setOrgNeeds] = useState<NeedItem[]>([]);
  const [orgDonations, setOrgDonations] = useState<Donation[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [, setError] = useState("");

  useEffect(() => {
    if (!authLoading && user?.role !== "ORG_ADMIN") {
      router.push("/");
    }
  }, [user, authLoading, router]);

  useEffect(() => {
    if (!quickViewNeed) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setQuickViewNeed(null);
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [quickViewNeed]);

  useEffect(() => {
    const fetchDashboardData = async () => {
      if (!user || user.role !== "ORG_ADMIN") return;

      try {
        setIsLoading(true);
        setError("");

        const orgs = await getOrganizations();
        if (orgs.length === 0) {
          setIsLoading(false);
          return;
        }

        const userOrgId = (user as unknown as { organization?: number })?.organization;
        const myOrg = userOrgId
          ? (orgs.find((o) => o.id === userOrgId) || orgs[0])
          : orgs[0];
        setOrganization(myOrg);

        const allNeeds = await getNeeds();
        const myNeeds = allNeeds.filter(
          (n) => n.section_detail?.organization === myOrg.id,
        );
        const critical = myNeeds
          .filter((n) => n.priority === "CRITICAL")
          .sort(
            (a, b) =>
              new Date(b.created_at || 0).getTime() -
              new Date(a.created_at || 0).getTime(),
          );

        const unfulfilledCritical = critical.filter(
          (n) => n.quantity_confirmed < n.quantity_required,
        );

        const allDonations = await getDonations();
        const myDonations = allDonations.filter(
          (d) =>
            d.status === "FULFILLED" &&
            d.need_item_detail?.id &&
            myNeeds.some((n) => n.id === d.need_item),
        );

        // Time-based data for Graphs
        const months = [
          "Jan",
          "Feb",
          "Mar",
          "Apr",
          "May",
          "Jun",
          "Jul",
          "Aug",
          "Sep",
          "Oct",
          "Nov",
          "Dec",
        ];
        const currentDate = new Date();
        const currentMonth = currentDate.getMonth();
        const currentYear = currentDate.getFullYear();

        // Analytics Calculations
        const totalRequired = myNeeds.reduce(
          (sum, n) => sum + n.quantity_required,
          0,
        );
        const baseReceived = myNeeds.reduce(
          (sum, n) => sum + Math.min(n.quantity_received, n.quantity_required),
          0,
        );
        const totalReceived = myNeeds.reduce(
          (sum, n) => sum + n.quantity_received,
          0,
        );
        const fulfillmentRate =
          totalRequired > 0
            ? Math.min(100, Math.round((baseReceived / totalRequired) * 100))
            : 0;

        const thisMonthDonations = myDonations.filter((d) => {
          if (!d.created_at) return false;
          const dDate = new Date(d.created_at);
          return (
            dDate.getMonth() === currentMonth &&
            dDate.getFullYear() === currentYear
          );
        });
        const receivedThisMonth = Math.min(
          totalReceived,
          thisMonthDonations.reduce((sum, d) => sum + d.quantity, 0),
        );
        const receivedLastMonthTotal = totalReceived - receivedThisMonth;
        const lastMonthFulfillmentRate =
          totalRequired > 0
            ? Math.round((receivedLastMonthTotal / totalRequired) * 100)
            : 0;
        const monthlyGrowth = fulfillmentRate - lastMonthFulfillmentRate;

        const orgDonations = allDonations.filter((d) =>
          myNeeds.some((n) => n.id === d.need_item),
        );
        const needsWithAnyDonation = myNeeds.filter((n) =>
          orgDonations.some((d) => d.need_item === n.id),
        ).length;
        const donationRate =
          myNeeds.length > 0
            ? Math.round((needsWithAnyDonation / myNeeds.length) * 100)
            : 0;

        // Section Metrics
        const sectionMetrics: SectionMetric[] = (myOrg.sections || []).map(
          (section): SectionMetric => {
            const sectionNeeds = myNeeds.filter(
              (n) => n.section === section.id,
            );
            const received = sectionNeeds.reduce(
              (sum, n) => sum + n.quantity_received,
              0,
            );
            const required = sectionNeeds.reduce(
              (sum, n) => sum + n.quantity_required,
              0,
            );
            const percentage =
              required > 0 ? Math.round((received / required) * 100) : 0;

            return {
              label: section.name,
              value: received,
              total: required,
              percentage,
              status:
                percentage > 80
                  ? "success"
                  : percentage < 30
                    ? ("critical" as const)
                    : ("warning" as const),
            };
          },
        );

        const last6Months = [];
        for (let i = 5; i >= 0; i--) {
          const d = new Date(currentYear, currentMonth - i, 1);
          last6Months.push({
            name: months[d.getMonth()],
            month: d.getMonth(),
            year: d.getFullYear(),
          });
        }

        const monthlyData = last6Months.map((m) => {
          const monthDonations = orgDonations.filter((d) => {
            if (!d.created_at) return false;
            const dDate = new Date(d.created_at);
            return (
              dDate.getMonth() === m.month && dDate.getFullYear() === m.year
            );
          });
          const confirmedMonthDonations = monthDonations.filter(
            (d) => d.status === "CONFIRMED" || d.status === "FULFILLED",
          );
          const fulfilledMonthDonations = monthDonations.filter(
            (d) => d.status === "FULFILLED",
          );
          return {
            name: m.name,
            donations: monthDonations.length,
            confirmed: confirmedMonthDonations.length,
            fulfilled: fulfilledMonthDonations.length,
          };
        });

        // Volume trend data (aggregated quantity of items pledged vs fulfilled)
        const volumeTrendData = last6Months.map((m) => {
          const monthDonations = orgDonations.filter((d) => {
            if (!d.created_at) return false;
            const dDate = new Date(d.created_at);
            return (
              dDate.getMonth() === m.month && dDate.getFullYear() === m.year
            );
          });
          const fulfilledMonthDonations = monthDonations.filter(
            (d) => d.status === "FULFILLED",
          );
          const pledgedQty = monthDonations.reduce(
            (sum, d) => sum + (Number(d.quantity) || 1),
            0,
          );
          const fulfilledQty = fulfilledMonthDonations.reduce(
            (sum, d) => sum + (Number(d.quantity) || 1),
            0,
          );
          return {
            month: m.name,
            donations: pledgedQty,
            fulfilled: fulfilledQty,
          };
        });

        const last3Years = [currentYear - 2, currentYear - 1, currentYear];
        const yearlyData = last3Years.map((year) => {
          const yearDonations = orgDonations.filter((d) => {
            if (!d.created_at) return false;
            return new Date(d.created_at).getFullYear() === year;
          });
          const confirmedDonations = yearDonations.filter(
            (d) => d.status === "CONFIRMED" || d.status === "FULFILLED",
          );
          const fulfilledDonations = yearDonations.filter(
            (d) => d.status === "FULFILLED",
          );
          return {
            name: year.toString(),
            donations: yearDonations.length,
            confirmed: confirmedDonations.length,
            fulfilled: fulfilledDonations.length,
          };
        });

        setStats({
          sections: myOrg.sections?.length || 0,
          totalNeeds: myNeeds.length,
          criticalNeeds: critical.length,
          donations: myDonations.length,
          successfulDonationsThisMonth: thisMonthDonations.length,
        });

        setAnalytics({
          fulfillmentRate,
          monthlyGrowth,
          donationRate,
          sectionMetrics,
          monthlyData,
          yearlyData,
          volumeTrendData,
        });

        setCriticalNeeds(unfulfilledCritical.slice(0, 3));
        setOrgNeeds(myNeeds);
        setOrgDonations(orgDonations);
      } catch (err: unknown) {
        setError(
          err instanceof Error ? err.message : "Failed to fetch dashboard data",
        );
      } finally {
        setIsLoading(false);
      }
    };

    fetchDashboardData();
  }, [user]);

  if (authLoading || isLoading)
    return (
      <div className="flex items-center justify-center min-h-screen bg-slate-50">
        <LoadingSpinner />
      </div>
    );

  if (!organization) {
    return (
      <div className="admin-flat min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4">
        <div className="bg-white p-8 rounded-xl border border-slate-200 max-w-md w-full text-center">
          <div className="w-14 h-14 bg-teal-50 text-primary border border-teal-200/70 rounded-xl flex items-center justify-center mx-auto mb-4">
            <Building2 className="w-7 h-7" />
          </div>
          <h2 className="text-lg font-semibold text-slate-900 mb-2 tracking-tight">
            No Organization Assigned
          </h2>
          <p className="text-slate-500 text-xs mb-6 leading-relaxed">
            Your account is not currently linked to any registered organization.
            To begin managing needs and tracking donations, please register your
            hospital or institution.
          </p>
          <Link
            href="/organizations/new"
            className="inline-block w-full py-2.5 bg-primary text-white text-xs font-semibold rounded-lg hover:bg-teal-700 transition-colors"
          >
            Register Your Organization
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="admin-flat min-h-screen bg-slate-50 pb-10 font-sans">
      {/* Enterprise Organization Page Header */}
      <div className="bg-white border-b border-slate-200 px-5 sm:px-6 lg:px-8 py-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-xl font-semibold tracking-tight text-slate-900">
                {organization.name}
              </h1>
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-teal-50 text-primary border border-teal-200/70">
                Org Admin
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              {organization.org_type || "Healthcare Facility"}
              {organization.district ? ` • ${organization.district}` : ""} — Manage hospital sections, urgent needs, and donor deliveries.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="hidden xl:flex items-center gap-4 px-3.5 py-2 rounded-lg bg-slate-50 border border-slate-200 text-xs">
              <div className="flex items-center gap-2">
                <span className="text-slate-500 font-medium">Received Rate</span>
                <div className="w-16 h-1.5 bg-slate-200 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-primary rounded-full"
                    style={{ width: `${Math.min(100, analytics.fulfillmentRate)}%` }}
                  />
                </div>
                <span className="font-semibold text-slate-900 tabular-nums">
                  {analytics.fulfillmentRate}%
                </span>
              </div>
              <div className="w-px h-4 bg-slate-200" />
              <div className="flex items-center gap-2">
                <span className="text-slate-500 font-medium">Engagement</span>
                <div className="w-16 h-1.5 bg-slate-200 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-indigo-500 rounded-full"
                    style={{ width: `${Math.min(100, analytics.donationRate)}%` }}
                  />
                </div>
                <span className="font-semibold text-slate-900 tabular-nums">
                  {analytics.donationRate}%
                </span>
              </div>
            </div>

            <Link
              href="/organizations#sections-needs"
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 rounded-lg text-xs font-semibold transition-colors"
            >
              <ClipboardList className="w-3.5 h-3.5 text-slate-500" />
              Manage Needs
            </Link>

            <Link
              href="/documents"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-primary hover:bg-teal-700 text-white rounded-lg text-xs font-semibold transition-colors"
            >
              <FileText className="w-3.5 h-3.5" />
              Upload Document
            </Link>
          </div>
        </div>
      </div>

      {/* Main Workspace Container */}
      <div className="w-full px-5 sm:px-6 lg:px-8 py-6 space-y-6">
        {/* Top Row: 4 Compact Tastefully Color-Accented KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-stretch">
          <div className="bg-white rounded-xl border border-slate-200 px-3.5 py-2.5 flex items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 leading-none">
                Sections
              </span>
              <div className="mt-1 flex items-baseline gap-2 flex-wrap">
                <span className="text-xl font-bold text-slate-900 tracking-tight tabular-nums leading-none">
                  {stats.sections.toLocaleString()}
                </span>
                <span className="text-[11px] text-slate-500 leading-tight">
                  Internal hospital sections
                </span>
              </div>
            </div>
            <span className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 border border-indigo-200/70 flex items-center justify-center shrink-0">
              <Layers className="w-4 h-4" />
            </span>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 px-3.5 py-2.5 flex items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 leading-none">
                Total Needs
              </span>
              <div className="mt-1 flex items-baseline gap-2 flex-wrap">
                <span className="text-xl font-bold text-slate-900 tracking-tight tabular-nums leading-none">
                  {stats.totalNeeds.toLocaleString()}
                </span>
                <span className="text-[11px] text-slate-500 leading-tight">
                  Overall received: {analytics.fulfillmentRate}%
                </span>
              </div>
              <div className="mt-1.5 h-1 w-full rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="h-full bg-primary rounded-full"
                  style={{ width: `${Math.min(100, analytics.fulfillmentRate)}%` }}
                />
              </div>
            </div>
            <span className="w-8 h-8 rounded-lg bg-teal-50 text-primary border border-teal-200/70 flex items-center justify-center shrink-0">
              <ClipboardList className="w-4 h-4" />
            </span>
          </div>

          <div
            className={`bg-white rounded-xl border border-slate-200 px-3.5 py-2.5 flex items-center justify-between gap-3 ${
              criticalNeeds.length > 0 ? "border-t-2 border-t-rose-500" : ""
            }`}
          >
            <div className="min-w-0 flex-1">
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 leading-none">
                Critical Needs
              </span>
              <div className="mt-1 flex items-baseline gap-2 flex-wrap">
                <span className="text-xl font-bold text-slate-900 tracking-tight tabular-nums leading-none">
                  {stats.criticalNeeds.toLocaleString()}
                </span>
                <span className="text-[11px] text-slate-500 leading-tight">
                  {criticalNeeds.length} unfulfilled urgent
                </span>
              </div>
            </div>
            <span className="w-8 h-8 rounded-lg bg-rose-50 text-rose-600 border border-rose-200/70 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-4 h-4" />
            </span>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 px-3.5 py-2.5 flex items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 leading-none">
                Total Donations
              </span>
              <div className="mt-1 flex items-baseline gap-2 flex-wrap">
                <span className="text-xl font-bold text-slate-900 tracking-tight tabular-nums leading-none">
                  {stats.donations.toLocaleString()}
                </span>
                <span className="text-[11px] text-slate-500 leading-tight">
                  Engagement rate: {analytics.donationRate}%
                </span>
              </div>
            </div>
            <span className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200/70 flex items-center justify-center shrink-0">
              <HeartHandshake className="w-4 h-4" />
            </span>
          </div>
        </div>

        {/* Organization Lobby Map */}
        <OrgLobbyMap
          organization={organization}
          needs={orgNeeds}
          donations={orgDonations}
        />

        {/* Consolidated 12-Col Row: Left 8 Cols Tabbed Chart Card + Right 4 Cols Critical Needs & Monthly Snapshot */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Left 8 Columns: Single Tabbed Chart Card */}
          <div className="lg:col-span-8">
            <AnalyticsView
              fulfillmentRate={analytics.fulfillmentRate}
              donationRate={analytics.donationRate}
              sectionMetrics={analytics.sectionMetrics}
              trendData={analytics.volumeTrendData}
              monthlyData={analytics.monthlyData}
              yearlyData={analytics.yearlyData}
            />
          </div>

          {/* Right 4 Columns: Stacked Recent Critical Needs + Monthly Snapshot */}
          <div className="lg:col-span-4 flex flex-col gap-5">
            {/* Recent Critical Needs */}
            <div className="bg-white rounded-xl border border-slate-200 flex flex-col flex-1">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="w-7 h-7 rounded-lg bg-rose-50 text-rose-600 border border-rose-200/70 flex items-center justify-center shrink-0">
                    <AlertTriangle className="w-3.5 h-3.5" />
                  </span>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Recent Critical Needs
                  </h3>
                </div>
                <Link
                  href="/organizations#sections-needs"
                  className="text-xs font-semibold text-primary hover:text-teal-700"
                >
                  Manage &rarr;
                </Link>
              </div>
              <div className="p-4 max-h-56 overflow-y-auto flex-1">
                {criticalNeeds.length === 0 ? (
                  <div className="py-6 px-4 flex flex-col items-center justify-center text-center bg-slate-50 rounded-lg border border-dashed border-slate-200">
                    <Inbox className="w-7 h-7 text-slate-300 mb-2" />
                    <p className="text-sm font-semibold text-slate-800">
                      No Critical Needs Active
                    </p>
                    <Link
                      href="/organizations#sections-needs"
                      className="mt-2.5 inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-primary bg-teal-50 hover:bg-teal-100 border border-teal-200/70 rounded-lg transition-colors"
                    >
                      + Post New Need
                    </Link>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {criticalNeeds.map((need) => {
                      const pct =
                        need.quantity_required > 0
                          ? Math.min(
                              100,
                              Math.round(
                                (need.quantity_confirmed / need.quantity_required) *
                                  100,
                              ),
                            )
                          : 0;
                      const left = Math.max(
                        0,
                        need.quantity_required - need.quantity_confirmed,
                      );
                      return (
                        <button
                          key={need.id}
                          type="button"
                          onClick={() => setQuickViewNeed(need)}
                          className="w-full text-left p-3 bg-slate-50 hover:bg-slate-100 rounded-lg border border-slate-200 transition-colors flex items-center justify-between gap-3 cursor-pointer"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="font-semibold text-slate-900 text-sm truncate">
                              {need.name}
                            </p>
                            <p className="text-xs text-slate-500 truncate mt-0.5">
                              {need.section_detail?.name}
                            </p>
                          </div>
                          <div className="text-right shrink-0 w-28">
                            <div className="flex items-center justify-between text-xs font-semibold mb-1 tabular-nums">
                              <span className="text-rose-700">{left} left</span>
                              <span className="text-slate-600">{pct}%</span>
                            </div>
                            <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                              <div
                                className="h-full bg-rose-500 rounded-full"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Monthly Snapshot Card */}
            <div className="bg-white rounded-xl border border-slate-200 p-5">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2.5">
                  <span className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200/70 flex items-center justify-center shrink-0">
                    <TrendingUp className="w-3.5 h-3.5" />
                  </span>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Monthly Snapshot
                  </h3>
                </div>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  Live metric
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
                  <p className="text-slate-500 text-[11px] font-semibold uppercase tracking-wider">
                    Total Received
                  </p>
                  <div className="flex items-center justify-between gap-1.5 mt-1.5">
                    <span className="text-xl font-bold text-slate-900 tabular-nums">
                      {analytics.fulfillmentRate}%
                    </span>
                    <span
                      className={`text-[11px] font-semibold px-1.5 py-0.5 rounded-md border tabular-nums ${
                        analytics.monthlyGrowth >= 0
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200/70"
                          : "bg-rose-50 text-rose-700 border-rose-200/70"
                      }`}
                    >
                      {analytics.monthlyGrowth >= 0 ? "↑" : "↓"}
                      {Math.abs(analytics.monthlyGrowth)}%
                    </span>
                  </div>
                </div>

                <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
                  <p className="text-slate-500 text-[11px] font-semibold uppercase tracking-wider">
                    Month Donations
                  </p>
                  <div className="flex items-baseline justify-between gap-1.5 mt-1.5">
                    <span className="text-xl font-bold text-slate-900 tabular-nums">
                      {stats.successfulDonationsThisMonth}
                    </span>
                    <span className="text-xs text-primary font-semibold">
                      Fulfilled
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Community Issue Reports Table (Scoped strictly to this Organization) */}
        <div id="community-issues">
          <CommunityIssuesTable
            roleView="ORG_ADMIN"
            organizationId={organization.id}
            title={`${organization.name} — Reported Community Issues`}
          />
        </div>
      </div>

      {/* Quick-View Need Modal */}
      {quickViewNeed && (
        <div
          className="fixed inset-0 bg-slate-900/40 z-[1200] flex items-center justify-center p-4"
          onClick={() => setQuickViewNeed(null)}
        >
          <div
            className="bg-white rounded-xl max-w-md w-full shadow-lg border border-slate-200 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  {quickViewNeed.name}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {organization.name}
                  {quickViewNeed.section_detail?.name
                    ? ` • ${quickViewNeed.section_detail.name}`
                    : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setQuickViewNeed(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-sm">
              {quickViewNeed.description && (
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed bg-slate-50 p-3 rounded-lg border border-slate-200">
                  {quickViewNeed.description}
                </p>
              )}
              <div className="grid grid-cols-3 gap-2.5 text-center">
                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                  <span className="text-[11px] uppercase tracking-wider text-slate-500 font-semibold block">
                    Required
                  </span>
                  <span className="text-sm font-bold text-slate-900 tabular-nums mt-0.5 block">
                    {quickViewNeed.quantity_required} {unitLabels[quickViewNeed.unit]}
                  </span>
                </div>
                <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200/70">
                  <span className="text-[11px] uppercase tracking-wider text-emerald-700 font-semibold block">
                    Confirmed
                  </span>
                  <span className="text-sm font-bold text-emerald-700 tabular-nums mt-0.5 block">
                    {quickViewNeed.quantity_confirmed}
                  </span>
                </div>
                <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200/70">
                  <span className="text-[11px] uppercase tracking-wider text-rose-700 font-semibold block">
                    Left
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
                  href={`/organizations?section=${quickViewNeed.section}`}
                  className="px-3.5 py-2 text-xs font-semibold text-white bg-primary hover:bg-teal-700 rounded-lg inline-flex items-center gap-1 transition-colors"
                >
                  Manage Section <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
