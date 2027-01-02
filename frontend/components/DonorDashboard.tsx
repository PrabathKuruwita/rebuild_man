"use client";

import { useEffect, useState, useCallback, useMemo } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { useAuth } from "@/lib/AuthContext";
import {
  Donation,
  NeedItem,
  Organization,
  getDonations,
  getOrganizations,
  cancelDonation,
  priorityColors,
  priorityLabels,
  unitLabels,
  isNetworkApiError,
} from "@/lib/api";
import Link from "next/link";
import {
  HeartHandshake,
  Clock,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Eye,
  Trash2,
  Calendar,
  Gift,
  Pencil,
  Info,
  User as UserIcon,
  Building2,
  BarChart3,
  LayoutGrid,
  List as ListIcon,
  MapPin,
  Heart,
  ArrowRight,
  Flame,
  ShieldCheck,
} from "lucide-react";
import {
  PieChart,
  Pie,
  Cell,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
} from "recharts";
import StandardLoader from "@/components/StandardLoader";
import LostConnectionState from "@/components/LostConnectionState";
import LoadErrorState from "@/components/LoadErrorState";
import SearchBar from "@/components/SearchBar";
import Pagination, { paginateItems } from "@/components/Pagination";
import ModalCloseButton from "@/components/ModalCloseButton";
import { useConnectionRecovery } from "@/lib/useNetworkStatus";
import DonateModal from "@/components/DonateModal";
import EditPledgeModal from "@/components/EditPledgeModal";
import { useEscapeKey } from "@/lib/useEscapeKey";
import CommunityIssuesTable from "@/components/CommunityIssuesTable";
import { msg, translateServerText, useT, type TextKey } from "@/lib/i18n";
import { popupProps } from "@/lib/popup";

const pledgeStatusLabels = {
  PENDING: "Pending",
  CONFIRMED: "Confirmed",
  FULFILLED: "Delivered",
  CANCELLED: "Cancelled",
} as const satisfies Record<Donation["status"], TextKey>;

