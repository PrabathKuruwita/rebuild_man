"use client";

import { useEffect, useState, Suspense } from "react";
import Link from "next/link";
import {
  Organization,
  getOrganizations,
  deleteOrganization,
  NeedItem,
  Section,
  deleteNeed,
  deleteSection,
} from "@/lib/api";
import StandardLoader from "@/components/StandardLoader";
import { scrollToTopInstant } from "@/lib/scrollUtils";
import { useAdminGuard } from "@/lib/useAuthGuard";
import { useAuth } from "@/lib/AuthContext";
import SectionAccordion from "@/components/SectionAccordion";
import AddSectionModal from "@/components/AddSectionModal";
import ManualNeedEntryForm from "@/components/ManualNeedEntryForm";
import EditNeedModal from "@/components/EditNeedModal";
import EditSectionModal from "@/components/EditSectionModal";
import { useSearchParams } from "next/navigation";
import { Search, Filter, MapPin, ChevronDown, X, Phone, Mail, Globe, ExternalLink } from "lucide-react";

function OrganizationsContent() {
  const { authorized, isLoading: authLoading } = useAdminGuard();
  const { user } = useAuth();
  const searchParams = useSearchParams();
  const sectionParam = searchParams.get("section");
  const targetSectionId = sectionParam ? Number(sectionParam) : null;
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [organization, setOrganization] = useState<Organization | null>(null);

  const [loading, setLoading] = useState(true);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [showAddSection, setShowAddSection] = useState(false);
  const [addNeedForSection, setAddNeedForSection] = useState<{
    orgId: number;
    sectionId: number;
  } | null>(null);
  const [editNeed, setEditNeed] = useState<NeedItem | null>(null);
  const [deleteNeedConfirm, setDeleteNeedConfirm] = useState<NeedItem | null>(
    null,
  );
  const [deletingNeed, setDeletingNeed] = useState(false);
  const [editSection, setEditSection] = useState<Section | null>(null);
  const [isOrgExpanded, setIsOrgExpanded] = useState(true);
  const [deleteSectionConfirm, setDeleteSectionConfirm] =
    useState<Section | null>(null);
  const [deletingSection, setDeletingSection] = useState(false);
  const [editSectionConfirm, setEditSectionConfirm] = useState<Section | null>(
    null,
  );
  const [orgToDelete, setOrgToDelete] = useState<Organization | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [orgTypeFilter, setOrgTypeFilter] = useState("");
  const [districtFilter, setDistrictFilter] = useState("");
  const [fetchError, setFetchError] = useState<string | null>(null);

  const fetchOrganizations = async () => {
    setFetchError(null);
    try {
      const orgs = await getOrganizations();
      setOrganizations(orgs);

      // If ADMIN, update currently viewed organization if one is selected; if ORG_ADMIN, show their organization
      if (user?.role === "ADMIN") {
        setOrganization((prev) =>
          prev ? orgs.find((o) => o.id === prev.id) || null : null
        );
      } else if (user?.role === "ORG_ADMIN") {
        if (orgs.length > 0) {
          setOrganization(orgs[0]);
        }
      }
      return orgs;
    } catch (err) {
      setFetchError(
        err instanceof Error
          ? err.message
          : "Failed to load organizations. Please check your connection and try again."
      );
      setOrganizations([]);
      setOrganization(null);
      return [];
    }
  };

  useEffect(() => {
    const loadData = async () => {
      if (!authorized) return;
      setLoading(true);
      await fetchOrganizations();
      setLoading(false);
    };
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authorized, user?.role]);

  useEffect(() => {
    if (!loading && targetSectionId) {
      const timer = setTimeout(() => {
        const element = document.getElementById(`section-${targetSectionId}`);
        if (element) {
          element.scrollIntoView({ behavior: "smooth", block: "center" });
        }
      }, 150);
      return () => clearTimeout(timer);
    }
  }, [loading, targetSectionId]);

  const isProfileTab = searchParams.get("profile") === "true";

  useEffect(() => {
    if (typeof window === "undefined") return;

    if (isProfileTab) {
      if (window.location.hash) {
        window.history.replaceState(
          null,
          "",
          window.location.pathname + window.location.search
        );
      }
      scrollToTopInstant();
      return;
    }

    const handleHashScroll = () => {
      if (window.location.hash === "#sections-needs") {
        const element = document.getElementById("sections-needs");
        if (element) {
          element.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      }
    };

    if (!loading) {
      const timer = setTimeout(handleHashScroll, 150);
      window.addEventListener("hashchange", handleHashScroll);
      return () => {
        clearTimeout(timer);
        window.removeEventListener("hashchange", handleHashScroll);
      };
    }
  }, [loading, isProfileTab]);

  const findNeedById = (needId: number): NeedItem | null => {
    if (!organization?.sections) return null;
    for (const section of organization.sections) {
      const found = section.needs?.find((n) => n.id === needId);
      if (found) return found;
    }
    return null;
  };

  async function handleDeleteNeed(needId: number) {
    setDeletingNeed(true);
    try {
      await deleteNeed(needId);
      setDeleteNeedConfirm(null);
      await fetchOrganizations();
    } catch {
      alert("Failed to delete need. Please try again.");
    } finally {
      setDeletingNeed(false);
    }
  }

  async function confirmDeleteSection() {
    if (!deleteSectionConfirm) return;
    setDeletingSection(true);
    try {
      await deleteSection(deleteSectionConfirm.id);
      setDeleteSectionConfirm(null);
      await fetchOrganizations();
    } catch {
      alert("Failed to delete section. Please try again.");
      setDeletingSection(false);
    }
  }

  async function confirmEditSection() {
    if (!editSectionConfirm) return;
    setEditSection(editSectionConfirm);
    setEditSectionConfirm(null);
  }



  const handleDelete = async () => {
    const targetOrg = user?.role === "ADMIN" ? orgToDelete : organization;
    if (!targetOrg) return;
    setDeleting(true);
    try {
      await deleteOrganization(targetOrg.id);
      if (user?.role === "ADMIN") {
        setOrgToDelete(null);
      } else {
        setOrganization(null);
      }
      setShowDeleteConfirm(false);
      await fetchOrganizations();
    } catch (err) {
      console.error("Failed to delete organization:", err);
    } finally {
      setDeleting(false);
    }
  };

  // Filter out fulfilled needs from sections for display
  const sectionsWithUnfulfilledNeeds =
    organization?.sections?.map((section) => ({
      ...section,
      needs:
        section.needs?.filter(
          (need) => need.quantity_confirmed < need.quantity_required,
        ) || [],
    })) || [];

  const orgTypes = [
    "Hospital",
    "Clinic",
    "School",
    "NGO",
    "Charity",
    "Government",
    "Other"
  ];

  const districts = Array.from(
    new Set(
      organizations
        .map((org) => org.district?.trim())
        .filter((district): district is string => Boolean(district))
    )
  ).sort((a, b) => a.localeCompare(b));

  const filteredOrgs = organizations.filter((org) => {
    const matchesSearch = org.name.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesType = orgTypeFilter
      ? org.org_type?.toLowerCase() === orgTypeFilter.toLowerCase()
      : true;
    const matchesDistrict = districtFilter
      ? org.district?.trim().toLowerCase() === districtFilter.toLowerCase()
      : true;
    return matchesSearch && matchesType && matchesDistrict;
  });

  if (authLoading || !authorized || loading) return <StandardLoader />;

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 mb-8 border-b border-slate-100 pb-5">
        <div className="flex-1">
          <h1 className="page-title">
            {user?.role === "ADMIN" ? "Organizations" : "Organization"}
          </h1>
          <p className="page-subtitle">
            {user?.role === "ADMIN"
              ? `View all organizations (Total: ${organizations.length})`
              : "View and manage the organization"}
          </p>
        </div>

        {/* Action Buttons - Only for ORG_ADMIN now, ADMIN has buttons on cards */}
        {organization && user?.role === "ORG_ADMIN" && (
          <div className="flex items-center gap-3">
            <Link
              href={`/organizations/${organization.id}/edit`}
              className="inline-flex items-center gap-2 px-4 py-2 bg-primary text-white rounded-lg hover:bg-teal-700 transition-colors"
            >
              <svg
                className="w-4 h-4"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"
                />
              </svg>
              Edit Organization
            </Link>
            <button
              onClick={() => setShowDeleteConfirm(true)}
              className="inline-flex items-center gap-2 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors"
            >
              <svg
                className="w-4 h-4"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                />
              </svg>
              Delete Organization
            </button>
          </div>
        )}
      </div>

      {/* Content */}
      {fetchError && !organization ? (
        <div className="bg-white rounded-2xl shadow-sm border border-rose-200 p-10 text-center max-w-lg mx-auto">
          <h3 className="text-lg font-bold text-slate-900 mb-2">
            Unable to Load Organizations
          </h3>
          <p className="text-sm text-slate-600 mb-6">{fetchError}</p>
          <button
            type="button"
            onClick={async () => {
              setLoading(true);
              await fetchOrganizations();
              setLoading(false);
            }}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-primary text-white text-sm font-semibold rounded-lg hover:bg-teal-700 transition-colors cursor-pointer"
          >
            Retry
          </button>
        </div>
      ) : user?.role === "ADMIN" && !organization ? (
        <div className="space-y-8">
          {/* Search & Filter Controls */}
          <div className="bg-white rounded-xl shadow-sm p-4 mb-6 border border-slate-200 flex flex-col md:flex-row gap-4 items-center transition-all duration-300">
            <div className="relative flex-1 w-full">
              <span className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none text-slate-400">
                <Search size={18} />
              </span>
              <input
                type="text"
                placeholder="Search by organization name..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-10 pr-10 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-sm text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50 focus-visible:border-blue-500 transition-all duration-200 h-11"
              />
              {searchTerm && (
                <button
                  onClick={() => setSearchTerm("")}
                  className="absolute inset-y-0 right-0 flex items-center pr-3 text-slate-400 hover:text-slate-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50 rounded-r-lg"
                >
                  <X size={16} />
                </button>
              )}
            </div>
            
            <div className="relative w-full md:w-64 flex-shrink-0">
              <span className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none text-slate-400">
                <Filter size={18} />
              </span>
              <select
                value={orgTypeFilter}
                onChange={(e) => setOrgTypeFilter(e.target.value)}
                className="w-full pl-10 pr-10 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-sm text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50 focus-visible:border-blue-500 appearance-none transition-all duration-200 h-11"
              >
                <option value="">All Organization Types</option>
                {orgTypes.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
              <span className="absolute inset-y-0 right-0 flex items-center pr-3 pointer-events-none text-slate-400">
                <ChevronDown size={18} />
              </span>
            </div>

            <div className="relative w-full md:w-52 flex-shrink-0">
              <span className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none text-slate-400">
                <MapPin size={18} />
              </span>
              <select
                value={districtFilter}
                onChange={(e) => setDistrictFilter(e.target.value)}
                className="w-full pl-10 pr-10 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-sm text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50 focus-visible:border-blue-500 appearance-none transition-all duration-200 h-11"
              >
                <option value="">All Districts</option>
                {districts.map((district) => (
                  <option key={district} value={district}>
                    {district}
                  </option>
                ))}
              </select>
              <span className="absolute inset-y-0 right-0 flex items-center pr-3 pointer-events-none text-slate-400">
                <ChevronDown size={18} />
              </span>
            </div>
          </div>

          {filteredOrgs.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredOrgs.map((org) => (
                <div
                  key={org.id}
                  className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6 flex flex-col justify-between hover:shadow-md transition-shadow"
                >
                  <div>
                    <div className="flex items-center gap-3 mb-4">
                      <div className="w-10 h-10 bg-teal-100 rounded-lg flex items-center justify-center flex-shrink-0">
                        <svg
                          className="w-6 h-6 text-primary"
                          fill="none"
                          stroke="currentColor"
                          viewBox="0 0 24 24"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4"
                          />
                        </svg>
                      </div>
                      <div>
                        <h2 className="font-bold text-gray-900 line-clamp-1">
                          {org.name}
                        </h2>
                        <div className="flex items-center gap-2 mt-1">
                          <span className="text-[10px] px-2 py-0.5 bg-teal-50 text-primary border border-teal-100 rounded font-bold uppercase tracking-wider">
                            {org.org_type}
                          </span>
                          <span className="text-[10px] px-2 py-0.5 bg-emerald-500/20 text-emerald-700 border border-emerald-500/30 rounded font-bold uppercase tracking-wider">
                            Active
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-2 mb-6">
                      <div className="flex justify-between text-sm">
                        <span className="text-slate-500">Reg:</span>
                        <span className="text-slate-900 font-medium">
                          {org.registration_number}
                        </span>
                      </div>
                      <div className="flex justify-between text-sm">
                        <span className="text-slate-500">District:</span>
                        <span className="text-slate-900 font-medium">
                          {org.district}
                        </span>
                      </div>
                      {org.phone && (
                        <div className="flex justify-between text-sm">
                          <span className="text-slate-500">Phone:</span>
                          <span className="text-slate-900">{org.phone}</span>
                        </div>
                      )}
                      {org.email_contact && (
                        <div className="flex justify-between text-sm">
                          <span className="text-slate-500">Email:</span>
                          <span className="text-slate-900 truncate ml-2">
                            {org.email_contact}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex gap-2">
                    <button
                      onClick={() => setOrganization(org)}
                      className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2 bg-primary text-white rounded-lg hover:bg-teal-700 transition-colors text-sm font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                    >
                      View Details
                    </button>
                    <button
                      onClick={() => {
                        setOrgToDelete(org);
                        setShowDeleteConfirm(true);
                      }}
                      className="inline-flex items-center justify-center p-2 bg-red-50 text-red-600 border border-red-100 rounded-lg hover:bg-red-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:ring-offset-2"
                      title="Delete Organization"
                    >
                      <svg
                        className="w-5 h-5"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                        />
                      </svg>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-slate-100 p-16 text-center shadow-xs">
              <svg
                className="w-16 h-16 text-slate-300 mx-auto mb-4"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={1.5}
                  d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                />
              </svg>
              <h3 className="text-lg font-bold text-slate-900 mb-2">No Matching Organizations</h3>
              <p className="text-sm text-slate-500">
                No organizations match your current search or filter criteria.
              </p>
            </div>
          )}
        </div>
      ) : organization ? (
        <div className="bg-white rounded-none shadow-sm border border-gray-200 p-4 sm:p-5 transition-all">
          {user?.role === "ADMIN" && (
            <button
              onClick={() => setOrganization(null)}
              className="mb-4 inline-flex items-center gap-2 px-3 py-1.5 text-xs sm:text-sm font-medium text-blue-600 bg-blue-50 rounded-none hover:bg-blue-100 transition-colors"
            >
              <svg
                className="w-4 h-4"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M10 19l-7-7m0 0l7-7m-7 7h18"
                />
              </svg>
              Back to Organizations List
            </button>
          )}
          {/* Compact Header with Icon, Basic Info, Inline Stats, and Collapse Toggle */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-gray-100">
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <div className="w-10 h-10 bg-blue-50 border border-blue-200/70 rounded-none flex items-center justify-center flex-shrink-0">
                <svg
                  className="w-5 h-5 text-blue-600"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4"
                  />
                </svg>
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg sm:text-xl font-bold text-gray-900 truncate">
                    {organization.name}
                  </h2>
                  {organization.org_type && (
                    <span className="inline-flex items-center px-2 py-0.5 bg-blue-50 text-blue-700 border border-blue-200/60 text-xs font-bold uppercase tracking-wider rounded-none">
                      {organization.org_type}
                    </span>
                  )}
                  {organization.established_year && (
                    <span className="text-xs text-gray-500 font-medium">
                      Est: {organization.established_year}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Compact Inline Summary Badges + Collapse Button */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-2 px-3 py-1.5 bg-gray-50 border border-gray-200 text-xs">
                <span className="text-gray-500 font-medium">Sections:</span>
                <span className="font-bold text-gray-900">
                  {organization.sections?.length || 0}
                </span>
              </div>
              <div className="flex items-center gap-2 px-3 py-1.5 bg-gray-50 border border-gray-200 text-xs">
                <span className="text-gray-500 font-medium">Total Needs:</span>
                <span className="font-bold text-gray-900">
                  {sectionsWithUnfulfilledNeeds?.reduce(
                    (a, s) => a + (s.needs?.length || 0),
                    0,
                  ) || 0}
                </span>
              </div>
              <div className="flex items-center gap-2 px-3 py-1.5 bg-red-50 border border-red-200 text-xs">
                <span className="text-red-700 font-medium">Critical:</span>
                <span className="font-bold text-red-600">
                  {sectionsWithUnfulfilledNeeds?.reduce(
                    (a, s) =>
                      a +
                      (s.needs?.filter((n) => n.priority === "CRITICAL")
                        .length || 0),
                    0,
                  ) || 0}
                </span>
              </div>
              <button
                onClick={() => setIsOrgExpanded(!isOrgExpanded)}
                className="p-1.5 hover:bg-gray-100 border border-gray-200 rounded-none transition-colors flex-shrink-0 cursor-pointer"
                title={isOrgExpanded ? "Minimize Details" : "Expand Details"}
              >
                <svg
                  className={`w-4 h-4 text-gray-600 transition-transform ${
                    isOrgExpanded ? "rotate-180" : ""
                  }`}
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M19 14l-7 7m0 0l-7-7"
                  />
                </svg>
              </button>
            </div>
          </div>

          {/* Compact Multi-Column Metadata Grid - Collapsible */}
          {isOrgExpanded && (
            <div className="pt-3.5 space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 pb-3 border-b border-gray-100 text-xs sm:text-sm">
                <div className="min-w-0">
                  <h3 className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider mb-0.5">
                    Registration
                  </h3>
                  <p className="text-gray-900 font-semibold truncate">
                    {organization.registration_number}
                  </p>
                </div>
                <div className="min-w-0">
                  <h3 className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider mb-0.5">
                    District
                  </h3>
                  <p className="text-gray-900 font-semibold truncate">
                    {organization.district}
                  </p>
                </div>
                {organization.address && (
                  <div className="min-w-0">
                    <h3 className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider mb-0.5">
                      Address
                    </h3>
                    <p className="text-gray-900 font-medium truncate" title={organization.address}>
                      {organization.address}
                    </p>
                  </div>
                )}
                {organization.phone && (
                  <div className="min-w-0">
                    <h3 className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider mb-0.5 flex items-center gap-1">
                      <Phone size={12} className="text-slate-400 shrink-0" />
                      Phone
                    </h3>
                    <a
                      href={`tel:${organization.phone}`}
                      onClick={(e) => e.stopPropagation()}
                      className="block text-xs sm:text-sm text-blue-600 hover:text-blue-700 font-medium truncate"
                      title={organization.phone}
                    >
                      {organization.phone}
                    </a>
                  </div>
                )}
                {organization.email_contact && (
                  <div className="min-w-0">
                    <h3 className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider mb-0.5 flex items-center gap-1">
                      <Mail size={12} className="text-slate-400 shrink-0" />
                      Email
                    </h3>
                    <a
                      href={`mailto:${organization.email_contact}`}
                      onClick={(e) => e.stopPropagation()}
                      title={organization.email_contact}
                      className="block text-xs sm:text-sm text-blue-600 hover:text-blue-700 font-medium truncate max-w-full"
                    >
                      {organization.email_contact}
                    </a>
                  </div>
                )}
                {organization.website && (
                  <div className="min-w-0">
                    <h3 className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider mb-0.5 flex items-center gap-1">
                      <Globe size={12} className="text-slate-400 shrink-0" />
                      Website
                    </h3>
                    <a
                      href={organization.website.startsWith("http") ? organization.website : `https://${organization.website}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      title={organization.website}
                      className="inline-flex items-center gap-1 text-xs sm:text-sm text-blue-600 hover:text-blue-700 font-medium max-w-full group"
                    >
                      <span className="truncate">
                        {organization.website.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")}
                      </span>
                      <ExternalLink size={12} className="shrink-0 text-slate-400 group-hover:text-blue-600 transition-colors" />
                    </a>
                  </div>
                )}
              </div>

              {organization.description && (
                <div className="flex flex-col sm:flex-row sm:items-baseline gap-1.5 sm:gap-3 text-xs sm:text-sm">
                  <h3 className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider shrink-0">
                    About:
                  </h3>
                  <p className="text-gray-700 leading-relaxed">
                    {organization.description}
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Sections & Needs */}
          <div id="sections-needs" className="mt-5 pt-5 border-t border-gray-100 scroll-mt-24">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-bold text-gray-900">
                Sections & Needs
              </h2>
              {user?.role === "ORG_ADMIN" && (
                <button
                  onClick={() => setShowAddSection(true)}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-blue-600 bg-blue-50 rounded-lg hover:bg-blue-100 transition-colors"
                >
                  <svg
                    className="w-4 h-4"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M12 4v16m8-8H4"
                    />
                  </svg>
                  Add Section
                </button>
              )}
            </div>

            {organization.sections && organization.sections.length > 0 ? (
              <div className="space-y-4">
                {sectionsWithUnfulfilledNeeds.map((section, index) => (
                  <div id={`section-${section.id}`} key={section.id} className="scroll-mt-6">
                    <SectionAccordion
                      section={section}
                      defaultOpen={targetSectionId ? section.id === targetSectionId : index === 0}
                      onAddNeed={
                        user?.role === "ORG_ADMIN"
                          ? () =>
                              setAddNeedForSection({
                                orgId: organization.id,
                                sectionId: section.id,
                              })
                          : undefined
                      }
                      onEditNeed={
                        user?.role === "ORG_ADMIN"
                          ? (needId) => {
                              const n = findNeedById(needId);
                              if (n) setEditNeed(n);
                            }
                          : undefined
                      }
                      onDeleteNeed={
                        user?.role === "ORG_ADMIN"
                          ? (needId) => {
                              const n = findNeedById(needId);
                              if (n) setDeleteNeedConfirm(n);
                            }
                          : undefined
                      }
                      onEditSection={
                        user?.role === "ORG_ADMIN"
                          ? () => setEditSectionConfirm(section)
                          : undefined
                      }
                      onDeleteSection={
                        user?.role === "ORG_ADMIN"
                          ? async () => {
                              setDeleteSectionConfirm(section);
                            }
                          : undefined
                      }
                    />
                  </div>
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
                    d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10"
                  />
                </svg>
                <h3 className="text-lg font-medium text-gray-900 mb-2">
                  No Sections Yet
                </h3>
                {(user?.role === "ADMIN" || user?.role === "ORG_ADMIN") && (
                  <p className="text-gray-500">
                    No sections have been added to this organization yet
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      ) : user?.role === "ORG_ADMIN" ? (
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-16 text-center">
          <div className="w-16 h-16 bg-gray-100 rounded-xl flex items-center justify-center mx-auto mb-4">
            <svg
              className="w-8 h-8 text-gray-400"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4"
              />
            </svg>
          </div>
          <h3 className="text-lg font-medium text-gray-900 mb-2">
            No Organization Yet
          </h3>
          <p className="text-gray-500 mb-6">
            No organization has been registered in the system.
          </p>
          <Link
            href="/organizations/new"
            className="inline-flex items-center gap-2 px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
          >
            <svg
              className="w-4 h-4"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 4v16m8-8H4"
              />
            </svg>
            Add Organization
          </Link>
        </div>
      ) : (
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-16 text-center">
          <div className="w-16 h-16 bg-gray-100 rounded-xl flex items-center justify-center mx-auto mb-4">
            <svg
              className="w-8 h-8 text-gray-400"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4"
              />
            </svg>
          </div>
          <h3 className="text-lg font-medium text-gray-900 mb-2">
            Organizations
          </h3>
          <p className="text-gray-500">View all organizations in the system.</p>
        </div>
      )}

      {/* Add Section Modal */}
      {showAddSection && organization && (
        <AddSectionModal
          organizationId={organization.id}
          onClose={() => setShowAddSection(false)}
          onSuccess={async () => {
            setShowAddSection(false);
            await fetchOrganizations();
          }}
        />
      )}

      {/* Manual Need Entry Form (for adding needs) */}
      {addNeedForSection && organization && (
        <ManualNeedEntryForm
          initialOrgId={organization.id}
          initialSectionId={addNeedForSection.sectionId}
          onClose={() => setAddNeedForSection(null)}
          onSuccess={async () => {
            setAddNeedForSection(null);
            await fetchOrganizations();
          }}
        />
      )}

      {/* Edit Need Modal */}
      {editNeed && (
        <EditNeedModal
          need={editNeed}
          onClose={() => setEditNeed(null)}
          onSuccess={async () => {
            setEditNeed(null);
            await fetchOrganizations();
          }}
        />
      )}

      {/* Delete Need Confirmation */}
      {deleteNeedConfirm && (
        <div className="fixed inset-0 z-50 overflow-y-auto">
          <div className="flex min-h-full items-center justify-center p-4">
            <div
              className="fixed inset-0 bg-black/30"
              onClick={() => setDeleteNeedConfirm(null)}
            />
            <div className="relative bg-white rounded-xl shadow-xl w-full max-w-md p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-2">
                Delete Need
              </h3>
              <p className="text-gray-600 mb-6">
                Are you sure you want to delete &quot;
                <strong>{deleteNeedConfirm.name}</strong>&quot;?
              </p>
              <div className="flex justify-end gap-3">
                <button
                  onClick={() => setDeleteNeedConfirm(null)}
                  className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={() => handleDeleteNeed(deleteNeedConfirm.id)}
                  disabled={deletingNeed}
                  className="px-4 py-2 text-sm font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-50 transition-colors"
                >
                  {deletingNeed ? "Deleting..." : "Delete"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Edit Section Modal */}
      {editSection && organization && (
        <EditSectionModal
          section={editSection}
          onClose={() => setEditSection(null)}
          onSuccess={async () => {
            setEditSection(null);
            await fetchOrganizations();
          }}
        />
      )}

      {/* Delete Confirmation Modal */}
      {showDeleteConfirm && (
        <div className="fixed inset-0 z-[1100] overflow-y-auto">
          <div className="flex min-h-full items-center justify-center p-4">
            <div
              className="fixed inset-0 bg-black/30"
              onClick={() => setShowDeleteConfirm(false)}
            />
            <div className="relative bg-white rounded-xl shadow-xl w-full max-w-md p-6">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 bg-red-100 rounded-full flex items-center justify-center flex-shrink-0">
                  <svg
                    className="w-5 h-5 text-red-600"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
                    />
                  </svg>
                </div>
                <div>
                  <h3 className="text-lg font-semibold text-gray-900">
                    Delete Organization
                  </h3>
                  <p className="text-sm text-gray-500">
                    This action cannot be undone
                  </p>
                </div>
              </div>
              <p className="text-gray-700 mb-6">
                Are you sure you want to delete{" "}
                <strong>
                  {(user?.role === "ADMIN" ? orgToDelete : organization)?.name}
                </strong>
                ? All sections and needs will be permanently removed.
              </p>
              <div className="flex justify-end gap-3">
                <button
                  onClick={() => setShowDeleteConfirm(false)}
                  className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleDelete}
                  disabled={deleting}
                  className="px-4 py-2 text-sm font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-50 transition-colors"
                >
                  {deleting ? "Deleting..." : "Delete"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Delete Section Confirmation Modal */}
      {deleteSectionConfirm && (
        <div className="fixed inset-0 z-[1100] overflow-y-auto">
          <div className="flex min-h-full items-center justify-center p-4">
            <div
              className="fixed inset-0 bg-black/30"
              onClick={() => setDeleteSectionConfirm(null)}
            />
            <div className="relative bg-white rounded-xl shadow-xl w-full max-w-md p-6">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 bg-red-100 rounded-full flex items-center justify-center flex-shrink-0">
                  <svg
                    className="w-5 h-5 text-red-600"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
                    />
                  </svg>
                </div>
                <div>
                  <h3 className="text-lg font-semibold text-gray-900">
                    Delete Section
                  </h3>
                  <p className="text-sm text-gray-500">
                    This action cannot be undone
                  </p>
                </div>
              </div>
              <p className="text-gray-700 mb-6">
                Are you sure you want to delete{" "}
                <strong>{deleteSectionConfirm.name}</strong>? All needs in this
                section will be permanently removed.
              </p>
              <div className="flex justify-end gap-3">
                <button
                  onClick={() => setDeleteSectionConfirm(null)}
                  className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={confirmDeleteSection}
                  disabled={deletingSection}
                  className="px-4 py-2 text-sm font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-50 transition-colors"
                >
                  {deletingSection ? "Deleting..." : "Delete"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Edit Section Confirmation Modal */}
      {editSectionConfirm && (
        <div className="fixed inset-0 z-50 overflow-y-auto">
          <div className="flex min-h-full items-center justify-center p-4">
            <div
              className="fixed inset-0 bg-black/30"
              onClick={() => setEditSectionConfirm(null)}
            />
            <div className="relative bg-white rounded-xl shadow-xl w-full max-w-md p-6">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 bg-blue-100 rounded-full flex items-center justify-center flex-shrink-0">
                  <svg
                    className="w-5 h-5 text-blue-600"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"
                    />
                  </svg>
                </div>
                <div>
                  <h3 className="text-lg font-semibold text-gray-900">
                    Edit Section
                  </h3>
                  <p className="text-sm text-gray-500">
                    Modify section details
                  </p>
                </div>
              </div>
              <p className="text-gray-700 mb-6">
                Edit the section <strong>{editSectionConfirm.name}</strong>? You
                will be able to update the section name and other details.
              </p>
              <div className="flex justify-end gap-3">
                <button
                  onClick={() => setEditSectionConfirm(null)}
                  className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={confirmEditSection}
                  className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors"
                >
                  Edit
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function OrganizationsPage() {
  return (
    <Suspense fallback={<StandardLoader />}>
      <OrganizationsContent />
    </Suspense>
  );
}
