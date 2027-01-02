"use client";

import { useCallback, useEffect, useState, Suspense } from "react";
import { useAuth } from "@/lib/AuthContext";
import {
  Donation,
  NeedItem,
  Section,
  getDonations,
  getOrganizations,
  confirmDonation,
  cancelDonation,
  receiveDonation,
  isNetworkApiError,
  sortSectionsByName,
  unitLabels,
} from "@/lib/api";
import StandardLoader from "@/components/StandardLoader";
import LostConnectionState from "@/components/LostConnectionState";
import LoadErrorState from "@/components/LoadErrorState";
import SearchBar from "@/components/SearchBar";
import ModalCloseButton from "@/components/ModalCloseButton";
import { useConnectionRecovery } from "@/lib/useNetworkStatus";
import { useInView, AnimatedCounter } from "@/components/animations";
import {
  FieldError,
  RequiredAsterisk,
  getFieldAriaProps,
  getFieldBorderClass,
} from "@/components/FormPrimitives";
import {
  CheckCircle2,
  XCircle,
  Clock,
  Gift,
  Filter,
} from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { PieChart, Pie, Cell, Tooltip } from "recharts";
import { useEscapeKey } from "@/lib/useEscapeKey";
import { popupProps } from "@/lib/popup";

const unitName = (unit: string | undefined) => unitLabels[unit as NeedItem["unit"]] ?? "Units";

interface DonationDialogState {
  isOpen: boolean;
  type: "confirm" | "cancel" | "receive" | null;
  donationId: number | null;
  donationDetails: Donation | null;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{
    payload: {
      name: string;
      value: number;
      percentage: string;
    };
  }>;
}

const CustomTooltip = ({ active, payload }: CustomTooltipProps) => {
  if (active && payload && payload.length) {
    const data = payload[0].payload;
    return (
      <div className="bg-slate-950 text-white px-3 py-2 rounded-xl shadow-md border border-slate-800 text-xs">
        <p className="font-semibold text-xs">{data.name}</p>
        <p className="mt-1 text-xs">
          Value:{" "}
          <span className="font-bold">{data.value.toLocaleString()}</span>
        </p>
        <p className="text-xs">
          Share: <span className="font-bold">{data.percentage}%</span>
        </p>
      </div>
    );
  }
  return null;
};

/**
 * Checks whether a given date value matches a user search query,
 * supporting diverse formats, ISO/timestamp strings, full/short month names,
 * normalized slashes/dashes/dots, and partial day/month/year components.
 */
function matchesDateFilter(
  dateVal: string | Date | undefined | null,
  rawQuery: string,
): boolean {
  if (!dateVal || !rawQuery) return false;
  const d = new Date(dateVal);
  if (isNaN(d.getTime())) return false;

  const query = rawQuery.toLowerCase().trim();
  if (!query) return false;

  const year = d.getFullYear();
  const month = d.getMonth() + 1; // 1-12
  const day = d.getDate(); // 1-31

  const yearStr = String(year);
  const monthStr = String(month);
  const month2Str = month < 10 ? `0${month}` : monthStr;
  const dayStr = String(day);
  const day2Str = day < 10 ? `0${day}` : dayStr;

  const monthNames = [
    "january",
    "february",
    "march",
    "april",
    "may",
    "june",
    "july",
    "august",
    "september",
    "october",
    "november",
    "december",
  ];
  const monthShortNames = [
    "jan",
    "feb",
    "mar",
    "apr",
    "may",
    "jun",
    "jul",
    "aug",
    "sep",
    "oct",
    "nov",
    "dec",
  ];

  const fullMonth = monthNames[d.getMonth()];
  const shortMonth = monthShortNames[d.getMonth()];
  const rawISO =
    typeof dateVal === "string"
      ? dateVal.toLowerCase()
      : d.toISOString().toLowerCase();

  // 1. Comprehensive array of formatted date representations
  const dateFormats = [
    rawISO,
    d.toLocaleDateString().toLowerCase(),
    d.toDateString().toLowerCase(),

    // US numeric variations: M/D/YYYY, MM/DD/YYYY, M/D, MM/DD
    `${monthStr}/${dayStr}/${yearStr}`,
    `${month2Str}/${day2Str}/${yearStr}`,
    `${monthStr}/${dayStr}`,
    `${month2Str}/${day2Str}`,

    // International numeric variations: D/M/YYYY, DD/MM/YYYY, D/M, DD/MM
    `${dayStr}/${monthStr}/${yearStr}`,
    `${day2Str}/${month2Str}/${yearStr}`,
    `${dayStr}/${monthStr}`,
    `${day2Str}/${month2Str}`,

    // Hyphen variations: YYYY-MM-DD, YYYY-M-D, M-D-YYYY, D-M-YYYY
    `${yearStr}-${month2Str}-${day2Str}`,
    `${yearStr}-${monthStr}-${dayStr}`,
    `${monthStr}-${dayStr}-${yearStr}`,
    `${month2Str}-${day2Str}-${yearStr}`,
    `${dayStr}-${monthStr}-${yearStr}`,
    `${day2Str}-${month2Str}-${yearStr}`,
    `${monthStr}-${dayStr}`,
    `${month2Str}-${day2Str}`,
    `${dayStr}-${monthStr}`,
    `${day2Str}-${month2Str}`,

    // Month text representations
    `${fullMonth} ${dayStr}, ${yearStr}`,
    `${fullMonth} ${dayStr} ${yearStr}`,
    `${shortMonth} ${dayStr}, ${yearStr}`,
    `${shortMonth} ${dayStr} ${yearStr}`,
    `${dayStr} ${fullMonth} ${yearStr}`,
    `${dayStr} ${shortMonth} ${yearStr}`,
    `${fullMonth} ${dayStr}`,
    `${shortMonth} ${dayStr}`,
    `${dayStr} ${fullMonth}`,
    `${dayStr} ${shortMonth}`,
    `${fullMonth} ${yearStr}`,
    `${shortMonth} ${yearStr}`,
    fullMonth,
    shortMonth,
    yearStr,
  ];

  // Direct substring match
  if (dateFormats.some((fmt) => fmt.includes(query))) {
    return true;
  }

  // 2. Normalized separator check (slashes, hyphens, dots, spaces)
  const normQuery = query.replace(/[-.\s]+/g, "/");
  const normFormats = dateFormats.map((f) => f.replace(/[-.\s]+/g, "/"));
  if (normFormats.some((f) => f.includes(normQuery))) {
    return true;
  }

  // 3. Strip leading zeros: e.g. "06/14/2026" matches "6/14/2026"
  const stripZeros = (s: string) => s.replace(/(^|\/)0+([1-9])/g, "$1$2");
  const strippedQuery = stripZeros(normQuery);
  if (normFormats.some((f) => stripZeros(f).includes(strippedQuery))) {
    return true;
  }

  // 4. Component-wise date part matching for multi-segment queries
  const parts = normQuery
    .split("/")
    .map((p) => p.replace(/^0+/, ""))
    .filter(Boolean);

  if (parts.length === 3) {
    const isYMD =
      parts[0] === yearStr && parts[1] === monthStr && parts[2] === dayStr;
    const isMDY =
      parts[0] === monthStr && parts[1] === dayStr && parts[2] === yearStr;
    const isDMY =
      parts[0] === dayStr && parts[1] === monthStr && parts[2] === yearStr;
    if (isYMD || isMDY || isDMY) return true;
  } else if (parts.length === 2) {
    const isMD = parts[0] === monthStr && parts[1] === dayStr;
    const isDM = parts[0] === dayStr && parts[1] === monthStr;
    const isMY = parts[0] === monthStr && parts[1] === yearStr;
    const isYM = parts[0] === yearStr && parts[1] === monthStr;
    if (isMD || isDM || isMY || isYM) return true;
  }

  return false;
}

function DonationsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const sectionParam = searchParams.get("section");
  const donationIdParam = searchParams.get("donation");
  const { user, loading: authLoading } = useAuth();
  const [donations, setDonations] = useState<Donation[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [networkError, setNetworkError] = useState(false);
  const [error, setError] = useState("");
  const [isMounted, setIsMounted] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setIsMounted(true), 0);
    return () => clearTimeout(t);
  }, []);

  const {
    ref: analyticsRef,
    isInView: isAnalyticsInView,
    prefersReducedMotion,
  } = useInView<HTMLDivElement>({
    threshold: 0.15,
    once: true,
  });
  const [filter, setFilter] = useState<string>("PENDING");
  const [confirming, setConfirming] = useState<number | null>(null);
  const [cancelling, setCancelling] = useState<number | null>(null);
  const [receiving, setReceiving] = useState<number | null>(null);
  const [needsMap, setNeedsMap] = useState<Map<number, NeedItem>>(new Map());
  const [sections, setSections] = useState<Section[]>([]);
  const sectionFilter = (() => {
    if (sectionParam) {
      const secId = Number(sectionParam);
      return !isNaN(secId) ? secId : "ALL";
    }
    return "ALL";
  })();
  const [confirmDialog, setConfirmDialog] = useState<DonationDialogState>({
    isOpen: false,
    type: null,
    donationId: null,
    donationDetails: null,
  });
  const [viewDialog, setViewDialog] = useState<Donation | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelReasonOption, setCancelReasonOption] = useState("");
  const [cancelErrors, setCancelErrors] = useState<{
    reasonOption?: string;
    customReason?: string;
  }>({});
  const [isReasonStep, setIsReasonStep] = useState(false);
  const [confirmOption, setConfirmOption] = useState<"remaining" | "full">(
    "remaining",
  );
  // Derive Visual Analytics section filter from the ?section= URL parameter by default
  // while still letting the user override the chart dropdown independently for the current URL filter.
  const [chartSectionOverride, setChartSectionOverride] = useState<{
    source: string | number;
    value: string | number;
  } | null>(null);
  const chartSectionFilter =
    chartSectionOverride && chartSectionOverride.source === sectionFilter
      ? chartSectionOverride.value
      : sectionFilter;
  const [donorTypeFilter, setDonorTypeFilter] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");

  useEffect(() => {
    if (!authLoading) {
      if (user?.role !== "ORG_ADMIN") {
        router.push("/");
      }
    }
  }, [user, authLoading, router]);

  const fetchDonations = useCallback(async () => {
    if (!user || user.role !== "ORG_ADMIN") return;

    try {
      setError("");
    setNetworkError(false);

      // Get all donations
      const allDonations = await getDonations();

      // ORG_ADMIN logic
      const orgs = await getOrganizations();
      if (orgs.length > 0) {
        setSections(sortSectionsByName(orgs[0].sections || []));
        const nMap = new Map<number, NeedItem>();
        orgs[0].sections?.forEach((section) => {
          section.needs?.forEach((need) => {
            nMap.set(need.id, need);
          });
        });
        setNeedsMap(nMap);

        const orgNeedIds = new Set<number>();
        orgs[0].sections?.forEach((section) => {
          section.needs?.forEach((need) => {
            orgNeedIds.add(need.id);
          });
        });

        const filteredDonations = allDonations.filter((d) =>
          orgNeedIds.has(d.need_item),
        );

        // Sort donations by most recent completely
        const sortedData = [...filteredDonations].sort(
          (a, b) =>
            new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
        );

        setDonations(sortedData);
      } else {
        setDonations([]);
      }
    } catch (err: unknown) {
      if (isNetworkApiError(err)) {
        setNetworkError(true);
      } else {
        setError(err instanceof Error ? err.message : "Failed to fetch data");
      }
      console.error("Error fetching data:", err);
    }
  }, [user]);

  useEffect(() => {
    const loadInitialData = async () => {
      setIsLoading(true);
      await fetchDonations();
      setIsLoading(false);
    };
    if (user && !authLoading) {
      loadInitialData();
    }
  }, [user, authLoading, fetchDonations, donationIdParam]);

  const handleCloseViewDialog = () => {
    setViewDialog(null);
    const params = new URLSearchParams(window.location.search);
    params.delete("donation");
    const qs = params.toString();
    router.replace(`/admin/donations${qs ? `?${qs}` : ""}`);
  };
  const selectedDonation = (() => {
    if (donationIdParam && donations.length > 0) {
      const donationId = parseInt(donationIdParam, 10);
      const found = donations.find((d) => d.id === donationId);
      if (found) return found;
    }
    return viewDialog;
  })();

  const handleConfirm = async (donationId: number) => {
    const donation = donations.find((d) => d.id === donationId);
    setIsReasonStep(false);
    setConfirmOption("remaining");
    setConfirmDialog({
      isOpen: true,
      type: "confirm",
      donationId,
      donationDetails: donation ?? null,
    });
  };

  const handleConfirmApprove = async () => {
    if (!confirmDialog.donationId || !confirmDialog.donationDetails) return;

    const donation = confirmDialog.donationDetails;
    const need = needsMap.get(donation.need_item);
    const remainingNeeded = need
      ? Math.max(0, need.quantity_required - need.quantity_confirmed)
      : 0;

    let confirmedQty = donation.quantity;
    if (donation.quantity > remainingNeeded && confirmOption === "remaining") {
      confirmedQty = remainingNeeded > 0 ? remainingNeeded : donation.quantity;
    }

    setConfirming(confirmDialog.donationId);
    try {
      await confirmDonation(confirmDialog.donationId, confirmedQty);
      setConfirmDialog({
        isOpen: false,
        type: null,
        donationId: null,
        donationDetails: null,
      });
      await fetchDonations();
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Failed to confirm donation",
      );
    } finally {
      setConfirming(null);
    }
  };

  const handleCancel = async (donationId: number) => {
    const donation = donations.find((d) => d.id === donationId);
    setCancelReason("");
    setCancelReasonOption("");
    setCancelErrors({});
    setIsReasonStep(false);
    setConfirmDialog({
      isOpen: true,
      type: "cancel",
      donationId,
      donationDetails: donation ?? null,
    });
  };

  const handleCancelApprove = async () => {
    if (!confirmDialog.donationId) return;

    const optionErr = cancelReasonOption
      ? undefined
      : "Please select a cancellation reason.";
    const customErr =
      cancelReasonOption === "Other" && !cancelReason.trim()
        ? "Please specify your cancellation reason."
        : undefined;
    setCancelErrors({ reasonOption: optionErr, customReason: customErr });
    if (optionErr || customErr) return;

    setCancelling(confirmDialog.donationId);
    try {
      await cancelDonation(confirmDialog.donationId, cancelReason);
      setConfirmDialog({
        isOpen: false,
        type: null,
        donationId: null,
        donationDetails: null,
      });
      setCancelReason("");
      setCancelReasonOption("");
      setCancelErrors({});
      setIsReasonStep(false);
      await fetchDonations();
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Failed to cancel donation",
      );
    } finally {
      setCancelling(null);
    }
  };

  const handleReceive = async (donationId: number) => {
    const donation = donations.find((d) => d.id === donationId);
    setConfirmDialog({
      isOpen: true,
      type: "receive",
      donationId,
      donationDetails: donation ?? null,
    });
  };

  const handleReceiveApprove = async () => {
    if (!confirmDialog.donationId) return;

    setReceiving(confirmDialog.donationId);
    try {
      await receiveDonation(confirmDialog.donationId);
      setConfirmDialog({
        isOpen: false,
        type: null,
        donationId: null,
        donationDetails: null,
      });
      await fetchDonations();
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to mark donation as received",
      );
    } finally {
      setReceiving(null);
    }
  };

  const handleCloseConfirmDialog = () => {
    setConfirmDialog({
      isOpen: false,
      type: null,
      donationId: null,
      donationDetails: null,
    });
  };

  useEscapeKey(selectedDonation !== null, handleCloseViewDialog);
  useEscapeKey(confirmDialog.isOpen, () => {
    if (confirming !== null || cancelling !== null || receiving !== null) return;
    if (isReasonStep) {
      setIsReasonStep(false);
      setCancelErrors({});
    } else {
      handleCloseConfirmDialog();
    }
  });

  const getStatusIcon = (status: string) => {
    switch (status) {
      case "CONFIRMED":
        return <CheckCircle2 className="text-emerald-600 shrink-0" size={14} />;
      case "CANCELLED":
        return <XCircle className="text-rose-600 shrink-0" size={14} />;
      case "FULFILLED":
        return <Gift className="text-primary shrink-0" size={14} />;
      default:
        return <Clock className="text-amber-600 shrink-0" size={14} />;
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "CONFIRMED":
        return "bg-emerald-50 text-emerald-700 border border-emerald-200";
      case "CANCELLED":
        return "bg-rose-50 text-rose-700 border border-rose-200";
      case "FULFILLED":
        return "bg-teal-50 text-primary border border-teal-200/70";
      default:
        return "bg-amber-50 text-amber-700 border border-amber-200";
    }
  };

  // Group fulfilled donations by need item
  const groupDonationsByNeedItem = (
    donations: Donation[],
  ): Record<number, Donation[]> => {
    return donations.reduce(
      (groups, donation) => {
        const needId = donation.need_item;
        if (!groups[needId]) {
          groups[needId] = [];
        }
        groups[needId].push(donation);
        return groups;
      },
      {} as Record<number, Donation[]>,
    );
  };

  const sectionFilteredDonations = (() => {
    if (sectionFilter === "ALL") return donations;
    return donations.filter((d) => {
      const need = needsMap.get(d.need_item);
      return need?.section === sectionFilter;
    });
  })();

  const searchAndTypeFilteredDonations = (() => {
    let result = sectionFilteredDonations;

    // Apply Donor Type filter
    if (donorTypeFilter !== "ALL") {
      result = result.filter((d) => {
        const type = d.donor_type as string;
        return donorTypeFilter === "organization"
          ? type === "organization" || type === "government"
          : type === donorTypeFilter;
      });
    }

    // Apply Search Query filter (matches need item name, donor name/email, need posted date, and pledge date)
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase().trim();
      result = result.filter((d) => {
        // 1. Need Item Name
        const needItemName = (
          d.need_item_detail?.name ||
          needsMap.get(d.need_item)?.name ||
          ""
        ).toLowerCase();

        // 2. Donor Info (Name, Email)
        const donorName = (
          d.donor_type === "private"
            ? d.donor_name
            : d.organization_name || d.government_department || ""
        ).toLowerCase();
        const donorEmail = (
          d.donor_type === "private"
            ? d.donor_email
            : d.organization_email || d.government_email || ""
        ).toLowerCase();

        // 3. Need Posted Date (need item's created_at)
        const needObj = needsMap.get(d.need_item);
        const needPostedDate = needObj?.created_at;

        // 4. Pledged Date (donation created_at)
        const pledgedDate = d.created_at;

        return (
          needItemName.includes(query) ||
          donorName.includes(query) ||
          donorEmail.includes(query) ||
          matchesDateFilter(needPostedDate, query) ||
          matchesDateFilter(pledgedDate, query)
        );
      });
    }

    return result;
  })();

  const filteredDonations = (() => {
    let result: Donation[] = [];
    if (filter === "ALL") {
      result = searchAndTypeFilteredDonations;
    } else if (filter === "CONFIRMED") {
      result = searchAndTypeFilteredDonations.filter(
        (d) => d.status === "CONFIRMED",
      );
    } else {
      result = searchAndTypeFilteredDonations.filter(
        (d) => d.status === filter,
      );
    }

    if (filter === "CANCELLED") {
      return result.sort((a, b) => {
        const timeA = new Date(a.cancelled_at || a.created_at).getTime();
        const timeB = new Date(b.cancelled_at || b.created_at).getTime();
        return timeB - timeA;
      });
    }

    // Ensure the array is always sorted newest-first
    return result.sort(
      (a, b) =>
        new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
    );
  })();

  const searchedDonations = filteredDonations;

  // For FULFILLED filter, group by need item
  const groupedFulfilledDonations: Record<number, Donation[]> =
    filter === "FULFILLED" ? groupDonationsByNeedItem(searchedDonations) : {};

  useConnectionRecovery(() => {
    if (user && !authLoading) {
      void fetchDonations();
    }
  });

  if (authLoading || isLoading) {
    return <StandardLoader />;
  }

  if (networkError && donations.length === 0) {
    return (
      <LostConnectionState
        variant="page"
        onRetry={async () => {
          setIsLoading(true);
          await fetchDonations();
          setIsLoading(false);
        }}
      />
    );
  }

  if (error && donations.length === 0) {
    return (
      <LoadErrorState
        message={error}
        onRetry={async () => {
          setIsLoading(true);
          await fetchDonations();
          setIsLoading(false);
        }}
      />
    );
  }

  if (user?.role !== "ORG_ADMIN") {
    return (
      <div className="min-h-screen bg-gray-50 py-12 px-4">
        <div className="max-w-4xl mx-auto">
          <div className="bg-white rounded-lg shadow p-6 text-center">
            <p className="text-gray-600">
              You do not have permission to access this page.
            </p>
          </div>
        </div>
      </div>
    );
  }

  const viewDialogContent = (() => {
    if (!selectedDonation) return null;

    const donation = selectedDonation;
    const needName = needsMap.get(donation.need_item)?.name || "Unknown Need";

    return (
      <div className="fixed inset-0 bg-slate-900/50 flex flex-col items-center justify-start overflow-y-auto p-4 sm:p-8 z-[1100] w-screen h-screen">
        <div {...popupProps("Pledge Details")} className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-lg w-full max-h-[85vh] my-auto shrink-0 flex flex-col overflow-hidden">
          <div className="flex justify-between items-center px-5 py-3.5 border-b border-slate-200 bg-slate-50 shrink-0">
            <h3 className="text-sm font-semibold text-slate-900">Pledge Details</h3>
            <ModalCloseButton onClick={handleCloseViewDialog} />
          </div>

          <div className="p-5 space-y-3 text-xs overflow-y-auto flex-1">
            <div className="grid grid-cols-1 sm:grid-cols-3 border-b border-gray-100 pb-2 gap-1 sm:gap-4">
              <span className="text-gray-500 font-medium text-xs sm:text-sm">
                Need Item
              </span>
              <span className="sm:col-span-2 text-gray-900 text-sm break-words">
                {needName}
              </span>
            </div>

            {needsMap.get(donation.need_item)?.section_detail?.name && (
              <div className="grid grid-cols-1 sm:grid-cols-3 border-b border-gray-100 pb-2 gap-1 sm:gap-4">
                <span className="text-gray-500 font-medium text-xs sm:text-sm">
                  Section
                </span>
                <span className="sm:col-span-2 text-gray-900 text-sm break-words">
                  {needsMap.get(donation.need_item)?.section_detail?.name}
                </span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 border-b border-gray-100 pb-2 gap-1 sm:gap-4">
              <span className="text-gray-500 font-medium text-xs sm:text-sm">
                Quantity
              </span>
              <span className="sm:col-span-2 text-gray-900 text-sm break-words">
                {donation.quantity} {unitName(donation.need_item_detail?.unit)}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 border-b border-gray-100 pb-2 gap-1 sm:gap-4">
              <span className="text-gray-500 font-medium text-xs sm:text-sm">
                Status
              </span>
              <div className="sm:col-span-2 flex items-center">
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold ${getStatusBadge(
                    donation.status,
                  )}`}
                >
                  {donation.status === "CONFIRMED" && (
                    <CheckCircle2 size={13} className="text-green-700" />
                  )}
                  {donation.status === "CANCELLED" && (
                    <XCircle size={13} className="text-red-700" />
                  )}
                  {donation.status === "FULFILLED" && (
                    <Gift size={13} className="text-purple-700" />
                  )}
                  {(!donation.status || donation.status === "PENDING") && (
                    <Clock size={13} className="text-yellow-700" />
                  )}
                  <span>
                    {donation.status === "PENDING"
                      ? "Pending"
                      : donation.status === "CONFIRMED"
                        ? "Confirmed"
                        : donation.status === "FULFILLED"
                          ? "Fulfilled"
                          : donation.status === "CANCELLED"
                            ? "Cancelled"
                            : donation.status}
                  </span>
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 border-b border-gray-100 pb-2 gap-1 sm:gap-4">
              <span className="text-gray-500 font-medium text-xs sm:text-sm">
                Donor Type
              </span>
              <span className="sm:col-span-2 text-gray-900 text-sm break-words capitalize">
                {donation.donor_type === "private"
                  ? "Private Donor"
                  : "Organization"}
              </span>
            </div>

            {donation.donor_type === "private" ? (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-3 border-b border-gray-100 pb-2 gap-1 sm:gap-4">
                  <span className="text-gray-500 font-medium text-xs sm:text-sm">
                    Full Name
                  </span>
                  <span className="sm:col-span-2 text-gray-900 text-sm break-words">
                    {donation.donor_name || "N/A"}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 border-b border-gray-100 pb-2 gap-1 sm:gap-4">
                  <span className="text-gray-500 font-medium text-xs sm:text-sm">
                    Contact Number
                  </span>
                  <span className="sm:col-span-2 text-gray-900 text-sm break-words">
                    {donation.donor_phone || "N/A"}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 border-b border-gray-100 pb-2 gap-1 sm:gap-4">
                  <span className="text-gray-500 font-medium text-xs sm:text-sm">
                    Email Address
                  </span>
                  <span className="sm:col-span-2 text-gray-900 text-sm break-words">
                    {donation.donor_email || "N/A"}
                  </span>
                </div>

                {donation.donor_organization && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 border-b border-gray-100 pb-2 gap-1 sm:gap-4">
                    <span className="text-gray-500 font-medium text-xs sm:text-sm">
                      Organization
                    </span>
                    <span className="sm:col-span-2 text-gray-900 text-sm break-words">
                      {donation.donor_organization}
                    </span>
                  </div>
                )}

                {donation.donor_contact && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 border-b border-gray-100 pb-2 gap-1 sm:gap-4">
                    <span className="text-gray-500 font-medium text-xs sm:text-sm">
                      Contact Person
                    </span>
                    <span className="sm:col-span-2 text-gray-900 text-sm break-words">
                      {donation.donor_contact}
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 border-b border-gray-100 pb-2 gap-1 sm:gap-4">
                  <span className="text-gray-500 font-medium text-xs sm:text-sm">
                    Address
                  </span>
                  <span className="sm:col-span-2 text-gray-900 text-sm break-words">
                    {donation.donor_address || "N/A"}
                  </span>
                </div>
              </>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-3 border-b border-gray-100 pb-2 gap-1 sm:gap-4">
                  <span className="text-gray-500 font-medium text-xs sm:text-sm">
                    Organization Name
                  </span>
                  <span className="sm:col-span-2 text-gray-900 text-sm break-words">
                    {donation.organization_name ||
                      donation.government_department ||
                      "N/A"}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 border-b border-gray-100 pb-2 gap-1 sm:gap-4">
                  <span className="text-gray-500 font-medium text-xs sm:text-sm">
                    Program Name
                  </span>
                  <span className="sm:col-span-2 text-gray-900 text-sm break-words">
                    {donation.organization_program ||
                      donation.government_program ||
                      "N/A"}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 border-b border-gray-100 pb-2 gap-1 sm:gap-4">
                  <span className="text-gray-500 font-medium text-xs sm:text-sm">
                    Organization&apos;s Contact Number
                  </span>
                  <span className="sm:col-span-2 text-gray-900 text-sm break-words">
                    {donation.organization_officer_contact ||
                      donation.government_officer_contact ||
                      "N/A"}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 border-b border-gray-100 pb-2 gap-1 sm:gap-4">
                  <span className="text-gray-500 font-medium text-xs sm:text-sm">
                    Contact Person&apos;s Full Name
                  </span>
                  <span className="sm:col-span-2 text-gray-900 text-sm break-words">
                    {donation.organization_officer_name ||
                      donation.government_officer_name ||
                      "N/A"}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 border-b border-gray-100 pb-2 gap-1 sm:gap-4">
                  <span className="text-gray-500 font-medium text-xs sm:text-sm">
                    Contact Person&apos;s Designation
                  </span>
                  <span className="sm:col-span-2 text-gray-900 text-sm break-words">
                    {donation.organization_officer_designation ||
                      donation.government_officer_designation ||
                      "N/A"}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 border-b border-gray-100 pb-2 gap-1 sm:gap-4">
                  <span className="text-gray-500 font-medium text-xs sm:text-sm">
                    Organization&apos;s Email Address
                  </span>
                  <span className="sm:col-span-2 text-gray-900 text-sm break-words">
                    {donation.organization_email ||
                      donation.government_email ||
                      "N/A"}
                  </span>
                </div>
              </>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 border-b border-gray-100 pb-2 gap-1 sm:gap-4">
              <span className="text-gray-500 font-medium text-xs sm:text-sm">
                Message
              </span>
              <span className="sm:col-span-2 text-gray-900 text-sm break-words">
                {donation.message || "N/A"}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 border-b border-gray-100 pb-2 gap-1 sm:gap-4">
              <span className="text-gray-500 font-medium text-xs sm:text-sm">
                Estimated Delivery
              </span>
              <span className="sm:col-span-2 text-gray-900 text-sm break-words">
                {donation.estimated_delivery_date
                  ? new Date(
                      donation.estimated_delivery_date,
                    ).toLocaleDateString()
                  : "N/A"}
              </span>
            </div>

            {(donation.status === "CONFIRMED" ||
              donation.status === "FULFILLED") &&
              donation.confirmed_by_name && (
                <div className="grid grid-cols-1 sm:grid-cols-3 border-b border-gray-100 pb-2 gap-1 sm:gap-4">
                  <span className="text-gray-500 font-medium text-xs sm:text-sm">
                    Confirmed By
                  </span>
                  <span className="sm:col-span-2 text-gray-900 font-semibold text-green-700 text-sm break-words">
                    {donation.confirmed_by_name}
                    {donation.confirmed_by_role &&
                      ` (${donation.confirmed_by_role.replace("_", " ")})`}
                  </span>
                </div>
              )}

            {donation.status === "FULFILLED" && (
              <div className="grid grid-cols-1 sm:grid-cols-3 border-b border-gray-100 pb-2 gap-1 sm:gap-4">
                <span className="text-gray-500 font-medium text-xs sm:text-sm">
                  Received By
                </span>
                <span className="sm:col-span-2 text-gray-900 font-semibold text-purple-700 text-sm break-words">
                  {donation.received_by_name || "N/A"}
                  {donation.received_by_role &&
                    ` (${donation.received_by_role.replace("_", " ")})`}
                </span>
              </div>
            )}

            {(donation.status === "FULFILLED" || donation.received_at) && (
              <div className="grid grid-cols-1 sm:grid-cols-3 border-b border-gray-100 pb-2 gap-1 sm:gap-4">
                <span className="text-gray-500 font-medium text-xs sm:text-sm">
                  Received Date
                </span>
                <span className="sm:col-span-2 text-gray-900 font-semibold text-purple-700 text-sm break-words">
                  {donation.received_at
                    ? new Date(donation.received_at).toLocaleDateString()
                    : "N/A"}
                </span>
              </div>
            )}

            {donation.status === "CANCELLED" && donation.cancelled_by_name && (
              <div className="grid grid-cols-1 sm:grid-cols-3 border-b border-gray-100 pb-2 gap-1 sm:gap-4">
                <span className="text-gray-500 font-medium text-xs sm:text-sm">
                  Cancelled By
                </span>
                <span className="sm:col-span-2 text-gray-900 font-semibold text-red-700 text-sm break-words">
                  {donation.cancelled_by_name}
                  {donation.cancelled_by_role &&
                    ` (${donation.cancelled_by_role.replace("_", " ")})`}
                </span>
              </div>
            )}

            {donation.status === "CANCELLED" && (
              <div className="grid grid-cols-1 sm:grid-cols-3 border-b border-gray-100 pb-2 gap-1 sm:gap-4">
                <span className="text-gray-500 font-medium text-xs sm:text-sm">
                  Reason
                </span>
                <span className="sm:col-span-2 text-gray-900 text-sm break-words">
                  {donation.cancellation_reason || "No reason provided"}
                </span>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  })();

  // Confirmation Dialog Modal
  const confirmationDialogContent = (() => {
    if (!confirmDialog.isOpen || !confirmDialog.donationDetails) return null;

    const donation = confirmDialog.donationDetails;
    const isConfirm = confirmDialog.type === "confirm";
    const need = needsMap.get(donation.need_item);
    const remainingNeeded = need
      ? Math.max(0, need.quantity_required - need.quantity_confirmed)
      : 0;
    const hasOverAllocation = isConfirm && donation.quantity > remainingNeeded;

    if (isReasonStep && !isConfirm) {
      return (
        <div className="fixed inset-0 bg-slate-900/50 flex items-center justify-center z-[1100] px-4">
          <div {...popupProps("Reason for Cancellation")} className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full p-5">
            <div className="flex items-center justify-center mb-3">
              <div className="w-10 h-10 rounded-lg bg-rose-50 border border-rose-200 flex items-center justify-center">
                <XCircle className="text-rose-600" size={20} />
              </div>
            </div>

            <h3 className="text-sm font-semibold text-center text-slate-900 mb-1">
              Reason for Cancellation
            </h3>

            <p className="text-slate-500 text-center mb-4 text-xs">
              Please specify the reason for cancelling this donation.
            </p>

            <div className="mb-3">
              <label
                htmlFor="admin-cancel-reason"
                className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1.5"
              >
                Cancellation Reason
                <RequiredAsterisk />
              </label>
              <select
                id="admin-cancel-reason"
                value={cancelReasonOption}
                {...getFieldAriaProps(
                  cancelErrors.reasonOption,
                  "admin-cancel-reason-error",
                  true,
                )}
                onChange={(e) => {
                  const val = e.target.value;
                  setCancelReasonOption(val);
                  if (val !== "Other") {
                    setCancelReason(val);
                    setCancelErrors({});
                  } else {
                    setCancelReason("");
                    setCancelErrors((prev) => ({
                      ...prev,
                      reasonOption: undefined,
                    }));
                  }
                }}
                onBlur={() =>
                  setCancelErrors((prev) => ({
                    ...prev,
                    reasonOption: cancelReasonOption
                      ? undefined
                      : "Please select a cancellation reason.",
                  }))
                }
                className={`form-select ${getFieldBorderClass(
                  cancelErrors.reasonOption,
                  "",
                )}`}
              >
                <option value="" disabled>
                  Select a reason...
                </option>
                <option value="Organization has already received enough supply of this item">
                  Organization has already received enough supply
                </option>
                <option value="Pledged items do not match required medical specifications/standards">
                  Pledged items do not match medical specifications/standards
                </option>
                <option value="Donor is unresponsive or unable to deliver after multiple contact attempts">
                  Donor is unresponsive or unable to deliver
                </option>
                <option value="Duplicate or incorrect pledge entry">
                  Duplicate or incorrect pledge entry
                </option>
                <option value="Other">Other</option>
              </select>
              <FieldError
                id="admin-cancel-reason-error"
                error={cancelErrors.reasonOption}
              />
            </div>

            {cancelReasonOption === "Other" && (
              <div className="mb-4">
                <label
                  htmlFor="admin-cancel-other"
                  className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1.5"
                >
                  Please specify
                  <RequiredAsterisk />
                </label>
                <textarea
                  id="admin-cancel-other"
                  value={cancelReason}
                  {...getFieldAriaProps(
                    cancelErrors.customReason,
                    "admin-cancel-other-error",
                    true,
                  )}
                  onChange={(e) => {
                    const val = e.target.value;
                    setCancelReason(val);
                    if (cancelErrors.customReason) {
                      setCancelErrors((prev) => ({
                        ...prev,
                        customReason: val.trim()
                          ? undefined
                          : "Please specify your cancellation reason.",
                      }));
                    }
                  }}
                  onBlur={() =>
                    setCancelErrors((prev) => ({
                      ...prev,
                      customReason: cancelReason.trim()
                        ? undefined
                        : "Please specify your cancellation reason.",
                    }))
                  }
                  placeholder="Please specify your cancellation reason..."
                  className={`w-full px-3 py-2 border rounded-lg focus:outline-none text-xs min-h-[88px] text-slate-900 ${getFieldBorderClass(
                    cancelErrors.customReason,
                    "border-slate-200 focus:border-slate-400",
                  )}`}
                />
                <FieldError
                  id="admin-cancel-other-error"
                  error={cancelErrors.customReason}
                />
              </div>
            )}

            <div className="flex gap-2 mt-4">
              <button
                type="button"
                onClick={() => {
                  setIsReasonStep(false);
                  setCancelErrors({});
                }}
                className="flex-1 px-3.5 py-2 bg-white border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 text-xs font-semibold transition-colors cursor-pointer"
                disabled={cancelling !== null}
              >
                Back
              </button>
              <button
                type="button"
                onClick={handleCancelApprove}
                className="btn btn-delete btn-fit flex-1"
                disabled={cancelling !== null}
              >
                {cancelling !== null ? "Cancelling..." : "Submit"}
              </button>
            </div>
          </div>
        </div>
      );
    }

    const isReceive = confirmDialog.type === "receive";

    return (
      <div className="fixed inset-0 bg-slate-900/50 flex items-center justify-center z-[1100] px-4">
        <div {...popupProps("Confirm change")} className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full p-5">
          <div className="flex items-center justify-center mb-3">
            <div
              className={`w-10 h-10 rounded-lg border flex items-center justify-center ${
                isConfirm
                  ? "bg-emerald-50 border-emerald-200"
                  : isReceive
                    ? "bg-teal-50 border-teal-200/70"
                    : "bg-rose-50 border-rose-200"
              }`}
            >
              {isConfirm ? (
                <CheckCircle2 className="text-emerald-600" size={20} />
              ) : isReceive ? (
                <Gift className="text-primary" size={20} />
              ) : (
                <XCircle className="text-rose-600" size={20} />
              )}
            </div>
          </div>

          <h3 className="text-sm font-semibold text-center text-slate-900 mb-1">
            {isConfirm
              ? "Confirm Donation?"
              : isReceive
                ? "Mark Donation Received?"
                : "Cancel Donation?"}
          </h3>

          <p className="text-slate-500 text-center mb-4 text-xs leading-relaxed">
            {isConfirm
              ? "Are you sure you want to confirm this donation?"
              : isReceive
                ? "Are you sure you want to mark this donation as physically received? This will send a thank-you acknowledgment email to the donor."
                : "Are you sure you want to cancel this donation?"}
          </p>

          <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 mb-4 space-y-1.5 text-xs">
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">Need Item:</span>
              <span className="text-slate-900 font-semibold">
                {donation.need_item_detail?.name ||
                  `Need ${donation.need_item}`}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">Quantity:</span>
              <span className="text-slate-900 font-semibold tabular-nums">
                {donation.quantity} {unitName(donation.need_item_detail?.unit)}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">Donor:</span>
              <span className="text-slate-900 font-semibold">
                {donation.donor_type === "private"
                  ? donation.donor_name
                  : donation.organization_name ||
                    donation.government_department}
              </span>
            </div>
          </div>

          {hasOverAllocation && (
            <div className="mb-4 p-3 bg-amber-50 border border-amber-200 rounded-lg text-amber-900 text-xs">
              <div className="font-semibold mb-1.5 text-amber-800 flex items-center gap-1.5">
                <span className="inline-block w-2 h-2 rounded-full bg-amber-500" />
                Over-allocation Notice
              </div>
              {remainingNeeded > 0 ? (
                <div className="space-y-2.5">
                  <p className="text-amber-800 leading-relaxed">
                    This request (
                    <strong>
                      {donation.quantity}{" "}
                      {unitName(donation.need_item_detail?.unit)}
                    </strong>
                    ) exceeds the remaining needed quantity of{" "}
                    <strong>
                      {remainingNeeded}{" "}
                      {unitName(donation.need_item_detail?.unit)}
                    </strong>
                    . How would you like to handle this?
                  </p>
                  <div className="space-y-2 pt-0.5">
                    <label className="flex items-start gap-2.5 cursor-pointer group">
                      <input
                        type="radio"
                        name="confirmOption"
                        value="remaining"
                        checked={confirmOption === "remaining"}
                        onChange={() => setConfirmOption("remaining")}
                        className="mt-0.5 accent-amber-600 cursor-pointer"
                      />
                      <span className="text-slate-700 text-xs">
                        Confirm remaining needed only (
                        <strong>
                          {remainingNeeded}{" "}
                          {unitName(donation.need_item_detail?.unit)}
                        </strong>
                        )
                        <span className="block text-xs text-slate-500 mt-0.5">
                          Split and auto-cancel the surplus of{" "}
                          <strong>
                            {donation.quantity - remainingNeeded}{" "}
                            {unitName(donation.need_item_detail?.unit)}
                          </strong>
                          .
                        </span>
                      </span>
                    </label>
                    <label className="flex items-start gap-2.5 cursor-pointer group">
                      <input
                        type="radio"
                        name="confirmOption"
                        value="full"
                        checked={confirmOption === "full"}
                        onChange={() => setConfirmOption("full")}
                        className="mt-0.5 accent-amber-600 cursor-pointer"
                      />
                      <span className="text-slate-700 text-xs">
                        Confirm full amount (
                        <strong>
                          {donation.quantity}{" "}
                          {unitName(donation.need_item_detail?.unit)}
                        </strong>
                        )
                        <span className="block text-xs text-slate-500 mt-0.5">
                          Accept full pledge and allow over-allocation.
                        </span>
                      </span>
                    </label>
                  </div>
                </div>
              ) : (
                <p className="text-amber-800 leading-relaxed">
                  The required need for this item has already been fully met.
                  Confirming this request will accept the full pledge of{" "}
                  <strong>
                    {donation.quantity}{" "}
                    {unitName(donation.need_item_detail?.unit)}
                  </strong>{" "}
                  and result in over-allocation.
                </p>
              )}
            </div>
          )}

          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleCloseConfirmDialog}
              className="flex-1 px-3.5 py-2 bg-white border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 text-xs font-semibold transition-colors cursor-pointer"
              disabled={
                confirming !== null || cancelling !== null || receiving !== null
              }
            >
              Back
            </button>
            <button
              type="button"
              onClick={
                isConfirm
                  ? handleConfirmApprove
                  : isReceive
                    ? handleReceiveApprove
                    : () => setIsReasonStep(true)
              }
              className={`flex-1 px-3.5 py-2 text-white rounded-lg text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                isConfirm
                  ? "bg-emerald-600 hover:bg-emerald-700"
                  : isReceive
                    ? "bg-primary hover:bg-teal-700"
                    : "bg-rose-600 hover:bg-rose-700"
              }`}
              disabled={
                confirming !== null || cancelling !== null || receiving !== null
              }
            >
              {confirming !== null || cancelling !== null || receiving !== null
                ? confirming !== null
                  ? "Confirming..."
                  : cancelling !== null
                    ? "Cancelling..."
                    : "Processing..."
                : isConfirm
                  ? "Confirm"
                  : isReceive
                    ? "Received"
                    : "Cancel"}
            </button>
          </div>
        </div>
      </div>
    );
  })();

  const activeChartSectionName =
    chartSectionFilter === "ALL"
      ? "All Sections"
      : sections.find((s) => s.id === chartSectionFilter)?.name ||
        "Unknown Section";

  // Calculations for Pie Chart 1: Needs Fulfillment Status
  const chartFilteredNeeds = Array.from(needsMap.values()).filter((need) => {
    if (chartSectionFilter === "ALL") return true;
    return need.section === chartSectionFilter;
  });

  const totalNeedsCount = chartFilteredNeeds.length;
  const fullyReceivedNeedsCount = chartFilteredNeeds.filter(
    (n) =>
      n.quantity_received >= n.quantity_required && n.quantity_required > 0,
  ).length;
  const pendingNeedsCount = totalNeedsCount - fullyReceivedNeedsCount;

  const chart1Data = [
    {
      name: "100% Received Needs",
      value: fullyReceivedNeedsCount,
      percentage:
        totalNeedsCount > 0
          ? ((fullyReceivedNeedsCount / totalNeedsCount) * 100).toFixed(1)
          : "0.0",
    },
    {
      name: "Pending/Partial Needs",
      value: pendingNeedsCount,
      percentage:
        totalNeedsCount > 0
          ? ((pendingNeedsCount / totalNeedsCount) * 100).toFixed(1)
          : "0.0",
    },
  ];

  const CHART1_COLORS = ["#10B981", "#F59E0B"];

  // Calculations for Pie Chart 2: Quantity Fulfillment Status
  const totalRequiredQuantity = chartFilteredNeeds.reduce(
    (sum, n) => sum + n.quantity_required,
    0,
  );
  const baseReceivedQuantity = chartFilteredNeeds.reduce(
    (sum, n) => sum + Math.min(n.quantity_received, n.quantity_required),
    0,
  );
  const remainingQuantityRequired = chartFilteredNeeds.reduce(
    (sum, n) => sum + Math.max(0, n.quantity_required - n.quantity_received),
    0,
  );
  const overAllocatedQuantity = chartFilteredNeeds.reduce(
    (sum, n) => sum + Math.max(0, n.quantity_received - n.quantity_required),
    0,
  );

  const chart2Data = [
    {
      name: "Physically Received Quantity",
      value: baseReceivedQuantity,
      percentage:
        totalRequiredQuantity > 0
          ? ((baseReceivedQuantity / totalRequiredQuantity) * 100).toFixed(1)
          : "0.0",
    },
    {
      name: "Remaining Quantity Required",
      value: remainingQuantityRequired,
      percentage:
        totalRequiredQuantity > 0
          ? ((remainingQuantityRequired / totalRequiredQuantity) * 100).toFixed(
              1,
            )
          : "0.0",
    },
  ];

  if (overAllocatedQuantity > 0) {
    chart2Data.push({
      name: "Over Allocated Quantity",
      value: overAllocatedQuantity,
      percentage:
        totalRequiredQuantity > 0
          ? ((overAllocatedQuantity / totalRequiredQuantity) * 100).toFixed(1)
          : "0.0",
    });
  }

  const CHART2_COLORS = ["#6366F1", "#94A3B8", "#F43F5E"];

  return (
    <div className="admin-flat min-h-screen bg-slate-50 pb-8 font-sans">
      {/* Compact Enterprise Header */}
      <div className="bg-white border-b border-slate-200 px-5 sm:px-6 lg:px-8 py-4">
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
          Donation Management
        </h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Review, confirm, and track incoming pledges and fulfilled deliveries
        </p>
      </div>

      <div className="w-full px-5 sm:px-6 lg:px-8 py-5 space-y-5">
      {error && (
        <div className="bg-rose-50 border border-rose-200 text-rose-700 px-4 py-2.5 rounded-lg text-xs font-medium flex items-center justify-between">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError("")}
            className="text-rose-600 hover:text-rose-800 cursor-pointer"
          >
            &times;
          </button>
        </div>
      )}

      <div className="border-b border-slate-200 bg-white rounded-t-xl px-4">
        <div className="flex gap-2 overflow-x-auto">
          {["PENDING", "CONFIRMED", "FULFILLED", "CANCELLED", "ALL"].map(
            (status) => {
              let count = 0;
              if (status === "ALL") {
                count = searchAndTypeFilteredDonations.length;
              } else if (status === "CONFIRMED") {
                count = searchAndTypeFilteredDonations.filter(
                  (d) => d.status === "CONFIRMED",
                ).length;
              } else if (status === "FULFILLED") {
                // Count actual fulfilled requests (donations)
                count = searchAndTypeFilteredDonations.filter(
                  (d) => d.status === "FULFILLED",
                ).length;
              } else {
                count = searchAndTypeFilteredDonations.filter(
                  (d) => d.status === status,
                ).length;
              }

              return (
                <button
                  key={status}
                  type="button"
                  onClick={() => setFilter(status)}
                  className={`px-3.5 py-2.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                    filter === status
                      ? "text-primary border-primary"
                      : "text-slate-500 border-transparent hover:text-slate-800"
                  }`}
                >
                  {status}
                  <span className="ml-1.5 text-xs tabular-nums opacity-80">({count})</span>
                </button>
              );
            },
          )}
        </div>
      </div>

      {/* Filter Controls Row: Search bar & dropdown filters */}
      <div className="bg-white rounded-xl border border-slate-200 p-3 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        {/* Search bar */}
        <SearchBar
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder="Search by need, donor name/email, need posted/pledge date..."
          containerClassName="flex-1 xl:min-w-[440px]"
        />

        {/* Filter dropdowns toolbar */}
        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 w-full xl:w-auto shrink-0">
          <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500 shrink-0">
            <Filter size={13} className="text-slate-400" />
            <span>Filter:</span>
          </div>

          {/* Donor Type Filter */}
          <div className="flex-1 sm:flex-initial min-w-[140px]">
            <label htmlFor="donor-type-filter" className="sr-only">
              Filter Table by Donor Type
            </label>
            <select
              id="donor-type-filter"
              value={donorTypeFilter}
              onChange={(e) => setDonorTypeFilter(e.target.value)}
              className="form-select w-auto min-w-[160px]"
            >
              <option value="ALL">All Donor Types</option>
              <option value="private">Private Donor</option>
              <option value="organization">Organization</option>
            </select>
          </div>

          {/* Section Filter */}
          <div className="flex-1 sm:flex-initial min-w-[140px]">
            <label htmlFor="section-filter" className="sr-only">
              Filter Table by Section
            </label>
            <select
              id="section-filter"
              value={sectionFilter}
              onChange={(e) => {
                const val = e.target.value;
                const params = new URLSearchParams(searchParams.toString());
                if (val === "ALL") {
                  params.delete("section");
                } else {
                  params.set("section", val);
                }
                const newSearch = params.toString();
                router.push(
                  `/admin/donations${newSearch ? `?${newSearch}` : ""}`,
                );
              }}
              className="form-select w-auto min-w-[150px]"
            >
              <option value="ALL">All Sections</option>
              {sections.map((sec) => (
                <option key={sec.id} value={sec.id}>
                  {sec.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden w-full max-w-full">
        {filteredDonations.length === 0 ? (
          <div className="py-10 px-6 text-center flex flex-col items-center justify-center bg-slate-50 rounded-xl border border-dashed border-slate-200 m-4">
            <div className="w-10 h-10 bg-white border border-slate-200 rounded-lg flex items-center justify-center text-slate-400 mb-2.5">
              <Gift size={18} />
            </div>
            <h4 className="font-semibold text-slate-800 text-sm mb-0.5">
              No Donations Found
            </h4>
            <p className="text-xs text-slate-500 max-w-sm">
              There are no donations matching your active tab ({filter}) or
              selected filters.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto overflow-y-auto max-h-[540px] w-full max-w-full">
            <table className="w-full min-w-[1040px] border-separate border-spacing-0">
              <thead>
                <tr>
                  <th className="table-th !px-3 !py-2.5 sticky top-0 z-10">Status</th>
                  <th className="table-th !px-3 !py-2.5 sticky top-0 z-10">Need Item</th>
                  <th className="table-th !px-3 !py-2.5 sticky top-0 z-10">
                    Need Date
                  </th>
                  <th className="table-th !px-3 !py-2.5 sticky top-0 z-10">Section</th>
                  <th className="table-th !px-3 !py-2.5 sticky top-0 z-10">
                    Required
                  </th>
                  <th className="table-th !px-3 !py-2.5 sticky top-0 z-10">
                    Received
                  </th>
                  <th className="table-th !px-3 !py-2.5 sticky top-0 z-10">
                    Confirmed
                  </th>
                  <th className="table-th !px-3 !py-2.5 sticky top-0 z-10">
                    Needed
                  </th>
                  <th className="table-th !px-3 !py-2.5 sticky top-0 z-10">
                    Pledged
                  </th>
                  <th className="table-th !px-3 !py-2.5 sticky top-0 z-10">Donor Type</th>
                  <th className="table-th !px-3 !py-2.5 sticky top-0 z-10">Donor Info</th>
                  <th className="table-th !px-3 !py-2.5 sticky top-0 z-10">Pledged Date</th>
                  <th className="table-th !px-3 !py-2.5 sticky top-0 z-10">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filter === "FULFILLED"
                  ? // For FULFILLED donations, group by need item using rowSpan so each donor row aligns straight across all columns
                    Object.entries(groupedFulfilledDonations)
                      .sort(
                        ([, a], [, b]) =>
                          new Date(b[0].created_at).getTime() -
                          new Date(a[0].created_at).getTime(),
                      )
                      .map(([needId, needDonations]) => {
                        const firstDonation = needDonations[0];
                        const totalQuantity = needDonations.reduce(
                          (sum, d) => sum + d.quantity,
                          0,
                        );
                        const rowSpan = needDonations.length;
                        const needItem = needsMap.get(firstDonation.need_item);

                        return needDonations.map((donation, idx) => {
                          const isFirst = idx === 0;

                          return (
                            <tr
                              key={`${needId}-${donation.id || idx}`}
                              className="table-tr-hover"
                            >
                              {isFirst && (
                                <>
                                  <td
                                    rowSpan={rowSpan}
                                    className="px-3 py-2.5 text-xs align-middle bg-white font-medium border-b border-slate-200"
                                  >
                                    <div className="flex items-center gap-1.5">
                                      {getStatusIcon("FULFILLED")}
                                      <span
                                        className={`px-2 py-0.5 rounded-md text-xs font-semibold ${getStatusBadge("FULFILLED")}`}
                                      >
                                        FULFILLED
                                      </span>
                                    </div>
                                  </td>
                                  <td
                                    rowSpan={rowSpan}
                                    className="px-3 py-2.5 text-xs font-semibold text-slate-900 align-middle bg-white border-b border-slate-200"
                                  >
                                    <div>
                                      {firstDonation.need_item_detail?.name ||
                                        `Need ${firstDonation.need_item}`}
                                    </div>
                                  </td>
                                  <td
                                    rowSpan={rowSpan}
                                    className="px-3 py-2.5 text-xs text-slate-600 align-middle bg-white border-b border-slate-200 tabular-nums"
                                  >
                                    {needItem?.created_at
                                      ? new Date(
                                          needItem.created_at,
                                        ).toLocaleDateString()
                                      : "-"}
                                  </td>
                                  <td
                                    rowSpan={rowSpan}
                                    className="px-3 py-2.5 text-xs text-slate-600 align-middle bg-white border-b border-slate-200"
                                  >
                                    {needItem?.section_detail?.name || "-"}
                                  </td>
                                  <td
                                    rowSpan={rowSpan}
                                    className="px-3 py-2.5 text-xs text-slate-900 font-medium align-middle bg-white border-b border-slate-200 tabular-nums"
                                  >
                                    {needItem?.quantity_required
                                      ? `${needItem.quantity_required} ${unitName(needItem.unit)}`
                                      : "-"}
                                  </td>
                                  <td
                                    rowSpan={rowSpan}
                                    className="px-3 py-2.5 text-xs text-primary font-semibold align-middle bg-white border-b border-slate-200 tabular-nums"
                                  >
                                    {`${totalQuantity} ${unitName(needItem?.unit)}`}
                                  </td>
                                  <td
                                    rowSpan={rowSpan}
                                    className="px-3 py-2.5 text-xs text-emerald-700 font-semibold align-middle bg-white border-b border-slate-200 tabular-nums"
                                  >
                                    {needItem?.quantity_confirmed !== undefined
                                      ? `${needItem.quantity_confirmed} ${unitName(needItem.unit)}`
                                      : "-"}
                                  </td>
                                  <td
                                    rowSpan={rowSpan}
                                    className={`px-3 py-2.5 text-xs font-semibold align-middle bg-white border-b border-slate-200 tabular-nums ${
                                      Math.max(
                                        0,
                                        (needItem?.quantity_required || 0) -
                                          (needItem?.quantity_confirmed || 0),
                                      ) > 0
                                        ? "text-rose-700"
                                        : "text-emerald-700"
                                    }`}
                                  >
                                    {needItem
                                      ? `${Math.max(0, (needItem.quantity_required || 0) - (needItem.quantity_confirmed || 0))} ${unitName(needItem.unit)}`
                                      : "-"}
                                  </td>
                                </>
                              )}
                              <td className="px-3 py-2.5 text-xs text-slate-900 font-medium align-middle border-b border-slate-200 tabular-nums">
                                <div>
                                  {donation.quantity}{" "}
                                  {unitName(donation.need_item_detail?.unit)}
                                </div>
                              </td>
                              <td className="px-3 py-2.5 text-xs align-middle border-b border-slate-200">
                                <span
                                  className={`px-2 py-0.5 rounded-md text-xs font-semibold inline-block border ${donation.donor_type === "private" ? "bg-slate-100 text-slate-700 border-slate-200" : "bg-teal-50 text-primary border-teal-200/70"}`}
                                >
                                  {donation.donor_type === "private"
                                    ? "Private"
                                    : "Organization"}
                                </span>
                              </td>
                              <td className="px-3 py-2.5 text-xs align-middle border-b border-slate-200">
                                <div className="text-slate-900 font-medium">
                                  {donation.donor_type === "private"
                                    ? donation.donor_name
                                    : donation.organization_name ||
                                      donation.government_department}
                                </div>
                                {(donation.donor_type === "private"
                                  ? donation.donor_email
                                  : donation.organization_email ||
                                    donation.government_email) && (
                                  <div className="text-slate-500 text-xs mt-0.5">
                                    {donation.donor_type === "private"
                                      ? donation.donor_email
                                      : donation.organization_email ||
                                        donation.government_email}
                                  </div>
                                )}
                              </td>
                              <td className="px-3 py-2.5 text-xs text-slate-700 font-medium align-middle border-b border-slate-200 tabular-nums">
                                <div>
                                  {new Date(
                                    donation.created_at,
                                  ).toLocaleDateString()}
                                </div>
                              </td>
                              <td className="px-3 py-2.5 text-xs align-middle border-b border-slate-200">
                                <button
                                  type="button"
                                  onClick={() => setViewDialog(donation)}
                                  className="h-7 px-2.5 text-xs font-semibold leading-none whitespace-nowrap bg-primary hover:bg-teal-700 text-white rounded-md inline-flex items-center justify-center transition-colors cursor-pointer"
                                >
                                  View
                                </button>
                              </td>
                            </tr>
                          );
                        });
                      })
                  : // For other statuses, show one row per donation
                    searchedDonations.map((donation) => {
                      const displayStatus =
                        filter === "CONFIRMED" ? "CONFIRMED" : donation.status;
                      return (
                        <tr key={donation.id} className="table-tr-hover">
                          <td className="px-3 py-2.5 text-xs align-middle border-b border-slate-200">
                            <div className="flex items-center gap-1.5">
                              {getStatusIcon(displayStatus)}
                              <span
                                className={`px-2 py-0.5 rounded-md text-xs font-semibold ${getStatusBadge(displayStatus)}`}
                              >
                                {displayStatus}
                              </span>
                            </div>
                          </td>
                          <td className="px-3 py-2.5 text-xs font-semibold text-slate-900 align-middle border-b border-slate-200">
                            <div>
                              {donation.need_item_detail?.name ||
                                `Need ${donation.need_item}`}
                            </div>
                          </td>
                          <td className="px-3 py-2.5 text-xs text-slate-600 align-middle border-b border-slate-200 tabular-nums">
                            {needsMap.get(donation.need_item)?.created_at
                              ? new Date(
                                  needsMap.get(donation.need_item)!.created_at,
                                ).toLocaleDateString()
                              : "-"}
                          </td>
                          <td className="px-3 py-2.5 text-xs text-slate-600 align-middle border-b border-slate-200">
                            {needsMap.get(donation.need_item)?.section_detail
                              ?.name || "-"}
                          </td>
                          <td className="px-3 py-2.5 text-xs text-slate-900 font-medium align-middle border-b border-slate-200 tabular-nums">
                            {needsMap.get(donation.need_item)?.quantity_required
                              ? `${needsMap.get(donation.need_item)?.quantity_required} ${unitName(needsMap.get(donation.need_item)?.unit)}`
                              : "-"}
                          </td>
                          <td className="px-3 py-2.5 text-xs text-primary font-semibold align-middle border-b border-slate-200 tabular-nums">
                            {needsMap.get(donation.need_item)
                              ?.quantity_received !== undefined
                              ? `${needsMap.get(donation.need_item)?.quantity_received} ${unitName(needsMap.get(donation.need_item)?.unit)}`
                              : "-"}
                          </td>
                          <td className="px-3 py-2.5 text-xs text-emerald-700 font-semibold align-middle border-b border-slate-200 tabular-nums">
                            {needsMap.get(donation.need_item)
                              ?.quantity_confirmed !== undefined
                              ? `${needsMap.get(donation.need_item)?.quantity_confirmed} ${unitName(needsMap.get(donation.need_item)?.unit)}`
                              : "-"}
                          </td>
                          <td
                            className={`px-3 py-2.5 text-xs font-semibold align-middle border-b border-slate-200 tabular-nums ${
                              Math.max(
                                0,
                                (needsMap.get(donation.need_item)
                                  ?.quantity_required || 0) -
                                  (needsMap.get(donation.need_item)
                                    ?.quantity_confirmed || 0),
                              ) > 0
                                ? "text-rose-700"
                                : "text-emerald-700"
                            }`}
                          >
                            {needsMap.get(donation.need_item)
                              ? `${Math.max(0, (needsMap.get(donation.need_item)?.quantity_required || 0) - (needsMap.get(donation.need_item)?.quantity_confirmed || 0))} ${unitName(needsMap.get(donation.need_item)?.unit)}`
                              : "-"}
                          </td>
                          <td className="px-3 py-2.5 text-xs text-slate-900 font-medium align-middle border-b border-slate-200 tabular-nums">
                            <div>
                              {donation.quantity}{" "}
                              {unitName(donation.need_item_detail?.unit)}
                            </div>
                          </td>
                          <td className="px-3 py-2.5 text-xs align-middle border-b border-slate-200">
                            <span
                              className={`px-2 py-0.5 rounded-md text-xs font-semibold inline-block border ${donation.donor_type === "private" ? "bg-slate-100 text-slate-700 border-slate-200" : "bg-teal-50 text-primary border-teal-200/70"}`}
                            >
                              {donation.donor_type === "private"
                                ? "Private"
                                : "Organization"}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-xs align-middle border-b border-slate-200">
                            <div className="text-slate-900 font-medium">
                              {donation.donor_type === "private"
                                ? donation.donor_name
                                : donation.organization_name ||
                                  donation.government_department}
                            </div>
                            {(donation.donor_type === "private"
                              ? donation.donor_email
                              : donation.organization_email ||
                                donation.government_email) && (
                              <div className="text-slate-500 text-xs mt-0.5">
                                {donation.donor_type === "private"
                                  ? donation.donor_email
                                  : donation.organization_email ||
                                    donation.government_email}
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-xs text-slate-700 font-medium align-middle border-b border-slate-200 tabular-nums">
                            <div>
                              {new Date(
                                donation.created_at,
                              ).toLocaleDateString()}
                            </div>
                          </td>
                          <td className="px-3 py-2.5 text-xs align-middle border-b border-slate-200">
                            <div className="flex gap-1.5">
                              <button
                                type="button"
                                onClick={() => setViewDialog(donation)}
                                className="h-7 px-2.5 text-xs font-semibold leading-none whitespace-nowrap bg-primary hover:bg-teal-700 text-white rounded-md inline-flex items-center justify-center transition-colors cursor-pointer"
                              >
                                View
                              </button>
                              {donation.status === "PENDING" && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleConfirm(donation.id)}
                                    disabled={confirming === donation.id}
                                    className="px-2.5 py-1 text-xs font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-md transition-colors disabled:opacity-50 cursor-pointer"
                                  >
                                    {confirming === donation.id
                                      ? "Confirming..."
                                      : "Confirm"}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleCancel(donation.id)}
                                    disabled={cancelling === donation.id}
                                    className="px-2.5 py-1 text-xs font-semibold bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 rounded-md transition-colors disabled:opacity-50 cursor-pointer"
                                  >
                                    {cancelling === donation.id
                                      ? "Cancelling..."
                                      : "Cancel"}
                                  </button>
                                </>
                              )}
                              {donation.status === "CONFIRMED" && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleReceive(donation.id)}
                                    disabled={receiving === donation.id}
                                    className="px-2.5 py-1 text-xs font-semibold bg-teal-50 hover:bg-teal-100 text-primary border border-teal-200/70 rounded-md transition-colors disabled:opacity-50 cursor-pointer"
                                  >
                                    {receiving === donation.id
                                      ? "Receiving..."
                                      : "Receive"}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleCancel(donation.id)}
                                    disabled={cancelling === donation.id}
                                    className="px-2.5 py-1 text-xs font-semibold bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 rounded-md transition-colors disabled:opacity-50 cursor-pointer"
                                  >
                                    {cancelling === donation.id
                                      ? "Cancelling..."
                                      : "Cancel"}
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {["PENDING", "CONFIRMED", "FULFILLED", "CANCELLED"].map((status) => {
          let count = 0;
          let totalQuantity = 0;

            if (status === "CONFIRMED") {
              const confirmedDonations = searchAndTypeFilteredDonations.filter(
                (d) => d.status === "CONFIRMED",
              );
              count = confirmedDonations.length;
              totalQuantity = confirmedDonations.reduce(
                (sum, d) => sum + d.quantity,
                0,
              );
            } else if (status === "FULFILLED") {
              const fulfilledDonations = searchAndTypeFilteredDonations.filter(
                (d) => d.status === "FULFILLED",
              );
              count = fulfilledDonations.length;
              totalQuantity = fulfilledDonations.reduce(
                (sum, d) => sum + d.quantity,
                0,
              );
            } else {
              const standardDonations = searchAndTypeFilteredDonations.filter(
                (d) => d.status === status,
              );
              count = standardDonations.length;
              totalQuantity = standardDonations.reduce(
                (sum, d) => sum + d.quantity,
                0,
              );
            }

            const bgColors: Record<string, string> = {
              PENDING: "bg-amber-50 border-amber-200",
              CONFIRMED: "bg-emerald-50 border-emerald-200",
              FULFILLED: "bg-teal-50 border-teal-200/70",
              CANCELLED: "bg-rose-50 border-rose-200",
            };
            const titleColors: Record<string, string> = {
              PENDING: "text-amber-800",
              CONFIRMED: "text-emerald-800",
              FULFILLED: "text-primary",
              CANCELLED: "text-rose-800",
            };
            const numColors: Record<string, string> = {
              PENDING: "text-amber-950",
              CONFIRMED: "text-emerald-950",
              FULFILLED: "text-slate-900",
              CANCELLED: "text-rose-950",
            };

            return (
              <div
                key={status}
                className={`rounded-xl border px-3.5 py-2.5 flex items-center justify-between gap-3 ${bgColors[status]}`}
              >
                <div className="min-w-0">
                  <div className={`text-xs font-semibold tracking-wide ${titleColors[status]}`}>
                    {status}
                    <span className="ml-1 text-xs font-medium opacity-80">
                      Requests
                    </span>
                  </div>
                  <div
                    className={`text-xs mt-0.5 font-medium opacity-85 ${titleColors[status]}`}
                  >
                    Total: {totalQuantity} units
                  </div>
                </div>
                <div
                  className={`text-lg font-bold tabular-nums shrink-0 ${numColors[status]}`}
                >
                  {count}
                </div>
              </div>
            );
        })}
      </div>

      {/* Visual Analytics Section */}
      <div ref={analyticsRef} className="bg-white rounded-xl border border-slate-200 p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-4 mb-5">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Visual Analytics Overview
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Visualizing needs and quantity fulfillment metrics
            </p>
          </div>

          {/* Separate Dropdown Filter for both charts */}
          <div className="flex items-center gap-2 self-start sm:self-auto flex-wrap">
            <label
              htmlFor="chart-section-filter"
              className="text-xs text-slate-600 font-medium whitespace-nowrap"
            >
              Filter Charts by:
            </label>
            <select
              id="chart-section-filter"
              value={chartSectionFilter}
              onChange={(e) => {
                const val = e.target.value;
                setChartSectionOverride({
                  source: sectionFilter,
                  value: val === "ALL" ? "ALL" : Number(val),
                });
              }}
              className="form-select w-auto min-w-[150px]"
            >
              <option value="ALL">All Sections</option>
              {sections.map((sec) => (
                <option key={sec.id} value={sec.id}>
                  {sec.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 items-stretch">
          {/* Chart 1: Needs Fulfillment Status */}
          <div className="bg-slate-50 rounded-xl border border-slate-200 p-4 flex flex-col justify-between min-h-[240px] h-full min-w-0 overflow-hidden">
            <div className="flex flex-col items-start gap-1">
              <h3 className="text-sm font-semibold text-slate-800">
                Needs Fulfillment Overview
              </h3>
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="px-2 py-0.5 bg-teal-50 text-primary text-xs font-semibold uppercase rounded border border-teal-200/70 tracking-wide">
                  Metric: Needs
                </span>
                <span className="px-2 py-0.5 bg-slate-100 text-slate-600 text-xs font-semibold rounded uppercase tracking-wider">
                  {activeChartSectionName}
                </span>
              </div>
            </div>

            {totalNeedsCount > 0 ? (
              <div className="flex flex-col sm:flex-row items-center justify-center sm:justify-between flex-1 mt-3 gap-4 min-w-0">
                <div className="w-[145px] h-[145px] shrink-0 mx-auto sm:mx-0 flex items-center justify-center relative">
                  {isMounted && (
                    <PieChart width={145} height={145}>
                      <Pie
                        key={isAnalyticsInView ? "pie1-active" : "pie1-idle"}
                        data={chart1Data}
                        cx="50%"
                        cy="50%"
                        innerRadius={44}
                        outerRadius={64}
                        paddingAngle={3}
                        dataKey="value"
                        isAnimationActive={!prefersReducedMotion && isAnalyticsInView}
                        animationBegin={150}
                        animationDuration={900}
                        animationEasing="ease-out"
                      >
                        {chart1Data.map((entry, index) => (
                          <Cell
                            key={`cell-${index}`}
                            fill={CHART1_COLORS[index]}
                          />
                        ))}
                      </Pie>
                      <Tooltip content={<CustomTooltip />} />
                    </PieChart>
                  )}
                  {/* Center Donut Statistic */}
                  <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                    <span className="text-base sm:text-lg font-black text-slate-800 font-heading tracking-tight leading-none">
                      <AnimatedCounter
                        value={totalNeedsCount > 0 ? Number(chart1Data[0].percentage) : 0}
                        suffix="%"
                        inView={isAnalyticsInView}
                        duration={900}
                      />
                    </span>
                    <span className="text-xs font-bold text-slate-400 uppercase tracking-widest mt-1">
                      Fulfilled
                    </span>
                  </div>
                </div>

                {/* Custom Legend */}
                <div className="w-full sm:flex-1 min-w-0 flex flex-col justify-center space-y-2">
                  {chart1Data.map((entry, index) => (
                    <div
                      key={index}
                      className="flex items-start gap-2 bg-white p-2 rounded-lg border border-slate-200"
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-full mt-1 shrink-0"
                        style={{ backgroundColor: CHART1_COLORS[index] }}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-slate-700 leading-tight">
                          {entry.name}
                        </p>
                        <p className="text-xs text-slate-500 font-semibold mt-0.5 tabular-nums">
                          {entry.value} {entry.value === 1 ? "need" : "needs"} (
                          {entry.percentage}%)
                        </p>
                      </div>
                    </div>
                  ))}
                  <div className="pt-1.5 px-1 border-t border-slate-200 flex items-center justify-between">
                    <span className="text-xs text-slate-500 font-medium">
                      Total Created Needs
                    </span>
                    <span className="text-xs font-semibold text-slate-800 tabular-nums">
                      {totalNeedsCount}
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center text-center p-5 bg-white rounded-xl border border-dashed border-slate-200 mt-3">
                <p className="font-semibold text-slate-700 text-xs mb-0.5">
                  No Needs Data Available
                </p>
                <p className="text-slate-400 text-xs">
                  No requirements recorded under{" "}
                  {activeChartSectionName.toLowerCase()} yet.
                </p>
              </div>
            )}
          </div>

          {/* Chart 2: Quantity Fulfillment Status */}
          <div className="bg-slate-50 rounded-xl border border-slate-200 p-4 flex flex-col justify-between min-h-[240px] h-full min-w-0 overflow-hidden">
            <div className="flex flex-col items-start gap-1">
              <h3 className="text-sm font-semibold text-slate-800">
                Quantity Fulfillment Overview
              </h3>
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="px-2 py-0.5 bg-teal-50 text-primary text-xs font-semibold uppercase rounded border border-teal-200/70 tracking-wide">
                  Metric: Units
                </span>
                <span className="px-2 py-0.5 bg-slate-100 text-slate-600 text-xs font-semibold rounded uppercase tracking-wider">
                  {activeChartSectionName}
                </span>
              </div>
            </div>

            {totalRequiredQuantity > 0 ? (
              <div className="flex flex-col sm:flex-row items-center justify-center sm:justify-between flex-1 mt-3 gap-4 min-w-0">
                <div className="w-[145px] h-[145px] shrink-0 mx-auto sm:mx-0 flex items-center justify-center relative">
                  {isMounted && (
                    <PieChart width={145} height={145}>
                      <Pie
                        key={isAnalyticsInView ? "pie2-active" : "pie2-idle"}
                        data={chart2Data}
                        cx="50%"
                        cy="50%"
                        innerRadius={44}
                        outerRadius={64}
                        paddingAngle={3}
                        dataKey="value"
                        isAnimationActive={!prefersReducedMotion && isAnalyticsInView}
                        animationBegin={200}
                        animationDuration={900}
                        animationEasing="ease-out"
                      >
                        {chart2Data.map((entry, index) => (
                          <Cell
                            key={`cell-${index}`}
                            fill={CHART2_COLORS[index]}
                          />
                        ))}
                      </Pie>
                      <Tooltip content={<CustomTooltip />} />
                    </PieChart>
                  )}
                  {/* Center Donut Statistic */}
                  <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                    <span className="text-base sm:text-lg font-black text-slate-800 font-heading tracking-tight leading-none">
                      <AnimatedCounter
                        value={totalRequiredQuantity > 0 ? Number(chart2Data[0].percentage) : 0}
                        suffix="%"
                        inView={isAnalyticsInView}
                        duration={900}
                      />
                    </span>
                    <span className="text-xs font-bold text-slate-400 uppercase tracking-widest mt-1">
                      Received
                    </span>
                  </div>
                </div>

                {/* Custom Legend */}
                <div className="w-full sm:flex-1 min-w-0 flex flex-col justify-center space-y-2">
                  {chart2Data.map((entry, index) => (
                    <div
                      key={index}
                      className="flex items-start gap-2 bg-white p-2 rounded-lg border border-slate-200"
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-full mt-1 shrink-0"
                        style={{ backgroundColor: CHART2_COLORS[index] }}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-slate-700 leading-tight">
                          {entry.name}
                        </p>
                        <p className="text-xs text-slate-500 font-semibold mt-0.5 tabular-nums">
                          {entry.value.toLocaleString()} units (
                          {entry.percentage}%)
                        </p>
                      </div>
                    </div>
                  ))}
                  <div className="pt-1.5 px-1 border-t border-slate-200 flex items-center justify-between">
                    <span className="text-xs text-slate-500 font-medium">
                      Total Required Qty
                    </span>
                    <span className="text-xs font-semibold text-slate-800 tabular-nums">
                      {totalRequiredQuantity.toLocaleString()} units
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center text-center p-5 bg-white rounded-xl border border-dashed border-slate-200 mt-3">
                <p className="font-semibold text-slate-700 text-xs mb-0.5">
                  No Quantity Data Available
                </p>
                <p className="text-slate-400 text-xs">
                  No required units recorded under{" "}
                  {activeChartSectionName.toLowerCase()} yet.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      {confirmationDialogContent}
      {viewDialogContent}
      </div>
    </div>
  );
}

export default function DonationsPage() {
  return (
    <Suspense fallback={<StandardLoader />}>
      <DonationsContent />
    </Suspense>
  );
}