export default function DonorDashboard() {
  const t = useT();
  const unitName = (unit: string | undefined) =>
    t(unitLabels[unit as NeedItem["unit"]] ?? "Units");
  // "ORG_ADMIN" -> " (ORG ADMIN)"
  const roleSuffix = (role: string | undefined) =>
    role ? ` (${translateServerText(t, role.replace("_", " "))})` : "";
  const { user } = useAuth();
  const searchParams = useSearchParams();
  const router = useRouter();
  const donationIdParam = searchParams.get("donation");
  const [donations, setDonations] = useState<Donation[]>([]);
  const [needsMap, setNeedsMap] = useState<Map<number, NeedItem>>(new Map());
  const [organizationsList, setOrganizationsList] = useState<Organization[]>([]);
  const [loading, setLoading] = useState(true);
  const [networkError, setNetworkError] = useState(false);
  const [error, setError] = useState("");
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setIsMounted(true), 0);
    return () => clearTimeout(timer);
  }, []);
  const [message, setMessage] = useState<TextKey | "">("");

  // Search and Filter States
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [donorTypeFilter, setDonorTypeFilter] = useState("ALL");

  // UI Navigation, Quick Discovery & Quick-View States
  const [activeTab, setActiveTab] = useState<"discover" | "pledges" | "issues" | "analytics">("discover");
  const [needFilterPill, setNeedFilterPill] = useState<"ALL" | "CRITICAL">("ALL");
  const [hospitalFilter, setHospitalFilter] = useState<string>("ALL");
  const [districtFilter, setDistrictFilter] = useState<string>("ALL");
  const [viewMode, setViewMode] = useState<"grid" | "table">("grid");
  const [discoveryPage, setDiscoveryPage] = useState(1);
  const [discoveryPageSize, setDiscoveryPageSize] = useState(12);
  const [historyPage, setHistoryPage] = useState(1);
  const [historyPageSize, setHistoryPageSize] = useState(10);
  const [quickViewNeed, setQuickViewNeed] = useState<NeedItem | null>(null);
  const [donateModalNeed, setDonateModalNeed] = useState<NeedItem | null>(null);

  // Dialog / Modal States
  const [cancelTargetId, setCancelTargetId] = useState<number | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelReasonOption, setCancelReasonOption] = useState("");
  const [isCancelling, setIsCancelling] = useState(false);
  const [viewingDonation, setViewingDonation] = useState<Donation | null>(null);

  // Stepper dismissal state
  const [dismissedPledges, setDismissedPledges] = useState<number[]>(() => {
    if (typeof window !== "undefined") {
      const stored = localStorage.getItem("dismissed_pledges");
      return stored ? JSON.parse(stored) : [];
    }
    return [];
  });

  const dismissPledge = (id: number) => {
    const updated = [...dismissedPledges, id];
    setDismissedPledges(updated);
    localStorage.setItem("dismissed_pledges", JSON.stringify(updated));
  };

  const [editingDonation, setEditingDonation] = useState<Donation | null>(null);

  const fetchData = useCallback(async () => {
    try {
      setError("");
      const [donationsData, orgsData] = await Promise.all([
        getDonations(),
        getOrganizations(),
      ]);

      setDonations(donationsData);
      setOrganizationsList(orgsData);

      // Build Needs Map
      const nMap = new Map<number, NeedItem>();
      orgsData.forEach((org) => {
        org.sections?.forEach((section) => {
          section.needs?.forEach((need) => {
            nMap.set(need.id, {
              ...need,
              section_detail: {
                id: section.id,
                name: section.name,
                organization: org.id,
                organization_name: org.name,
              },
            });
          });
        });
      });
      setNeedsMap(nMap);
      setNetworkError(false);
    } catch (err) {
      console.error("Failed to load donor dashboard data:", err);
      if (isNetworkApiError(err)) {
        setNetworkError(true);
      } else {
        setError(msg("Failed to load dashboard data. Please try again later."));
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    Promise.resolve().then(() => {
      if (mounted) {
        fetchData();
      }
    });
    return () => {
      mounted = false;
    };
  }, [fetchData]);

  const selectedViewingDonation = (() => {
    if (donationIdParam && donations.length > 0) {
      const donationId = parseInt(donationIdParam, 10);
      const found = donations.find((d) => d.id === donationId);
      if (found) return found;
    }
    return viewingDonation;
  })();

  const handleStartEdit = (donation: Donation) => {
    setEditingDonation(donation);

    // Fetch real-time updated organizations and needs
    getOrganizations().then((orgsData) => {
      setOrganizationsList(orgsData);
      const nMap = new Map<number, NeedItem>();
      orgsData.forEach((org) => {
        org.sections?.forEach((section) => {
          section.needs?.forEach((need) => {
            nMap.set(need.id, {
              ...need,
              section_detail: {
                id: section.id,
                name: section.name,
                organization: org.id,
                organization_name: org.name,
              },
            });
          });
        });
      });
      setNeedsMap(nMap);
    }).catch(console.error);
  };

  // Compute Metrics
  const totalPledges = donations.length;
  const fulfilledDonations = donations.filter((d) => d.status === "FULFILLED");
  const successfulDeliveries = fulfilledDonations.length;
  const inFlightPledgesCount = donations.filter(
    (d) => d.status === "PENDING" || d.status === "CONFIRMED",
  ).length;

  // Delivery Success Rate calculation compatible with real world (excluding surplus auto-cancellations)
  const completedPledges = donations.filter(
    (d) =>
      d.status === "FULFILLED" ||
      (d.status === "CANCELLED" &&
        !(d.cancellation_reason || "")
          .toLowerCase()
          .includes("surplus")),
  );

  const deliverySuccessRate =
    completedPledges.length > 0
      ? Math.round((successfulDeliveries / completedPledges.length) * 100)
      : 100;

  // Unique organizations supported
  const supportedOrgs = new Set(
    donations
      .map((d) => needsMap.get(d.need_item)?.section_detail?.organization)
      .filter(Boolean),
  );
  const totalOrgsSupported = supportedOrgs.size;

  // Org lookup for district filter & cards
  const orgLookupMap = useMemo(() => {
    const map = new Map<number, Organization>();
    organizationsList.forEach((o) => map.set(o.id, o));
    return map;
  }, [organizationsList]);

  const hospitalOptions = useMemo(() => {
    return Array.from(
      new Set(organizationsList.map((o) => o.name).filter(Boolean))
    ).sort();
  }, [organizationsList]);

  const districtOptions = useMemo(() => {
    return Array.from(
      new Set(organizationsList.map((o) => o.district).filter(Boolean))
    ).sort();
  }, [organizationsList]);

  // Active (unfulfilled / in-progress) needs for Quick Discovery
  const allDiscoveryNeeds = useMemo(() => {
    const priorityRank: Record<string, number> = {
      CRITICAL: 0,
      ESSENTIAL: 1,
      NICE: 2,
    };
    return Array.from(needsMap.values())
      .filter((n) => n.quantity_confirmed < n.quantity_required)
      .sort((a, b) => {
        const rankDiff = (priorityRank[a.priority] ?? 3) - (priorityRank[b.priority] ?? 3);
        if (rankDiff !== 0) return rankDiff;
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      });
  }, [needsMap]);

  const urgentHospitalNeedsCount = useMemo(
    () =>
      allDiscoveryNeeds.filter(
        (n) => n.priority === "CRITICAL" && n.quantity_confirmed < n.quantity_required
      ).length,
    [allDiscoveryNeeds]
  );

  const filteredDiscoveryNeeds = useMemo(() => {
    return allDiscoveryNeeds.filter((need) => {
      if (needFilterPill === "CRITICAL" && need.priority !== "CRITICAL") {
        return false;
      }
      const orgId = need.section_detail?.organization;
      const orgObj = orgId ? orgLookupMap.get(orgId) : undefined;
      const orgName = need.section_detail?.organization_name || orgObj?.name || "";
      const district = orgObj?.district || "";

      if (hospitalFilter !== "ALL" && orgName !== hospitalFilter) {
        return false;
      }
      if (districtFilter !== "ALL" && district !== districtFilter) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        return (
          need.name.toLowerCase().includes(q) ||
          orgName.toLowerCase().includes(q) ||
          (need.section_detail?.name || "").toLowerCase().includes(q) ||
          district.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [
    allDiscoveryNeeds,
    needFilterPill,
    hospitalFilter,
    districtFilter,
    searchQuery,
    orgLookupMap,
  ]);

  const { pageItems: paginatedDiscoveryNeeds, safePage: safeDiscoveryPage } =
    paginateItems(filteredDiscoveryNeeds, discoveryPage, discoveryPageSize);

  // Pie Chart Data: Status breakdown
  const statusCounts = donations.reduce(
    (acc, d) => {
      acc[d.status] = (acc[d.status] || 0) + 1;
      return acc;
    },
    { PENDING: 0, CONFIRMED: 0, FULFILLED: 0, CANCELLED: 0 } as Record<
      string,
      number
    >,
  );

  const pieChartData = [
    { name: t("Pending Verification"), value: statusCounts.PENDING, color: "#F59E0B" },
    { name: t("Confirmed"), value: statusCounts.CONFIRMED, color: "#10B981" },
    { name: t("Delivered"), value: statusCounts.FULFILLED, color: "#8B5CF6" },
    { name: t("Cancelled"), value: statusCounts.CANCELLED, color: "#EF4444" },
  ].filter((d) => d.value > 0);

  // Bar Chart Data: Contributions per Organization
  const orgQtyMap = donations.reduce(
    (acc, d) => {
      const orgName =
        needsMap.get(d.need_item)?.section_detail?.organization_name ||
        t("Unknown Organization");
      acc[orgName] = (acc[orgName] || 0) + d.quantity;
      return acc;
    },
    {} as Record<string, number>,
  );

  const barChartData = Object.entries(orgQtyMap)
    .map(([name, value]) => ({ name, fullName: name, value }))
    .sort((a, b) => b.value - a.value);

  // Active Pledges (PENDING, CONFIRMED, FULFILLED, or CANCELLED and not dismissed, sorted newest first)
  const activePledges = donations
    .filter(
      (d) =>
        (d.status === "PENDING" ||
          d.status === "CONFIRMED" ||
          d.status === "FULFILLED" ||
          d.status === "CANCELLED") &&
        !dismissedPledges.includes(d.id),
    )
    .sort(
      (a, b) =>
        new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
    );

  // Filtered History
  const filteredHistory = donations
    .filter((d) => {
      if (statusFilter !== "ALL" && d.status !== statusFilter) return false;

      const isOrg =
        d.donor_type === "organization" ||
        Boolean(d.organization_name && d.organization_name.trim());
      const type = isOrg ? "organization" : "private";
      if (donorTypeFilter !== "ALL" && type !== donorTypeFilter) return false;

      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase().trim();
        const need = needsMap.get(d.need_item);
        const needName = (d.need_item_detail?.name || `Need ${d.need_item}`).toLowerCase();
        const orgName = (need?.section_detail?.organization_name || "").toLowerCase();
        const sectionName = (need?.section_detail?.name || "").toLowerCase();
        const dateStr = new Date(d.created_at).toLocaleDateString().toLowerCase();
        const donorOrgName = (d.organization_name || "").toLowerCase();

        return (
          needName.includes(query) ||
          orgName.includes(query) ||
          sectionName.includes(query) ||
          dateStr.includes(query) ||
          type.includes(query) ||
          donorOrgName.includes(query)
        );
      }

      return true;
    })
    .sort(
      (a, b) =>
        new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
    );

  const { pageItems: paginatedHistory, safePage: safeHistoryPage } =
    paginateItems(filteredHistory, historyPage, historyPageSize);

  const handlePledgeSaved = async () => {
    setMessage("Your pledge was updated successfully.");
    setEditingDonation(null);
    await fetchData();
    setTimeout(() => setMessage(""), 3500);
  };

  // Handle Cancel Pledge Submit
  const handleCancelSubmit = async () => {
    if (cancelTargetId === null) return;
    setIsCancelling(true);
    try {
      await cancelDonation(cancelTargetId, cancelReason);
      setMessage("Your pledge was cancelled successfully.");
      setCancelTargetId(null);
      setCancelReason("");
      setCancelReasonOption("");
      await fetchData();
      setTimeout(() => setMessage(""), 3500);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : msg("Failed to cancel pledge."),
      );
    } finally {
      setIsCancelling(false);
    }
  };

  useConnectionRecovery(() => {
    void fetchData();
  });

  const handleCloseCancel = () => {
    if (isCancelling) return;
    setCancelTargetId(null);
    setCancelReason("");
    setCancelReasonOption("");
  };

  const handleCloseViewing = () => {
    setViewingDonation(null);
    router.replace("/");
  };

  useEscapeKey(quickViewNeed !== null, () => setQuickViewNeed(null));
  useEscapeKey(cancelTargetId !== null, handleCloseCancel);
  useEscapeKey(selectedViewingDonation !== null, handleCloseViewing);

  if (loading) return <StandardLoader />;

  if (networkError && donations.length === 0 && organizationsList.length === 0) {
    return (
      <LostConnectionState variant="page" onRetry={() => void fetchData()} />
    );
  }

  if (error && donations.length === 0 && organizationsList.length === 0) {
    return (
      <LoadErrorState
        message={translateServerText(t, error)}
        onRetry={() => void fetchData()}
      />
    );
  }

  const quickViewOrg = quickViewNeed?.section_detail?.organization
    ? orgLookupMap.get(quickViewNeed.section_detail.organization)
    : undefined;
  const quickViewPastPledges = quickViewNeed
    ? donations.filter((d) => d.need_item === quickViewNeed.id)
    : [];
  const topCriticalNeed = allDiscoveryNeeds.find(
    (n) => n.priority === "CRITICAL" && n.quantity_required - n.quantity_confirmed > 0
  );
  const topCriticalOrg = topCriticalNeed?.section_detail?.organization
    ? orgLookupMap.get(topCriticalNeed.section_detail.organization)
    : undefined;
  const hasActiveDiscoveryFilter =
    needFilterPill !== "ALL" ||
    hospitalFilter !== "ALL" ||
    districtFilter !== "ALL" ||
    Boolean(searchQuery.trim());

  return (
    <div className="min-h-screen bg-slate-50 pb-24 font-sans overflow-x-clip">
      {/* Executive Donor Hero Banner */}
      <div
        id="donor-header"
        className="dashboard-hero-banner relative overflow-hidden bg-gradient-to-br from-slate-900 via-teal-950 to-emerald-900 text-white pb-20 pt-22 sm:pt-26 px-3 sm:px-4 lg:px-5"
      >
        <div className="absolute inset-0 dashboard-hero-pattern opacity-40 pointer-events-none" />
        <div className="absolute -top-24 -right-24 w-96 h-96 rounded-full bg-teal-500/20 blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -left-16 w-72 h-72 rounded-full bg-emerald-500/15 blur-3xl pointer-events-none" />

        <div className="w-full relative z-10">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/15 backdrop-blur-sm text-xs font-semibold text-emerald-200">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                <span>{t("Verified Donor Portal")}</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white font-heading">
                {t("Welcome back, {name}", { name: user?.username ?? "" })}
              </h1>
              <p className="text-xs sm:text-sm text-slate-300 font-medium">
                {totalOrgsSupported === 1
                  ? t("Supporting 1 organization")
                  : t("Supporting {n} organizations", { n: totalOrgsSupported })}{" "}
                ·{" "}
                {totalPledges === 1
                  ? t("1 contribution logged")
                  : t("{n} contributions logged", { n: totalPledges })}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => setActiveTab("pledges")}
                className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-lg bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs sm:text-sm font-semibold leading-none whitespace-nowrap backdrop-blur-sm transition-colors cursor-pointer"
              >
                <Clock className="w-4 h-4 text-emerald-300" />
                <span>{t("My Pledges")}</span>
                {inFlightPledgesCount > 0 && (
                  <span className="px-1.5 py-0.5 text-xs font-bold rounded-full bg-emerald-400/25 text-emerald-100 tabular-nums">
                    {inFlightPledgesCount}
                  </span>
                )}
              </button>
              <Link
                href="/needs"
                className="bg-white text-teal-700 hover:bg-teal-50 transition px-4 py-2.5 rounded-lg text-xs sm:text-sm font-semibold shadow-md inline-flex items-center gap-2"
              >
                <HeartHandshake className="w-4 h-4" />
                <span>{t("Explore All Needs")}</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* Main Container overlapping Header */}
      <div className="w-full px-3 sm:px-4 lg:px-5 -mt-12 relative z-10 space-y-6">
        {/* Banner Alert messages */}
        {message && (
          <div className="p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl flex items-center gap-2.5 animate-fade-in shadow-sm">
            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
            <span className="text-xs sm:text-sm font-semibold">{t(message)}</span>
          </div>
        )}
        {error && (
          <div className="p-3.5 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl flex items-center gap-2.5 animate-fade-in shadow-sm">
            <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />
            <span className="text-xs sm:text-sm font-semibold">{translateServerText(t, error)}</span>
          </div>
        )}

        {/* Executive 4-Card KPI Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch">
          {/* Card 1: My Total Donations */}
          <div className="h-full p-5 rounded-xl bg-white shadow-sm border border-slate-200/80 flex items-center justify-between gap-3 hover:shadow-md hover:border-slate-300/90 transition-all">
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500 truncate">
                {t("My Total Donations")}
              </p>
              <p className="text-2xl sm:text-3xl font-extrabold text-slate-900 my-1 tracking-tight tabular-nums">
                {totalPledges}
              </p>
              <p className="text-xs text-slate-500 font-medium truncate">
                {totalOrgsSupported === 1
                  ? t("1 organization supported")
                  : t("{n} organizations supported", { n: totalOrgsSupported })}
              </p>
            </div>
            <div className="w-11 h-11 rounded-xl bg-teal-50 text-teal-700 border border-teal-200/70 flex items-center justify-center shrink-0">
              <HeartHandshake className="w-5 h-5" />
            </div>
          </div>

          {/* Card 2: Active Pledges */}
          <button
            type="button"
            onClick={() => setActiveTab("pledges")}
            className="h-full p-5 rounded-xl bg-white shadow-sm border border-slate-200/80 flex items-center justify-between gap-3 hover:shadow-md hover:border-amber-300/80 transition-all text-left cursor-pointer group"
          >
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500 truncate">
                {t("Active Pledges")}
              </p>
              <p className="text-2xl sm:text-3xl font-extrabold text-slate-900 my-1 tracking-tight tabular-nums">
                {inFlightPledgesCount}
              </p>
              <p className="text-xs text-slate-500 font-medium truncate group-hover:text-amber-700 transition-colors">
                {successfulDeliveries === 1
                  ? t("1 fulfilled delivery")
                  : t("{n} fulfilled deliveries", { n: successfulDeliveries })}
              </p>
            </div>
            <div className="w-11 h-11 rounded-xl bg-amber-50 text-amber-600 border border-amber-200/70 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
              <Clock className="w-5 h-5" />
            </div>
          </button>

          {/* Card 3: Urgent Organization Needs */}
          <button
            type="button"
            onClick={() => {
              setActiveTab("discover");
              setNeedFilterPill("CRITICAL");
            }}
            className="h-full p-5 rounded-xl bg-white shadow-sm border border-slate-200/80 flex items-center justify-between gap-3 hover:shadow-md hover:border-rose-300/80 transition-all text-left cursor-pointer group"
          >
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500 truncate">
                  {t("Urgent Organization Needs")}
                </p>
                {urgentHospitalNeedsCount > 0 && (
                  <span className="relative flex h-2 w-2 shrink-0">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-rose-500"></span>
                  </span>
                )}
              </div>
              <p className="text-2xl sm:text-3xl font-extrabold text-slate-900 my-1 tracking-tight tabular-nums">
                {urgentHospitalNeedsCount}
              </p>
              <p className="text-xs text-rose-600 font-semibold truncate">
                {urgentHospitalNeedsCount > 0
                  ? t("Click to view critical items")
                  : t("All critical needs covered")}
              </p>
            </div>
            <div className="w-11 h-11 rounded-xl bg-rose-50 text-rose-600 border border-rose-200/70 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
              <AlertCircle className="w-5 h-5" />
            </div>
          </button>

          {/* Card 4: Fulfilled Impact */}
          <div className="h-full p-5 rounded-xl bg-white shadow-sm border border-slate-200/80 flex items-center justify-between gap-3 hover:shadow-md hover:border-slate-300/90 transition-all">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500 truncate">
                  {t("Fulfilled Impact")}
                </p>
                <div className="relative cursor-help text-slate-400 hover:text-slate-600 group/info flex items-center">
                  <Info className="w-3.5 h-3.5" />
                  <div className="absolute bottom-full right-0 mb-2 w-60 bg-slate-900 text-white text-xs font-medium leading-relaxed p-2.5 rounded-lg shadow-xl opacity-0 group-hover/info:opacity-100 pointer-events-none transition-opacity z-30">
                    {t("Calculated as Delivered / Relevant Completed Pledges. Auto-cancellations due to surplus are excluded.")}
                  </div>
                </div>
              </div>
              <p className="text-2xl sm:text-3xl font-extrabold text-slate-900 my-1 tracking-tight tabular-nums">
                {deliverySuccessRate}%
              </p>
              <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden mt-1.5">
                <div
                  className="h-full bg-emerald-500 rounded-full transition-all duration-700"
                  style={{ width: `${deliverySuccessRate}%` }}
                />
              </div>
            </div>
            <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200/70 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-5 h-5" />
            </div>
          </div>
        </div>

        {/* Two-Zone Control Bar (sticky only on desktop so mobile keeps full viewport) */}
        <div className="lg:sticky lg:top-20 z-20 bg-white/95 backdrop-blur-md rounded-xl border border-slate-200/80 shadow-sm overflow-hidden">
          {/* Top Zone: Tabs + Search */}
          <div className="px-3 sm:px-4 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setActiveTab("discover")}
                className={`inline-flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-lg border transition-all cursor-pointer ${
                  activeTab === "discover"
                    ? "bg-teal-50 text-teal-700 border-teal-200/80 shadow-2xs"
                    : "bg-transparent text-slate-600 border-transparent hover:bg-slate-50 hover:text-slate-900"
                }`}
              >
                <HeartHandshake className="w-4 h-4 shrink-0" />
                <span>{t("Organization Needs")}</span>
                <span
                  className={`px-1.5 py-0.5 text-xs font-bold rounded-full tabular-nums ${
                    activeTab === "discover"
                      ? "bg-white text-teal-700"
                      : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {filteredDiscoveryNeeds.length}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("pledges")}
                className={`inline-flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-lg border transition-all cursor-pointer ${
                  activeTab === "pledges"
                    ? "bg-teal-50 text-teal-700 border-teal-200/80 shadow-2xs"
                    : "bg-transparent text-slate-600 border-transparent hover:bg-slate-50 hover:text-slate-900"
                }`}
              >
                <Clock className="w-4 h-4 shrink-0" />
                <span>{t("My Pledges")}</span>
                <span
                  className={`px-1.5 py-0.5 text-xs font-bold rounded-full tabular-nums ${
                    activeTab === "pledges"
                      ? "bg-white text-teal-700"
                      : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {filteredHistory.length}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("analytics")}
                className={`inline-flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-lg border transition-all cursor-pointer ${
                  activeTab === "analytics"
                    ? "bg-teal-50 text-teal-700 border-teal-200/80 shadow-2xs"
                    : "bg-transparent text-slate-600 border-transparent hover:bg-slate-50 hover:text-slate-900"
                }`}
              >
                <BarChart3 className="w-4 h-4 shrink-0" />
                <span>{t("Analytics")}</span>
                <span
                  className={`px-1.5 py-0.5 text-xs font-bold rounded-full tabular-nums ${
                    activeTab === "analytics"
                      ? "bg-white text-teal-700"
                      : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {totalPledges}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("issues")}
                className={`inline-flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-lg border transition-all cursor-pointer ${
                  activeTab === "issues"
                    ? "bg-teal-50 text-teal-700 border-teal-200/80 shadow-2xs"
                    : "bg-transparent text-slate-600 border-transparent hover:bg-slate-50 hover:text-slate-900"
                }`}
              >
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{t("Community Issues")}</span>
              </button>
            </div>

            {/* Search Input */}
            <SearchBar
              id="donor-pledge-search"
              name="search"
              value={searchQuery}
              onChange={(val) => {
                setSearchQuery(val);
                setDiscoveryPage(1);
                setHistoryPage(1);
              }}
              placeholder={
                activeTab === "discover"
                  ? t("Search needs, organizations, districts...")
                  : t("Search pledge, need, date...")
              }
              containerClassName="w-full lg:w-80 xl:w-[360px] shrink-0"
            />
          </div>

          {/* Bottom Zone: Contextual Filter Strip */}
          {(activeTab === "discover" || activeTab === "pledges") && (
            <div className="px-4 py-2.5 bg-slate-50/80 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2.5">
              {activeTab === "discover" && (
                <>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setNeedFilterPill("ALL");
                        setHospitalFilter("ALL");
                        setDistrictFilter("ALL");
                        setDiscoveryPage(1);
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                        needFilterPill === "ALL" &&
                        hospitalFilter === "ALL" &&
                        districtFilter === "ALL"
                          ? "bg-primary text-white border-primary shadow-2xs"
                          : "bg-white text-slate-600 border-slate-200 hover:bg-slate-100"
                      }`}
                    >
                      {t("All Needs")}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setNeedFilterPill((prev) =>
                          prev === "CRITICAL" ? "ALL" : "CRITICAL"
                        );
                        setDiscoveryPage(1);
                      }}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                        needFilterPill === "CRITICAL"
                          ? "bg-rose-600 text-white border-rose-600 shadow-2xs"
                          : "bg-white text-rose-700 border-rose-200 hover:bg-rose-50"
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          needFilterPill === "CRITICAL" ? "bg-white" : "bg-rose-500"
                        }`}
                      />
                      {t("Critical Only")}
                    </button>

                    <div className="h-4 w-px bg-slate-200 hidden sm:block mx-0.5" />

                    <select
                      aria-label={t("Filter by Organization")}
                      value={hospitalFilter}
                      onChange={(e) => {
                        setHospitalFilter(e.target.value);
                        setDiscoveryPage(1);
                      }}
                      className="form-select w-auto min-w-[180px] max-w-full flex-1 sm:flex-initial"
                    >
                      <option value="ALL">{t("All Organizations")}</option>
                      {hospitalOptions.map((h) => (
                        <option key={h} value={h}>
                          {h}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label={t("Filter by District")}
                      value={districtFilter}
                      onChange={(e) => {
                        setDistrictFilter(e.target.value);
                        setDiscoveryPage(1);
                      }}
                      className="form-select w-auto min-w-[140px] max-w-full flex-1 sm:flex-initial"
                    >
                      <option value="ALL">{t("All Districts")}</option>
                      {districtOptions.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>

                    {hasActiveDiscoveryFilter && (
                      <button
                        type="button"
                        onClick={() => {
                          setNeedFilterPill("ALL");
                          setHospitalFilter("ALL");
                          setDistrictFilter("ALL");
                          setSearchQuery("");
                          setDiscoveryPage(1);
                        }}
                        className="text-xs font-semibold text-teal-700 hover:text-teal-800 px-2 py-1 cursor-pointer"
                      >
                        {t("Reset filters")}
                      </button>
                    )}
                  </div>

                  <div className="inline-flex border border-slate-200 rounded-lg overflow-hidden bg-white p-0.5 gap-0.5 ml-auto">
                    <button
                      type="button"
                      onClick={() => setViewMode("grid")}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition cursor-pointer ${
                        viewMode === "grid"
                          ? "bg-teal-50 text-teal-700"
                          : "text-slate-500 hover:text-slate-800"
                      }`}
                      title={t("Grid View")}
                      aria-label={t("Grid View")}
                    >
                      <LayoutGrid className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">{t("Grid")}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode("table")}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition cursor-pointer ${
                        viewMode === "table"
                          ? "bg-teal-50 text-teal-700"
                          : "text-slate-500 hover:text-slate-800"
                      }`}
                      title={t("Dense Table View")}
                      aria-label={t("Dense Table View")}
                    >
                      <ListIcon className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">{t("Table")}</span>
                    </button>
                  </div>
                </>
              )}

              {activeTab === "pledges" && (
                <div className="flex flex-wrap items-center gap-2 w-full">
                  <select
                    id="donor-type-filter"
                    name="donor_type_filter"
                    autoComplete="off"
                    value={donorTypeFilter}
                    onChange={(e) => {
                      setDonorTypeFilter(e.target.value);
                      setHistoryPage(1);
                    }}
                    className="form-select w-auto min-w-[130px]"
                  >
                    <option value="ALL">{t("All Types")}</option>
                    <option value="private">{t("Private")}</option>
                    <option value="organization">{t("Organization")}</option>
                  </select>
                  <select
                    id="status-filter"
                    name="status_filter"
                    autoComplete="off"
                    value={statusFilter}
                    onChange={(e) => {
                      setStatusFilter(e.target.value);
                      setHistoryPage(1);
                    }}
                    className="form-select w-auto min-w-[145px]"
                  >
                    <option value="ALL">{t("All Statuses")}</option>
                    <option value="PENDING">{t("Pending")}</option>
                    <option value="CONFIRMED">{t("Confirmed")}</option>
                    <option value="FULFILLED">{t("Delivered")}</option>
                    <option value="CANCELLED">{t("Cancelled")}</option>
                  </select>
                </div>
              )}
            </div>
          )}
        </div>

        {/* TAB 4: COMMUNITY REPORTED ISSUES */}
        {activeTab === "issues" && (
          <CommunityIssuesTable roleView="DONOR" />
        )}

        {/* TAB 1: HIGH-DENSITY NEEDS DISCOVERY */}
        {activeTab === "discover" && (
          <div>
            {/* Priority Spotlight Banner */}
            {topCriticalNeed && needFilterPill !== "CRITICAL" && !searchQuery.trim() && (
              <div className="mb-5 p-4 rounded-xl bg-gradient-to-r from-rose-50 via-white to-white border border-rose-200/80 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start sm:items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-lg bg-rose-100 text-rose-600 border border-rose-200 flex items-center justify-center shrink-0">
                    <Flame className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold uppercase tracking-wider text-rose-700">
                        {t("Priority Spotlight")}
                      </span>
                      {topCriticalOrg?.district && (
                        <span className="text-xs font-medium text-slate-500">
                          · {topCriticalOrg.district}
                        </span>
                      )}
                    </div>
                    <p className="text-sm sm:text-base font-bold text-slate-900 break-words sm:truncate">
                      {topCriticalNeed.name}{" "}
                      <span className="font-medium text-slate-500 text-xs sm:text-sm">
                        — {topCriticalNeed.section_detail?.organization_name} (
                        {t("{quantity} {unit} still needed", {
                          quantity: Math.max(
                            0,
                            topCriticalNeed.quantity_required -
                              topCriticalNeed.quantity_confirmed
                          ),
                          unit: t(unitLabels[topCriticalNeed.unit]),
                        })}
                        )
                      </span>
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setDonateModalNeed(topCriticalNeed)}
                  className="inline-flex items-center justify-center gap-1.5 h-9 px-4 w-full sm:w-auto bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-semibold leading-none whitespace-nowrap rounded-lg shadow-xs transition-colors cursor-pointer shrink-0"
                >
                  <span>{t("Fulfill Urgent Need")}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            )}

            {filteredDiscoveryNeeds.length === 0 ? (
              <div className="bg-white rounded-xl border border-dashed border-slate-200 p-10 text-center">
                <Gift className="w-9 h-9 text-slate-300 mx-auto mb-2.5" />
                <p className="text-sm sm:text-base font-semibold text-slate-800">
                  {t("No matching organization needs")}
                </p>
                <p className="text-xs sm:text-sm text-slate-500 mt-1">
                  {t("Try clearing your filters or searching for another item or organization.")}
                </p>
              </div>
            ) : viewMode === "grid" ? (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                {paginatedDiscoveryNeeds.map((need) => {
                  const pct =
                    need.quantity_required > 0
                      ? Math.min(
                          100,
                          Math.round(
                            (need.quantity_confirmed / need.quantity_required) *
                              100
                          )
                        )
                      : 0;
                  const rem = Math.max(
                    0,
                    need.quantity_required - need.quantity_confirmed
                  );
                  const orgObj = need.section_detail?.organization
                    ? orgLookupMap.get(need.section_detail.organization)
                    : undefined;
                  const topBarColor =
                    need.priority === "CRITICAL"
                      ? "bg-gradient-to-r from-rose-500 to-red-500"
                      : need.priority === "ESSENTIAL"
                        ? "bg-gradient-to-r from-amber-400 to-orange-400"
                        : "bg-gradient-to-r from-teal-400 to-emerald-500";
                  return (
                    <div
                      key={need.id}
                      onClick={() => setQuickViewNeed(need)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setQuickViewNeed(need);
                        }
                      }}
                      className="relative overflow-hidden rounded-xl bg-white shadow-xs border border-slate-200/80 hover:border-teal-300/80 hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200 cursor-pointer flex flex-col justify-between group text-left"
                    >
                      {/* Top Priority Accent Bar */}
                      <div className={`h-1 w-full ${topBarColor}`} />

                      <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                        {/* Header Badges + Title */}
                        <div className="space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 text-xs font-bold uppercase tracking-wider rounded-full border shrink-0 ${priorityColors[need.priority]}`}
                            >
                              {t(priorityLabels[need.priority])}
                            </span>
                            {orgObj?.district && (
                              <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 bg-slate-50 px-2.5 py-0.5 rounded-full border border-slate-200/70 truncate max-w-[140px]">
                                <MapPin className="w-3 h-3 text-teal-600 shrink-0" />
                                <span className="truncate">{orgObj.district}</span>
                              </span>
                            )}
                          </div>

                          <div>
                            <h3 className="text-base sm:text-[17px] font-bold text-slate-900 leading-snug line-clamp-2 group-hover:text-teal-700 transition-colors">
                              {need.name}
                            </h3>
                            <p className="text-xs text-slate-500 font-medium flex items-center gap-1.5 mt-1 truncate">
                              <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <span className="truncate">
                                {need.section_detail?.organization_name}
                                {need.section_detail?.name
                                  ? ` · ${need.section_detail.name}`
                                  : ""}
                              </span>
                            </p>
                          </div>
                        </div>

                        {/* Telemetry Progress Box */}
                        <div className="rounded-lg bg-slate-50/90 border border-slate-100 p-3.5 space-y-2">
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-slate-500 font-semibold uppercase tracking-wider text-xs">
                              {t("Fulfillment Progress")}
                            </span>
                            <span className="font-bold text-slate-900 tabular-nums">
                              {pct}%
                            </span>
                          </div>
                          <div className="h-2 bg-slate-200/80 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all duration-500 ${
                                pct >= 100
                                  ? "bg-emerald-500"
                                  : need.priority === "CRITICAL"
                                    ? "bg-rose-500"
                                    : "bg-teal-500"
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <div className="flex items-center justify-between text-xs pt-0.5">
                            <span className="text-slate-600">
                              {t("Confirmed:")}{" "}
                              <strong className="text-emerald-700 tabular-nums">
                                {need.quantity_confirmed}
                              </strong>{" "}
                              {t(unitLabels[need.unit])}
                            </span>
                            <span className="text-slate-600">
                              {t("Needed:")}{" "}
                              <strong
                                className={`tabular-nums ${
                                  rem > 0 ? "text-rose-600" : "text-emerald-600"
                                }`}
                              >
                                {rem}
                              </strong>{" "}
                              {t(unitLabels[need.unit])}
                            </span>
                          </div>
                        </div>

                        {/* Footer Actions */}
                        <div
                          className="pt-1 flex items-center justify-between gap-2.5"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => setQuickViewNeed(need)}
                            className="px-3 py-2 text-xs font-semibold text-slate-600 hover:text-teal-700 hover:bg-teal-50 border border-slate-200 hover:border-teal-200 rounded-lg inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            {t("Quick View")}
                          </button>
                          {rem > 0 ? (
                            <button
                              type="button"
                              onClick={() => setDonateModalNeed(need)}
                              className="h-9 px-4 bg-primary hover:bg-teal-700 text-white text-xs sm:text-sm font-semibold leading-none whitespace-nowrap rounded-lg shadow-xs inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                            >
                              <Heart className="w-3.5 h-3.5" />
                              {t("Donate Now")}
                            </button>
                          ) : (
                            <span className="px-3 py-1.5 bg-emerald-50 text-emerald-700 text-xs font-bold rounded-full border border-emerald-200">
                              {t("Fulfilled")}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="bg-white rounded-xl border border-slate-100 shadow-sm overflow-hidden">
                <div className="overflow-x-auto max-h-[480px]">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-100 text-xs font-semibold uppercase tracking-wider text-slate-500">
                        <th className="py-3 px-4">{t("Item")}</th>
                        <th className="py-3 px-4">{t("Organization & Section")}</th>
                        <th className="py-3 px-4">{t("Urgency")}</th>
                        <th className="py-3 px-4">{t("Progress")}</th>
                        <th className="py-3 px-4">{t("Confirmed / Needed")}</th>
                        <th className="py-3 px-4 text-right">{t("Action")}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                      {paginatedDiscoveryNeeds.map((need) => {
                        const pct =
                          need.quantity_required > 0
                            ? Math.min(
                                100,
                                Math.round(
                                  (need.quantity_confirmed /
                                    need.quantity_required) *
                                    100
                                )
                              )
                            : 0;
                        const rem = Math.max(
                          0,
                          need.quantity_required - need.quantity_confirmed
                        );
                        return (
                          <tr
                            key={need.id}
                            onClick={() => setQuickViewNeed(need)}
                            className="hover:bg-slate-50 cursor-pointer transition-colors"
                          >
                            <td className="py-3 px-4 font-semibold text-slate-900">
                              {need.name}
                            </td>
                            <td className="py-3 px-4 text-slate-600">
                              {need.section_detail?.organization_name} •{" "}
                              {need.section_detail?.name}
                            </td>
                            <td className="py-3 px-4">
                              <span
                                className={`px-2.5 py-0.5 text-xs font-bold uppercase rounded-md border ${priorityColors[need.priority]}`}
                              >
                                {t(priorityLabels[need.priority])}
                              </span>
                            </td>
                            <td className="py-3 px-4">
                              <div className="flex items-center gap-2 w-32">
                                <div className="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                                  <div
                                    className="h-full bg-teal-500 rounded-full"
                                    style={{ width: `${pct}%` }}
                                  />
                                </div>
                                <span className="text-xs font-semibold">
                                  {pct}%
                                </span>
                              </div>
                            </td>
                            <td className="py-3 px-4">
                              <span className="text-emerald-700 font-semibold">
                                {need.quantity_confirmed}
                              </span>{" "}
                              /{" "}
                              <span className="text-rose-600 font-semibold">
                                {t("{n} left", { n: rem })}
                              </span>
                            </td>
                            <td
                              className="py-3 px-4 text-right"
                              onClick={(e) => e.stopPropagation()}
                            >
                              {rem > 0 ? (
                                <button
                                  type="button"
                                  onClick={() => setDonateModalNeed(need)}
                                  className="px-3 py-1.5 bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold rounded-md cursor-pointer"
                                >
                                  {t("Donate")}
                                </button>
                              ) : (
                                <span className="text-xs font-semibold text-emerald-600">
                                  {t("Fulfilled")}
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
            {filteredDiscoveryNeeds.length > 0 && (
              <div className="mt-4">
                <Pagination
                  currentPage={safeDiscoveryPage}
                  totalItems={filteredDiscoveryNeeds.length}
                  pageSize={discoveryPageSize}
                  onPageChange={(page) => {
                    setDiscoveryPage(page);
                    if (typeof window !== "undefined") {
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }
                  }}
                  onPageSizeChange={(size) => {
                    setDiscoveryPageSize(size);
                    setDiscoveryPage(1);
                  }}
                  pageSizeOptions={[6, 12, 24, 48]}
                  itemLabel="needs"
                />
              </div>
            )}
          </div>
        )}

        {/* TAB 2: ACTIVE DELIVERY STEPPER & PLEDGES HISTORY */}
        {activeTab === "pledges" && (
          <div className="space-y-5">
            {/* Compact Active Delivery Stepper */}
            <div className="bg-white rounded-xl border border-slate-100 p-5 shadow-sm">
              <div className="flex items-center justify-between mb-3.5">
                <h2 className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
                  <Clock className="w-4 h-4 text-teal-600" />
                  {t("Active Delivery Stepper")} ({activePledges.length})
                </h2>
              </div>
              {activePledges.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 max-h-[420px] overflow-y-auto pr-1">
                  {activePledges.map((pledge) => {
                    const need = needsMap.get(pledge.need_item);
                    const isCancelled = pledge.status === "CANCELLED";
                    const cancelledAtStep = isCancelled
                      ? pledge.confirmed_by_name
                        ? 2
                        : 1
                      : 0;
                    const step = isCancelled
                      ? 0
                      : pledge.status === "PENDING"
                        ? 1
                        : pledge.status === "CONFIRMED"
                          ? 2
                          : 3;
                    return (
                      <div
                        key={pledge.id}
                        onClick={() => setViewingDonation(pledge)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            setViewingDonation(pledge);
                          }
                        }}
                        className="bg-slate-50/70 rounded-xl border border-slate-200/80 p-4 flex flex-col justify-between gap-3 cursor-pointer hover:bg-white hover:border-teal-300 hover:shadow-sm transition-all group text-left"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h4 className="font-bold text-slate-900 text-sm truncate group-hover:text-teal-700">
                              {pledge.need_item_detail?.name}
                            </h4>
                            <p className="text-xs text-slate-500 truncate mt-0.5">
                              {need?.section_detail?.organization_name} •{" "}
                              {need?.section_detail?.name}
                            </p>
                          </div>
                          <div
                            className="flex gap-1.5 shrink-0"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {pledge.status === "PENDING" && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleStartEdit(pledge);
                                }}
                                className="p-1.5 text-amber-600 bg-amber-50 hover:bg-amber-100 border border-amber-200/70 rounded-md cursor-pointer"
                                title={t("Edit Pledge")}
                                aria-label={t("Edit Pledge")}
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {pledge.status === "FULFILLED" ||
                            pledge.status === "CANCELLED" ? (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  dismissPledge(pledge.id);
                                }}
                                className="p-1.5 text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200/70 rounded-md cursor-pointer"
                                title={t("Remove Card")}
                                aria-label={t("Remove Card")}
                              >
                                <XCircle className="w-3.5 h-3.5" />
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setCancelTargetId(pledge.id);
                                }}
                                className="p-1.5 text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200/70 rounded-md cursor-pointer"
                                title={t("Cancel Pledge")}
                                aria-label={t("Cancel Pledge")}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center justify-between text-xs text-slate-600 font-medium">
                          <span>
                            {t("Qty: {quantity} {unit}", {
                              quantity: pledge.quantity,
                              unit: unitName(pledge.need_item_detail?.unit),
                            })}
                          </span>
                          {pledge.estimated_delivery_date && (
                            <span className="flex items-center gap-1">
                              <Calendar className="w-3.5 h-3.5" />
                              {new Date(
                                pledge.estimated_delivery_date
                              ).toLocaleDateString()}
                            </span>
                          )}
                        </div>

                        {/* Stepper */}
                        <div className="relative flex items-center justify-between pt-1">
                          <div className="absolute left-0 right-0 h-1 bg-slate-200 z-0 rounded-full" />
                          <div
                            className="absolute left-0 h-1 z-0 rounded-full transition-all"
                            style={{
                              width: "50%",
                              background: isCancelled
                                ? cancelledAtStep === 2
                                  ? "#EF4444"
                                  : "#E2E8F0"
                                : step >= 2
                                  ? "#10B981"
                                  : "#E2E8F0",
                            }}
                          />
                          <div
                            className="absolute left-1/2 h-1 z-0 rounded-full transition-all"
                            style={{
                              width: "50%",
                              background:
                                !isCancelled && step === 3
                                  ? "#8B5CF6"
                                  : "#E2E8F0",
                            }}
                          />
                          <div className="flex flex-col items-center relative z-10">
                            <div
                              className={`w-7 h-7 rounded-full flex items-center justify-center font-bold text-xs ring-2 ring-white ${
                                isCancelled && cancelledAtStep === 1
                                  ? "bg-red-500 text-white"
                                  : "bg-amber-500 text-white"
                              }`}
                            >
                              {isCancelled && cancelledAtStep === 1 ? "✕" : "1"}
                            </div>
                            <span className="text-xs font-semibold mt-1 text-slate-600">
                              {t("Pledged")}
                            </span>
                          </div>
                          <div className="flex flex-col items-center relative z-10">
                            <div
                              className={`w-7 h-7 rounded-full flex items-center justify-center font-bold text-xs ring-2 ring-white ${
                                isCancelled
                                  ? cancelledAtStep === 2
                                    ? "bg-red-500 text-white"
                                    : "bg-slate-200 text-slate-500"
                                  : step >= 2
                                    ? "bg-emerald-500 text-white"
                                    : "bg-slate-200 text-slate-500"
                              }`}
                            >
                              {isCancelled && cancelledAtStep === 2 ? "✕" : "2"}
                            </div>
                            <span className="text-xs font-semibold mt-1 text-slate-600">
                              {t("Confirmed")}
                            </span>
                          </div>
                          <div className="flex flex-col items-center relative z-10">
                            <div
                              className={`w-7 h-7 rounded-full flex items-center justify-center font-bold text-xs ring-2 ring-white ${
                                !isCancelled && step === 3
                                  ? "bg-purple-600 text-white"
                                  : "bg-slate-200 text-slate-500"
                              }`}
                            >
                              3
                            </div>
                            <span className="text-xs font-semibold mt-1 text-slate-600">
                              {t("Delivered")}
                            </span>
                          </div>
                        </div>

                        <div className="pt-2 border-t border-slate-200/60 flex items-center justify-between text-xs text-teal-700 font-semibold">
                          <span>{t("Receipt details")}</span>
                          <span>{t("View")} →</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="py-6 text-center bg-slate-50 rounded-xl border border-dashed border-slate-200">
                  <p className="text-xs sm:text-sm font-semibold text-slate-700">
                    {t("No active delivery trackers right now")}
                  </p>
                </div>
              )}
            </div>

            {/* Contribution History Table */}
            <div className="bg-white rounded-xl border border-slate-100 p-5 shadow-sm overflow-hidden">
              <div className="flex items-center justify-between pb-3.5 mb-3.5 border-b border-slate-100">
                <div>
                  <h2 className="text-base sm:text-lg font-bold text-slate-900">
                    {t("Pledges & Donation History")}
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-500">
                    {t("Click any row or action button to inspect, edit, or cancel")}
                  </p>
                </div>
              </div>

              {filteredHistory.length > 0 ? (
                <div className="space-y-4">
                  <div className="overflow-x-auto">
                  <table className="w-full min-w-[780px] border-separate border-spacing-0 text-xs sm:text-sm">
                    <thead>
                      <tr>
                        <th className="px-4 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider bg-slate-50 border-b border-slate-100 sticky top-0 z-10">
                          {t("Status")}
                        </th>
                        <th className="px-4 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider bg-slate-50 border-b border-slate-100 sticky top-0 z-10">
                          {t("Donor Type")}
                        </th>
                        <th className="px-4 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider bg-slate-50 border-b border-slate-100 sticky top-0 z-10">
                          {t("Need Item")}
                        </th>
                        <th className="px-4 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider bg-slate-50 border-b border-slate-100 sticky top-0 z-10">
                          {t("Organization")}
                        </th>
                        <th className="px-4 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider bg-slate-50 border-b border-slate-100 sticky top-0 z-10">
                          {t("Section")}
                        </th>
                        <th className="px-4 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider bg-slate-50 border-b border-slate-100 sticky top-0 z-10">
                          {t("Qty")}
                        </th>
                        <th className="px-4 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider bg-slate-50 border-b border-slate-100 sticky top-0 z-10">
                          {t("Date")}
                        </th>
                        <th className="px-4 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider bg-slate-50 border-b border-slate-100 sticky top-0 z-10">
                          {t("Actions")}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {paginatedHistory.map((donation) => {
                        const need = needsMap.get(donation.need_item);
                        const isOrg =
                          donation.donor_type === "organization" ||
                          Boolean(
                            donation.organization_name &&
                              donation.organization_name.trim()
                          );
                        return (
                          <tr
                            key={donation.id}
                            className="hover:bg-slate-50/70 transition"
                          >
                            <td className="px-4 py-3">
                              <span
                                className={`inline-block px-2.5 py-0.5 rounded-md text-xs font-bold uppercase tracking-wider ${
                                  donation.status === "FULFILLED"
                                    ? "bg-purple-100 text-purple-800"
                                    : donation.status === "CONFIRMED"
                                      ? "bg-emerald-100 text-emerald-800"
                                      : donation.status === "CANCELLED"
                                        ? "bg-red-100 text-red-800"
                                        : "bg-amber-100 text-amber-800"
                                }`}
                              >
                                {t(pledgeStatusLabels[donation.status])}
                              </span>
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              {isOrg ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200/70">
                                  <Building2 className="w-3.5 h-3.5" />
                                  {t("Org")}
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200/70">
                                  <UserIcon className="w-3.5 h-3.5" />
                                  {t("Private")}
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3 font-semibold text-slate-800">
                              {donation.need_item_detail?.name}
                            </td>
                            <td className="px-4 py-3 text-slate-700">
                              {need?.section_detail?.organization_name ||
                                t("Verified Organization")}
                            </td>
                            <td className="px-4 py-3 text-slate-500">
                              {need?.section_detail?.name || "-"}
                            </td>
                            <td className="px-4 py-3 font-bold text-slate-900">
                              {donation.quantity}{" "}
                              {unitName(donation.need_item_detail?.unit)}
                            </td>
                            <td className="px-4 py-3 text-slate-500">
                              {new Date(
                                donation.created_at
                              ).toLocaleDateString()}
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-1.5">
                                <button
                                  onClick={() => setViewingDonation(donation)}
                                  className="p-1.5 text-blue-600 bg-blue-50 hover:bg-blue-100 border border-blue-200/70 rounded-md cursor-pointer"
                                  title={t("View Details")}
                                  aria-label={t("View Details")}
                                >
                                  <Eye className="w-4 h-4" />
                                </button>
                                {donation.status === "PENDING" && (
                                  <button
                                    onClick={() => handleStartEdit(donation)}
                                    className="p-1.5 text-amber-600 bg-amber-50 hover:bg-amber-100 border border-amber-200/70 rounded-md cursor-pointer"
                                    title={t("Edit Pledge")}
                                    aria-label={t("Edit Pledge")}
                                  >
                                    <Pencil className="w-4 h-4" />
                                  </button>
                                )}
                                {(donation.status === "PENDING" ||
                                  donation.status === "CONFIRMED") && (
                                  <button
                                    onClick={() => setCancelTargetId(donation.id)}
                                    className="p-1.5 text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200/70 rounded-md cursor-pointer"
                                    title={t("Cancel Pledge")}
                                    aria-label={t("Cancel Pledge")}
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  </div>
                  <Pagination
                    currentPage={safeHistoryPage}
                    totalItems={filteredHistory.length}
                    pageSize={historyPageSize}
                    onPageChange={(page) => setHistoryPage(page)}
                    onPageSizeChange={(size) => {
                      setHistoryPageSize(size);
                      setHistoryPage(1);
                    }}
                    pageSizeOptions={[10, 20, 50, 100]}
                    itemLabel="pledges"
                  />
                </div>
              ) : (
                <div className="text-center py-8 bg-slate-50 rounded-xl">
                  <Gift className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                  <p className="text-xs sm:text-sm font-semibold text-slate-700">
                    {t("No contributions found")}
                  </p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 3: DONATION ANALYTICS */}
        {activeTab === "analytics" && (
          <div>
            {totalPledges > 0 ? (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Status Chart */}
                <div className="bg-white rounded-xl border border-slate-100 p-5 shadow-sm flex flex-col justify-between min-h-[280px]">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <h3 className="text-base sm:text-lg font-bold text-slate-900">
                      {t("Donation Status Breakdown")}
                    </h3>
                    <span className="px-2.5 py-0.5 bg-indigo-50 text-indigo-700 text-xs font-bold uppercase rounded border border-indigo-200/60 whitespace-nowrap shrink-0">
                      {t("All Time Requests")}
                    </span>
                  </div>

                  {pieChartData.length > 0 ? (
                    <div className="flex flex-col sm:flex-row items-center justify-between flex-1 gap-4">
                      <div
                        className="w-[160px] h-[160px] shrink-0"
                        style={{ minWidth: 160, minHeight: 160 }}
                      >
                        {isMounted && (
                          <ResponsiveContainer
                            width="100%"
                            height="100%"
                            minWidth={160}
                            minHeight={160}
                            debounce={50}
                          >
                            <PieChart>
                              <Pie
                                data={pieChartData}
                                cx="50%"
                                cy="50%"
                                innerRadius={46}
                                outerRadius={66}
                                paddingAngle={3}
                                dataKey="value"
                              >
                                {pieChartData.map((entry, index) => (
                                  <Cell key={`cell-${index}`} fill={entry.color} />
                                ))}
                              </Pie>
                              <Tooltip />
                            </PieChart>
                          </ResponsiveContainer>
                        )}
                      </div>
                      <div className="flex-1 space-y-2 w-full">
                        {pieChartData.map((entry, index) => (
                          <div
                            key={index}
                            className="flex items-center justify-between px-3 py-2 rounded-lg bg-slate-50 border border-slate-100"
                          >
                            <div className="flex items-center gap-2">
                              <span
                                className="w-3 h-3 rounded-full shrink-0"
                                style={{ backgroundColor: entry.color }}
                              />
                              <span className="text-xs sm:text-sm font-semibold text-slate-700">
                                {entry.name}
                              </span>
                            </div>
                            <span className="text-xs sm:text-sm font-bold text-slate-900">
                              {entry.value === 1
                                ? t("1 pledge")
                                : t("{n} pledges", { n: entry.value })}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="flex-1 flex flex-col items-center justify-center text-center p-4 bg-slate-50/70 rounded-xl border border-dashed border-slate-200">
                      <p className="text-xs sm:text-sm font-semibold text-slate-700">
                        {t("No Chart Data Available")}
                      </p>
                    </div>
                  )}
                </div>

                {/* Contributions Chart */}
                <div className="bg-white rounded-xl border border-slate-100 p-5 shadow-sm flex flex-col justify-between min-h-[280px]">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-base sm:text-lg font-bold text-slate-900">
                      {t("Support by Organization")}
                    </h3>
                    <span className="px-2.5 py-0.5 bg-indigo-50 text-indigo-700 text-xs font-bold uppercase rounded border border-indigo-200/60">
                      {t("Units by Recipient")}
                    </span>
                  </div>

                  {barChartData.length > 0 ? (
                    <div
                      className="flex-1 h-52 overflow-x-auto overflow-y-hidden"
                      style={{ minHeight: 200 }}
                    >
                      {isMounted && (
                        <div
                          style={{
                            width:
                              barChartData.length > 5
                                ? `${Math.max(barChartData.length * 80, 440)}px`
                                : "100%",
                            height: "100%",
                            minHeight: 190,
                          }}
                        >
                          <ResponsiveContainer
                            width="100%"
                            height="100%"
                            minWidth={220}
                            minHeight={190}
                            debounce={50}
                          >
                            <BarChart
                              data={barChartData}
                              margin={{ top: 5, right: 15, left: -20, bottom: 20 }}
                            >
                              <CartesianGrid
                                strokeDasharray="3 3"
                                vertical={false}
                                stroke="#F1F5F9"
                              />
                              <XAxis
                                dataKey="name"
                                stroke="#94A3B8"
                                fontSize={10}
                                tickLine={false}
                                angle={-15}
                                textAnchor="end"
                                height={45}
                                interval={0}
                                tickFormatter={(val: string) =>
                                  val && val.length > 16
                                    ? `${val.slice(0, 14)}…`
                                    : val
                                }
                              />
                              <YAxis
                                stroke="#94A3B8"
                                fontSize={10}
                                tickLine={false}
                                axisLine={false}
                              />
                              <Tooltip
                                formatter={(value) => [
                                  t("{n} units", { n: String(value) }),
                                  t("Total Contributed"),
                                ]}
                              />
                              <Bar
                                dataKey="value"
                                fill="var(--color-primary, #0d9488)"
                                radius={[4, 4, 0, 0]}
                                barSize={barChartData.length > 8 ? 20 : 26}
                              />
                            </BarChart>
                          </ResponsiveContainer>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="flex-1 flex flex-col items-center justify-center text-center p-4 bg-slate-50/70 rounded-xl border border-dashed border-slate-200">
                      <p className="text-xs font-semibold text-slate-700">
                        {t("No Recipient Data Available")}
                      </p>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="bg-white rounded-xl border border-dashed border-slate-200 p-8 text-center flex flex-col items-center justify-center">
                <BarChart3 className="w-8 h-8 text-slate-300 mb-2" />
                <h3 className="text-sm font-semibold text-slate-800">
                  {t("No Donation Analytics Yet")}
                </h3>
                <p className="text-xs text-slate-500 mt-1 max-w-md">
                  {t("Analytics populate automatically after you make your first contribution.")}
                </p>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Interactive Quick-View Slide-Over Drawer */}
      {quickViewNeed && (() => {
        const qvRequired = Math.max(0, quickViewNeed.quantity_required || 0);
        const qvConfirmed = Math.max(0, quickViewNeed.quantity_confirmed || 0);
        const qvRemaining = Math.max(0, qvRequired - qvConfirmed);
        const qvPercent =
          qvRequired > 0
            ? Math.min(100, Math.round((qvConfirmed / qvRequired) * 100))
            : 0;
        const qvUnit = t(unitLabels[quickViewNeed.unit]);

        return (
          <div
            className="fixed inset-0 bg-slate-900/50 z-[1100] flex justify-end animate-fade-in"
            onClick={() => setQuickViewNeed(null)}
          >
            <div
              {...popupProps(quickViewNeed.name)}
              className="w-full max-w-md bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col animate-slide-in-right"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Clean Light Header */}
              <div className="px-6 py-4 border-b border-slate-200 bg-white flex items-start justify-between gap-3 shrink-0">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 mb-2">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 text-xs font-bold uppercase tracking-wider rounded-full border ${priorityColors[quickViewNeed.priority]}`}
                    >
                      {t(priorityLabels[quickViewNeed.priority])}
                    </span>
                    {quickViewOrg?.district && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium text-slate-600 bg-slate-50 border border-slate-200 rounded-full">
                        <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                        <span>{quickViewOrg.district}</span>
                      </span>
                    )}
                  </div>
                  <h3 className="text-lg font-bold text-slate-900 leading-snug break-words">
                    {quickViewNeed.name}
                  </h3>
                  <p className="mt-1 text-xs text-slate-500 font-medium flex items-center gap-1.5 min-w-0">
                    <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="truncate">
                      {quickViewNeed.section_detail?.organization_name}
                      {quickViewNeed.section_detail?.name
                        ? ` • ${quickViewNeed.section_detail.name}`
                        : ""}
                    </span>
                  </p>
                </div>
                <ModalCloseButton
                  onClick={() => setQuickViewNeed(null)}
                  ariaLabel={t("Close quick view")}
                />
              </div>

              {/* Scrollable Body */}
              <div className="p-6 overflow-y-auto flex-1 space-y-6">
                {/* Requirement Coverage Card */}
                <div className="rounded-xl border border-slate-200 bg-slate-50 overflow-hidden">
                  <div className="p-4 space-y-2.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-600">
                        {t("Requirement Coverage")}
                      </span>
                      <span className="text-sm font-bold text-slate-900 tabular-nums">
                        {qvPercent}%
                      </span>
                    </div>
                    <div className="h-2 bg-slate-200 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          qvPercent >= 100
                            ? "bg-emerald-500"
                            : quickViewNeed.priority === "CRITICAL"
                              ? "bg-rose-500"
                              : "bg-primary"
                        }`}
                        style={{ width: `${qvPercent}%` }}
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-3 divide-x divide-slate-200 border-t border-slate-200 bg-white text-center">
                    <div className="px-2 py-3">
                      <span className="text-xs font-semibold uppercase tracking-wider text-slate-400 block">
                        {t("Required")}
                      </span>
                      <span className="mt-1 text-sm font-bold text-slate-900 tabular-nums block">
                        {qvRequired.toLocaleString()}
                      </span>
                      <span className="text-xs text-slate-400 block">
                        {qvUnit}
                      </span>
                    </div>
                    <div className="px-2 py-3">
                      <span className="text-xs font-semibold uppercase tracking-wider text-emerald-600 block">
                        {t("Confirmed")}
                      </span>
                      <span className="mt-1 text-sm font-bold text-emerald-700 tabular-nums block">
                        {qvConfirmed.toLocaleString()}
                      </span>
                      <span className="text-xs text-slate-400 block">
                        {qvUnit}
                      </span>
                    </div>
                    <div className="px-2 py-3">
                      <span className="text-xs font-semibold uppercase tracking-wider text-rose-600 block">
                        {t("Remaining")}
                      </span>
                      <span className="mt-1 text-sm font-bold text-rose-700 tabular-nums block">
                        {qvRemaining.toLocaleString()}
                      </span>
                      <span className="text-xs text-slate-400 block">
                        {qvUnit}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Item Description */}
                <section>
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
                    {t("Item Description")}
                  </h4>
                  <p className="text-sm text-slate-700 leading-relaxed">
                    {quickViewNeed.description ||
                      t("Verified item requirement listed by the organization.")}
                  </p>
                </section>

                {/* Delivery & Handoff Details */}
                <section>
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
                    {t("Delivery & Handoff Details")}
                  </h4>
                  <dl className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-100 text-xs">
                    <div className="px-4 py-2.5 flex items-start justify-between gap-4">
                      <dt className="text-slate-500 font-medium shrink-0">
                        {t("Organization")}
                      </dt>
                      <dd className="text-slate-900 font-semibold text-right break-words">
                        {quickViewNeed.section_detail?.organization_name}
                      </dd>
                    </div>
                    <div className="px-4 py-2.5 flex items-start justify-between gap-4">
                      <dt className="text-slate-500 font-medium shrink-0">
                        {t("Section")}
                      </dt>
                      <dd className="text-slate-900 font-medium text-right break-words">
                        {quickViewNeed.section_detail?.name}
                      </dd>
                    </div>
                    {quickViewOrg?.address && (
                      <div className="px-4 py-2.5 flex items-start justify-between gap-4">
                        <dt className="text-slate-500 font-medium shrink-0">
                          {t("Address")}
                        </dt>
                        <dd className="text-slate-700 text-right break-words">
                          {quickViewOrg.address}
                        </dd>
                      </div>
                    )}
                    {quickViewOrg?.phone && (
                      <div className="px-4 py-2.5 flex items-start justify-between gap-4">
                        <dt className="text-slate-500 font-medium shrink-0">
                          {t("Contact Phone")}
                        </dt>
                        <dd className="text-right">
                          <a
                            href={`tel:${quickViewOrg.phone}`}
                            className="text-primary hover:underline font-semibold tabular-nums"
                          >
                            {quickViewOrg.phone}
                          </a>
                        </dd>
                      </div>
                    )}
                  </dl>
                </section>

                {/* Your Pledge History */}
                <section>
                  <div className="flex items-center justify-between mb-2">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                      {t("Your Pledge History")}
                    </h4>
                    <span className="text-xs font-semibold text-slate-500 tabular-nums">
                      {quickViewPastPledges.length}
                    </span>
                  </div>
                  {quickViewPastPledges.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-5 text-center">
                      <Gift className="w-5 h-5 text-slate-300 mx-auto mb-1.5" />
                      <p className="text-xs text-slate-500">
                        {t("You have not pledged to this item yet.")}
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {quickViewPastPledges.map((d) => (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() => setViewingDonation(d)}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 hover:border-teal-300 bg-white flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
                        >
                          <div>
                            <span className="text-xs font-semibold text-slate-900 tabular-nums">
                              {d.quantity.toLocaleString()} {qvUnit}
                            </span>
                            <p className="text-xs text-slate-400 tabular-nums">
                              {new Date(d.created_at).toLocaleDateString()}
                            </p>
                          </div>
                          <span className="inline-flex items-center text-xs font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                            {t(pledgeStatusLabels[d.status])}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </section>
              </div>

              {/* Clean Sticky Footer */}
              <div className="px-6 py-4 border-t border-slate-200 bg-white shrink-0">
                {qvRemaining > 0 ? (
                  <button
                    type="button"
                    onClick={() => {
                      const target = quickViewNeed;
                      setQuickViewNeed(null);
                      setDonateModalNeed(target);
                    }}
                    className="btn btn-primary w-full"
                  >
                    <Heart className="w-4 h-4 shrink-0" />
                    <span>{t("Make Pledge")}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setQuickViewNeed(null)}
                    className="btn btn-secondary w-full"
                  >
                    {t("Close")}
                  </button>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Donate Modal Triggered from Quick Discovery or Quick-View */}
      {donateModalNeed && (
        <DonateModal
          needItem={donateModalNeed}
          onClose={() => setDonateModalNeed(null)}
          onSuccess={fetchData}
        />
      )}

      {/* Edit Donation Modal */}
      {editingDonation !== null && (
        <EditPledgeModal
          key={editingDonation.id}
          donation={editingDonation}
          need={needsMap.get(editingDonation.need_item) ?? null}
          onClose={() => setEditingDonation(null)}
          onSaved={handlePledgeSaved}
        />
      )}

      {/* Cancellation Reason Modal */}
      {cancelTargetId !== null && (
        <div className="fixed inset-0 bg-slate-900/50 flex items-center justify-center p-4 z-[1100] animate-fade-in">
          <div {...popupProps(t("Cancel Donation Pledge?"))} className="bg-white rounded-2xl p-6 sm:p-8 max-w-md w-full shadow-2xl animate-scale-up">
            <h3 className="text-xl font-bold text-slate-900 text-center mb-2">
              {t("Cancel Donation Pledge?")}
            </h3>
            <p className="text-xs text-slate-500 text-center mb-6 leading-relaxed">
              {t("Are you sure you want to cancel this pledge? Please select a reason below to inform the organization.")}
            </p>

            <div className="mb-4">
              <label
                htmlFor="donor-cancel-reason"
                className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2"
              >
                {t("Cancellation Reason")}
              </label>
              <select
                id="donor-cancel-reason"
                name="cancel_reason"
                autoComplete="off"
                value={cancelReasonOption}
                onChange={(e) => {
                  const val = e.target.value;
                  setCancelReasonOption(val);
                  if (val !== "Other") {
                    setCancelReason(val);
                  } else {
                    setCancelReason("");
                  }
                }}
                className="form-select"
                required
              >
                <option value="" disabled>
                  {t("Select a reason...")}
                </option>
                <option value="No longer have supply of this item / Out of stock">
                  {t("No longer have supply / Out of stock")}
                </option>
                <option value="Unable to transport or deliver the items to the hospital">
                  {t("Unable to transport or deliver the items")}
                </option>
                <option value="Made a mistake in the pledge details (quantity, item, etc.)">
                  {t("Made a mistake in the pledge details")}
                </option>
                <option value="Accidental submission of the pledge">
                  {t("Accidental submission of the pledge")}
                </option>
                <option value="Other">{t("Other")}</option>
              </select>
            </div>

            {cancelReasonOption === "Other" && (
              <div className="mb-6 animate-fade-in">
                <label
                  htmlFor="donor-cancel-other"
                  className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2"
                >
                  {t("Please specify")}
                </label>
                <textarea
                  id="donor-cancel-other"
                  name="cancel_other_reason"
                  autoComplete="off"
                  placeholder={t("Please specify your cancellation reason...")}
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  className="w-full px-4 py-3 border border-slate-200 rounded-2xl focus:outline-none focus:ring-2 focus:ring-red-500 text-sm min-h-[100px] text-slate-800 bg-white"
                  required
                />
              </div>
            )}

            <div className="flex gap-4 mt-6">
              <button
                onClick={handleCloseCancel}
                className="btn btn-secondary btn-fit flex-1"
                disabled={isCancelling}
              >
                {t("Back")}
              </button>
              <button
                onClick={handleCancelSubmit}
                className="btn btn-delete btn-fit flex-1"
                disabled={
                  isCancelling ||
                  !cancelReasonOption ||
                  (cancelReasonOption === "Other" && !cancelReason.trim())
                }
              >
                {isCancelling ? t("Cancelling...") : t("Cancel Pledge")}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* View Donation Details Modal */}
      {selectedViewingDonation !== null && (
        <div className="fixed inset-0 bg-slate-900/50 flex flex-col items-center justify-start overflow-y-auto p-4 sm:p-10 z-[1100] animate-fade-in w-screen h-screen">
          <div {...popupProps(t("Pledge Receipt Details"))} className="bg-white rounded-2xl max-w-lg w-full shadow-2xl animate-scale-up my-auto shrink-0 flex flex-col overflow-hidden max-h-[85vh]">
            <div className="flex justify-between items-center border-b border-slate-100 p-4 sm:p-6 shrink-0 bg-white">
              <h3 className="text-lg font-bold text-slate-900">
                {t("Pledge Receipt Details")}
              </h3>
              <ModalCloseButton
                onClick={handleCloseViewing}
              />
            </div>

            <div className="p-4 sm:p-6 space-y-4 text-sm overflow-y-auto flex-1">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-50 p-4 rounded-2xl">
                <div>
                  <p className="text-xs text-slate-400 font-bold uppercase tracking-wider">
                    {t("Item Pledged")}
                  </p>
                  <p className="font-bold text-slate-800 text-base mt-1 break-words">
                    {selectedViewingDonation.need_item_detail?.name}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-400 font-bold uppercase tracking-wider">
                    {t("Quantity")}
                  </p>
                  <p className="font-bold text-slate-800 text-base mt-1 break-words">
                    {selectedViewingDonation.quantity}{" "}
                    {unitName(selectedViewingDonation.need_item_detail?.unit)}
                  </p>
                </div>
              </div>

              <div className="space-y-3">
                <div>
                  <p className="text-xs text-slate-400 font-bold uppercase tracking-wider">
                    {t("Recipient Organization")}
                  </p>
                  <p className="font-semibold text-slate-800 mt-0.5 break-words">
                    {needsMap.get(selectedViewingDonation.need_item)?.section_detail
                      ?.organization_name || t("Healthcare Facility")}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-slate-400 font-bold uppercase tracking-wider">
                    {t("Section")}
                  </p>
                  <p className="font-semibold text-slate-800 mt-0.5 break-words">
                    {needsMap.get(selectedViewingDonation.need_item)?.section_detail
                      ?.name || "-"}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <p className="text-xs text-slate-400 font-bold uppercase tracking-wider">
                      {t("Pledge Status")}
                    </p>
                    <span
                      className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-bold uppercase tracking-wider mt-1 ${
                        selectedViewingDonation.status === "FULFILLED"
                          ? "bg-purple-100 text-purple-800"
                          : selectedViewingDonation.status === "CONFIRMED"
                            ? "bg-emerald-100 text-emerald-800"
                            : selectedViewingDonation.status === "CANCELLED"
                              ? "bg-red-100 text-red-800"
                              : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      {t(pledgeStatusLabels[selectedViewingDonation.status])}
                    </span>
                  </div>
                  <div>
                    <p className="text-xs text-slate-400 font-bold uppercase tracking-wider">
                      {t("Pledged On")}
                    </p>
                    <p className="font-medium text-slate-800 mt-1">
                      {new Date(
                        selectedViewingDonation.created_at
                      ).toLocaleDateString()}
                    </p>
                  </div>
                </div>

                {selectedViewingDonation.estimated_delivery_date && (
                  <div>
                    <p className="text-xs text-slate-400 font-bold uppercase tracking-wider">
                      {t("Estimated Delivery Date")}
                    </p>
                    <p className="font-semibold text-slate-800 mt-0.5">
                      {new Date(
                        selectedViewingDonation.estimated_delivery_date
                      ).toLocaleDateString()}
                    </p>
                  </div>
                )}

                {selectedViewingDonation.donor_type === "organization" ||
                Boolean(selectedViewingDonation.organization_name) ? (
                  <div className="bg-emerald-50/70 p-4 rounded-2xl border border-emerald-100/80 space-y-2.5">
                    <div className="flex items-center justify-between border-b border-emerald-100 pb-2">
                      <p className="text-xs font-bold text-emerald-900 uppercase tracking-wider">
                        {t("Organization Information")}
                      </p>
                      <span className="text-xs font-bold bg-emerald-100 text-emerald-800 px-2.5 py-0.5 rounded-full">
                        {t("Organization")}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div>
                        <p className="text-xs text-slate-400 font-bold uppercase tracking-wider">
                          {t("Organization Name")}
                        </p>
                        <p className="font-semibold text-slate-800 mt-0.5 break-words">
                          {selectedViewingDonation.organization_name ||
                            selectedViewingDonation.donor_organization ||
                            "-"}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-slate-400 font-bold uppercase tracking-wider">
                          {t("Program Name")}
                        </p>
                        <p className="font-semibold text-slate-800 mt-0.5 break-words">
                          {selectedViewingDonation.organization_program ||
                            selectedViewingDonation.government_program ||
                            t("Not specified")}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-slate-400 font-bold uppercase tracking-wider">
                          {t("Officer Name")}
                        </p>
                        <p className="font-semibold text-slate-800 mt-0.5 break-words">
                          {selectedViewingDonation.organization_officer_name ||
                            selectedViewingDonation.government_officer_name ||
                            selectedViewingDonation.donor_name ||
                            "-"}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-slate-400 font-bold uppercase tracking-wider">
                          {t("Officer Designation")}
                        </p>
                        <p className="font-semibold text-slate-800 mt-0.5 break-words">
                          {selectedViewingDonation.organization_officer_designation ||
                            selectedViewingDonation.government_officer_designation ||
                            "-"}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-slate-400 font-bold uppercase tracking-wider">
                          {t("Officer Contact Number")}
                        </p>
                        <p className="font-semibold text-slate-800 mt-0.5 break-words">
                          {selectedViewingDonation.organization_officer_contact ||
                            selectedViewingDonation.government_officer_contact ||
                            selectedViewingDonation.donor_phone ||
                            "-"}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-slate-400 font-bold uppercase tracking-wider">
                          {t("Email Address")}
                        </p>
                        <p className="font-semibold text-slate-800 mt-0.5 break-all">
                          {selectedViewingDonation.organization_email ||
                            selectedViewingDonation.government_email ||
                            selectedViewingDonation.donor_email ||
                            "-"}
                        </p>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="bg-blue-50/70 p-4 rounded-2xl border border-blue-100/80 space-y-2.5">
                    <div className="flex items-center justify-between border-b border-blue-100 pb-2">
                      <p className="text-xs font-bold text-blue-900 uppercase tracking-wider">
                        {t("Donor Information")}
                      </p>
                      <span className="text-xs font-bold bg-blue-100 text-blue-800 px-2.5 py-0.5 rounded-full">
                        {t("Private Donor")}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div>
                        <p className="text-xs text-slate-400 font-bold uppercase tracking-wider">
                          {t("Full Name")}
                        </p>
                        <p className="font-semibold text-slate-800 mt-0.5 break-words">
                          {selectedViewingDonation.donor_name ||
                            selectedViewingDonation.donor_contact ||
                            "-"}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-slate-400 font-bold uppercase tracking-wider">
                          {t("Contact Number")}
                        </p>
                        <p className="font-semibold text-slate-800 mt-0.5 break-words">
                          {selectedViewingDonation.donor_phone ||
                            selectedViewingDonation.donor_contact ||
                            "-"}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-slate-400 font-bold uppercase tracking-wider">
                          {t("Email Address")}
                        </p>
                        <p className="font-semibold text-slate-800 mt-0.5 break-all">
                          {selectedViewingDonation.donor_email || "-"}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-slate-400 font-bold uppercase tracking-wider">
                          {t("Address")}
                        </p>
                        <p className="font-semibold text-slate-800 mt-0.5 break-words">
                          {selectedViewingDonation.donor_address || "-"}
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {selectedViewingDonation.message && (
                  <div>
                    <p className="text-xs text-slate-400 font-bold uppercase tracking-wider">
                      {t("Your Message")}
                    </p>
                    <p className="text-slate-600 italic bg-slate-50 p-3 rounded-xl mt-1 border border-slate-100 break-words">
                      &quot;{selectedViewingDonation.message}&quot;
                    </p>
                  </div>
                )}

                {selectedViewingDonation.confirmed_by_name && (
                  <div>
                    <p className="text-xs text-slate-400 font-bold uppercase tracking-wider">
                      {t("Confirmed By")}
                    </p>
                    <p className="font-semibold text-green-700 mt-0.5 break-words">
                      {selectedViewingDonation.confirmed_by_name}
                      {roleSuffix(selectedViewingDonation.confirmed_by_role)}
                    </p>
                  </div>
                )}

                {selectedViewingDonation.received_by_name && (
                  <div>
                    <p className="text-xs text-slate-400 font-bold uppercase tracking-wider">
                      {t("Received By")}
                    </p>
                    <p className="font-semibold text-purple-700 mt-0.5 break-words">
                      {selectedViewingDonation.received_by_name}
                      {roleSuffix(selectedViewingDonation.received_by_role)}
                    </p>
                  </div>
                )}

                {(selectedViewingDonation.status === "FULFILLED" ||
                  selectedViewingDonation.received_at) && (
                  <div>
                    <p className="text-xs text-slate-400 font-bold uppercase tracking-wider">
                      {t("Received Date")}
                    </p>
                    <p className="font-semibold text-purple-700 mt-0.5 break-words">
                      {selectedViewingDonation.received_at
                        ? new Date(
                            selectedViewingDonation.received_at,
                          ).toLocaleDateString()
                        : t("N/A")}
                    </p>
                  </div>
                )}

                {selectedViewingDonation.status === "CANCELLED" && (
                  <div className="bg-rose-50 border border-rose-100 p-4 rounded-2xl">
                    <p className="text-xs text-rose-500 font-bold uppercase tracking-wider">
                      {t("Cancellation Details")}
                    </p>
                    <p className="text-slate-700 text-xs mt-1 leading-relaxed break-words">
                      <strong>{t("Cancelled By:")}</strong>{" "}
                      {selectedViewingDonation.cancelled_by_name || t("System/Admin")}
                      {roleSuffix(selectedViewingDonation.cancelled_by_role)}
                    </p>
                    {selectedViewingDonation.cancellation_reason && (
                      <p className="text-slate-700 text-xs mt-1 leading-relaxed break-words">
                        <strong>{t("Reason:")}</strong>{" "}
                        {translateServerText(
                          t,
                          selectedViewingDonation.cancellation_reason,
                        )}
                      </p>
                    )}
                    {selectedViewingDonation.cancelled_at && (
                      <p className="text-xs text-slate-400 mt-1.5 font-semibold">
                        {t("Cancelled on:")}{" "}
                        {new Date(
                          selectedViewingDonation.cancelled_at
                        ).toLocaleString()}
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
