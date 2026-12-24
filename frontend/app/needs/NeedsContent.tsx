"use client";

import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { NeedItem, getNeeds, priorityLabels } from "@/lib/api";
import { useAuth } from "@/lib/AuthContext";
import NeedCard from "@/components/NeedCard";
import PriorityFilter from "@/components/PriorityFilter";
import StandardLoader from "@/components/StandardLoader";
import { Search, ClipboardList } from "lucide-react";

export default function NeedsContent() {
  const { user } = useAuth();
  const searchParams = useSearchParams();
  const [needs, setNeeds] = useState<NeedItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [priorityFilter, setPriorityFilter] = useState<string | null>(
    searchParams.get("priority"),
  );
  const [sortBy, setSortBy] = useState<"priority" | "date" | "progress">(
    "priority",
  );
  const [searchQuery, setSearchQuery] = useState("");

  const fetchNeedsWithLoader = useCallback(async (showSpinner = true) => {
    if (showSpinner) {
      setLoading(true);
      setError(null);
    }
    try {
      // Fetch all needs to ensure stats correlate to total unfulfilled needs
      const data = await getNeeds(undefined, true);
      setNeeds(data);
      setError(null);
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to load needs. Please check your connection and try again.",
      );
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

  return (
    <div className="admin-flat min-h-screen bg-slate-50 pb-8 font-sans">
      {/* Compact Enterprise Header */}
      <div className="bg-white border-b border-slate-200 px-5 sm:px-6 lg:px-8 py-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div>
            <h1 className="text-lg font-semibold tracking-tight text-slate-900">
              All Needs
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              {user?.role === "ORG_ADMIN"
                ? "View and manage all registered needs of the organization"
                : "View all registered needs across organizations"}
            </p>
          </div>

          {/* Inline Compact Stats Pills */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-1 rounded-md bg-slate-50 border border-slate-200 text-xs text-slate-700 inline-flex items-center gap-1.5 tabular-nums">
              <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
              Total: <strong>{stats.total}</strong>
            </span>
            <span className="px-2.5 py-1 rounded-md bg-slate-50 border border-slate-200 text-xs text-slate-700 inline-flex items-center gap-1.5 tabular-nums">
              <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
              Critical: <strong>{stats.critical}</strong>
            </span>
            <span className="px-2.5 py-1 rounded-md bg-slate-50 border border-slate-200 text-xs text-slate-700 inline-flex items-center gap-1.5 tabular-nums">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
              Essential: <strong>{stats.essential}</strong>
            </span>
            <span className="px-2.5 py-1 rounded-md bg-slate-50 border border-slate-200 text-xs text-slate-700 inline-flex items-center gap-1.5 tabular-nums">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              Nice to Have: <strong>{stats.nice}</strong>
            </span>
          </div>
        </div>
      </div>

      {/* Main Workspace */}
      <div className="w-full px-5 sm:px-6 lg:px-8 py-5 space-y-4">
        {/* Unified Search, Priority Filter & Sort Bar */}
        <div className="bg-white rounded-xl border border-slate-200 p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative flex-1 lg:max-w-sm w-full">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              placeholder="Search by need, organization, or section..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full h-9 pl-8 pr-3 text-xs rounded-lg border border-slate-200 bg-slate-50 text-slate-900 focus:bg-white focus:outline-none focus:border-slate-400 transition-colors"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between lg:justify-end gap-3">
            <PriorityFilter
              selected={priorityFilter}
              onChange={setPriorityFilter}
            />

            <div className="flex items-center gap-2">
              <label htmlFor="sort-select" className="text-xs text-slate-500 font-medium">
                Sort by:
              </label>
              <select
                id="sort-select"
                value={sortBy}
                onChange={(e) =>
                  setSortBy(e.target.value as "priority" | "date" | "progress")
                }
                className="h-9 px-2.5 border border-slate-200 rounded-lg text-xs font-medium focus:outline-none focus:border-slate-400 bg-white text-slate-900 cursor-pointer"
              >
                <option value="priority">Priority</option>
                <option value="date">Most Recent</option>
                <option value="progress">Least Fulfilled</option>
              </select>
            </div>
          </div>
        </div>

        {/* Active Filter Summary */}
        {priorityFilter && (
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-600 tabular-nums">
              Showing <strong>{sortedNeeds.length}</strong>{" "}
              {priorityLabels[priorityFilter as keyof typeof priorityLabels]} needs
            </span>
            <button
              type="button"
              onClick={() => setPriorityFilter(null)}
              className="text-xs font-semibold text-primary hover:text-teal-700 cursor-pointer"
            >
              Clear filter
            </button>
          </div>
        )}

        {/* Compact 4-Column Needs Grid */}
        {sortedNeeds.length > 0 ? (
          <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {sortedNeeds.map((need) => (
              <NeedCard
                key={need.id}
                need={need}
                showSection
                organizationName={need.section_detail?.organization_name}
              />
            ))}
          </div>
        ) : (
          <div className="bg-white rounded-xl border border-slate-200 p-10 text-center">
            <ClipboardList className="w-8 h-8 text-slate-300 mx-auto mb-2" />
            <h2 className="text-sm font-semibold text-slate-900">
              No needs found
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              {user?.role === "ORG_ADMIN"
                ? "There are currently no registered needs matching your criteria."
                : "There are currently no registered needs matching criteria of organizations."}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
