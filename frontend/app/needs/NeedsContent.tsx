"use client";

import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { NeedItem, getNeeds, priorityLabels, isNetworkApiError } from "@/lib/api";
import { useAuth } from "@/lib/AuthContext";
import NeedCard from "@/components/NeedCard";
import PriorityFilter from "@/components/PriorityFilter";
import StandardLoader from "@/components/StandardLoader";
import LostConnectionState from "@/components/LostConnectionState";
import LoadErrorState from "@/components/LoadErrorState";
import SearchBar from "@/components/SearchBar";
import Pagination, { paginateItems } from "@/components/Pagination";
import { useConnectionRecovery } from "@/lib/useNetworkStatus";
import { ClipboardList } from "lucide-react";
import T from "@/components/T";
import { useT } from "@/lib/i18n";

export default function NeedsContent() {
  const t = useT();
  const { user } = useAuth();
  const searchParams = useSearchParams();
  const [needs, setNeeds] = useState<NeedItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [networkError, setNetworkError] = useState(false);
  const [priorityFilter, setPriorityFilter] = useState<string | null>(
    searchParams.get("priority"),
  );
  const [sortBy, setSortBy] = useState<"priority" | "date" | "progress">(
    "priority",
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(12);

  const fetchNeedsWithLoader = useCallback(async (showSpinner = true) => {
    if (showSpinner) {
      setLoading(true);
      setError(null);
      setNetworkError(false);
    }
    try {
      // Fetch all needs to ensure stats correlate to total unfulfilled needs
      const data = await getNeeds(undefined, true);
      setNeeds(data);
      setError(null);
      setNetworkError(false);
    } catch (err: unknown) {
      if (isNetworkApiError(err)) {
        setNetworkError(true);
      }
      setError(err instanceof Error ? err.message : "");
      console.error("Failed to fetch needs:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Fetch only once so tab switches are fast and stats don't change
    const t = setTimeout(() => {
      void fetchNeedsWithLoader(false);
    }, 0);
    return () => clearTimeout(t);
  }, [fetchNeedsWithLoader]);

  useConnectionRecovery(() => {
    void fetchNeedsWithLoader(false);
  });

  // Filter locally by search query and priority filter
  const searchedNeeds = (() => {
    let result = needs;
    if (priorityFilter) {
      result = result.filter((n) => n.priority === priorityFilter);
    }
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase().trim();
      result = result.filter((n) => {
        const needName = (n.name || "").toLowerCase();
        const orgName = (n.section_detail?.organization_name || "").toLowerCase();
        const sectionName = (n.section_detail?.name || "").toLowerCase();
        return (
          needName.includes(query) ||
          orgName.includes(query) ||
          sectionName.includes(query)
        );
      });
    }
    return result;
  })();

  // Sort needs
  const sortedNeeds = [...searchedNeeds].sort((a, b) => {
    if (sortBy === "priority") {
      const priorityOrder = { CRITICAL: 0, ESSENTIAL: 1, NICE: 2 };
      return priorityOrder[a.priority] - priorityOrder[b.priority];
    }
    if (sortBy === "date") {
      return (
        new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );
    }
    if (sortBy === "progress") {
      const progressA =
        a.quantity_required > 0 ? (a.quantity_received || 0) / a.quantity_required : 0;
      const progressB =
        b.quantity_required > 0 ? (b.quantity_received || 0) / b.quantity_required : 0;
      return progressA - progressB; // Show least fulfilled first
    }
    return 0;
  });

  const { pageItems: paginatedNeeds, safePage } = paginateItems(
    sortedNeeds,
    currentPage,
    pageSize,
  );

  const handlePageChange = (page: number) => {
    setCurrentPage(page);
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  // Stats
  const stats = {
    total: needs.length,
    critical: needs.filter((n) => n.priority === "CRITICAL").length,
    essential: needs.filter((n) => n.priority === "ESSENTIAL").length,
    nice: needs.filter((n) => n.priority === "NICE").length,
    fulfilled: needs.filter((n) => (n.quantity_received || 0) >= n.quantity_required)
      .length,
  };

  if (loading) return <StandardLoader />;

  if (networkError && needs.length === 0) {
    return (
      <LostConnectionState
        variant="page"
        onRetry={() => void fetchNeedsWithLoader(true)}
      />
    );
  }

  if (error !== null && needs.length === 0) {
    return (
      <LoadErrorState
        message={
          error ||
          t("Failed to load needs. Please check your connection and try again.")
        }
        onRetry={() => void fetchNeedsWithLoader(true)}
      />
    );
  }

  return (
    <div
      className={`admin-flat min-h-screen bg-slate-50 font-sans ${
        user?.role === "ADMIN" || user?.role === "ORG_ADMIN" ? "pb-8" : "pb-24"
      }`}
    >
      {/* Compact Enterprise Header */}
      <div className="bg-white border-b border-slate-200 px-4 sm:px-6 lg:px-8 py-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
              {t("All Needs")}
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              {user?.role === "ORG_ADMIN"
                ? t("View and manage all registered needs of the organization")
                : t("View all registered needs across organizations")}
            </p>
          </div>

          {/* Inline Compact Stats Pills */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-1 rounded-md bg-slate-50 border border-slate-200 text-xs text-slate-700 inline-flex items-center gap-1.5 tabular-nums">
              <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
              {t("Total:")} <strong>{stats.total}</strong>
            </span>
            <span className="px-2.5 py-1 rounded-md bg-slate-50 border border-slate-200 text-xs text-slate-700 inline-flex items-center gap-1.5 tabular-nums">
              <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
              {t("Critical:")} <strong>{stats.critical}</strong>
            </span>
            <span className="px-2.5 py-1 rounded-md bg-slate-50 border border-slate-200 text-xs text-slate-700 inline-flex items-center gap-1.5 tabular-nums">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
              {t("Essential:")} <strong>{stats.essential}</strong>
            </span>
            <span className="px-2.5 py-1 rounded-md bg-slate-50 border border-slate-200 text-xs text-slate-700 inline-flex items-center gap-1.5 tabular-nums">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              {t("Nice to Have:")} <strong>{stats.nice}</strong>
            </span>
          </div>
        </div>
      </div>

      {/* Main Workspace */}
      <div className="w-full px-4 sm:px-6 lg:px-8 py-5 space-y-4">
        {/* Unified Search, Priority Filter & Sort Bar */}
        <div className="bg-white rounded-xl border border-slate-200 p-3 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <SearchBar
            value={searchQuery}
            onChange={(val) => {
              setSearchQuery(val);
              setCurrentPage(1);
            }}
            placeholder={t("Search by need, organization, or section...")}
            containerClassName="flex-1 xl:min-w-[340px]"
          />

          <div className="flex flex-wrap items-center justify-between xl:justify-end gap-3 w-full xl:w-auto shrink-0">
            <PriorityFilter
              selected={priorityFilter}
              onChange={(val) => {
                setPriorityFilter(val);
                setCurrentPage(1);
              }}
            />

            <div className="flex items-center gap-2 max-w-full">
              <label htmlFor="sort-select" className="text-xs text-slate-500 font-medium whitespace-nowrap">
                {t("Sort by:")}
              </label>
              <select
                id="sort-select"
                value={sortBy}
                onChange={(e) => {
                  setSortBy(e.target.value as "priority" | "date" | "progress");
                  setCurrentPage(1);
                }}
                className="form-select w-auto min-w-[140px] cursor-pointer"
              >
                <option value="priority">{t("Priority")}</option>
                <option value="date">{t("Most Recent")}</option>
                <option value="progress">{t("Least Fulfilled")}</option>
              </select>
            </div>
          </div>
        </div>

        {/* Active Filter Summary */}
        {priorityFilter && (
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-600 tabular-nums">
              <T
                text="Showing {count} {priority} needs"
                values={{
                  count: <strong>{sortedNeeds.length}</strong>,
                  priority: t(
                    priorityLabels[priorityFilter as keyof typeof priorityLabels],
                  ),
                }}
              />
            </span>
            <button
              type="button"
              onClick={() => setPriorityFilter(null)}
              className="text-xs font-semibold text-primary hover:text-teal-700 cursor-pointer"
            >
              {t("Clear filter")}
            </button>
          </div>
        )}

        {/* Compact 4-Column Needs Grid */}
        {sortedNeeds.length > 0 ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {paginatedNeeds.map((need) => (
                <NeedCard
                  key={need.id}
                  need={need}
                  showSection
                  organizationName={need.section_detail?.organization_name}
                />
              ))}
            </div>
            <Pagination
              currentPage={safePage}
              totalItems={sortedNeeds.length}
              pageSize={pageSize}
              onPageChange={handlePageChange}
              onPageSizeChange={(size) => {
                setPageSize(size);
                setCurrentPage(1);
              }}
              pageSizeOptions={[8, 12, 24, 48]}
              itemLabel="needs"
            />
          </div>
        ) : (
          <div className="bg-white rounded-xl border border-slate-200 p-10 text-center">
            <ClipboardList className="w-8 h-8 text-slate-300 mx-auto mb-2" />
            <h2 className="text-sm font-semibold text-slate-900">
              {t("No needs found")}
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              {user?.role === "ORG_ADMIN"
                ? t("There are currently no registered needs matching your criteria.")
                : t("There are currently no registered needs matching criteria of organizations.")}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
