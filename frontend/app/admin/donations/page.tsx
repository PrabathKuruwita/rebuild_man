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
} from "@/lib/api";
import StandardLoader from "@/components/StandardLoader";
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
  Search,
  Filter,
} from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { PieChart, Pie, Cell, Tooltip } from "recharts";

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
        <p className="font-semibold text-[11px]">{data.name}</p>
        <p className="mt-1 text-[11px]">
          Value:{" "}
          <span className="font-bold">{data.value.toLocaleString()}</span>
        </p>
        <p className="text-[11px]">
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
  const [chartSectionFilter, setChartSectionFilter] = useState<string | number>(
    "ALL",
  );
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

      // Get all donations
      const allDonations = await getDonations();

      // ORG_ADMIN logic
      const orgs = await getOrganizations();
      if (orgs.length > 0) {
        setSections(orgs[0].sections || []);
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
      setError(err instanceof Error ? err.message : "Failed to fetch data");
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

  const getStatusIcon = (status: string) => {
    switch (status) {
      case "CONFIRMED":
        return <CheckCircle2 className="text-green-600" size={20} />;
      case "CANCELLED":
        return <XCircle className="text-red-600" size={20} />;
      case "FULFILLED":
        return <Gift className="text-purple-600" size={20} />;
      default:
        return <Clock className="text-yellow-600" size={20} />;
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "CONFIRMED":
        return "bg-green-100 text-green-800";
      case "CANCELLED":
        return "bg-red-100 text-red-800";
      case "FULFILLED":
        return "bg-purple-100 text-purple-800";
      default:
        return "bg-yellow-100 text-yellow-800";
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

  if (authLoading || isLoading) {
    return <StandardLoader />;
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
      <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex flex-col items-center justify-start overflow-y-auto p-4 sm:p-10 z-[1100] w-screen h-screen">
        <div className="bg-white rounded-xl shadow-2xl max-w-lg w-full max-h-[85vh] animate-in my-auto shrink-0 flex flex-col overflow-hidden">
          <div className="flex justify-between items-center p-4 sm:p-6 border-b shrink-0">
            <h3 className="text-xl font-bold text-gray-900">Pledge Details</h3>
            <button
              onClick={handleCloseViewDialog}
              className="text-slate-400 hover:text-red-600 text-sm font-semibold transition-colors duration-150 cursor-pointer"
            >
              Close
            </button>
          </div>

          <div className="p-4 sm:p-6 space-y-4 text-sm overflow-y-auto flex-1">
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
                {donation.quantity} {donation.need_item_detail?.unit || "UNIT"}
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
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 px-4">
          <div className="bg-white rounded-lg shadow-xl max-w-md w-full p-6 animate-in">
            <div className="flex items-center justify-center mb-4">
              <div className="w-12 h-12 rounded-full bg-red-100 flex items-center justify-center">
                <XCircle className="text-red-600" size={24} />
              </div>
            </div>

            <h3 className="text-xl font-bold text-center text-gray-900 mb-2">
              Reason for Cancellation
            </h3>

            <p className="text-gray-600 text-center mb-4 text-sm">
              Please specify the reason for cancelling this donation.
            </p>

            <div className="mb-4">
              <label
                htmlFor="admin-cancel-reason"
                className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2"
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
                className={`w-full px-3 py-2 border rounded-lg focus:outline-none text-sm bg-white text-gray-900 font-medium transition ${getFieldBorderClass(
                  cancelErrors.reasonOption,
                  "border-gray-300 focus:ring-2 focus:ring-red-500",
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
              <div className="mb-6 animate-fade-in">
                <label
                  htmlFor="admin-cancel-other"
                  className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2"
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
                  className={`w-full px-3 py-2 border rounded-lg focus:outline-none text-sm min-h-[100px] text-gray-900 ${getFieldBorderClass(
                    cancelErrors.customReason,
                    "border-gray-300 focus:ring-2 focus:ring-red-500",
                  )}`}
                />
                <FieldError
                  id="admin-cancel-other-error"
                  error={cancelErrors.customReason}
                />
              </div>
            )}

            <div className="flex gap-3 mt-6">
              <button
                onClick={() => {
                  setIsReasonStep(false);
                  setCancelErrors({});
                }}
                className="flex-1 px-4 py-2 bg-gray-200 text-gray-800 rounded-lg hover:bg-gray-300 font-medium transition"
                disabled={cancelling !== null}
              >
                Back
              </button>
              <button
                onClick={handleCancelApprove}
                className="flex-1 px-4 py-2 bg-red-600 hover:bg-red-700 disabled:bg-red-400 text-white rounded-lg font-medium transition"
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
      <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-[1100] px-4">
        <div className="bg-white rounded-lg shadow-xl max-w-md w-full p-6 animate-in">
          <div className="flex items-center justify-center mb-4">
            <div
              className={`w-12 h-12 rounded-full flex items-center justify-center ${
                isConfirm
                  ? "bg-green-100"
                  : isReceive
                    ? "bg-purple-100"
                    : "bg-red-100"
              }`}
            >
              {isConfirm ? (
                <CheckCircle2 className="text-green-600" size={24} />
              ) : isReceive ? (
                <Gift className="text-purple-600" size={24} />
              ) : (
                <XCircle className="text-red-600" size={24} />
              )}
            </div>
          </div>

          <h3 className="text-xl font-bold text-center text-gray-900 mb-2">
            {isConfirm
              ? "Confirm Donation?"
              : isReceive
                ? "Mark Donation Received?"
                : "Cancel Donation?"}
          </h3>

          <p className="text-gray-600 text-center mb-4 text-sm leading-relaxed">
            {isConfirm
              ? "Are you sure you want to confirm this donation?"
              : isReceive
                ? "Are you sure you want to mark this donation as physically received? This will send a thank-you acknowledgment email to the donor."
                : "Are you sure you want to cancel this donation?"}
          </p>

          <div className="bg-gray-50 rounded-lg p-4 mb-6 space-y-2">
            <div className="flex justify-between text-sm">
              <span className="text-gray-600">Need Item:</span>
              <span className="text-gray-900 font-medium">
                {donation.need_item_detail?.name ||
                  `Need ${donation.need_item}`}
              </span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-gray-600">Quantity:</span>
              <span className="text-gray-900 font-medium">
                {donation.quantity} {donation.need_item_detail?.unit || "units"}
              </span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-gray-600">Donor:</span>
              <span className="text-gray-900 font-medium">
                {donation.donor_type === "private"
                  ? donation.donor_name
                  : donation.organization_name ||
                    donation.government_department}
              </span>
            </div>
          </div>

          {hasOverAllocation && (
            <div className="mb-6 p-4 bg-amber-50 border border-amber-200 rounded-lg text-amber-900 text-sm animate-in fade-in duration-200">
              <div className="font-semibold mb-2 text-amber-800 flex items-center gap-1.5">
                <span className="inline-block w-2.5 h-2.5 rounded-full bg-amber-500 animate-pulse" />
                Over-allocation Notice
              </div>
              {remainingNeeded > 0 ? (
                <div className="space-y-3">
                  <p className="text-amber-700 leading-relaxed">
                    This request (
                    <strong>
                      {donation.quantity}{" "}
                      {donation.need_item_detail?.unit || "units"}
                    </strong>
                    ) exceeds the remaining needed quantity of{" "}
                    <strong>
                      {remainingNeeded}{" "}
                      {donation.need_item_detail?.unit || "units"}
                    </strong>
                    . How would you like to handle this?
                  </p>
                  <div className="space-y-2.5 pt-1">
                    <label className="flex items-start gap-3 cursor-pointer group">
                      <input
                        type="radio"
                        name="confirmOption"
                        value="remaining"
                        checked={confirmOption === "remaining"}
                        onChange={() => setConfirmOption("remaining")}
                        className="mt-1 accent-amber-600 cursor-pointer"
                      />
                      <span className="text-gray-700 group-hover:text-gray-900 transition text-[13px]">
                        Confirm remaining needed only (
                        <strong>
                          {remainingNeeded}{" "}
                          {donation.need_item_detail?.unit || "units"}
                        </strong>
                        )
                        <span className="block text-xs text-gray-500 mt-0.5">
                          Split and auto-cancel the surplus of{" "}
                          <strong>
                            {donation.quantity - remainingNeeded}{" "}
                            {donation.need_item_detail?.unit || "units"}
                          </strong>
                          .
                        </span>
                      </span>
                    </label>
                    <label className="flex items-start gap-3 cursor-pointer group">
                      <input
                        type="radio"
                        name="confirmOption"
                        value="full"
                        checked={confirmOption === "full"}
                        onChange={() => setConfirmOption("full")}
                        className="mt-1 accent-amber-600 cursor-pointer"
                      />
                      <span className="text-gray-700 group-hover:text-gray-900 transition text-[13px]">
                        Confirm full amount (
                        <strong>
                          {donation.quantity}{" "}
                          {donation.need_item_detail?.unit || "units"}
                        </strong>
                        )
                        <span className="block text-xs text-gray-500 mt-0.5">
                          Accept full pledge and allow over-allocation.
                        </span>
                      </span>
                    </label>
                  </div>
                </div>
              ) : (
                <p className="text-amber-700 leading-relaxed">
                  The required need for this item has already been fully met.
                  Confirming this request will accept the full pledge of{" "}
                  <strong>
                    {donation.quantity}{" "}
                    {donation.need_item_detail?.unit || "units"}
                  </strong>{" "}
                  and result in over-allocation.
                </p>
              )}
            </div>
          )}

          <div className="flex gap-3">
            <button
              onClick={() =>
                setConfirmDialog({
                  isOpen: false,
                  type: null,
                  donationId: null,
                  donationDetails: null,
                })
              }
              className="flex-1 px-4 py-2 bg-gray-200 text-gray-800 rounded-lg hover:bg-gray-300 font-medium transition"
              disabled={
                confirming !== null || cancelling !== null || receiving !== null
              }
            >
              Back
            </button>
            <button
              onClick={
                isConfirm
                  ? handleConfirmApprove
                  : isReceive
                    ? handleReceiveApprove
                    : () => setIsReasonStep(true)
              }
              className={`flex-1 px-4 py-2 text-white rounded-lg font-medium transition ${
                isConfirm
                  ? "bg-green-600 hover:bg-green-700 disabled:bg-green-400"
                  : isReceive
                    ? "bg-purple-600 hover:bg-purple-700 disabled:bg-purple-400"
                    : "bg-red-600 hover:bg-red-700 disabled:bg-red-400"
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
    <div className="w-full px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
      <div className="page-header-container">
        <h1 className="page-title">Donation Management</h1>
        <p className="page-subtitle">
          Review and confirm donations from donors
        </p>
      </div>

      {error && (
        <div className="mb-6 bg-red-50 border border-red-200 text-red-800 px-4 py-3 rounded-lg flex items-center justify-between">
          {error}
          <button
            onClick={() => setError("")}
            className="text-red-600 hover:text-red-800"
          >
            ✕
          </button>
        </div>
      )}

      <div className="mb-6 border-b border-gray-200">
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
                  onClick={() => setFilter(status)}
                  className={`px-4 py-3 font-medium border-b-2 transition whitespace-nowrap ${
                    filter === status
                      ? "text-blue-600 border-blue-600"
                      : "text-gray-600 border-transparent hover:text-gray-900"
                  }`}
                >
                  {status}
                  <span className="ml-2 text-sm">({count})</span>
                </button>
              );
            },
          )}
        </div>
      </div>

      {/* Filter Controls Row: Search bar & dropdown filters */}
      <div className="mb-6 flex flex-col lg:flex-row lg:items-center justify-between gap-3.5">
        {/* Search bar */}
        <div
          className="search-bar-container w-full flex-1"
          style={{ maxWidth: "38rem" }}
        >
          <Search className="search-bar-icon" />
          <input
            type="text"
            placeholder="Search by need, donor name/email, need posted/pledge date..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="search-bar-input"
          />
        </div>

        {/* Filter dropdowns toolbar */}
        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 sm:gap-3 w-full lg:w-auto shrink-0">
          <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500 shrink-0">
            <Filter size={14} className="text-slate-400" />
            <span>Filter by:</span>
          </div>

          {/* Donor Type Filter */}
          <div className="flex-1 sm:flex-initial min-w-[150px]">
            <label htmlFor="donor-type-filter" className="sr-only">
              Filter Table by Donor Type
            </label>
            <select
              id="donor-type-filter"
              value={donorTypeFilter}
              onChange={(e) => setDonorTypeFilter(e.target.value)}
              className="form-select w-full px-3 py-2 text-xs sm:text-sm font-medium bg-white border border-slate-200 rounded-xl text-slate-800 shadow-2xs hover:border-slate-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all cursor-pointer"
            >
              <option value="ALL">All Donor Types</option>
              <option value="private">Private Donor</option>
              <option value="organization">Organization</option>
            </select>
          </div>

          {/* Section Filter */}
          <div className="flex-1 sm:flex-initial min-w-[150px]">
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
              className="form-select w-full px-3 py-2 text-xs sm:text-sm font-medium bg-white border border-slate-200 rounded-xl text-slate-800 shadow-2xs hover:border-slate-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all cursor-pointer"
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

      <div className="table-wrapper overflow-x-auto w-full max-w-full">
        {filteredDonations.length === 0 ? (
          <div className="py-16 px-6 text-center flex flex-col items-center justify-center bg-white rounded-2xl border border-dashed border-slate-200 m-4">
            <div className="w-12 h-12 bg-slate-50 rounded-full flex items-center justify-center text-slate-400 mb-3 shadow-xs">
              <Gift size={24} />
            </div>
            <h4 className="font-heading font-bold text-slate-800 text-base mb-1">
              No Donations Found
            </h4>
            <p className="font-body text-xs sm:text-sm text-slate-500 max-w-sm">
              There are no donations matching your active tab ({filter}) or
              selected filters.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto overflow-y-auto max-h-[600px] w-full max-w-full">
            <table className="w-full min-w-[1300px] border-separate border-spacing-0">
              <thead>
                <tr>
                  <th className="table-th sticky top-0 z-10">Status</th>
                  <th className="table-th sticky top-0 z-10">Need Item</th>
                  <th className="table-th sticky top-0 z-10">
                    Need Posted Date
                  </th>
                  <th className="table-th sticky top-0 z-10">Section</th>
                  <th className="table-th sticky top-0 z-10">
                    Required Quantity
                  </th>
                  <th className="table-th sticky top-0 z-10">
                    Received Quantity
                  </th>
                  <th className="table-th sticky top-0 z-10">
                    Confirmed Quantity
                  </th>
                  <th className="table-th sticky top-0 z-10">
                    Needed Quantity
                  </th>
                  <th className="table-th sticky top-0 z-10">
                    Requested Quantity
                  </th>
                  <th className="table-th sticky top-0 z-10">Donor Type</th>
                  <th className="table-th sticky top-0 z-10">Donor Info</th>
                  <th className="table-th sticky top-0 z-10">Pledged Date</th>
                  <th className="table-th sticky top-0 z-10">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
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
                                    className="table-td align-middle bg-white font-medium border-b border-slate-200"
                                  >
                                    <div className="flex items-center gap-2">
                                      {getStatusIcon("FULFILLED")}
                                      <span
                                        className={`px-3 py-1 rounded-full text-sm font-medium ${getStatusBadge("FULFILLED")}`}
                                      >
                                        FULFILLED
                                      </span>
                                    </div>
                                  </td>
                                  <td
                                    rowSpan={rowSpan}
                                    className="px-6 py-4 text-sm font-medium text-gray-900 align-middle bg-white border-b border-slate-200"
                                  >
                                    <div>
                                      {firstDonation.need_item_detail?.name ||
                                        `Need ${firstDonation.need_item}`}
                                    </div>
                                  </td>
                                  <td
                                    rowSpan={rowSpan}
                                    className="px-6 py-4 text-sm text-gray-600 align-middle bg-white border-b border-slate-200"
                                  >
                                    {needItem?.created_at
                                      ? new Date(
                                          needItem.created_at,
                                        ).toLocaleDateString()
                                      : "-"}
                                  </td>
                                  <td
                                    rowSpan={rowSpan}
                                    className="px-6 py-4 text-sm text-gray-600 align-middle bg-white border-b border-slate-200"
                                  >
                                    {needItem?.section_detail?.name || "-"}
                                  </td>
                                  <td
                                    rowSpan={rowSpan}
                                    className="px-6 py-4 text-sm text-gray-900 font-medium align-middle bg-white border-b border-slate-200"
                                  >
                                    {needItem?.quantity_required
                                      ? `${needItem.quantity_required} ${needItem.unit || "UNIT"}`
                                      : "-"}
                                  </td>
                                  <td
                                    rowSpan={rowSpan}
                                    className="px-6 py-4 text-sm text-purple-700 font-medium align-middle bg-white border-b border-slate-200"
                                  >
                                    {`${totalQuantity} ${needItem?.unit || "UNIT"}`}
                                  </td>
                                  <td
                                    rowSpan={rowSpan}
                                    className="px-6 py-4 text-sm text-green-700 font-medium align-middle bg-white border-b border-slate-200"
                                  >
                                    {needItem?.quantity_confirmed !== undefined
                                      ? `${needItem.quantity_confirmed} ${needItem.unit || "UNIT"}`
                                      : "-"}
                                  </td>
                                  <td
                                    rowSpan={rowSpan}
                                    className={`px-6 py-4 text-sm font-medium align-middle bg-white border-b border-slate-200 ${
                                      Math.max(
                                        0,
                                        (needItem?.quantity_required || 0) -
                                          (needItem?.quantity_confirmed || 0),
                                      ) > 0
                                        ? "text-red-600"
                                        : "text-green-600"
                                    }`}
                                  >
                                    {needItem
                                      ? `${Math.max(0, (needItem.quantity_required || 0) - (needItem.quantity_confirmed || 0))} ${needItem.unit || "UNIT"}`
                                      : "-"}
                                  </td>
                                </>
                              )}
                              <td className="px-6 py-4 text-sm text-gray-900 font-medium align-middle border-b border-slate-200">
                                <div>
                                  {donation.quantity}{" "}
                                  {donation.need_item_detail?.unit || "units"}
                                </div>
                              </td>
                              <td className="px-6 py-4 text-sm align-middle border-b border-slate-200">
                                <span
                                  className={`px-3 py-1 rounded-full text-xs font-medium inline-block ${donation.donor_type === "private" ? "bg-blue-100 text-blue-800" : "bg-green-100 text-green-800"}`}
                                >
                                  {donation.donor_type === "private"
                                    ? "Private"
                                    : "Organization"}
                                </span>
                              </td>
                              <td className="px-6 py-4 text-sm align-middle border-b border-slate-200">
                                <div className="text-gray-900 font-medium">
                                  {donation.donor_type === "private"
                                    ? donation.donor_name
                                    : donation.organization_name ||
                                      donation.government_department}
                                </div>
                                {(donation.donor_type === "private"
                                  ? donation.donor_email
                                  : donation.organization_email ||
                                    donation.government_email) && (
                                  <div className="text-gray-500 text-xs mt-0.5">
                                    {donation.donor_type === "private"
                                      ? donation.donor_email
                                      : donation.organization_email ||
                                        donation.government_email}
                                  </div>
                                )}
                              </td>
                              <td className="px-6 py-4 text-sm text-gray-900 font-medium align-middle border-b border-slate-200">
                                <div>
                                  {new Date(
                                    donation.created_at,
                                  ).toLocaleDateString()}
                                </div>
                              </td>
                              <td className="px-6 py-4 text-sm align-middle border-b border-slate-200">
                                <button
                                  onClick={() => setViewDialog(donation)}
                                  className="btn btn-primary px-3 py-1 text-xs"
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
                          <td className="table-td align-middle border-b border-slate-200">
                            <div className="flex items-center gap-2">
                              {getStatusIcon(displayStatus)}
                              <span
                                className={`px-3 py-1 rounded-full text-sm font-medium ${getStatusBadge(displayStatus)}`}
                              >
                                {displayStatus}
                              </span>
                            </div>
                          </td>
                          <td className="px-6 py-4 text-sm font-medium text-gray-900 align-middle border-b border-slate-200">
                            <div>
                              {donation.need_item_detail?.name ||
                                `Need ${donation.need_item}`}
                            </div>
                          </td>
                          <td className="px-6 py-4 text-sm text-gray-600 align-middle border-b border-slate-200">
                            {needsMap.get(donation.need_item)?.created_at
                              ? new Date(
                                  needsMap.get(donation.need_item)!.created_at,
                                ).toLocaleDateString()
                              : "-"}
                          </td>
                          <td className="px-6 py-4 text-sm text-gray-600 align-middle border-b border-slate-200">
                            {needsMap.get(donation.need_item)?.section_detail
                              ?.name || "-"}
                          </td>
                          <td className="px-6 py-4 text-sm text-gray-900 font-medium align-middle border-b border-slate-200">
                            {needsMap.get(donation.need_item)?.quantity_required
                              ? `${needsMap.get(donation.need_item)?.quantity_required} ${needsMap.get(donation.need_item)?.unit || "UNIT"}`
                              : "-"}
                          </td>
                          <td className="px-6 py-4 text-sm text-purple-700 font-medium align-middle border-b border-slate-200">
                            {needsMap.get(donation.need_item)
                              ?.quantity_received !== undefined
                              ? `${needsMap.get(donation.need_item)?.quantity_received} ${needsMap.get(donation.need_item)?.unit || "UNIT"}`
                              : "-"}
                          </td>
                          <td className="px-6 py-4 text-sm text-green-700 font-medium align-middle border-b border-slate-200">
                            {needsMap.get(donation.need_item)
                              ?.quantity_confirmed !== undefined
                              ? `${needsMap.get(donation.need_item)?.quantity_confirmed} ${needsMap.get(donation.need_item)?.unit || "UNIT"}`
                              : "-"}
                          </td>
                          <td
                            className={`px-6 py-4 text-sm font-medium align-middle border-b border-slate-200 ${
                              Math.max(
                                0,
                                (needsMap.get(donation.need_item)
                                  ?.quantity_required || 0) -
                                  (needsMap.get(donation.need_item)
                                    ?.quantity_confirmed || 0),
                              ) > 0
                                ? "text-red-600"
                                : "text-green-600"
                            }`}
                          >
                            {needsMap.get(donation.need_item)
                              ? `${Math.max(0, (needsMap.get(donation.need_item)?.quantity_required || 0) - (needsMap.get(donation.need_item)?.quantity_confirmed || 0))} ${needsMap.get(donation.need_item)?.unit || "UNIT"}`
                              : "-"}
                          </td>
                          <td className="px-6 py-4 text-sm text-gray-900 font-medium align-middle border-b border-slate-200">
                            <div>
                              {donation.quantity}{" "}
                              {donation.need_item_detail?.unit || "units"}
                            </div>
                          </td>
                          <td className="px-6 py-4 text-sm align-middle border-b border-slate-200">
                            <span
                              className={`px-3 py-1 rounded-full text-xs font-medium inline-block ${donation.donor_type === "private" ? "bg-blue-100 text-blue-800" : "bg-green-100 text-green-800"}`}
                            >
                              {donation.donor_type === "private"
                                ? "Private"
                                : "Organization"}
                            </span>
                          </td>
                          <td className="px-6 py-4 text-sm align-middle border-b border-slate-200">
                            <div className="text-gray-900 font-medium">
                              {donation.donor_type === "private"
                                ? donation.donor_name
                                : donation.organization_name ||
                                  donation.government_department}
                            </div>
                            {(donation.donor_type === "private"
                              ? donation.donor_email
                              : donation.organization_email ||
                                donation.government_email) && (
                              <div className="text-gray-500 text-xs mt-0.5">
                                {donation.donor_type === "private"
                                  ? donation.donor_email
                                  : donation.organization_email ||
                                    donation.government_email}
                              </div>
                            )}
                          </td>
                          <td className="px-6 py-4 text-sm text-gray-900 font-medium align-middle border-b border-slate-200">
                            <div>
                              {new Date(
                                donation.created_at,
                              ).toLocaleDateString()}
                            </div>
                          </td>
                          <td className="px-6 py-4 text-sm align-middle border-b border-slate-200">
                            <div className="flex gap-2">
                              {" "}
                              <button
                                onClick={() => setViewDialog(donation)}
                                className="btn btn-primary px-3 py-1 text-xs"
                              >
                                View
                              </button>{" "}
                              {donation.status === "PENDING" && (
                                <>
                                  <button
                                    onClick={() => handleConfirm(donation.id)}
                                    disabled={confirming === donation.id}
                                    className="btn btn-success px-3 py-1 text-xs disabled:opacity-50"
                                  >
                                    {confirming === donation.id
                                      ? "Confirming..."
                                      : "Confirm"}
                                  </button>
                                  <button
                                    onClick={() => handleCancel(donation.id)}
                                    disabled={cancelling === donation.id}
                                    className="btn btn-danger px-3 py-1 text-xs disabled:opacity-50"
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
                                    onClick={() => handleReceive(donation.id)}
                                    disabled={receiving === donation.id}
                                    className="btn btn-purple px-3 py-1 text-xs disabled:opacity-50"
                                  >
                                    {receiving === donation.id
                                      ? "Receiving..."
                                      : "Receive"}
                                  </button>
                                  <button
                                    onClick={() => handleCancel(donation.id)}
                                    disabled={cancelling === donation.id}
                                    className="btn btn-danger px-3 py-1 text-xs disabled:opacity-50"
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

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6 mt-8">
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
              FULFILLED: "bg-purple-50 border-purple-200",
              CANCELLED: "bg-rose-50 border-rose-200",
            };
            const titleColors: Record<string, string> = {
              PENDING: "text-amber-800",
              CONFIRMED: "text-emerald-800",
              FULFILLED: "text-purple-800",
              CANCELLED: "text-rose-800",
            };
            const numColors: Record<string, string> = {
              PENDING: "text-amber-950",
              CONFIRMED: "text-emerald-950",
              FULFILLED: "text-purple-950",
              CANCELLED: "text-rose-950",
            };

            return (
              <div
                key={status}
                className={`rounded-xl border shadow-xs px-4 py-3 flex items-center justify-between gap-3 ${bgColors[status]}`}
              >
                <div className="min-w-0">
                  <div className={`text-xs sm:text-sm font-bold tracking-wide ${titleColors[status]}`}>
                    {status}
                    <span className="ml-1.5 text-xs font-medium opacity-80">
                      Requests
                    </span>
                  </div>
                  <div
                    className={`text-xs sm:text-sm mt-1 font-medium opacity-85 ${titleColors[status]}`}
                  >
                    Total: {totalQuantity} units
                  </div>
                </div>
                <div
                  className={`text-xl sm:text-2xl font-extrabold tabular-nums shrink-0 ${numColors[status]}`}
                >
                  {count}
                </div>
              </div>
            );
        })}
      </div>

      {/* Visual Analytics Section */}
      <div
        ref={analyticsRef}
        className="mt-12 bg-white rounded-2xl sm:rounded-3xl border border-slate-200 p-4 sm:p-6 lg:p-8 shadow-sm"
        style={{
          opacity: prefersReducedMotion || isAnalyticsInView ? 1 : 0,
          transform: prefersReducedMotion || isAnalyticsInView ? "translate3d(0, 0, 0)" : "translate3d(0, 24px, 0)",
          transition: prefersReducedMotion
            ? "none"
            : "opacity 700ms cubic-bezier(0.16, 1, 0.3, 1), transform 700ms cubic-bezier(0.16, 1, 0.3, 1)",
          willChange: isAnalyticsInView ? "auto" : "opacity, transform",
        }}
      >
        <div
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-gray-100 pb-5 mb-6"
          style={{
            opacity: prefersReducedMotion || isAnalyticsInView ? 1 : 0,
            transform: prefersReducedMotion || isAnalyticsInView ? "translate3d(0, 0, 0)" : "translate3d(0, 16px, 0)",
            transition: prefersReducedMotion
              ? "none"
              : "opacity 600ms cubic-bezier(0.16, 1, 0.3, 1) 100ms, transform 600ms cubic-bezier(0.16, 1, 0.3, 1) 100ms",
          }}
        >
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900">
              Visual Analytics Overview
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              Visualizing needs and quantity fulfillment metrics
            </p>
          </div>

          {/* Separate Dropdown Filter for both charts */}
          <div className="flex items-center gap-2 self-start sm:self-auto flex-wrap">
            <label
              htmlFor="chart-section-filter"
              className="text-xs sm:text-sm text-gray-600 font-medium whitespace-nowrap"
            >
              Filter Charts by:
            </label>
            <select
              id="chart-section-filter"
              value={chartSectionFilter}
              onChange={(e) => {
                const val = e.target.value;
                setChartSectionFilter(val === "ALL" ? "ALL" : Number(val));
              }}
              className="px-3 py-1.5 border border-gray-200 rounded-lg text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white text-gray-900 font-medium transition"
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

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-stretch">
          {/* Chart 1: Needs Fulfillment Status */}
          <div
            className="bg-slate-50 rounded-2xl border border-slate-200/50 p-4 sm:p-6 flex flex-col justify-between min-h-[360px] sm:min-h-[320px] h-full min-w-0 overflow-hidden"
            style={{
              opacity: prefersReducedMotion || isAnalyticsInView ? 1 : 0,
              transform: prefersReducedMotion || isAnalyticsInView ? "translate3d(0, 0, 0)" : "translate3d(0, 20px, 0)",
              transition: prefersReducedMotion
                ? "none"
                : "opacity 650ms cubic-bezier(0.16, 1, 0.3, 1) 150ms, transform 650ms cubic-bezier(0.16, 1, 0.3, 1) 150ms",
            }}
          >
            <div className="flex flex-col items-start gap-1.5">
              <h3 className="text-sm sm:text-base font-bold text-slate-800">
                Needs Fulfillment Overview
              </h3>
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="px-2 py-0.5 bg-indigo-50 text-indigo-700 text-[10px] font-bold uppercase rounded border border-indigo-200/60 tracking-wide">
                  Metric: Needs
                </span>
                <span className="px-2 py-0.5 bg-slate-100 text-slate-600 text-[10px] font-bold rounded uppercase tracking-wider">
                  {activeChartSectionName}
                </span>
              </div>
            </div>

            {totalNeedsCount > 0 ? (
              <div className="flex flex-col sm:flex-row items-center justify-center sm:justify-between flex-1 mt-4 gap-4 sm:gap-6 min-w-0">
                <div className="w-[170px] h-[170px] shrink-0 mx-auto sm:mx-0 flex items-center justify-center relative">
                  {/* Subtle Background Donut Track */}
                  <svg className="absolute inset-0 pointer-events-none" width={170} height={170} viewBox="0 0 170 170">
                    <circle
                      cx={85}
                      cy={85}
                      r={63}
                      fill="none"
                      stroke="#e2e8f0"
                      strokeWidth={22}
                      opacity={0.6}
                    />
                  </svg>
                  {isMounted && (
                    <PieChart width={170} height={170}>
                      <Pie
                        key={isAnalyticsInView ? "pie1-active" : "pie1-idle"}
                        data={chart1Data}
                        cx="50%"
                        cy="50%"
                        innerRadius={52}
                        outerRadius={74}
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
                    <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest mt-1">
                      Fulfilled
                    </span>
                  </div>
                </div>

                {/* Custom Legend with Staggered Entrance */}
                <div className="w-full sm:flex-1 min-w-0 flex flex-col justify-center space-y-2.5">
                  {chart1Data.map((entry, index) => (
                    <div
                      key={index}
                      className="flex items-start gap-2.5 bg-white/80 p-2.5 rounded-xl border border-slate-100/80 shadow-2xs"
                      style={{
                        opacity: prefersReducedMotion || isAnalyticsInView ? 1 : 0,
                        transform: prefersReducedMotion || isAnalyticsInView ? "translate3d(0, 0, 0)" : "translate3d(0, 10px, 0)",
                        transition: prefersReducedMotion
                          ? "none"
                          : `opacity 500ms cubic-bezier(0.16, 1, 0.3, 1) ${250 + index * 80}ms, transform 500ms cubic-bezier(0.16, 1, 0.3, 1) ${250 + index * 80}ms`,
                      }}
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-full mt-1 shrink-0"
                        style={{ backgroundColor: CHART1_COLORS[index] }}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-slate-700 leading-tight">
                          {entry.name}
                        </p>
                        <p className="text-[11px] text-slate-500 font-bold mt-0.5">
                          <AnimatedCounter
                            value={entry.value}
                            inView={isAnalyticsInView}
                            duration={900}
                          />{" "}
                          {entry.value === 1 ? "need" : "needs"} (
                          <AnimatedCounter
                            value={Number(entry.percentage)}
                            suffix="%"
                            inView={isAnalyticsInView}
                            duration={900}
                          />)
                        </p>
                      </div>
                    </div>
                  ))}
                  <div
                    className="pt-2 px-1 border-t border-slate-200/60 flex items-center justify-between"
                    style={{
                      opacity: prefersReducedMotion || isAnalyticsInView ? 1 : 0,
                      transition: prefersReducedMotion
                        ? "none"
                        : "opacity 500ms cubic-bezier(0.16, 1, 0.3, 1) 420ms",
                    }}
                  >
                    <span className="text-[11px] text-slate-500 font-medium">
                      Total Created Needs
                    </span>
                    <span className="text-xs font-bold text-slate-800">
                      <AnimatedCounter
                        value={totalNeedsCount}
                        inView={isAnalyticsInView}
                        duration={900}
                      />
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center text-center p-6 bg-white/60 rounded-xl border border-dashed border-slate-200 mt-4">
                <p className="font-heading font-semibold text-slate-700 text-xs sm:text-sm mb-1">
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
          <div
            className="bg-slate-50 rounded-2xl border border-slate-200/50 p-4 sm:p-6 flex flex-col justify-between min-h-[360px] sm:min-h-[320px] h-full min-w-0 overflow-hidden"
            style={{
              opacity: prefersReducedMotion || isAnalyticsInView ? 1 : 0,
              transform: prefersReducedMotion || isAnalyticsInView ? "translate3d(0, 0, 0)" : "translate3d(0, 20px, 0)",
              transition: prefersReducedMotion
                ? "none"
                : "opacity 650ms cubic-bezier(0.16, 1, 0.3, 1) 250ms, transform 650ms cubic-bezier(0.16, 1, 0.3, 1) 250ms",
            }}
          >
            <div className="flex flex-col items-start gap-1.5">
              <h3 className="text-sm sm:text-base font-bold text-slate-800">
                Quantity Fulfillment Overview
              </h3>
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="px-2 py-0.5 bg-indigo-50 text-indigo-700 text-[10px] font-bold uppercase rounded border border-indigo-200/60 tracking-wide">
                  Metric: Units
                </span>
                <span className="px-2 py-0.5 bg-slate-100 text-slate-600 text-[10px] font-bold rounded uppercase tracking-wider">
                  {activeChartSectionName}
                </span>
              </div>
            </div>

            {totalRequiredQuantity > 0 ? (
              <div className="flex flex-col sm:flex-row items-center justify-center sm:justify-between flex-1 mt-4 gap-4 sm:gap-6 min-w-0">
                <div className="w-[170px] h-[170px] shrink-0 mx-auto sm:mx-0 flex items-center justify-center relative">
                  {/* Subtle Background Donut Track */}
                  <svg className="absolute inset-0 pointer-events-none" width={170} height={170} viewBox="0 0 170 170">
                    <circle
                      cx={85}
                      cy={85}
                      r={63}
                      fill="none"
                      stroke="#e2e8f0"
                      strokeWidth={22}
                      opacity={0.6}
                    />
                  </svg>
                  {isMounted && (
                    <PieChart width={170} height={170}>
                      <Pie
                        key={isAnalyticsInView ? "pie2-active" : "pie2-idle"}
                        data={chart2Data}
                        cx="50%"
                        cy="50%"
                        innerRadius={52}
                        outerRadius={74}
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
                    <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest mt-1">
                      Received
                    </span>
                  </div>
                </div>

                {/* Custom Legend with Staggered Entrance */}
                <div className="w-full sm:flex-1 min-w-0 flex flex-col justify-center space-y-2.5">
                  {chart2Data.map((entry, index) => (
                    <div
                      key={index}
                      className="flex items-start gap-2.5 bg-white/80 p-2.5 rounded-xl border border-slate-100/80 shadow-2xs"
                      style={{
                        opacity: prefersReducedMotion || isAnalyticsInView ? 1 : 0,
                        transform: prefersReducedMotion || isAnalyticsInView ? "translate3d(0, 0, 0)" : "translate3d(0, 10px, 0)",
                        transition: prefersReducedMotion
                          ? "none"
                          : `opacity 500ms cubic-bezier(0.16, 1, 0.3, 1) ${320 + index * 80}ms, transform 500ms cubic-bezier(0.16, 1, 0.3, 1) ${320 + index * 80}ms`,
                      }}
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-full mt-1 shrink-0"
                        style={{ backgroundColor: CHART2_COLORS[index] }}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-slate-700 leading-tight">
                          {entry.name}
                        </p>
                        <p className="text-[11px] text-slate-500 font-bold mt-0.5">
                          <AnimatedCounter
                            value={entry.value}
                            inView={isAnalyticsInView}
                            duration={900}
                          />{" "}
                          units (
                          <AnimatedCounter
                            value={Number(entry.percentage)}
                            suffix="%"
                            inView={isAnalyticsInView}
                            duration={900}
                          />)
                        </p>
                      </div>
                    </div>
                  ))}
                  <div
                    className="pt-2 px-1 border-t border-slate-200/60 flex items-center justify-between"
                    style={{
                      opacity: prefersReducedMotion || isAnalyticsInView ? 1 : 0,
                      transition: prefersReducedMotion
                        ? "none"
                        : "opacity 500ms cubic-bezier(0.16, 1, 0.3, 1) 500ms",
                    }}
                  >
                    <span className="text-[11px] text-slate-500 font-medium">
                      Total Required Qty
                    </span>
                    <span className="text-xs font-bold text-slate-800">
                      <AnimatedCounter
                        value={totalRequiredQuantity}
                        suffix=" units"
                        inView={isAnalyticsInView}
                        duration={900}
                      />
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center text-center p-6 bg-white/60 rounded-xl border border-dashed border-slate-200 mt-4">
                <p className="font-heading font-semibold text-slate-700 text-xs sm:text-sm mb-1">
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
  );
}

export default function DonationsPage() {
  return (
    <Suspense fallback={<StandardLoader />}>
      <DonationsContent />
    </Suspense>
  );
}
