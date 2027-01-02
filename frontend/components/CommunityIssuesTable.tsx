"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Camera,
  CheckCircle2,
  XCircle,
  Clock,
  HeartHandshake,
  RefreshCw,
  Trash2,
  Building2,
  UserCheck,
  User as UserIcon,
  MapPin,
  Plus,
  Image as ImageIcon,
  ArrowUpRight,
  Sparkles,
  X,
  Timer,
  AlertTriangle,
} from "lucide-react";
import StandardLoader from "@/components/StandardLoader";
import LostConnectionState from "@/components/LostConnectionState";
import SearchBar from "@/components/SearchBar";
import ModalCloseButton from "@/components/ModalCloseButton";
import { useConnectionRecovery } from "@/lib/useNetworkStatus";
import { isNetworkApiError } from "@/lib/api";
import { useAuth } from "@/lib/AuthContext";
import {
  CommunityIssueReport,
  IssueReportStatus,
  Organization,
  getIssueReports,
  getOrganizations,
  verifyIssueReport,
  resolveIssueReport,
  rejectIssueReport,
  contributeToIssueReport,
  convertIssueToNeed,
  deleteIssueReport,
  purgeExpiredIssueReports,
  issueCategoryLabels,
  issueStatusLabels,
} from "@/lib/api";
import ReportIssueModal from "./ReportIssueModal";
import {
  inEnglish,
  msg,
  translateServerText,
  useT,
  type Translate,
} from "@/lib/i18n";
import { useEscapeKey } from "@/lib/useEscapeKey";
import { popupProps } from "@/lib/popup";

interface CommunityIssuesTableProps {
  roleView: "DONOR" | "ORG_ADMIN" | "ADMIN";
  organizationId?: number;
  title?: string;
  subtitle?: string;
}

const STATUS_BADGE_CLASSES: Record<IssueReportStatus, string> = {
  PENDING_REVIEW: "bg-amber-50 text-amber-700 border-amber-200",
  VERIFIED_OPEN: "bg-emerald-50 text-emerald-700 border-emerald-200",
  IN_PROGRESS: "bg-blue-50 text-blue-700 border-blue-200",
  RESOLVED: "bg-slate-100 text-slate-700 border-slate-300",
  REJECTED: "bg-red-50 text-red-700 border-red-200",
};

function formatCountdown(
  t: Translate,
  hours: number | null | undefined,
): string | null {
  if (hours === null || hours === undefined) return null;
  if (hours <= 0) return t("Deleting soon");
  if (hours < 24) return t("Auto-deletes in {n}h", { n: Math.ceil(hours) });
  const days = Math.ceil(hours / 24);
  return t("Auto-deletes in {n}d", { n: days });
}

