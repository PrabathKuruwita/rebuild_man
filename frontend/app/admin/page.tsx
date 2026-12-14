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
} from "@/lib/api";
import StandardLoader from "@/components/StandardLoader";
import StatsCard from "@/components/StatsCard";
import ElevatedCard from "@/components/ElevatedCard";
import {
  Building2,
  Layers,
  ClipboardList,
  AlertTriangle,
  Users,
  ArrowRight,
  Activity,
  Map as MapIcon,
  MapPin,
  Send,
  CheckCircle2,
  BarChart3,
  Inbox,
} from "lucide-react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import BroadcastModal from "@/components/BroadcastModal";
import {
  RevealSection,
  RevealItem,
  AnimatedCounter,
  AnimatedProgressBar,
  useInView,
} from "@/components/animations";

export default function AdminDashboard() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();

  const [isBroadcastModalOpen, setIsBroadcastModalOpen] = useState(false);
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
  const [districtImpact, setDistrictImpact] = useState<
    {
      district: string;
      baseReceived: number;
      requested: number;
      overAllocated: number;
      totalReceived: number;
    }[]
  >([]);
  const [districtCoverage, setDistrictCoverage] = useState<
    {
      district: string;
      organizationCount: number;
      needsCount: number;
      baseReceived: number;
      remaining: number;
      requested: number;
      overAllocated: number;
      totalReceived: number;
    }[]
  >([]);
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

        // 2. Regional Distribution & District-Wise Coverage (all registered districts)
        const orgIdToDistrictKey = new Map<number, string>();
        const districtMap = new Map<
          string,
          {
            district: string;
            organizationCount: number;
            needsCount: number;
            baseReceived: number;
            remaining: number;
            requested: number;
            overAllocated: number;
            totalReceived: number;
          }
        >();

        const ensureDistrictEntry = (rawDistrict?: string) => {
          const displayName = rawDistrict?.trim() || "Unknown";
          const key = displayName.toLowerCase();
          const existing = districtMap.get(key);
          if (existing) return { key, entry: existing };
          const created = {
            district: displayName,
            organizationCount: 0,
            needsCount: 0,
            baseReceived: 0,
            remaining: 0,
            requested: 0,
            overAllocated: 0,
            totalReceived: 0,
          };
          districtMap.set(key, created);
          return { key, entry: created };
        };

        for (const org of orgs) {
          const { key, entry } = ensureDistrictEntry(org.district);
          entry.organizationCount += 1;
          orgIdToDistrictKey.set(org.id, key);
        }

        for (const need of allNeeds) {
          const orgId = need.section_detail?.organization;
          const mappedKey = orgId ? orgIdToDistrictKey.get(orgId) : undefined;
          const entry = mappedKey
            ? districtMap.get(mappedKey)!
            : ensureDistrictEntry("Unknown").entry;

          const itemBase = Math.min(need.quantity_received, need.quantity_required);
          const itemRemaining = Math.max(0, need.quantity_required - need.quantity_received);
          const itemOver = Math.max(0, need.quantity_received - need.quantity_required);

          entry.needsCount += 1;
          entry.baseReceived += itemBase;
          entry.remaining += itemRemaining;
          entry.requested += need.quantity_required;
          entry.overAllocated += itemOver;
          entry.totalReceived += need.quantity_received;
        }

        const allDistrictStats = Array.from(districtMap.values());

        setDistrictCoverage(
          [...allDistrictStats].sort(
            (a, b) =>
              b.requested - a.requested ||
              b.totalReceived - a.totalReceived ||
              a.district.localeCompare(b.district),
          ),
        );

        const district = allDistrictStats
          .filter((d) => d.requested > 0 || d.totalReceived > 0)
          .sort((a, b) => b.totalReceived - a.totalReceived)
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
    return <StandardLoader />;
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      {/* Header Area */}
      <RevealSection y={15} duration={500}>
        <div className="page-header-container flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div>
            <div className="page-badge">
              <span className="page-badge-dot"></span>
              <span className="text-xs sm:text-sm font-bold uppercase tracking-wider">
                System Admin
              </span>
              <span className="text-xs sm:text-sm font-medium text-primary/70">
                : Parithyaga Donation Platform
              </span>
            </div>
            <h1 className="page-title">
              Admin Dashboard
            </h1>
            <p className="page-subtitle">
              Operational overview and system management
            </p>
          </div>
          
          {/* Action Buttons */}
          <div className="flex items-center gap-3">
            <button
              onClick={() => setIsBroadcastModalOpen(true)}
              className="flex items-center gap-2 px-4 py-2 bg-primary text-white text-sm font-bold rounded-lg shadow-sm hover:bg-teal-800 transition-colors"
            >
              <Send size={16} />
              Broadcast Notification
            </button>
          </div>
        </div>
      </RevealSection>

      {/* Critical Needs Alert Strip */}
      {stats.criticalNeeds > 0 && (
        <RevealSection y={15} duration={500} delay={0.05}>
          <div className="mb-8 bg-rose-50 border border-rose-200 rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
            <div className="flex items-center gap-3 sm:gap-4 min-w-0">
              <div className="w-10 h-10 bg-white rounded-lg flex items-center justify-center shadow-sm shrink-0">
                <span className="flex h-3 w-3 relative">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-3 w-3 bg-status-critical"></span>
                </span>
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="text-status-critical font-bold text-base sm:text-lg leading-snug">
                  Critical Needs Requiring Attention
                </h2>
                <p className="text-rose-700/80 text-xs sm:text-sm font-medium leading-relaxed mt-0.5">
                  Urgent attention required. {stats.unfulfilledCriticalNeeds} unfulfilled items remain.
                </p>
              </div>
            </div>
            <Link
              href="/needs?priority=CRITICAL"
              className="flex items-center justify-center gap-2 px-4 py-2.5 sm:py-2 bg-rose-600 hover:bg-rose-700 active:bg-rose-800 text-white text-sm font-bold rounded-lg transition-colors shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 focus-visible:ring-offset-2 w-full sm:w-auto shrink-0 touch-manipulation"
            >
              Review Critical Needs <ArrowRight size={16} />
            </Link>
          </div>
        </RevealSection>
      )}

      {/* Quick Overview Stats */}
      <div className="mb-12">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          <RevealItem index={0} staggerDelay={0.08} y={15}>
            <StatsCard
              label="Organizations"
              value={stats.organizations}
              subtext="Active organizations"
              icon={<Building2 size={20} />}
              color="blue"
            />
          </RevealItem>
          <RevealItem index={1} staggerDelay={0.08} y={15}>
            <StatsCard
              label="Sections"
              value={stats.sections}
              subtext="Sections tracked"
              icon={<Layers size={20} />}
              color="amber"
            />
          </RevealItem>
          <RevealItem index={2} staggerDelay={0.08} y={15}>
            <StatsCard
              label="Total Needs"
              value={stats.totalNeeds}
              subtext="Items registered"
              icon={<ClipboardList size={20} />}
              color="emerald"
            />
          </RevealItem>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-8 mb-12">
        {/* Critical Needs Column */}
        <div className="lg:col-span-8">
          <RevealSection y={20} duration={600} className="h-full">
            <ElevatedCard className="overflow-hidden h-full flex flex-col" isDominant={true}>
              <div className="p-6 sm:p-8 border-b border-slate-100 bg-white">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 bg-rose-50 rounded-xl flex items-center justify-center relative shrink-0">
                    {stats.unfulfilledCriticalNeeds > 0 && (
                      <AlertTriangle
                        className="text-rose-400 absolute animate-ping opacity-75"
                        size={20}
                      />
                    )}
                    <AlertTriangle
                      className="text-rose-600 relative z-10"
                      size={20}
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-3">
                      <h3 className="font-bold text-slate-900 leading-snug break-words">
                        Critical Needs Requiring Attention
                      </h3>
                      <Link
                        href="/needs?priority=CRITICAL"
                        className="text-xs font-bold text-blue-600 hover:text-blue-700 flex items-center gap-1 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded p-0.5 shrink-0 whitespace-nowrap pt-0.5"
                      >
                        View All ({stats.unfulfilledCriticalNeeds}){" "}
                        <ArrowRight
                          size={14}
                          className="group-hover:translate-x-0.5 transition-transform"
                        />
                      </Link>
                    </div>
                    <p className="text-xs text-slate-500 font-medium mt-1">
                      {stats.unfulfilledCriticalNeeds} urgent items • Immediate
                      assistance needed
                    </p>
                  </div>
                </div>
              </div>
              <div className="p-6">
                {criticalNeeds.length === 0 ? (
                  <div className="py-12 px-6 flex flex-col items-center justify-center text-center bg-slate-50/60 rounded-xl border border-dashed border-slate-200">
                    <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mb-3 shadow-xs">
                      <Inbox size={24} />
                    </div>
                    <h4 className="font-heading font-bold text-slate-900 text-base mb-1">
                      No Critical Needs Reported
                    </h4>
                    <p className="text-sm text-slate-500 max-w-md">
                      All emergency and critical needs across organizations are currently satisfied.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {criticalNeeds.map((need, index) => (
                      <CriticalNeedRow key={need.id} need={need} index={index} />
                    ))}
                  </div>
                )}
              </div>
            </ElevatedCard>
          </RevealSection>
        </div>

        {/* Side Info Column */}
        <div className="lg:col-span-4 h-full">
          <RevealSection y={20} duration={600} delay={0.1} className="h-full">
            <div className="bg-white rounded-2xl p-8 border border-slate-200 relative overflow-hidden h-full shadow-sm hover:shadow-md transition-shadow">
              <div className="absolute top-0 right-0 w-32 h-32 bg-blue-50 blur-3xl rounded-full -mr-16 -mt-16"></div>
              <div className="relative z-10">
                <span className="inline-block px-3 py-1 bg-blue-50 text-blue-700 border border-blue-100 rounded-full text-[10px] font-bold tracking-widest uppercase mb-6">
                  System Status
                </span>
                <h3 className="text-2xl font-bold mb-4 text-slate-900">
                  Network Activity Overview
                </h3>
                <p className="text-slate-500 text-sm leading-relaxed mb-8">
                  Monitoring platform transactions, donor engagement, and
                  organization fulfillment rates across 9 provinces.
                </p>

                <div className="space-y-6">
                  <RevealItem index={0} staggerDelay={0.07} y={10}>
                    <div className="flex items-center gap-4">
                      <div className="w-10 h-10 bg-sky-50 rounded-xl flex items-center justify-center">
                        <Users className="text-sky-600" size={18} />
                      </div>
                      <div>
                        <p className="text-slate-500 text-[10px] font-bold uppercase tracking-wider">
                          Active Donors
                        </p>
                        <p className="text-lg font-bold text-slate-900">
                          <AnimatedCounter value={stats.activeDonors} />
                        </p>
                      </div>
                    </div>
                  </RevealItem>

                  <RevealItem index={1} staggerDelay={0.07} y={10}>
                    <div className="flex items-center gap-4">
                      <div className="w-10 h-10 bg-amber-50 rounded-xl flex items-center justify-center">
                        <Activity className="text-amber-600" size={18} />
                      </div>
                      <div>
                        <p className="text-slate-500 text-[10px] font-bold uppercase tracking-wider">
                          Platform Transactions
                        </p>
                        <p className="text-lg font-bold text-slate-900">
                          <AnimatedCounter value={impactStats.totalDonations} />
                        </p>
                      </div>
                    </div>
                  </RevealItem>

                  <RevealItem index={2} staggerDelay={0.07} y={10}>
                    <div className="flex items-center gap-4">
                      <div className="w-10 h-10 bg-emerald-50 rounded-xl flex items-center justify-center">
                        <ClipboardList className="text-emerald-600" size={18} />
                      </div>
                      <div>
                        <p className="text-slate-500 text-[10px] font-bold uppercase tracking-wider">
                          Successful Deliveries
                        </p>
                        <p className="text-lg font-bold text-slate-900">
                          <AnimatedCounter value={stats.successfulDeliveriesRate} suffix="%" />
                        </p>
                      </div>
                    </div>
                  </RevealItem>

                  <RevealItem index={3} staggerDelay={0.07} y={10}>
                    <div className="flex items-center gap-4">
                      <div className="w-10 h-10 bg-indigo-50 rounded-xl flex items-center justify-center">
                        <MapIcon className="text-indigo-600" size={18} />
                      </div>
                      <div>
                        <p className="text-slate-500 text-[10px] font-bold uppercase tracking-wider">
                          Provinces Monitored
                        </p>
                        <p className="text-lg font-bold text-slate-900">
                          <AnimatedCounter
                            value={stats.provincesCount}
                            suffix={stats.provincesCount === 1 ? " Province" : " Provinces"}
                          />
                        </p>
                      </div>
                    </div>
                  </RevealItem>
                </div>
              </div>
            </div>
          </RevealSection>
        </div>
      </div>

      {/* Donation Impact Analytics Title & Header */}
      <RevealSection y={15} duration={500} className="mb-8">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 tracking-tight">
            Donation Impact Analytics
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            Track contribution momentum, regional support levels, and delivery outcomes across all organizations
          </p>
        </div>
      </RevealSection>

      {/* Analytical Metric Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
        {/* Total Pledges */}
        <RevealItem index={0} staggerDelay={0.08} y={15}>
          <div className="card-container h-full">
            <p className="text-xs font-bold text-slate-450 uppercase tracking-wider">Total Pledges</p>
            <p className="mt-2 text-3xl font-black text-slate-900">
              <AnimatedCounter value={impactStats.totalDonations} />
            </p>
            <p className="mt-2 text-xs font-semibold text-emerald-705">
              <AnimatedCounter value={impactStats.totalSuccessfulDonations} /> confirmed or fulfilled
            </p>
          </div>
        </RevealItem>

        {/* Supplies Delivered */}
        <RevealItem index={1} staggerDelay={0.08} y={15}>
          <div className="card-container h-full">
            <p className="text-xs font-bold text-slate-450 uppercase tracking-wider">Supplies Delivered</p>
            <p className="mt-2 text-3xl font-black text-slate-900">
              <AnimatedCounter value={impactStats.totalReceived} />
            </p>
            <p className="mt-2 text-xs font-medium text-slate-500">
              of {impactStats.totalRequired.toLocaleString()} requested units
            </p>
            {impactStats.totalOverAllocated > 0 && (
              <p className="mt-1 text-[11px] font-medium text-slate-500">
                <span className="text-emerald-700 font-semibold">
                  {impactStats.baseReceived.toLocaleString()}
                </span>{" "}
                toward needs +{" "}
                <span className="text-rose-600 font-semibold">
                  {impactStats.totalOverAllocated.toLocaleString()}
                </span>{" "}
                over-allocated
              </p>
            )}
          </div>
        </RevealItem>

        {/* Needs Fulfillment Rate */}
        <RevealItem index={2} staggerDelay={0.08} y={15}>
          <div className="card-container h-full">
            <p className="text-xs font-bold text-slate-450 uppercase tracking-wider">Needs Fulfillment Rate</p>
            <p className="mt-2 text-3xl font-black text-slate-900">
              <AnimatedCounter value={impactStats.fulfillmentRate} suffix="%" />
            </p>
            <p className="mt-2 text-xs font-medium text-slate-500">
              {impactStats.fulfilledNeedsCount} of {impactStats.totalNeedsCount} needs covered
            </p>
          </div>
        </RevealItem>

        {/* Active Donors */}
        <RevealItem index={3} staggerDelay={0.08} y={15}>
          <div className="card-container h-full">
            <p className="text-xs font-bold text-slate-450 uppercase tracking-wider">Active Donors</p>
            <p className="mt-2 text-3xl font-black text-slate-900">
              <AnimatedCounter value={impactStats.uniqueDonors} />
            </p>
            <p className="mt-2 text-xs font-medium text-slate-500">
              supporting {impactStats.totalOrganizations.toLocaleString()} organizations
            </p>
          </div>
        </RevealItem>
      </div>

      {/* Donation Trend & Regional Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 mb-12">
        <MonthlyDonationTrendCard monthlyImpact={monthlyImpact} />
        <RegionalDistributionCard districtImpact={districtImpact} />
      </div>

      {/* Stories & Recent Donations */}
      <div className="grid lg:grid-cols-12 gap-8 mb-12">
        {/* Impact Stories */}
        <div className="lg:col-span-8">
          <RevealSection y={20} duration={600} delay={0.05} className="h-full">
            <div className="card-container h-full">
              <h3 className="font-bold text-slate-900 text-base">Impact Stories</h3>
              <p className="text-xs text-slate-500 font-medium mt-1">
                A snapshot of needs that received strong donor support
              </p>
              {stories.length === 0 ? (
                <div className="mt-5 p-8 text-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 flex flex-col items-center justify-center">
                  <CheckCircle2 className="w-10 h-10 text-slate-300 mb-2" />
                  <h4 className="font-bold text-slate-800 text-sm">No Impact Stories Yet</h4>
                  <p className="text-xs text-slate-500 mt-1 max-w-sm">
                    Success stories will automatically populate once donations begin fulfilling hospital needs.
                  </p>
                </div>
              ) : (
                <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-3">
                  {stories.map((story, idx) => (
                    <RevealItem key={story.title} index={idx} staggerDelay={0.1} y={12}>
                      <div className="rounded-xl border border-amber-100 bg-gradient-to-b from-amber-50/70 to-white p-4 h-full flex flex-col justify-between">
                        <div>
                          <h4 className="font-semibold text-slate-900 text-sm">{story.title}</h4>
                          <p className="mt-2 min-h-16 text-xs leading-relaxed text-slate-600">
                            {story.body}
                          </p>
                        </div>
                        <div>
                          <AnimatedProgressBar
                            percentage={story.progress}
                            duration={1000}
                            delay={idx * 150}
                            containerClassName="mt-3 h-2 overflow-hidden rounded-full bg-amber-100"
                            barClassName="h-full rounded-full bg-gradient-to-r from-amber-500 to-orange-500"
                          />
                          <p className="mt-2 text-[10px] font-bold text-amber-700">
                            <AnimatedCounter
                              value={story.progress}
                              suffix="% coverage"
                              delay={idx * 150}
                            />
                          </p>
                        </div>
                      </div>
                    </RevealItem>
                  ))}
                </div>
              )}
            </div>
          </RevealSection>
        </div>

        {/* Recent Successful Donations */}
        <div className="lg:col-span-4">
          <RevealSection y={20} duration={600} delay={0.1} className="h-full">
            <div className="card-container h-full">
              <h3 className="font-bold text-slate-900 text-base">
                Recent Successful Donations
              </h3>
              <p className="text-xs text-slate-500 font-medium mt-1">
                Latest fulfilled contributions
              </p>

              <div className="mt-5 space-y-3">
                {latestSuccessfulDonations.length === 0 && (
                  <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50 p-5 text-xs text-slate-500 text-center">
                    No successful donations yet. Check back once organizations confirm deliveries.
                  </p>
                )}

                {latestSuccessfulDonations.map((entry, idx) => (
                  <RevealItem key={entry.id} index={idx} staggerDelay={0.06} y={10}>
                    <div className="rounded-lg border border-slate-100 p-3 bg-slate-50/50 hover:bg-slate-50 transition-colors">
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-bold text-slate-900 truncate">
                            {entry.donor_type === "private"
                              ? entry.donor_name || "Private Donor"
                              : entry.organization_name || entry.government_department || "Organization Donor"}
                          </p>
                          <p className="text-[10px] text-slate-400 mt-0.5">
                            {new Date(entry.created_at).toLocaleDateString()}
                          </p>
                        </div>
                        <span className="px-2 py-1 bg-green-50 text-green-700 border border-green-200 rounded text-[10px] font-bold shrink-0">
                          <AnimatedCounter value={entry.quantity} suffix=" units" />
                        </span>
                      </div>
                    </div>
                  </RevealItem>
                ))}
              </div>
            </div>
          </RevealSection>
        </div>
      </div>

      {/* Platform Needs Coverage & Allocation Section */}
      <OverallCoverageSection impactStats={impactStats} />

      {/* District-Wise Needs Coverage Section */}
      <DistrictCoverageSection districts={districtCoverage} />

      <BroadcastModal 
        isOpen={isBroadcastModalOpen}
        onClose={() => setIsBroadcastModalOpen(false)}
      />
    </div>
  );
}

