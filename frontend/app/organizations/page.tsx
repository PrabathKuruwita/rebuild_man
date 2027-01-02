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
  isNetworkApiError,
  sortSectionsByName,
} from "@/lib/api";
import StandardLoader from "@/components/StandardLoader";
import LostConnectionState from "@/components/LostConnectionState";
import SearchBar from "@/components/SearchBar";
import Pagination, { paginateItems } from "@/components/Pagination";
import { useConnectionRecovery } from "@/lib/useNetworkStatus";
import { scrollToTopInstant } from "@/lib/scrollUtils";
import { useAdminGuard } from "@/lib/useAuthGuard";
import { useAuth } from "@/lib/AuthContext";
import SectionAccordion from "@/components/SectionAccordion";
import AddSectionModal from "@/components/AddSectionModal";
import ManualNeedEntryForm from "@/components/ManualNeedEntryForm";
import EditNeedModal from "@/components/EditNeedModal";
import EditSectionModal from "@/components/EditSectionModal";
import { useSearchParams } from "next/navigation";
import {
  Search,
  Filter,
  MapPin,
  ChevronDown,
  Phone,
  Mail,
  Globe,
  ExternalLink,
  Building2,
  Plus,
  Pencil,
  Trash2,
  ArrowLeft,
  Layers,
  AlertTriangle,
} from "lucide-react";
import { useEscapeKey } from "@/lib/useEscapeKey";
import { popupProps } from "@/lib/popup";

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
  const [deleteError, setDeleteError] = useState("");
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
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(12);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [networkError, setNetworkError] = useState(false);

  const fetchOrganizations = async () => {
    setFetchError(null);
    setNetworkError(false);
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
      if (isNetworkApiError(err)) {
        setNetworkError(true);
      }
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
    setDeleteError("");
    setDeletingNeed(true);
    try {
      await deleteNeed(needId);
      setDeleteNeedConfirm(null);
      await fetchOrganizations();
    } catch {
      setDeleteError("The need could not be deleted. Please try again.");
    } finally {
      setDeletingNeed(false);
    }
  }

  async function confirmDeleteSection() {
    if (!deleteSectionConfirm) return;
    setDeleteError("");
    setDeletingSection(true);
    try {
      await deleteSection(deleteSectionConfirm.id);
      setDeleteSectionConfirm(null);
      await fetchOrganizations();
    } catch {
      setDeleteError("The section could not be deleted. Please try again.");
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
    setDeleteError("");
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
      setDeleteError("The organization could not be deleted. Please try again.");
    } finally {
      setDeleting(false);
    }
  };

  // Sort sections alphabetically by name and filter out fulfilled needs for display
  const sectionsWithUnfulfilledNeeds = sortSectionsByName(
    organization?.sections || [],
  ).map((section) => ({
    ...section,
    needs:
      section.needs?.filter(
        (need) => need.quantity_confirmed < need.quantity_required,
      ) || [],
  }));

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

  const { pageItems: paginatedOrgs, safePage: safeOrgPage } = paginateItems(
    filteredOrgs,
    currentPage,
    pageSize,
  );

  const handleOrgPageChange = (page: number) => {
    setCurrentPage(page);
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  useConnectionRecovery(() => {
    if (authorized) {
      void fetchOrganizations();
    }
  });

  useEscapeKey(deleteNeedConfirm !== null, () => {
    if (!deletingNeed) setDeleteNeedConfirm(null);
  });
  useEscapeKey(showDeleteConfirm, () => {
    if (!deleting) setShowDeleteConfirm(false);
  });
  useEscapeKey(deleteSectionConfirm !== null, () => {
    if (!deletingSection) setDeleteSectionConfirm(null);
  });
  useEscapeKey(editSectionConfirm !== null, () => setEditSectionConfirm(null));

  if (authLoading || !authorized || loading) return <StandardLoader />;

  if (networkError && organizations.length === 0 && !organization) {
    return (
      <LostConnectionState
        variant="page"
        onRetry={async () => {
          setLoading(true);
          await fetchOrganizations();
          setLoading(false);
        }}
      />
    );
  }

  return (
    <div className="admin-flat min-h-screen bg-slate-50 pb-8 font-sans">
      {/* Compact Enterprise Header */}
      <div className="bg-white border-b border-slate-200 px-5 sm:px-6 lg:px-8 py-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
              {user?.role === "ADMIN" ? "Organizations" : "Organization"}
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              {user?.role === "ADMIN"
                ? `View and manage all registered organizations (${organizations.length} total)`
                : "View and manage your organization profile, sections, and active needs"}
            </p>
          </div>

          {organization && user?.role === "ORG_ADMIN" && (
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href={`/organizations/${organization.id}/edit`}
                className="inline-flex items-center justify-center gap-1.5 h-8 px-3 bg-primary hover:bg-teal-700 text-white text-xs font-semibold leading-none whitespace-nowrap rounded-lg transition-colors"
              >
                <Pencil className="w-3.5 h-3.5" />
                Edit Organization
              </Link>
              <button
                type="button"
                onClick={() => {
                  setDeleteError("");
                  setShowDeleteConfirm(true);
                }}
                className="inline-flex items-center justify-center gap-1.5 h-8 px-3 bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 text-xs font-semibold leading-none whitespace-nowrap rounded-lg transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete Organization
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Main Content */}
      <div className="w-full px-5 sm:px-6 lg:px-8 py-5">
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
        <div className="space-y-4">
          {/* Compact Search & Filter Bar */}
          <div className="bg-white rounded-xl p-3 border border-slate-200 flex flex-col sm:flex-row gap-3 items-center">
            <SearchBar
              value={searchTerm}
              onChange={(val) => {
                setSearchTerm(val);
                setCurrentPage(1);
              }}
              placeholder="Search by organization name..."
              containerClassName="flex-1"
            />
            <div className="relative w-full sm:w-64 shrink-0">
              <span className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none text-slate-400">
                <Filter className="w-4 h-4" />
              </span>
              <select
                value={orgTypeFilter}
                onChange={(e) => {
                  setOrgTypeFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="form-select pl-9 pr-10"
              >
                <option value="">All Organization Types</option>
                {orgTypes.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </div>

            <div className="relative w-full md:w-52 flex-shrink-0">
              <span className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none text-slate-400">
                <MapPin className="w-4 h-4" />
              </span>
              <select
                value={districtFilter}
                onChange={(e) => {
                  setDistrictFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="form-select pl-9 pr-10"
              >
                <option value="">All Districts</option>
                {districts.map((district) => (
                  <option key={district} value={district}>
                    {district}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {filteredOrgs.length > 0 ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {paginatedOrgs.map((org) => (
                <div
                  key={org.id}
                  className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col justify-between hover:border-slate-300 transition-colors"
                >
                  <div>
                    <div className="flex items-center gap-3 mb-3">
                      <div className="w-9 h-9 bg-teal-50 border border-teal-200/70 rounded-lg flex items-center justify-center shrink-0 text-primary">
                        <Building2 className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <h2 className="text-sm font-semibold text-slate-900 truncate">
                          {org.name}
                        </h2>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <span className="text-xs px-1.5 py-0.5 bg-teal-50 text-primary border border-teal-200/70 rounded font-semibold uppercase tracking-wider">
                            {org.org_type}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-1.5 mb-4 text-xs">
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-500">Reg:</span>
                        <span className="text-slate-900 font-medium tabular-nums">
                          {org.registration_number}
                        </span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-500">District:</span>
                        <span className="text-slate-900 font-medium">
                          {org.district}
                        </span>
                      </div>
                      {org.phone && (
                        <div className="flex justify-between gap-2">
                          <span className="text-slate-500">Phone:</span>
                          <span className="text-slate-900 tabular-nums">{org.phone}</span>
                        </div>
                      )}
                      {org.email_contact && (
                        <div className="flex justify-between gap-2">
                          <span className="text-slate-500">Email:</span>
                          <span className="text-slate-900 truncate ml-2">
                            {org.email_contact}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex gap-2 pt-3 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => setOrganization(org)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 h-8 px-3 bg-primary text-white rounded-lg hover:bg-teal-700 transition-colors text-xs font-semibold leading-none whitespace-nowrap cursor-pointer"
                    >
                      View Details
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDeleteError("");
                        setOrgToDelete(org);
                        setShowDeleteConfirm(true);
                      }}
                      className="inline-flex items-center justify-center p-1.5 bg-white text-rose-600 border border-rose-200 rounded-lg hover:bg-rose-50 transition-colors cursor-pointer"
                      title="Delete Organization"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                ))}
              </div>
              <Pagination
                currentPage={safeOrgPage}
                totalItems={filteredOrgs.length}
                pageSize={pageSize}
                onPageChange={handleOrgPageChange}
                onPageSizeChange={(size) => {
                  setPageSize(size);
                  setCurrentPage(1);
                }}
                pageSizeOptions={[6, 12, 24, 48]}
                itemLabel="organizations"
              />
            </div>
          ) : (
            <div className="bg-white rounded-xl border border-slate-200 p-10 text-center">
              <Search className="w-8 h-8 text-slate-300 mx-auto mb-2.5" />
              <h3 className="text-sm font-semibold text-slate-900 mb-1">No Matching Organizations</h3>
              <p className="text-xs text-slate-500">
                No organizations match your current search or type filtering criteria.
              </p>
            </div>
          )}
        </div>
      ) : organization ? (
        <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5">
          {user?.role === "ADMIN" && (
            <button
              type="button"
              onClick={() => setOrganization(null)}
              className="mb-3 inline-flex items-center justify-center gap-1.5 h-8 px-3 text-xs font-semibold leading-none whitespace-nowrap text-primary bg-teal-50 border border-teal-200/70 rounded-lg hover:bg-teal-100 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Organizations List
            </button>
          )}
          {/* Compact Header with Icon, Basic Info, Inline Stats, and Collapse Toggle */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-slate-200">
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <div className="w-9 h-9 bg-teal-50 border border-teal-200/70 rounded-lg flex items-center justify-center shrink-0 text-primary">
                <Building2 className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-semibold text-slate-900 truncate">
                    {organization.name}
                  </h2>
                  {organization.org_type && (
                    <span className="inline-flex items-center px-2 py-0.5 bg-teal-50 text-primary border border-teal-200/70 text-xs font-semibold uppercase tracking-wider rounded-md">
                      {organization.org_type}
                    </span>
                  )}
                  {organization.established_year && (
                    <span className="text-xs text-slate-500 font-medium tabular-nums">
                      Est. {organization.established_year}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Compact Inline Summary Badges + Collapse Button */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5 px-2.5 py-1 bg-slate-50 border border-slate-200 rounded-lg text-xs tabular-nums">
                <span className="text-slate-500 font-medium">Sections:</span>
                <span className="font-semibold text-slate-900">
                  {organization.sections?.length || 0}
                </span>
              </div>
              <div className="flex items-center gap-1.5 px-2.5 py-1 bg-slate-50 border border-slate-200 rounded-lg text-xs tabular-nums">
                <span className="text-slate-500 font-medium">Total Needs:</span>
                <span className="font-semibold text-slate-900">
                  {sectionsWithUnfulfilledNeeds?.reduce(
                    (a, s) => a + (s.needs?.length || 0),
                    0,
                  ) || 0}
                </span>
              </div>
              <div className="flex items-center gap-1.5 px-2.5 py-1 bg-rose-50 border border-rose-200 rounded-lg text-xs tabular-nums">
                <span className="text-rose-700 font-medium">Critical:</span>
                <span className="font-semibold text-rose-700">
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
                type="button"
                onClick={() => setIsOrgExpanded(!isOrgExpanded)}
                className="p-1.5 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors shrink-0 cursor-pointer"
                title={isOrgExpanded ? "Minimize Details" : "Expand Details"}
              >
                <ChevronDown
                  className={`w-4 h-4 text-slate-500 transition-transform ${
                    isOrgExpanded ? "rotate-180" : ""
                  }`}
                />
              </button>
            </div>
          </div>

          {/* Compact Multi-Column Metadata Grid - Collapsible */}
          {isOrgExpanded && (
            <div className="pt-4 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-4 pb-4 border-b border-slate-100 text-xs">
                <div className="min-w-0">
                  <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1">
                    Registration
                  </h3>
                  <p className="text-slate-900 font-semibold break-words tabular-nums">
                    {organization.registration_number}
                  </p>
                </div>
                <div className="min-w-0">
                  <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1">
                    District
                  </h3>
                  <p className="text-slate-900 font-semibold break-words">
                    {organization.district}
                  </p>
                </div>
                {organization.address && (
                  <div className="min-w-0">
                    <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1">
                      Address
                    </h3>
                    <p className="text-slate-900 font-medium break-words">
                      {organization.address}
                    </p>
                  </div>
                )}
                {organization.phone && (
                  <div className="min-w-0">
                    <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1 flex items-center gap-1">
                      <Phone size={11} className="text-slate-400 shrink-0" />
                      Phone
                    </h3>
                    <a
                      href={`tel:${organization.phone}`}
                      onClick={(e) => e.stopPropagation()}
                      className="block text-xs text-primary hover:text-teal-700 font-medium break-words tabular-nums"
                      title={organization.phone}
                    >
                      {organization.phone}
                    </a>
                  </div>
                )}
                {organization.email_contact && (
                  <div className="min-w-0">
                    <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1 flex items-center gap-1">
                      <Mail size={11} className="text-slate-400 shrink-0" />
                      Email
                    </h3>
                    <a
                      href={`mailto:${organization.email_contact}`}
                      onClick={(e) => e.stopPropagation()}
                      title={organization.email_contact}
                      className="block text-xs text-primary hover:text-teal-700 font-medium break-all"
                    >
                      {organization.email_contact}
                    </a>
                  </div>
                )}
                {organization.website && (
                  <div className="min-w-0">
                    <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1 flex items-center gap-1">
                      <Globe size={11} className="text-slate-400 shrink-0" />
                      Website
                    </h3>
                    <a
                      href={organization.website.startsWith("http") ? organization.website : `https://${organization.website}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      title={organization.website}
                      className="inline-flex items-center gap-1 text-xs text-primary hover:text-teal-700 font-medium max-w-full group"
                    >
                      <span className="break-all">
                        {organization.website.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")}
                      </span>
                      <ExternalLink size={11} className="shrink-0 text-slate-400 group-hover:text-primary transition-colors" />
                    </a>
                  </div>
                )}
              </div>

              {organization.description && (
                <div className="space-y-1.5 text-xs">
                  <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                    About
                  </h3>
                  <p className="text-slate-600 leading-relaxed">
                    {organization.description}
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Sections & Needs */}
          <div id="sections-needs" className="mt-4 pt-4 border-t border-slate-200 scroll-mt-24">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold text-slate-900">
                Sections &amp; Needs
              </h2>
              {user?.role === "ORG_ADMIN" && (
                <button
                  type="button"
                  onClick={() => setShowAddSection(true)}
                  className="inline-flex items-center justify-center gap-1.5 h-8 px-3 text-xs font-semibold leading-none whitespace-nowrap text-white bg-primary rounded-lg hover:bg-teal-700 transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 shrink-0" />
                  <span>Add Section</span>
                </button>
              )}
            </div>

            {organization.sections && organization.sections.length > 0 ? (
              <div className="space-y-3">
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
                              setDeleteError("");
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
                              setDeleteError("");
                              setDeleteSectionConfirm(section);
                            }
                          : undefined
                      }
                    />
                  </div>
                ))}
              </div>
            ) : (
              <div className="bg-slate-50 rounded-xl border border-dashed border-slate-200 p-8 text-center">
                <Layers className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                <h3 className="text-sm font-semibold text-slate-900 mb-1">
                  No Sections Yet
                </h3>
                {(user?.role === "ADMIN" || user?.role === "ORG_ADMIN") && (
                  <p className="text-xs text-slate-500">
                    No sections have been added to this organization yet
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      ) : user?.role === "ORG_ADMIN" ? (
        <div className="bg-white rounded-xl border border-slate-200 p-10 text-center">
          <div className="w-12 h-12 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-center mx-auto mb-3 text-slate-400">
            <Building2 className="w-6 h-6" />
          </div>
          <h3 className="text-sm font-semibold text-slate-900 mb-1">
            No Organization Yet
          </h3>
          <p className="text-xs text-slate-500 mb-5">
            No organization has been registered in the system.
          </p>
          <Link
            href="/organizations/new"
            className="inline-flex items-center justify-center gap-1.5 h-9 px-4 bg-primary text-white text-xs font-semibold leading-none whitespace-nowrap rounded-lg hover:bg-teal-700 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Organization
          </Link>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 p-10 text-center">
          <div className="w-12 h-12 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-center mx-auto mb-3 text-slate-400">
            <Building2 className="w-6 h-6" />
          </div>
          <h3 className="text-sm font-semibold text-slate-900 mb-1">
            Organizations
          </h3>
          <p className="text-xs text-slate-500">View all organizations in the system.</p>
        </div>
      )}
      </div>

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
        <div className="fixed inset-0 z-[1100] overflow-y-auto">
          <div className="flex min-h-full items-center justify-center p-4">
            <div
              className="fixed inset-0 bg-slate-900/50"
              onClick={() => setDeleteNeedConfirm(null)}
            />
            <div {...popupProps("Delete Need")} className="relative bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md p-5">
              <h3 className="text-sm font-semibold text-slate-900 mb-1.5">
                Delete Need
              </h3>
              <p className="text-xs text-slate-600 mb-5">
                Are you sure you want to delete &quot;
                <strong>{deleteNeedConfirm.name}</strong>&quot;?
              </p>
              {deleteError && (
                <p role="alert" className="text-xs text-rose-700 mb-3">
                  {deleteError}
                </p>
              )}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDeleteNeedConfirm(null)}
                  className="btn btn-secondary btn-fit"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteNeed(deleteNeedConfirm.id)}
                  disabled={deletingNeed}
                  className="btn btn-delete btn-fit"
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
              className="fixed inset-0 bg-slate-900/50"
              onClick={() => setShowDeleteConfirm(false)}
            />
            <div {...popupProps("Delete Organization")} className="relative bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md p-5">
              <div className="flex items-center gap-3 mb-3">
                <div className="w-9 h-9 bg-rose-50 border border-rose-200 rounded-lg flex items-center justify-center shrink-0 text-rose-600">
                  <AlertTriangle className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Delete Organization
                  </h3>
                  <p className="text-xs text-slate-500">
                    This action cannot be undone
                  </p>
                </div>
              </div>
              <p className="text-xs text-slate-600 mb-5 leading-relaxed">
                Are you sure you want to delete{" "}
                <strong>
                  {(user?.role === "ADMIN" ? orgToDelete : organization)?.name}
                </strong>
                ? All sections and needs will be permanently removed.
              </p>
              {deleteError && (
                <p role="alert" className="text-xs text-rose-700 mb-3">
                  {deleteError}
                </p>
              )}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowDeleteConfirm(false)}
                  className="btn btn-secondary btn-fit"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={deleting}
                  className="btn btn-delete btn-fit"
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
              className="fixed inset-0 bg-slate-900/50"
              onClick={() => setDeleteSectionConfirm(null)}
            />
            <div {...popupProps("Delete Section")} className="relative bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md p-5">
              <div className="flex items-center gap-3 mb-3">
                <div className="w-9 h-9 bg-rose-50 border border-rose-200 rounded-lg flex items-center justify-center shrink-0 text-rose-600">
                  <AlertTriangle className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Delete Section
                  </h3>
                  <p className="text-xs text-slate-500">
                    This action cannot be undone
                  </p>
                </div>
              </div>
              <p className="text-xs text-slate-600 mb-5 leading-relaxed">
                Are you sure you want to delete{" "}
                <strong>{deleteSectionConfirm.name}</strong>? All needs in this
                section will be permanently removed.
              </p>
              {deleteError && (
                <p role="alert" className="text-xs text-rose-700 mb-3">
                  {deleteError}
                </p>
              )}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDeleteSectionConfirm(null)}
                  className="btn btn-secondary btn-fit"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={confirmDeleteSection}
                  disabled={deletingSection}
                  className="btn btn-delete btn-fit"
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
        <div className="fixed inset-0 z-[1100] overflow-y-auto">
          <div className="flex min-h-full items-center justify-center p-4">
            <div
              className="fixed inset-0 bg-slate-900/50"
              onClick={() => setEditSectionConfirm(null)}
            />
            <div {...popupProps("Edit Section")} className="relative bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md p-5">
              <div className="flex items-center gap-3 mb-3">
                <div className="w-9 h-9 bg-teal-50 border border-teal-200/70 rounded-lg flex items-center justify-center shrink-0 text-primary">
                  <Pencil className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Edit Section
                  </h3>
                  <p className="text-xs text-slate-500">
                    Modify section details
                  </p>
                </div>
              </div>
              <p className="text-xs text-slate-600 mb-5 leading-relaxed">
                Edit the section <strong>{editSectionConfirm.name}</strong>? You
                will be able to update the section name and other details.
              </p>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditSectionConfirm(null)}
                  className="btn btn-secondary btn-fit"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={confirmEditSection}
                  className="btn btn-primary btn-fit"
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