export default function CommunityIssuesTable({
  roleView,
  organizationId,
  title,
  subtitle,
}: CommunityIssuesTableProps) {
  const translate = useT();
  const t = roleView === "DONOR" ? translate : inEnglish;
  const { user } = useAuth();
  const [reports, setReports] = useState<CommunityIssueReport[]>([]);
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Filters
  const [donorScope, setDonorScope] = useState<"verified" | "mine">("verified");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [orgFilter, setOrgFilter] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState("");

  // Modals
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const [lightboxReport, setLightboxReport] = useState<CommunityIssueReport | null>(null);
  const [contributeTarget, setContributeTarget] = useState<CommunityIssueReport | null>(null);
  const [pledgeNote, setPledgeNote] = useState("");
  const [resolveTarget, setResolveTarget] = useState<CommunityIssueReport | null>(null);
  const [retentionDays, setRetentionDays] = useState<number>(7);
  const [networkError, setNetworkError] = useState(false);

  const loadReports = useCallback(async () => {
    try {
      setLoading(true);
      setNetworkError(false);
      const data = await getIssueReports({
        scope: roleView === "DONOR" ? donorScope : "all",
        status: statusFilter,
        organization: roleView !== "ORG_ADMIN" ? orgFilter : undefined,
        search: searchQuery,
      });
      setReports(data);
    } catch (err) {
      if (isNetworkApiError(err)) {
        setNetworkError(true);
      } else {
        setFeedback({
          type: "error",
          text: err instanceof Error ? err.message : msg("Failed to load community issue reports."),
        });
      }
    } finally {
      setLoading(false);
    }
  }, [roleView, donorScope, statusFilter, orgFilter, searchQuery]);

  useConnectionRecovery(() => {
    void loadReports();
  });

  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      if (active) {
        void loadReports();
      }
    }, 0);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [loadReports]);

  useEffect(() => {
    if (roleView !== "ORG_ADMIN") {
      getOrganizations()
        .then(setOrganizations)
        .catch(() => setOrganizations([]));
    }
  }, [roleView]);

  const stats = useMemo(() => {
    const pending = reports.filter((r) => r.status === "PENDING_REVIEW").length;
    const verified = reports.filter((r) => r.status === "VERIFIED_OPEN").length;
    const inProgress = reports.filter((r) => r.status === "IN_PROGRESS").length;
    const resolved = reports.filter((r) => r.status === "RESOLVED").length;
    return { total: reports.length, pending, verified, inProgress, resolved };
  }, [reports]);

  const handleVerify = async (report: CommunityIssueReport) => {
    setActionLoadingId(report.id);
    setFeedback(null);
    try {
      await verifyIssueReport(report.id);
      setFeedback({
        type: "success",
        text: `Verified "${report.title}" (${report.reference_code}). It is now visible to Registered Donors!`,
      });
      await loadReports();
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Could not verify report.",
      });
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleReject = async (report: CommunityIssueReport) => {
    setActionLoadingId(report.id);
    setFeedback(null);
    try {
      await rejectIssueReport(report.id);
      setFeedback({
        type: "success",
        text: `Rejected "${report.title}". Photo & database record scheduled for automatic deletion in 24 hours.`,
      });
      await loadReports();
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Could not reject report.",
      });
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleConvertToNeed = async (report: CommunityIssueReport) => {
    setActionLoadingId(report.id);
    setFeedback(null);
    try {
      await convertIssueToNeed(report.id);
      setFeedback({
        type: "success",
        text: `Converted "${report.title}" into an official Need Item for ${report.organization_name}!`,
      });
      await loadReports();
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Could not convert issue to Need Item.",
      });
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleConfirmResolve = async () => {
    if (!resolveTarget) return;
    setActionLoadingId(resolveTarget.id);
    setFeedback(null);
    try {
      await resolveIssueReport(resolveTarget.id, retentionDays);
      setFeedback({
        type: "success",
        text:
          retentionDays === 0
            ? `Resolved and immediately deleted "${resolveTarget.title}" & its image from server storage.`
            : `Marked "${resolveTarget.title}" as Resolved. It will auto-delete from DB & disk in ${retentionDays} day(s).`,
      });
      setResolveTarget(null);
      await loadReports();
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Could not resolve issue.",
      });
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleSubmitContribution = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contributeTarget || !pledgeNote.trim()) return;
    setActionLoadingId(contributeTarget.id);
    setFeedback(null);
    try {
      await contributeToIssueReport(contributeTarget.id, pledgeNote.trim());
      setFeedback({
        type: "success",
        text: t(
          'Thank you! Your offer to support "{title}" has been sent to {organization}.',
          {
            title: contributeTarget.title,
            organization: contributeTarget.organization_name,
          },
        ),
      });
      setContributeTarget(null);
      setPledgeNote("");
      await loadReports();
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : msg("Could not submit contribution offer."),
      });
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleDelete = async (report: CommunityIssueReport) => {
    setActionLoadingId(report.id);
    setFeedback(null);
    try {
      await deleteIssueReport(report.id);
      setFeedback({
        type: "success",
        text: t("Deleted report {code} and freed its disk photo.", {
          code: report.reference_code,
        }),
      });
      await loadReports();
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : msg("Could not delete report."),
      });
    } finally {
      setActionLoadingId(null);
    }
  };

  const handlePurgeExpired = async () => {
    setActionLoadingId("purge-all");
    setFeedback(null);
    try {
      const res = await purgeExpiredIssueReports();
      setFeedback({
        type: "success",
        text: `Auto-cleanup complete: purged ${res.purged_count} expired report(s) and disk image(s).`,
      });
      await loadReports();
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Purge failed.",
      });
    } finally {
      setActionLoadingId(null);
    }
  };

  const defaultTitle =
    roleView === "ADMIN"
      ? "All Community Issue Reports"
      : roleView === "ORG_ADMIN"
        ? "Reported Organization Issues & Improvements"
        : t("Community Reported Issues");

  const defaultSubtitle =
    roleView === "ADMIN"
      ? "Review photo reports from community visitors & donors across all organizations. Solved issues auto-clean from DB & disk."
      : roleView === "ORG_ADMIN"
        ? "Issues spotted at your organization by visitors or donors. Verify to open for donor support, convert to an official need, or mark solved."
        : t("Browse verified issues spotted at organizations across Sri Lanka to offer help, or submit a new issue you noticed.");

  useEscapeKey(lightboxReport !== null, () => setLightboxReport(null));
  useEscapeKey(contributeTarget !== null, () => setContributeTarget(null));
  useEscapeKey(resolveTarget !== null, () => setResolveTarget(null));

  return (
    <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
      {/* Section Header */}
      <div className="p-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div>
          {roleView === "ADMIN" ? (
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-base font-semibold text-slate-900">
                {title || defaultTitle}
              </h2>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium bg-slate-100 text-slate-600 border border-slate-200">
                <Timer className="w-3 h-3" />
                Auto-TTL Storage
              </span>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-2 mb-1">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-xs font-semibold uppercase tracking-wider bg-slate-100 text-slate-700 border border-slate-200">
                  <Camera className="w-3.5 h-3.5" />
                  {t("Community Sightings")}
                </span>
              </div>
              <h2 className="text-base sm:text-lg font-semibold text-slate-900">
                {title || defaultTitle}
              </h2>
            </>
          )}
          <p className="text-xs text-slate-500 mt-1">
            {subtitle || defaultSubtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setIsReportModalOpen(true)}
            className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-lg bg-primary hover:bg-teal-700 text-white text-xs font-semibold leading-none whitespace-nowrap transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 shrink-0" />
            <span>{t("Report an Issue")}</span>
          </button>

          {roleView === "ADMIN" && (
            <button
              type="button"
              onClick={handlePurgeExpired}
              disabled={actionLoadingId === "purge-all"}
              className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-semibold leading-none whitespace-nowrap transition-colors cursor-pointer"
              title="Immediately delete all resolved/rejected issues past their retention timer"
            >
              <Trash2 className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <span>Purge Expired</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => void loadReports()}
            className="p-2 rounded-lg bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 transition-colors cursor-pointer"
            title={t("Refresh reports")}
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Donor Sub-Tabs + Filters Bar */}
      <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {roleView === "DONOR" && (
            <div className="flex flex-wrap w-full sm:w-auto sm:inline-flex rounded-lg bg-slate-100 p-0.5 border border-slate-200 gap-0.5">
              <button
                type="button"
                onClick={() => setDonorScope("verified")}
                className={`flex-1 sm:flex-initial px-3 py-1.5 rounded-md text-xs whitespace-nowrap transition-colors cursor-pointer ${
                  donorScope === "verified"
                    ? "bg-white text-slate-900 font-semibold"
                    : "text-slate-600 hover:text-slate-900 font-medium"
                }`}
              >
                {t("Verified Issues to Support")}
              </button>
              <button
                type="button"
                onClick={() => setDonorScope("mine")}
                className={`flex-1 sm:flex-initial px-3 py-1.5 rounded-md text-xs whitespace-nowrap transition-colors cursor-pointer ${
                  donorScope === "mine"
                    ? "bg-white text-slate-900 font-semibold"
                    : "text-slate-600 hover:text-slate-900 font-medium"
                }`}
              >
                {t("My Reported Issues")}
              </button>
            </div>
          )}

          {/* Quick Status Counters */}
          <div className="flex flex-wrap items-center gap-1.5 text-xs font-medium">
            <span className="px-2.5 py-1 rounded-md bg-white border border-slate-200 text-slate-700 inline-flex items-center gap-1.5 tabular-nums">
              {t("Total: {n}", { n: stats.total })}
            </span>
            {roleView !== "DONOR" && (
              <span className="px-2.5 py-1 rounded-md bg-white border border-slate-200 text-slate-700 inline-flex items-center gap-1.5 tabular-nums">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                Pending: {stats.pending}
              </span>
            )}
            <span className="px-2.5 py-1 rounded-md bg-white border border-slate-200 text-slate-700 inline-flex items-center gap-1.5 tabular-nums">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              {t("Verified Open: {n}", { n: stats.verified })}
            </span>
            <span className="px-2.5 py-1 rounded-md bg-white border border-slate-200 text-slate-700 inline-flex items-center gap-1.5 tabular-nums">
              <span className="w-1.5 h-1.5 rounded-full bg-slate-500" />
              {t("Donor Pledged: {n}", { n: stats.inProgress })}
            </span>
          </div>
        </div>

        {/* Search & Filter Controls */}
        <div className="flex flex-wrap lg:flex-nowrap items-center gap-2 w-full lg:w-auto lg:shrink-0">
          <SearchBar
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder={t("Search issue, reporter, org...")}
            containerClassName="w-full sm:w-72 lg:w-80"
          />

          {roleView !== "ORG_ADMIN" && organizations.length > 0 && (
            <select
              value={orgFilter}
              onChange={(e) => setOrgFilter(e.target.value)}
              className="form-select w-auto min-w-[160px] max-w-full sm:max-w-[220px] flex-1 sm:flex-initial shrink-0"
            >
              <option value="ALL">{t("All Organizations")}</option>
              {organizations.map((org) => (
                <option key={org.id} value={org.id}>
                  {org.name}
                </option>
              ))}
            </select>
          )}

          {roleView !== "DONOR" && (
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="form-select w-auto min-w-[155px] flex-1 sm:flex-initial shrink-0"
            >
              <option value="ALL">All Statuses</option>
              <option value="PENDING_REVIEW">Pending Review</option>
              <option value="VERIFIED_OPEN">Verified &amp; Open</option>
              <option value="IN_PROGRESS">Donor Pledged</option>
              <option value="RESOLVED">Resolved</option>
              <option value="REJECTED">Rejected</option>
            </select>
          )}
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`mx-5 mt-4 px-4 py-3 rounded-xl text-xs font-semibold flex items-center justify-between gap-2 border ${
            feedback.type === "success"
              ? "bg-emerald-50 text-emerald-800 border-emerald-200"
              : "bg-red-50 text-red-800 border-red-200"
          }`}
        >
          <span>{translateServerText(t, feedback.text)}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="p-1 rounded-lg hover:bg-black/5 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Responsive Table */}
      <div className="overflow-x-auto">
        {loading ? (
          <StandardLoader variant="section" />
        ) : networkError && reports.length === 0 ? (
          <LostConnectionState
            variant="section"
            onRetry={() => void loadReports()}
          />
        ) : reports.length === 0 ? (
          <div className="py-12 px-6 text-center space-y-2">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center">
              <Camera className="w-6 h-6" />
            </div>
            <p className="text-sm font-bold text-slate-800">{t("No community issue reports found")}</p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              {roleView === "DONOR" && donorScope === "mine"
                ? t("You haven't reported any issues yet. Spot something that needs fixing at a hospital or school? Click 'Report an Issue' to submit a photo!")
                : t("When community visitors or donors report an issue with a photo, it will appear right here.")}
            </p>
          </div>
        ) : (
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-2.5 px-3.5">{t("Photo & Issue")}</th>
                <th className="py-2.5 px-3.5">{t("Organization")}</th>
                <th className="py-2.5 px-3.5">{t("Posted By (Reporter)")}</th>
                <th className="py-2.5 px-3.5">{t("Status & Auto-Clean")}</th>
                <th className="py-2.5 px-3.5 text-right">{t("Actions")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {reports.map((report) => {
                const countdown = formatCountdown(t, report.expires_in_hours);
                const isBusy = actionLoadingId === report.id;
                const isOwnPending =
                  roleView === "DONOR" &&
                  report.reported_by === user?.id &&
                  report.status === "PENDING_REVIEW";

                return (
                  <tr key={report.id} className="hover:bg-slate-50 transition-colors align-top">
                    {/* Col 1: Photo Thumbnail + Issue Summary */}
                    <td className="py-2.5 px-3.5 max-w-sm">
                      <div className="flex items-start gap-2.5">
                        <button
                          type="button"
                          onClick={() => setLightboxReport(report)}
                          className="w-12 h-12 rounded-lg overflow-hidden border border-slate-200 bg-slate-100 shrink-0 flex items-center justify-center hover:border-slate-400 transition-colors cursor-pointer"
                          title={t("Click to inspect full photo")}
                        >
                          {report.photo_url ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={report.photo_url}
                              alt={report.title}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <ImageIcon className="w-5 h-5 text-slate-400" />
                          )}
                        </button>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5 mb-0.5">
                            <span className="font-mono text-xs font-semibold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                              {report.reference_code}
                            </span>
                            <span className="text-xs font-semibold text-slate-600 bg-slate-100 border border-slate-200 px-1.5 py-0.5 rounded">
                              {issueCategoryLabels[report.category]
                                ? t(issueCategoryLabels[report.category])
                                : report.category}
                            </span>
                          </div>
                          <p className="font-semibold text-slate-900 leading-snug">{report.title}</p>
                          <p className="text-xs text-slate-600 line-clamp-2 mt-0.5">
                            {report.message}
                          </p>
                          {report.location_detail && (
                            <p className="text-xs text-slate-500 mt-1 inline-flex items-center gap-1">
                              <MapPin className="w-3 h-3 text-slate-400" />
                              {report.location_detail}
                            </p>
                          )}
                          {report.pledged_by_name && (
                            <div className="mt-1.5 p-2 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700">
                              <strong>
                                {t("Donor Support ({name})", {
                                  name: report.pledged_by_name,
                                })}
                                {report.pledge_note && ":"}
                              </strong>{" "}
                              {report.pledge_note}
                            </div>
                          )}
                          {report.converted_need_name && (
                            <p className="mt-1 text-xs font-medium text-primary inline-flex items-center gap-1">
                              <Sparkles className="w-3 h-3" />
                              {t("Converted to Need: {name}", {
                                name: report.converted_need_name,
                              })}
                            </p>
                          )}
                        </div>
                      </div>
                    </td>

                    {/* Col 2: Organization */}
                    <td className="py-2.5 px-3.5 whitespace-nowrap">
                      <div className="flex items-start gap-2">
                        <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                        <div>
                          <p className="font-semibold text-slate-900 text-xs">
                            {report.organization_name}
                          </p>
                          <p className="text-xs text-slate-500">
                            {report.organization_district}
                          </p>
                        </div>
                      </div>
                    </td>

                    {/* Col 3: Posted User Details */}
                    <td className="py-2.5 px-3.5">
                      <div className="space-y-1">
                        <div className="flex items-center gap-1.5">
                          {report.is_verified_donor_report ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                              <UserCheck className="w-3 h-3" />
                              {t("Verified Donor")}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-semibold bg-slate-100 text-slate-600 border border-slate-200">
                              <UserIcon className="w-3 h-3" />
                              {t("Guest Reporter")}
                            </span>
                          )}
                        </div>
                        <p className="font-semibold text-slate-900 text-xs">
                          {report.reporter_name}
                        </p>
                        {report.reporter_contact && (
                          <p className="text-xs text-slate-500">{report.reporter_contact}</p>
                        )}
                        <p className="text-xs text-slate-400">
                          {new Date(report.created_at).toLocaleDateString()}
                        </p>
                      </div>
                    </td>

                    {/* Col 4: Status & Auto-Delete Timer */}
                    <td className="py-2.5 px-3.5 whitespace-nowrap">
                      <div className="space-y-1.5">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-semibold border ${
                            STATUS_BADGE_CLASSES[report.status]
                          }`}
                        >
                          {report.status === "RESOLVED" ? (
                            <CheckCircle2 className="w-3 h-3" />
                          ) : report.status === "REJECTED" ? (
                            <XCircle className="w-3 h-3" />
                          ) : (
                            <Clock className="w-3 h-3" />
                          )}
                          {issueStatusLabels[report.status]
                            ? t(issueStatusLabels[report.status])
                            : report.status}
                        </span>
                        {countdown && (
                          <div className="text-xs font-medium text-slate-500 flex items-center gap-1">
                            <Timer className="w-3 h-3 text-slate-400" />
                            <span>{countdown}</span>
                          </div>
                        )}
                      </div>
                    </td>

                    {/* Col 5: Role-Scoped Actions */}
                    <td className="py-2.5 px-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex flex-wrap justify-end gap-1.5">
                        {/* DONOR ACTIONS */}
                        {roleView === "DONOR" &&
                          (report.status === "VERIFIED_OPEN" ||
                            report.status === "IN_PROGRESS") &&
                          (!report.pledged_by_name ||
                            report.pledged_by === user?.id) && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => {
                                setContributeTarget(report);
                                setPledgeNote("");
                              }}
                              className="inline-flex items-center justify-center gap-1.5 h-8 px-3 rounded-lg bg-primary hover:bg-teal-700 text-white text-xs font-medium leading-none whitespace-nowrap transition-colors cursor-pointer"
                            >
                              <HeartHandshake className="w-3.5 h-3.5" />
                              {t("Contribute / Help Fix")}
                            </button>
                          )}

                        {isOwnPending && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleDelete(report)}
                            className="inline-flex items-center justify-center gap-1 h-8 px-2.5 rounded-lg bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 text-xs font-medium leading-none whitespace-nowrap transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            {t("Withdraw")}
                          </button>
                        )}

                        {/* ORG ADMIN & SUPER ADMIN ACTIONS */}
                        {(roleView === "ORG_ADMIN" || roleView === "ADMIN") && (
                          <>
                            {report.status === "PENDING_REVIEW" && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleVerify(report)}
                                className="inline-flex items-center justify-center gap-1 h-8 px-2.5 rounded-lg bg-primary hover:bg-teal-700 text-white text-xs font-medium leading-none whitespace-nowrap transition-colors cursor-pointer"
                                title="Verify & publish so Donors can contribute"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Approve for Donors
                              </button>
                            )}

                            {!report.converted_need_item &&
                              (report.status === "PENDING_REVIEW" ||
                                report.status === "VERIFIED_OPEN") && (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleConvertToNeed(report)}
                                  className="inline-flex items-center justify-center gap-1 h-8 px-2.5 rounded-lg bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-medium leading-none whitespace-nowrap transition-colors cursor-pointer"
                                  title="Convert this report into an official trackable Need Item"
                                >
                                  <ArrowUpRight className="w-3.5 h-3.5 text-slate-500" />
                                  Convert to Need
                                </button>
                              )}

                            {report.status !== "RESOLVED" && report.status !== "REJECTED" && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => {
                                  setResolveTarget(report);
                                  setRetentionDays(7);
                                }}
                                className="inline-flex items-center justify-center gap-1 h-8 px-2.5 rounded-lg bg-slate-800 hover:bg-slate-900 text-white text-xs font-medium leading-none whitespace-nowrap transition-colors cursor-pointer"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Mark Solved
                              </button>
                            )}

                            {report.status === "PENDING_REVIEW" && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleReject(report)}
                                className="inline-flex items-center justify-center gap-1 h-8 px-2.5 rounded-lg bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 text-xs font-medium leading-none whitespace-nowrap transition-colors cursor-pointer"
                                title="Reject spam/invalid report (auto-deletes in 24h)"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                Reject
                              </button>
                            )}

                            {(report.status === "RESOLVED" || report.status === "REJECTED") && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleDelete(report)}
                                className="inline-flex items-center justify-center gap-1 h-8 px-2.5 rounded-lg bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 text-xs font-medium leading-none whitespace-nowrap transition-colors cursor-pointer"
                                title="Delete immediately from DB and disk"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                Delete Now
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Photo Lightbox Modal */}
      {lightboxReport && (
        <div
          className="fixed inset-0 z-[10060] bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setLightboxReport(null)}
        >
          <div
            {...popupProps(lightboxReport.title)}
            className="bg-white rounded-2xl max-w-2xl w-full overflow-hidden shadow-2xl border border-slate-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">{lightboxReport.title}</h3>
                <p className="text-xs text-slate-500">
                  {lightboxReport.organization_name} &middot; {lightboxReport.reference_code}
                </p>
              </div>
              <ModalCloseButton onClick={() => setLightboxReport(null)} />
            </div>
            {lightboxReport.photo_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={lightboxReport.photo_url}
                alt={lightboxReport.title}
                className="w-full max-h-[60vh] object-contain bg-slate-950"
              />
            ) : (
              <div className="py-12 text-center text-slate-400 text-sm">{t("No photo attached")}</div>
            )}
            <div className="p-4 bg-slate-50 text-xs text-slate-700 space-y-1">
              <p>{lightboxReport.message}</p>
              <p className="text-slate-500">
                {t("Reported by")} <strong>{lightboxReport.reporter_name}</strong>
                {lightboxReport.reporter_contact ? ` (${lightboxReport.reporter_contact})` : ""}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Donor Contribution Modal */}
      {contributeTarget && (
        <div
          className="fixed inset-0 z-[10060] bg-slate-900/50 flex items-center justify-center p-4"
          onClick={() => setContributeTarget(null)}
        >
          <div
            {...popupProps(t("Contribute / Help Fix Issue"))}
            className="bg-white rounded-2xl max-w-md w-full overflow-hidden shadow-2xl border border-slate-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 bg-emerald-600 text-white flex items-center justify-between">
              <div>
                <h3 className="text-base font-extrabold text-white">{t("Contribute / Help Fix Issue")}</h3>
                <p className="text-xs text-emerald-100">{contributeTarget.organization_name}</p>
              </div>
              <ModalCloseButton
                tone="inverse"
                onClick={() => setContributeTarget(null)}
              />
            </div>
            <form onSubmit={handleSubmitContribution} className="p-5 space-y-4">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                <p className="font-bold text-slate-900">{contributeTarget.title}</p>
                <p className="text-slate-600 mt-1">{contributeTarget.message}</p>
              </div>
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                  {t("How would you like to help?")} *
                </label>
                <textarea
                  required
                  rows={3}
                  value={pledgeNote}
                  onChange={(e) => setPledgeNote(e.target.value)}
                  placeholder={t("e.g., {example}", {
                    example: t("I can supply 3 replacement wheelchairs next Monday and coordinate directly with the hospital admin."),
                  })}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setContributeTarget(null)}
                  className="btn btn-secondary btn-fit"
                >
                  {t("Cancel")}
                </button>
                <button
                  type="submit"
                  disabled={actionLoadingId === contributeTarget.id}
                  className="btn btn-primary btn-fit"
                >
                  {actionLoadingId === contributeTarget.id ? t("Sending...") : t("Confirm Support Offer")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Resolve & Auto-Delete TTL Modal */}
      {resolveTarget && (
        <div
          className="fixed inset-0 z-[10060] bg-slate-900/50 flex items-center justify-center p-4"
          onClick={() => setResolveTarget(null)}
        >
          <div
            {...popupProps("Mark Issue as Solved")}
            className="bg-white rounded-2xl max-w-md w-full overflow-hidden shadow-2xl border border-slate-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                <h3 className="text-base font-extrabold text-white">Mark Issue as Solved</h3>
              </div>
              <ModalCloseButton
                tone="inverse"
                onClick={() => setResolveTarget(null)}
              />
            </div>
            <div className="p-5 space-y-4">
              <p className="text-xs text-slate-600">
                To keep database &amp; image storage lightweight, resolved issues and their uploaded photos are automatically removed after the retention timeframe below:
              </p>
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                  Auto-Delete Photo &amp; Record After:
                </label>
                <select
                  value={retentionDays}
                  onChange={(e) => setRetentionDays(Number(e.target.value))}
                  className="form-select"
                >
                  <option value={7}>7 Days (Recommended)</option>
                  <option value={3}>3 Days</option>
                  <option value={1}>24 Hours</option>
                  <option value={0}>Delete Immediately Now</option>
                </select>
              </div>
              <div className="flex items-start gap-2 p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>
                  Once expired, both the database record and the photo file in <code>/app/media/issue_reports/</code> are permanently deleted.
                </span>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setResolveTarget(null)}
                  className="btn btn-secondary btn-fit"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={actionLoadingId === resolveTarget.id}
                  onClick={() => void handleConfirmResolve()}
                  className="btn btn-primary btn-fit"
                >
                  {actionLoadingId === resolveTarget.id ? "Updating..." : "Confirm Solved"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Report Issue Modal Triggered From Table Header */}
      <ReportIssueModal
        isOpen={isReportModalOpen}
        onClose={() => setIsReportModalOpen(false)}
        defaultOrganizationId={organizationId}
        onSubmitted={() => {
          void loadReports();
        }}
      />
    </div>
  );
}