function CriticalNeedRow({ need, index = 0 }: { need: NeedItem; index?: number }) {
  const percent = Math.round(
    (((need.quantity_received || 0) / need.quantity_required) * 100),
  );

  return (
    <RevealItem index={index} staggerDelay={0.08} y={15}>
      <div className="p-4 bg-slate-50/50 rounded-xl border border-slate-100 hover:border-slate-200 transition-colors">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h4 className="font-bold text-slate-900 text-sm">{need.name}</h4>
            <p className="text-xs text-slate-500 font-medium">
              {need.section_detail?.organization_name}
              {need.section_detail?.name ? ` • ${need.section_detail.name}` : ""}
            </p>
          </div>
          <span className="flex items-center gap-1.5 px-2 py-1 bg-rose-50 text-status-critical rounded text-[10px] font-bold uppercase tracking-wider border border-rose-200">
            <AlertTriangle size={12} />
            Critical
          </span>
        </div>

        <div className="space-y-2">
          <div className="flex justify-between items-center">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
              Fulfillment Progress
            </span>
            <span className="text-[10px] font-bold text-slate-700">
              <AnimatedCounter value={percent} suffix="%" />
            </span>
          </div>
          <AnimatedProgressBar
            percentage={percent}
            duration={1000}
            containerClassName="h-2 bg-slate-200 rounded-full overflow-hidden"
            barClassName="h-full bg-rose-500 rounded-full"
          />
          <div className="flex justify-between items-center pt-1">
            <span className="text-xs font-medium text-slate-600">
              Confirmed:{" "}
              <span className="text-green-600 font-bold">
                <AnimatedCounter value={need.quantity_confirmed} suffix=" Units" />
              </span>
              <span className="text-[10px] text-slate-400 ml-1">
                (<AnimatedCounter value={need.quantity_received} /> received)
              </span>
            </span>
            <span className="text-xs font-medium text-slate-600">
              Needed:{" "}
              <span className="text-rose-600 font-bold">
                <AnimatedCounter
                  value={Math.max(0, need.quantity_required - need.quantity_confirmed)}
                  suffix=" Units"
                />
              </span>
            </span>
          </div>
        </div>
      </div>
    </RevealItem>
  );
}

