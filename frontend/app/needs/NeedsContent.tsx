"use client";

import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { NeedItem, getNeeds, priorityLabels } from "@/lib/api";
import { useAuth } from "@/lib/AuthContext";
import NeedCard from "@/components/NeedCard";
import PriorityFilter from "@/components/PriorityFilter";
import StandardLoader from "@/components/StandardLoader";
import { Search, AlertCircle, RefreshCw } from "lucide-react";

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
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      {/* Header */}
      <div className="page-header-container">
        <h1 className="page-title">All Needs</h1>
        <p className="page-subtitle">
          {user?.role === "ORG_ADMIN"
            ? "View and manage all registered needs of the organization"
            : "View all registered needs across organizations"}
        </p>
      </div>

      {/* Stats Bar */}
      <div className="bg-white rounded-none shadow-sm border border-gray-100 p-3 sm:p-4 mb-6">
        <div className="flex flex-wrap gap-3 sm:gap-6">
          <div className="flex items-center gap-1.5 sm:gap-2">
            <div className="w-2.5 h-2.5 sm:w-3 sm:h-3 bg-gray-400 rounded-full"></div>
            <span className="text-xs sm:text-sm text-gray-600">
              Total: <strong>{stats.total}</strong>
            </span>
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2">
            <div className="w-2.5 h-2.5 sm:w-3 sm:h-3 bg-red-500 rounded-full"></div>
            <span className="text-xs sm:text-sm text-gray-600">
              Critical: <strong>{stats.critical}</strong>
            </span>
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2">
            <div className="w-2.5 h-2.5 sm:w-3 sm:h-3 bg-yellow-500 rounded-full"></div>
            <span className="text-xs sm:text-sm text-gray-600">
              Essential: <strong>{stats.essential}</strong>
            </span>
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2">
            <div className="w-2.5 h-2.5 sm:w-3 sm:h-3 bg-green-500 rounded-full"></div>
            <span className="text-xs sm:text-sm text-gray-600">
              Nice to Have: <strong>{stats.nice}</strong>
            </span>
          </div>
        </div>
      </div>

      {/* Search Bar */}
      <div className="mb-6">
        <div className="search-bar-container">
          <Search className="search-bar-icon" />
          <input
            type="text"
            placeholder="Search by need, organization, or section..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="search-bar-input"
          />
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <PriorityFilter
          selected={priorityFilter}
          onChange={setPriorityFilter}
        />

        <div className="flex items-center gap-2">
          <label htmlFor="sort-select" className="text-sm text-gray-600">
            Sort by:
          </label>
          <select
            id="sort-select"
            value={sortBy}
            onChange={(e) =>
              setSortBy(e.target.value as "priority" | "date" | "progress")
            }
            className="px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white text-gray-900"
          >
            <option value="priority">Priority</option>
            <option value="date">Most Recent</option>
            <option value="progress">Least Fulfilled</option>
          </select>
        </div>
      </div>

      {/* Results */}
      {priorityFilter && (
        <div className="mb-4 flex items-center gap-2">
          <span className="text-sm text-gray-600">
            Showing {sortedNeeds.length}{" "}
            {priorityLabels[priorityFilter as keyof typeof priorityLabels]}{" "}
            needs
          </span>
          <button
            onClick={() => setPriorityFilter(null)}
            className="text-sm text-blue-600 hover:text-blue-700"
          >
            Clear filter
          </button>
        </div>
      )}

      {/* Needs Grid / Error / Empty */}
      {error ? (
        <div className="bg-white rounded-xl shadow-sm border border-rose-200 p-10 text-center">
          <AlertCircle className="w-12 h-12 text-rose-500 mx-auto mb-3" />
          <h2 className="text-lg font-semibold text-gray-900">
            Unable to Load Needs
          </h2>
          <p className="text-sm text-gray-600 mt-1.5 max-w-md mx-auto">
            {error}
          </p>
          <button
            type="button"
            onClick={() => void fetchNeedsWithLoader(true)}
            className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 bg-primary hover:bg-teal-700 text-white rounded-lg text-sm font-semibold transition-colors cursor-pointer"
          >
            <RefreshCw size={15} />
            Retry
          </button>
        </div>
      ) : sortedNeeds.length > 0 ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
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
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-12 text-center">
          <svg
            className="w-16 h-16 text-gray-300 mx-auto mb-4"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"
            />
          </svg>
          <h2 className="text-lg font-semibold text-gray-900">
            No needs found
          </h2>
          <p className="text-gray-600 mt-2">
            {user?.role === "ORG_ADMIN"
              ? "There are currently no registered needs matching your criteria."
              : "There are currently no registered needs matching criteria of organizations."}
          </p>
        </div>
      )}
    </div>
  );
}
