"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  getSystemStats,
  SystemStats,
  getNeeds,
  getOrganizations,
  Organization,
  isNetworkApiError,
  unitLabels,
} from "@/lib/api";
import {
  HeartHandshake,
  MapPin,
  Building2,
  TrendingUp,
  CheckCircle2,
  ArrowRight,
  BarChart3,
  ClipboardList,
  AlertTriangle,
  Activity,
} from "lucide-react";
import AdvancedSriLankaMap from "@/components/AdvancedSriLankaMap";
import AnimatedStat from "@/components/AnimatedStat";
import StandardLoader from "@/components/StandardLoader";
import LostConnectionState from "@/components/LostConnectionState";
import LoadErrorState from "@/components/LoadErrorState";
import { useConnectionRecovery } from "@/lib/useNetworkStatus";
import AnalyticsLineChart from "@/components/AnalyticsLineChart";
import PublicPageFooter from "@/components/PublicPageFooter";
import { useT } from "@/lib/i18n";

interface ImpactStory {
  itemName: string;
  progress: number;
  orgName?: string;
  received: number;
  required: number;
  unit: keyof typeof unitLabels;
}

export default function ImpactPage() {
  const t = useT();
  const [stats, setStats] = useState<SystemStats | null>(null);
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [successStories, setSuccessStories] = useState<ImpactStory[]>([]);
  const [snapshot, setSnapshot] = useState({
    activeNeeds: 0,
    itemsWithProgress: 0,
    criticalOpen: 0,
    districts: 0,
  });
  const [loading, setLoading] = useState(true);
  const [networkError, setNetworkError] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retryTick, setRetryTick] = useState(0);

  useEffect(() => {
    async function loadImpactData() {
      setLoading(true);
      setNetworkError(false);
      setError(null);
      try {
        const [statsData, orgsData, needsData] = await Promise.all([
          getSystemStats(),
          getOrganizations(true),
          getNeeds(undefined, false, true),
        ]);

        setStats(statsData);
        setOrganizations(orgsData);

        const activeNeeds = needsData.length;
        const itemsWithProgress = needsData.filter(
          (n) => (n.quantity_received || 0) > 0 || (n.quantity_confirmed || 0) > 0,
        ).length;
        const criticalOpen = needsData.filter((n) => {
          const filled = Math.max(n.quantity_received || 0, n.quantity_confirmed || 0);
          return n.priority === "CRITICAL" && filled < n.quantity_required;
        }).length;
        const districts = new Set(
          orgsData.map((o) => o.district).filter(Boolean),
        ).size;

        setSnapshot({
          activeNeeds,
          itemsWithProgress,
          criticalOpen,
          districts,
        });

        // Find fulfilled or highest progressed needs across all organizations for success stories (only real progress)
        const storiesSource = needsData
          .filter(
            (need) =>
              need.quantity_required > 0 &&
              ((need.quantity_received || 0) > 0 ||
                (need.quantity_confirmed || 0) > 0),
          )
          .map((item) => {
            const receivedOrConfirmed = Math.max(
              item.quantity_received || 0,
              item.quantity_confirmed || 0,
            );
            const progress = Math.min(
              100,
              Math.round((receivedOrConfirmed / item.quantity_required) * 100),
            );
            return {
              item,
              progress,
              receivedOrConfirmed,
            };
          })
          .sort(
            (a, b) =>
              b.progress - a.progress ||
              (b.item.quantity_received || 0) - (a.item.quantity_received || 0),
          );

        const topProgressed = storiesSource
          .filter((s) => s.progress >= 20)
          .slice(0, 3);
        const selectedForStories =
          topProgressed.length > 0 ? topProgressed : storiesSource.slice(0, 3);

        const storiesList: ImpactStory[] = selectedForStories.map(
          ({ item, progress, receivedOrConfirmed }) => {
            return {
              itemName: item.name,
              progress,
              orgName: item.section_detail?.organization_name,
              received: receivedOrConfirmed,
              required: item.quantity_required,
              unit: item.unit,
            };
          },
        );

        setSuccessStories(storiesList);
      } catch (error) {
        if (isNetworkApiError(error)) {
          setNetworkError(true);
        } else {
          setError(error instanceof Error ? error.message : "");
        }
        console.error("Failed to load impact data", error);
      } finally {
        setLoading(false);
      }
    }
    loadImpactData();
  }, [retryTick]);

  useConnectionRecovery(() => {
    setRetryTick((t) => t + 1);
  });

  if (loading) return <StandardLoader />;

  if (networkError && !stats && organizations.length === 0) {
    return (
      <LostConnectionState
        variant="page"
        onRetry={() => setRetryTick((t) => t + 1)}
      />
    );
  }

  if (error !== null && !stats && organizations.length === 0) {
    return (
      <LoadErrorState
        message={error}
        onRetry={() => setRetryTick((t) => t + 1)}
      />
    );
  }

  // Calculate real stats based on active platform data
  const provinces = stats ? stats.provinces_covered : 0;
  const totalOrgs = stats ? stats.verified_hospitals : organizations.length;
  const donorsOnboarded = stats ? stats.donors_onboarded.toLocaleString() : "0";
  const deliverySuccess = stats ? `${stats.delivery_success_rate}%` : "100%";

  const kpiCards = [
    {
      label: t("Provinces Reached"),
      value: provinces,
      suffix: "",
      subtitle: t("Regions receiving active support"),
      icon: MapPin,
      badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200/70",
    },
    {
      label: t("Hospitals Supported"),
      value: totalOrgs,
      suffix: "",
      subtitle: t("Verified healthcare facilities"),
      icon: Building2,
      badgeClass: "bg-indigo-50 text-indigo-600 border-indigo-200/70",
    },
    {
      label: t("Active Donors"),
      value: donorsOnboarded,
      suffix: "",
      subtitle: t("Registered contributors onboarded"),
      icon: HeartHandshake,
      badgeClass: "bg-rose-50 text-rose-600 border-rose-200/70",
    },
    {
      label: t("Delivery Success"),
      value: deliverySuccess,
      suffix: deliverySuccess.includes("%") ? "%" : "",
      subtitle: t("Confirmed supply completion rate"),
      icon: TrendingUp,
      badgeClass: "bg-teal-50 text-primary border-teal-200/70",
    },
  ];

  return (
    <div className="admin-flat min-h-screen bg-slate-50 flex flex-col font-sans">
      {/* Executive Hero Banner */}
      <section
        id="impact-header"
        className="dashboard-hero-banner relative overflow-hidden bg-slate-900 dashboard-hero-pattern border-b border-slate-800 px-4 sm:px-6 lg:px-8 py-12 sm:py-16"
      >
        <div className="max-w-7xl mx-auto flex flex-col lg:flex-row lg:items-end lg:justify-between gap-6">
          <div className="max-w-3xl">
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/20 text-xs font-semibold tracking-wider uppercase text-emerald-300">
              <Activity className="w-3.5 h-3.5" />
              {t("Our Nationwide Impact")}
            </span>
            <h1 className="mt-4 text-3xl sm:text-5xl font-bold tracking-tight text-white leading-tight">
              {t("Driving Change Across")}{" "}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-300 to-teal-200">
                {t("Sri Lanka")}
              </span>
            </h1>
            <p className="mt-4 text-base sm:text-lg text-slate-300 leading-relaxed max-w-2xl">
              {t("See how community generosity and coordinated efforts are actively equipping our healthcare system and saving lives.")}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <a
              href="#regional-map"
              className="inline-flex items-center gap-2 rounded-lg border border-white/25 bg-white/10 hover:bg-white/20 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white transition-colors"
            >
              <MapPin className="w-4 h-4" />
              {t("Explore Live Map")}
            </a>
            <Link
              href="/needs"
              className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2.5 text-xs sm:text-sm font-semibold text-teal-700 hover:bg-slate-50 transition-colors"
            >
              {t("View Current Needs")}
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* Main Content */}
      <div className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        {/* Core Metrics Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {kpiCards.map((stat) => {
            const Icon = stat.icon;
            const numericVal =
              typeof stat.value === "number"
                ? stat.value
                : parseInt(stat.value.toString().replace(/,/g, ""), 10) || 0;
            return (
              <div
                key={stat.label}
                className="bg-white rounded-xl border border-slate-200 p-4 flex items-center justify-between gap-3"
              >
                <div className="min-w-0 flex-1">
                  <span className="block text-xs font-semibold uppercase tracking-wider text-slate-500">
                    {stat.label}
                  </span>
                  <div className="mt-1.5 text-2xl font-bold text-slate-900 tracking-tight tabular-nums">
                    <AnimatedStat value={numericVal} />
                    {stat.suffix}
                  </div>
                  <p className="text-xs text-slate-500 mt-1">{stat.subtitle}</p>
                </div>
                <span
                  className={`w-10 h-10 rounded-lg border flex items-center justify-center shrink-0 ${stat.badgeClass}`}
                >
                  <Icon className="w-5 h-5" />
                </span>
              </div>
            );
          })}
        </div>

        {/* Live Fulfillment Snapshot Strip */}
        <div className="bg-white rounded-xl border border-slate-200 px-4 sm:px-5 py-3.5 grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4 lg:divide-x divide-slate-100">
          <div className="flex items-center gap-2.5 sm:gap-3">
            <ClipboardList className="w-4 h-4 text-primary shrink-0" />
            <div className="min-w-0">
              <p className="text-xs font-medium text-slate-500">
                {t("Active Needs Tracked")}
              </p>
              <p className="text-sm font-bold text-slate-900 tabular-nums">
                {snapshot.activeNeeds.toLocaleString()}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3 lg:pl-4">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <div className="min-w-0">
              <p className="text-xs font-medium text-slate-500">
                {t("Needs Receiving Support")}
              </p>
              <p className="text-sm font-bold text-slate-900 tabular-nums">
                {snapshot.itemsWithProgress.toLocaleString()}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3 lg:pl-4">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            <div className="min-w-0">
              <p className="text-xs font-medium text-slate-500">
                {t("Open Critical Items")}
              </p>
              <p className="text-sm font-bold text-slate-900 tabular-nums">
                {snapshot.criticalOpen.toLocaleString()}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3 lg:pl-4">
            <MapPin className="w-4 h-4 text-indigo-600 shrink-0" />
            <div className="min-w-0">
              <p className="text-xs font-medium text-slate-500">
                {t("Districts Represented")}
              </p>
              <p className="text-sm font-bold text-slate-900 tabular-nums">
                {snapshot.districts.toLocaleString()}
              </p>
            </div>
          </div>
        </div>

        {/* Analytics Chart Section */}
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-teal-50 text-primary border border-teal-200/70 flex items-center justify-center shrink-0">
                <BarChart3 className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-slate-900">
                  {t("Donation & Fulfillment Analytics")}
                </h2>
                <p className="text-xs text-slate-500">
                  {t("Monthly verified contributions and completed request volume")}
                </p>
              </div>
            </div>
            <span className="self-start sm:self-auto text-xs font-medium px-2.5 py-1 rounded-md bg-slate-100 text-slate-600 border border-slate-200 shrink-0 whitespace-nowrap">
              {t("Live Platform Data")}
            </span>
          </div>
          <div className="p-3 sm:p-5 lg:p-6">
            <AnalyticsLineChart data={stats?.monthly_trends} />
          </div>
        </div>

        {/* Regional Map & Success Stories */}
        <div
          id="regional-map"
          className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch"
        >
          {/* Left Column: Geographical Impact */}
          <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 flex flex-col overflow-hidden">
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
              <div className="min-w-0">
                <h2 className="text-sm sm:text-base font-semibold text-slate-900">
                  {t("Needs Distributed Across Regions")}
                </h2>
                <p className="text-xs text-slate-500">
                  {t("A live visualization of where organizations are currently receiving support.")}
                </p>
              </div>
              <span className="text-xs font-semibold px-2.5 py-1 rounded-md bg-teal-50 text-primary border border-teal-200/70 shrink-0 tabular-nums whitespace-nowrap">
                {organizations.length} {t("Facilities")}
              </span>
            </div>
            <div className="p-3 sm:p-4 flex-1 min-h-[340px] sm:min-h-[420px] lg:min-h-[500px]">
              <div className="w-full h-full min-h-[310px] sm:min-h-[390px] lg:min-h-[470px] bg-slate-50 rounded-lg overflow-hidden relative border border-slate-200">
                <AdvancedSriLankaMap organizations={organizations} />
              </div>
            </div>
          </div>

          {/* Right Column: Success Stories */}
          <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200 flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200">
              <span className="text-xs font-semibold uppercase tracking-wider text-primary">
                {t("Verified Milestones")}
              </span>
              <h2 className="text-sm sm:text-base font-semibold text-slate-900 mt-0.5">
                {t("Real Impact, Real Stories")}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {t("Every donation translates into direct support for healthcare facilities. Here are some of our most recent milestones achieved through your contributions.")}
              </p>
            </div>

            <div className="p-5 flex-1 flex flex-col justify-between gap-4">
              {successStories.length > 0 ? (
                <div className="space-y-4">
                  {successStories.map((story, i) => (
                    <article
                      key={i}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 p-4"
                    >
                      <div className="flex items-start gap-3">
                        <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200/70 flex items-center justify-center shrink-0 mt-0.5">
                          <CheckCircle2 className="w-4 h-4" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-2">
                            <h3 className="font-semibold text-slate-900 text-sm leading-snug">
                              {t("Success Story {n}: {item}", {
                                n: i + 1,
                                item: story.itemName,
                              })}
                            </h3>
                            <span className="text-xs font-bold px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200/70 tabular-nums shrink-0">
                              {story.progress}%
                            </span>
                          </div>
                          {story.orgName && (
                            <p className="text-xs font-medium text-primary mt-0.5">
                              {story.orgName}
                            </p>
                          )}
                          <p className="text-slate-600 text-xs leading-relaxed mt-2 mb-3">
                            {story.orgName
                              ? t(
                                  "Thanks to our donors, the requirement for {item} for {organization} reached {progress}% coverage, significantly improving local healthcare delivery.",
                                  {
                                    item: story.itemName,
                                    organization: story.orgName,
                                    progress: story.progress,
                                  },
                                )
                              : t(
                                  "Thanks to our donors, the requirement for {item} reached {progress}% coverage, significantly improving local healthcare delivery.",
                                  {
                                    item: story.itemName,
                                    progress: story.progress,
                                  },
                                )}
                          </p>

                          <div className="flex items-center justify-between text-xs text-slate-500 mb-1 tabular-nums">
                            <span>
                              {story.received.toLocaleString()} /{" "}
                              {story.required.toLocaleString()} {t(unitLabels[story.unit])}
                            </span>
                            <span className="font-semibold text-emerald-700">
                              {t("{n}% FULFILLED", { n: story.progress })}
                            </span>
                          </div>
                          <div className="w-full bg-slate-200 rounded-full h-1.5 overflow-hidden">
                            <div
                              className="bg-emerald-500 h-1.5 rounded-full transition-all duration-700 ease-out"
                              style={{ width: `${story.progress}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <div className="flex-1 p-8 text-center rounded-xl border border-dashed border-slate-200 bg-slate-50/60 flex flex-col items-center justify-center">
                  <CheckCircle2 className="w-9 h-9 text-emerald-500 mb-2.5" />
                  <h3 className="font-semibold text-slate-900 text-sm mb-1">
                    {t("No Impact Stories Yet")}
                  </h3>
                  <p className="text-xs text-slate-500 max-w-xs leading-relaxed">
                    {t("Real stories and milestone updates will appear here as ongoing needs are fulfilled.")}
                  </p>
                </div>
              )}

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                <span className="text-slate-500">
                  {t("Want to support an active hospital need?")}
                </span>
                <Link
                  href="/needs"
                  className="font-semibold text-primary hover:text-teal-700 inline-flex items-center gap-1 transition-colors shrink-0"
                >
                  {t("Browse All Needs")}
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          </div>
        </div>

        {/* Call To Action Card */}
        <section className="bg-white rounded-xl border border-slate-200 p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="max-w-2xl">
            <span className="text-xs font-semibold uppercase tracking-wider text-primary">
              {t("Get Involved")}
            </span>
            <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight mt-1">
              {t("Ready to make your impact?")}
            </h2>
            <p className="text-sm sm:text-base text-slate-600 mt-2 leading-relaxed">
              {t(
                "Join the donors making a difference in the national healthcare system. Every contribution counts.",
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Link
              href="/login?tab=register"
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-primary hover:bg-teal-700 text-white rounded-lg font-semibold text-sm transition-colors"
            >
              {t("Become a Donor")}
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/needs"
              className="inline-flex items-center justify-center px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-semibold text-sm transition-colors"
            >
              {t("View Current Needs")}
            </Link>
            <Link
              href="/about"
              className="inline-flex items-center justify-center px-4 py-2.5 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 rounded-lg font-semibold text-sm transition-colors"
            >
              {t("About NeedMap")}
            </Link>
          </div>
        </section>
      </div>

      <PublicPageFooter />
    </div>
  );
}