function MonthlyDonationTrendCard({
  monthlyImpact,
}: {
  monthlyImpact: { label: string; value: number }[];
}) {
  const { ref, isInView, prefersReducedMotion } = useInView<HTMLDivElement>({
    threshold: 0.2,
    once: true,
  });

  const isEmpty =
    monthlyImpact.length === 0 || monthlyImpact.every((m) => m.value === 0);
  const maxVal = Math.max(...monthlyImpact.map((m) => m.value), 1);

  return (
    <RevealSection y={20} duration={600} delay={0.05}>
      <div ref={ref} className="card-container">
        <div className="mb-5 flex items-end justify-between">
          <div className="flex flex-col items-start gap-1.5">
            <h3 className="font-bold text-slate-900 text-base whitespace-nowrap">
              Donation Trend
            </h3>
            <span className="rounded-md bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700 border border-indigo-200/60 uppercase tracking-wide">
              Metric: Units
            </span>
            <span className="px-2 py-0.5 bg-slate-100 text-slate-600 text-[10px] font-bold uppercase rounded tracking-wider">
              Last 6 Months
            </span>
          </div>
        </div>
        {isEmpty ? (
          <div className="h-[200px] flex flex-col items-center justify-center text-center p-6 bg-slate-50/70 rounded-xl border border-dashed border-slate-200 mt-4">
            <BarChart3 className="w-10 h-10 text-slate-300 mb-2" />
            <p className="font-heading font-bold text-slate-800 text-sm">
              No Donation Trends Yet
            </p>
            <p className="font-body text-xs text-slate-500 mt-1 max-w-xs">
              Monthly trend bars will display once units are pledged or received.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-6 items-end gap-3 h-[200px] pt-4">
            {monthlyImpact.map((month, index) => {
              const targetHeight = Math.max(
                10,
                Math.round((month.value / maxVal) * 140),
              );
              const barHeight =
                prefersReducedMotion || isInView ? targetHeight : 0;

              return (
                <div key={month.label} className="flex flex-col items-center">
                  <div className="mb-2 text-[10px] font-bold text-slate-500">
                    <AnimatedCounter
                      value={month.value}
                      suffix=" units"
                      inView={isInView}
                      duration={800}
                      delay={index * 70}
                    />
                  </div>
                  <div className="w-full flex items-end justify-center h-[140px]">
                    <div
                      className="w-full rounded-t-md bg-gradient-to-t from-blue-500 to-cyan-400"
                      style={{
                        height: `${barHeight}px`,
                        transformOrigin: "bottom",
                        transition: prefersReducedMotion
                          ? "none"
                          : `height 800ms cubic-bezier(0.16, 1, 0.3, 1) ${index * 70}ms`,
                      }}
                    />
                  </div>
                  <div className="mt-2 text-xs font-medium text-slate-600">
                    {month.label}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </RevealSection>
  );
}

function RegionalDistributionCard({
  districtImpact,
}: {
  districtImpact: {
    district: string;
    baseReceived: number;
    requested: number;
    overAllocated: number;
    totalReceived: number;
  }[];
}) {
  const { ref, isInView, prefersReducedMotion } = useInView<HTMLDivElement>({
    threshold: 0.2,
    once: true,
  });

  const isEmpty =
    districtImpact.length === 0 ||
    districtImpact.every((d) => d.totalReceived === 0 && d.requested === 0);

  return (
    <RevealSection y={20} duration={600} delay={0.1}>
      <div ref={ref} className="card-container">
        <div className="mb-5 flex items-end justify-between">
          <div className="flex flex-col items-start gap-1.5">
            <h3 className="font-bold text-slate-900 text-base whitespace-nowrap">
              Regional Distribution
            </h3>
            <p className="text-xs text-slate-500 font-medium">
              Item-level coverage per district; surplus beyond an item&apos;s target is shown separately
            </p>
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              <span className="rounded-md bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700 border border-indigo-200/60 uppercase tracking-wide">
                Metric: Units / District
              </span>
              <span className="px-2 py-0.5 bg-slate-100 text-slate-600 text-[10px] font-bold uppercase rounded tracking-wider">
                Top Districts
              </span>
            </div>
          </div>
        </div>

        {isEmpty ? (
          <div className="h-[200px] flex flex-col items-center justify-center text-center p-6 bg-slate-50/70 rounded-xl border border-dashed border-slate-200 mt-4">
            <MapIcon className="w-10 h-10 text-slate-300 mb-2" />
            <p className="font-heading font-bold text-slate-800 text-sm">
              No Regional Distribution Data
            </p>
            <p className="font-body text-xs text-slate-500 mt-1 max-w-xs">
              District-level impact will appear as confirmed donations increase across regions.
            </p>
          </div>
        ) : (
          <div className="space-y-4 pt-4">
            {districtImpact.map((item, index) => {
              const remaining = Math.max(0, item.requested - item.baseReceived);
              const totalAllocation =
                item.baseReceived + remaining + item.overAllocated;
              const recPct =
                totalAllocation > 0
                  ? (item.baseReceived / totalAllocation) * 100
                  : 0;
              const remPct =
                totalAllocation > 0 ? (remaining / totalAllocation) * 100 : 0;
              const overPct =
                totalAllocation > 0
                  ? (item.overAllocated / totalAllocation) * 100
                  : 0;

              return (
                <div key={item.district}>
                  <div className="mb-1 flex flex-wrap items-center justify-between gap-2 text-sm">
                    <span className="font-semibold text-slate-700">
                      {item.district}
                    </span>
                    <div
                      className="flex flex-wrap items-center justify-end gap-x-2 gap-y-1 text-slate-500 text-xs font-medium"
                      title={`Total physically received: ${item.totalReceived.toLocaleString()} units`}
                    >
                      <span className="whitespace-nowrap">
                        <AnimatedCounter
                          value={item.baseReceived}
                          inView={isInView}
                          duration={800}
                          delay={index * 60}
                        />
                        {" / "}
                        {item.requested.toLocaleString()} units
                      </span>
                      {item.overAllocated > 0 && (
                        <span className="px-1.5 py-0.5 rounded bg-rose-50 text-rose-600 border border-rose-200 text-[10px] font-bold whitespace-nowrap">
                          +{item.overAllocated.toLocaleString()} over-allocated
                        </span>
                      )}
                    </div>
                  </div>
                  <CoverageBreakdownBar
                    baseReceived={item.baseReceived}
                    remaining={remaining}
                    overAllocated={item.overAllocated}
                    recPct={recPct}
                    remPct={remPct}
                    overPct={overPct}
                    isVisible={prefersReducedMotion || isInView}
                    prefersReducedMotion={prefersReducedMotion}
                    heightClass="h-2.5"
                    receivedClass="bg-gradient-to-r from-emerald-500 to-cyan-500"
                    durationMs={900}
                    delayMs={index * 80}
                    minSegmentPx={5}
                  />
                </div>
              );
            })}
          </div>
        )}
      </div>
    </RevealSection>
  );
}

interface DistrictCoverageItem {
  district: string;
  organizationCount: number;
  needsCount: number;
  baseReceived: number;
  remaining: number;
  requested: number;
  overAllocated: number;
  totalReceived: number;
}

/**
 * Computes normalized bar segment percentages and capped item-level coverage %.
 */
function calculateCoverageMetrics({
  baseReceived,
  remaining,
  overAllocated,
  requested,
}: {
  baseReceived: number;
  remaining: number;
  overAllocated: number;
  requested: number;
}) {
  const totalAllocation = baseReceived + remaining + overAllocated;
  const recPct = totalAllocation > 0 ? (baseReceived / totalAllocation) * 100 : 0;
  const remPct = totalAllocation > 0 ? (remaining / totalAllocation) * 100 : 0;
  const overPct = totalAllocation > 0 ? (overAllocated / totalAllocation) * 100 : 0;

  const rawCoveragePct =
    requested > 0 ? Math.round((baseReceived / requested) * 100) : 0;
  // Never display 100% if any requested units are still unfulfilled.
  const coveragePct =
    remaining > 0 && rawCoveragePct >= 100 ? 99 : Math.min(100, rawCoveragePct);

  return { recPct, remPct, overPct, coveragePct };
}

/**
 * Shared legend, coverage progress bar, and calculation audit strip
 * used by both platform-wide and district-wise coverage cards.
 */
function CoverageMetricsBody({
  baseReceived,
  remaining,
  overAllocated,
  requested,
  totalReceived,
  isInView,
  prefersReducedMotion,
  emptyTitle,
  emptyDescription,
  barHeightClass = "h-4",
  minSegmentPx = 6,
  durationMs = 1000,
  delayMs = 0,
}: {
  baseReceived: number;
  remaining: number;
  overAllocated: number;
  requested: number;
  totalReceived: number;
  isInView: boolean;
  prefersReducedMotion: boolean;
  emptyTitle: string;
  emptyDescription: string;
  barHeightClass?: string;
  minSegmentPx?: number;
  durationMs?: number;
  delayMs?: number;
}) {
  const { recPct, remPct, overPct, coveragePct } = calculateCoverageMetrics({
    baseReceived,
    remaining,
    overAllocated,
    requested,
  });

  if (requested === 0) {
    return (
      <div className="p-6 text-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 flex flex-col items-center justify-center mt-2">
        <ClipboardList className="w-8 h-8 text-slate-300 mb-2" />
        <h4 className="font-bold text-slate-800 text-sm">{emptyTitle}</h4>
        <p className="text-xs text-slate-500 mt-1 max-w-sm">{emptyDescription}</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-x-6 sm:gap-x-8 gap-y-2 text-xs font-semibold">
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full bg-emerald-500 shrink-0 aspect-square"></span>
          <span className="text-slate-600 whitespace-nowrap">
            Received (
            <AnimatedCounter
              value={baseReceived}
              inView={isInView}
              duration={900}
            />
            )
          </span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full bg-slate-300 shrink-0 aspect-square"></span>
          <span className="text-slate-600 whitespace-nowrap">
            Remaining (
            <AnimatedCounter
              value={remaining}
              inView={isInView}
              duration={900}
            />
            )
          </span>
        </div>
        {overAllocated > 0 && (
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full bg-rose-500 shrink-0 aspect-square"></span>
            <span className="text-slate-600 whitespace-nowrap">
              Over Allocated (
              <AnimatedCounter
                value={overAllocated}
                inView={isInView}
                duration={900}
              />
              )
            </span>
          </div>
        )}
      </div>

      <div className="flex flex-wrap justify-between items-center text-sm gap-1">
        <span className="font-semibold text-slate-700">
          Current needs coverage is at{" "}
          <span className="text-emerald-600 font-bold">
            <AnimatedCounter
              value={coveragePct}
              suffix="%"
              inView={isInView}
              duration={900}
            />
          </span>
        </span>
        <span className="text-xs text-slate-500 font-medium whitespace-nowrap">
          Requested:{" "}
          <AnimatedCounter
            value={requested}
            inView={isInView}
            duration={900}
          />{" "}
          units
        </span>
      </div>

      <CoverageBreakdownBar
        baseReceived={baseReceived}
        remaining={remaining}
        overAllocated={overAllocated}
        recPct={recPct}
        remPct={remPct}
        overPct={overPct}
        isVisible={prefersReducedMotion || isInView}
        prefersReducedMotion={prefersReducedMotion}
        heightClass={barHeightClass}
        receivedClass="bg-emerald-500"
        durationMs={durationMs}
        delayMs={delayMs}
        minSegmentPx={minSegmentPx}
      />

      <div className="rounded-xl bg-slate-50/80 border border-slate-100 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 text-xs text-slate-600">
        <span>
          <span className="font-semibold text-slate-700">Calculation:</span>{" "}
          <span className="font-semibold text-emerald-700">
            {baseReceived.toLocaleString()}
          </span>{" "}
          received toward needs ÷{" "}
          <span className="font-semibold text-slate-800">
            {requested.toLocaleString()}
          </span>{" "}
          requested ={" "}
          <span className="font-bold text-emerald-600">{coveragePct}%</span>
        </span>
        {overAllocated > 0 && (
          <span className="text-slate-500">
            Total physically received:{" "}
            <span className="font-semibold text-slate-800">
              {totalReceived.toLocaleString()} units
            </span>{" "}
            (
            <span className="text-emerald-700 font-medium">
              {baseReceived.toLocaleString()}
            </span>
            {" + "}
            <span className="text-rose-600 font-medium">
              {overAllocated.toLocaleString()} over-allocated
            </span>
            )
          </span>
        )}
      </div>
    </div>
  );
}

function OverallCoverageSection({
  impactStats,
}: {
  impactStats: {
    totalRequired: number;
    totalReceived: number;
    baseReceived: number;
    totalRemaining: number;
    totalOverAllocated: number;
  };
}) {
  const { ref, isInView, prefersReducedMotion } = useInView<HTMLDivElement>({
    threshold: 0.2,
    once: true,
  });

  return (
    <RevealSection y={20} duration={600} delay={0.05}>
      <div ref={ref} className="card-container mb-12">
        <div className="mb-5">
          <h3 className="font-bold text-slate-900 text-base">
            Overall Platform Needs Coverage
          </h3>
          <p className="text-xs text-slate-500 font-medium mt-1">
            Item-level coverage of requested units; surplus beyond an item&apos;s target is tracked as Over Allocated
          </p>
        </div>

        <CoverageMetricsBody
          baseReceived={impactStats.baseReceived}
          remaining={impactStats.totalRemaining}
          overAllocated={impactStats.totalOverAllocated}
          requested={impactStats.totalRequired}
          totalReceived={impactStats.totalReceived}
          isInView={isInView}
          prefersReducedMotion={prefersReducedMotion}
          emptyTitle="No Requirements Registered"
          emptyDescription="Overall platform needs coverage will calculate automatically once organizations post item requirements."
          barHeightClass="h-4"
          minSegmentPx={6}
          durationMs={1000}
          delayMs={0}
        />
      </div>
    </RevealSection>
  );
}

function DistrictCoverageSection({
  districts,
}: {
  districts: DistrictCoverageItem[];
}) {
  return (
    <RevealSection y={20} duration={600} delay={0.05} className="mb-12">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">
            District-Wise Needs Coverage
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Item-level needs fulfillment across all registered districts ({districts.length}{" "}
            {districts.length === 1 ? "district" : "districts"})
          </p>
        </div>
      </div>

      {districts.length === 0 ? (
        <div className="card-container p-8 text-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 flex flex-col items-center justify-center">
          <MapPin className="w-10 h-10 text-slate-300 mb-2" />
          <h4 className="font-bold text-slate-800 text-sm">
            No Registered Districts Yet
          </h4>
          <p className="text-xs text-slate-500 mt-1 max-w-sm">
            District-wise needs coverage cards will appear once organizations are registered in the system.
          </p>
        </div>
      ) : (
        <div
          className={`grid grid-cols-1 ${
            districts.length > 1 ? "lg:grid-cols-2" : ""
          } gap-6`}
        >
          {districts.map((item, idx) => (
            <DistrictCoverageCard key={item.district} item={item} index={idx} />
          ))}
        </div>
      )}
    </RevealSection>
  );
}

function DistrictCoverageCard({
  item,
  index,
}: {
  item: DistrictCoverageItem;
  index: number;
}) {
  const { ref, isInView, prefersReducedMotion } = useInView<HTMLDivElement>({
    threshold: 0.2,
    once: true,
  });

  return (
    <RevealItem index={index} staggerDelay={0.08} y={15}>
      <div ref={ref} className="card-container h-full flex flex-col justify-between">
        <div className="mb-5 flex flex-wrap items-start justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-100 flex items-center justify-center shrink-0">
              <MapPin className="text-emerald-600" size={17} />
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-slate-900 text-base truncate">
                {item.district}
              </h3>
              <p className="text-xs text-slate-500 font-medium">
                {item.organizationCount}{" "}
                {item.organizationCount === 1 ? "Organization" : "Organizations"} •{" "}
                {item.needsCount} {item.needsCount === 1 ? "Need" : "Needs"}
              </p>
            </div>
          </div>
          <span className="px-2.5 py-0.5 bg-slate-100 text-slate-600 text-[10px] font-bold uppercase rounded tracking-wider shrink-0">
            District Coverage
          </span>
        </div>

        <CoverageMetricsBody
          baseReceived={item.baseReceived}
          remaining={item.remaining}
          overAllocated={item.overAllocated}
          requested={item.requested}
          totalReceived={item.totalReceived}
          isInView={isInView}
          prefersReducedMotion={prefersReducedMotion}
          emptyTitle="No Requirements Registered"
          emptyDescription={`Organizations in ${item.district} have not posted any item requirements yet.`}
          barHeightClass="h-3"
          minSegmentPx={5}
          durationMs={900}
          delayMs={index * 60}
        />
      </div>
    </RevealItem>
  );
}

/**
 * Renders a 3-segment allocation bar (received, remaining, over-allocated)
 * while preserving a minimum visible pixel width for small non-zero segments.
 */
function CoverageBreakdownBar({
  baseReceived,
  remaining,
  overAllocated,
  recPct,
  remPct,
  overPct,
  isVisible,
  prefersReducedMotion,
  heightClass,
  receivedClass,
  durationMs,
  delayMs,
  minSegmentPx,
}: {
  baseReceived: number;
  remaining: number;
  overAllocated: number;
  recPct: number;
  remPct: number;
  overPct: number;
  isVisible: boolean;
  prefersReducedMotion: boolean;
  heightClass: string;
  receivedClass: string;
  durationMs: number;
  delayMs: number;
  minSegmentPx: number;
}) {
  const segments = [
    { key: "received", value: baseReceived, pct: recPct, className: receivedClass },
    { key: "remaining", value: remaining, pct: remPct, className: "bg-slate-200" },
    { key: "over", value: overAllocated, pct: overPct, className: "bg-rose-500" },
  ].filter((segment) => segment.value > 0);

  const transition = prefersReducedMotion
    ? "none"
    : `width ${durationMs}ms cubic-bezier(0.16, 1, 0.3, 1) ${delayMs}ms, min-width ${durationMs}ms cubic-bezier(0.16, 1, 0.3, 1) ${delayMs}ms`;

  return (
    <div className={`${heightClass} w-full rounded-full bg-slate-100 overflow-hidden flex`}>
      {segments.map((segment) => (
        <div
          key={segment.key}
          className={`h-full ${segment.className}`}
          style={{
            width: isVisible ? `${segment.pct}%` : "0%",
            minWidth: isVisible ? `${minSegmentPx}px` : "0px",
            transition,
          }}
        />
      ))}
    </div>
  );
}

