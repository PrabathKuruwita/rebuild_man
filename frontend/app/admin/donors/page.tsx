"use client";

import { useState, useEffect, useCallback } from "react";
import { useAuth } from "@/lib/AuthContext";
import { getDonors, DonorUser, isNetworkApiError } from "@/lib/api";
import StandardLoader from "@/components/StandardLoader";
import LostConnectionState from "@/components/LostConnectionState";
import LoadErrorState from "@/components/LoadErrorState";
import SearchBar from "@/components/SearchBar";
import PageHeader from "@/components/PageHeader";
import Pagination, { paginateItems } from "@/components/Pagination";
import { useConnectionRecovery } from "@/lib/useNetworkStatus";
import { Users } from "lucide-react";

export default function DonorsPage() {
  const { user } = useAuth();
  const [donors, setDonors] = useState<DonorUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [networkError, setNetworkError] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const filteredDonors = donors.filter((donor) => {
    const username = (donor.username || "").toLowerCase();
    const fullName = `${donor.first_name || ""} ${donor.last_name || ""}`.toLowerCase();
    const email = (donor.email || "").toLowerCase();
    const joinedDateStr = new Date(donor.date_joined).toLocaleDateString().toLowerCase();
    const query = searchQuery.toLowerCase();

    return (
      username.includes(query) ||
      fullName.includes(query) ||
      email.includes(query) ||
      joinedDateStr.includes(query)
    );
  });

  const { pageItems: paginatedDonors, safePage } = paginateItems(
    filteredDonors,
    currentPage,
    pageSize,
  );

  const handlePageChange = (page: number) => {
    setCurrentPage(page);
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const loadDonors = useCallback(async (isPolling = false) => {
    try {
      if (!isPolling) setLoading(true);
      const donorList = await getDonors();
      setDonors(donorList);
      setError("");
      setNetworkError(false);
    } catch (err: unknown) {
      if (isNetworkApiError(err)) {
        setNetworkError(true);
      } else {
        const error = err as Error;
        setError(error.message || "Failed to load donors list");
      }
      console.error(err);
    } finally {
      if (!isPolling) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user && user.role === "ADMIN") {
      queueMicrotask(() => {
        void loadDonors();
      });

      // Auto-refresh data every 30 seconds for real-time updates
      const interval = setInterval(() => {
        loadDonors(true);
      }, 30000);

      return () => clearInterval(interval);
    } else {
      queueMicrotask(() => setLoading(false));
    }
  }, [user, loadDonors]);

  useConnectionRecovery(() => {
    if (user && user.role === "ADMIN") {
      void loadDonors();
    }
  });

  if (loading) {
    return <StandardLoader />;
  }

  if (networkError && donors.length === 0) {
    return (
      <LostConnectionState variant="page" onRetry={() => void loadDonors()} />
    );
  }

  if (error && donors.length === 0) {
    return (
      <LoadErrorState message={error} onRetry={() => void loadDonors()} />
    );
  }

  if (!user || user.role !== "ADMIN") {
    return (
      <div className="text-center py-12">
        <p className="text-red-600">
          Access denied. Only system admins can view this page.
        </p>
      </div>
    );
  }

  return (
    <div className="admin-flat min-h-screen bg-slate-50 pb-8 font-sans">
      <PageHeader
        title="Registered Donors"
        subtitle="View and monitor donors registered in the platform"
      />

      <div className="w-full px-5 sm:px-6 lg:px-8 py-5 space-y-5">
      {error && (
        <div className="bg-rose-50 border border-rose-200 text-rose-700 rounded-lg px-4 py-3 text-xs font-medium">
          {error}
        </div>
      )}

      {/* Standard Search Bar */}
      <div className="bg-white rounded-xl p-3 border border-slate-200 flex flex-col md:flex-row gap-3 items-center justify-between">
        <SearchBar
          value={searchQuery}
          onChange={(val) => {
            setSearchQuery(val);
            setCurrentPage(1);
          }}
          placeholder="Search by username, full name, email, or joined date..."
          containerClassName="flex-1"
        />
      </div>

      <div className="table-wrapper">
        {/* Mobile View: Responsive Cards (< md) */}
        <div className="grid grid-cols-1 gap-3 md:hidden p-3 sm:p-4">
          {filteredDonors.length === 0 ? (
            <div className="py-12 px-4 text-center bg-white rounded-xl border border-dashed border-slate-200">
              <div className="w-12 h-12 bg-slate-50 rounded-full flex items-center justify-center text-slate-400 mb-3 shadow-xs mx-auto">
                <Users size={24} />
              </div>
              <p className="font-heading font-bold text-slate-800 text-sm">No Donors Found</p>
              <p className="font-body text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                {searchQuery.trim()
                  ? `No donors matching "${searchQuery}". Try adjusting your search term.`
                  : "No registered donors in the system yet."}
              </p>
            </div>
          ) : (
            paginatedDonors.map((donor) => (
              <div key={donor.id} className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-xs flex flex-col gap-2.5">
                <div className="flex justify-between items-start gap-2">
                  <div className="min-w-0">
                    <h4 className="font-bold text-slate-900 text-sm truncate">@{donor.username}</h4>
                    <p className="text-xs text-slate-500 truncate">
                      {donor.first_name || donor.last_name
                        ? `${donor.first_name || ""} ${donor.last_name || ""}`.trim()
                        : "No display name"}
                    </p>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200 shrink-0 tabular-nums">
                    {donor.donations_count} {donor.donations_count === 1 ? 'donation' : 'donations'}
                  </span>
                </div>
                <div className="text-xs text-slate-600 flex flex-col gap-1 border-t border-slate-100 pt-2">
                  <span className="truncate">📧 {donor.email}</span>
                  <span>📞 {donor.phone_number || "No contact"}</span>
                  <span className="text-slate-400">Joined: {new Date(donor.date_joined).toLocaleDateString()}</span>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Desktop View: Full Data Table (>= md) */}
        <div className="hidden md:block overflow-x-auto overflow-y-auto max-h-[600px]">
          <table className="w-full min-w-[900px] border-separate border-spacing-0">
            <thead>
              <tr>
                <th
                  scope="col"
                  className="table-th sticky top-0 z-10"
                >
                  Username
                </th>
                <th
                  scope="col"
                  className="table-th sticky top-0 z-10"
                >
                  Full Name
                </th>
                <th
                  scope="col"
                  className="table-th sticky top-0 z-10"
                >
                  Email
                </th>
                <th
                  scope="col"
                  className="table-th sticky top-0 z-10"
                >
                  Phone
                </th>
                <th
                  scope="col"
                  className="table-th sticky top-0 z-10"
                >
                  Joined Date
                </th>
                <th
                  scope="col"
                  className="table-th sticky top-0 z-10"
                  title="Total actually received pledges"
                >
                  Total Donations
                </th>
              </tr>
            </thead>
            <tbody className="bg-white">
              {filteredDonors.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="py-12 px-4 text-center"
                  >
                    <div className="flex flex-col items-center justify-center">
                      <div className="w-12 h-12 bg-slate-50 rounded-full flex items-center justify-center text-slate-400 mb-3 shadow-xs">
                        <Users size={24} />
                      </div>
                      <p className="font-heading font-bold text-slate-800 text-sm">No Donors Found</p>
                      <p className="font-body text-xs text-slate-500 mt-1 max-w-sm">
                        {searchQuery.trim()
                          ? `No donors matching "${searchQuery}". Try adjusting your search term.`
                          : "No registered donors in the system yet."}
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                paginatedDonors.map((donor) => (
                  <tr key={donor.id} className="table-tr-hover">
                    <td className="table-td whitespace-nowrap">
                      <div className="text-sm font-medium text-gray-900">
                        {donor.username}
                      </div>
                    </td>
                    <td className="table-td whitespace-nowrap">
                      <div className="text-sm text-gray-900">
                        {donor.first_name || donor.last_name
                          ? `${donor.first_name || ""} ${donor.last_name || ""}`.trim()
                          : "-"}
                      </div>
                    </td>
                    <td className="table-td whitespace-nowrap">
                      <div className="text-sm text-gray-900">
                        {donor.email}
                      </div>
                    </td>
                    <td className="table-td whitespace-nowrap">
                      <div className="text-sm text-gray-900">
                        {donor.phone_number || "-"}
                      </div>
                    </td>
                    <td className="table-td whitespace-nowrap text-gray-500">
                      {new Date(donor.date_joined).toLocaleDateString()}
                    </td>
                    <td className="table-td whitespace-nowrap">
                      <span className="px-2 inline-flex text-xs leading-5 font-semibold rounded-full bg-teal-50 text-primary border border-teal-200/70 tabular-nums">
                        {donor.donations_count}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Pagination
        currentPage={safePage}
        totalItems={filteredDonors.length}
        pageSize={pageSize}
        onPageChange={handlePageChange}
        onPageSizeChange={(size) => {
          setPageSize(size);
          setCurrentPage(1);
        }}
        pageSizeOptions={[10, 20, 50, 100]}
        itemLabel="donors"
      />
      </div>
    </div>
  );
}
