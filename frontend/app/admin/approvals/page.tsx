"use client";

import { useState, useEffect } from "react";
import { useAuth } from "@/lib/AuthContext";
import {
  AdminApprovalRequest as ApprovalRequest,
  getAdminApprovals,
  approveOrgAdmin,
  rejectOrgAdmin,
  getApprovedOrgAdmins,
  getRejectedOrgAdmins,
  isNetworkApiError,
} from "@/lib/api";
import StandardLoader from "@/components/StandardLoader";
import LostConnectionState from "@/components/LostConnectionState";
import LoadErrorState from "@/components/LoadErrorState";
import SearchBar from "@/components/SearchBar";
import PageHeader from "@/components/PageHeader";
import { useConnectionRecovery } from "@/lib/useNetworkStatus";
import {
  FieldError,
  RequiredAsterisk,
  getFieldAriaProps,
  getFieldBorderClass,
} from "@/components/FormPrimitives";
import {
  Check,
  X,
  ChevronDown,
  Search,
  Filter,
  CheckCircle2,
  XCircle,
  ShieldCheck,
} from "lucide-react";
import { useEscapeKey } from "@/lib/useEscapeKey";
import { popupProps } from "@/lib/popup";

interface ConfirmationDialog {
  isOpen: boolean;
  type: "approve" | "reject" | null;
  userId: number | null;
  userName: string;
}

function sortByNewest(requests: ApprovalRequest[]): ApprovalRequest[] {
  return [...requests].sort((a, b) => {
    const dateA = a.approval_decided_at || a.approval_requested_at || "";
    const dateB = b.approval_decided_at || b.approval_requested_at || "";
    return new Date(dateB).getTime() - new Date(dateA).getTime();
  });
}

const ORG_TYPES = [
  { value: "ALL", label: "All Organization Types" },
  { value: "HOSPITAL", label: "Hospital" },
  { value: "CLINIC", label: "Clinic" },
  { value: "SCHOOL", label: "School" },
  { value: "NGO", label: "NGO" },
  { value: "CHARITY", label: "Charity" },
  { value: "GOVERNMENT", label: "Government" },
  { value: "OTHER", label: "Other" },
];

export default function ApprovalsPage() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<
    "pending" | "approved" | "rejected"
  >("pending");
  const [pendingRequests, setPendingRequests] = useState<ApprovalRequest[]>([]);
  const [approvedRequests, setApprovedRequests] = useState<ApprovalRequest[]>(
    [],
  );
  const [rejectedRequests, setRejectedRequests] = useState<ApprovalRequest[]>(
    [],
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [networkError, setNetworkError] = useState(false);
  const [retryTick, setRetryTick] = useState(0);
  const [rejectingId, setRejectingId] = useState<number | null>(null);
  const [rejectionReason, setRejectionReason] = useState("");
  const [rejectionError, setRejectionError] = useState("");
  const [expandedCardId, setExpandedCardId] = useState<number | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmationDialog>({
    isOpen: false,
    type: null,
    userId: null,
    userName: "",
  });
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedOrgType, setSelectedOrgType] = useState("ALL");

  const filterRequests = (requests: ApprovalRequest[]) => {
    return requests.filter((req) => {
      const fullName =
        `${req.first_name || ""} ${req.last_name || ""}`.toLowerCase();
      const username = (req.username || "").toLowerCase();
      const orgName = (req.organization_name || "").toLowerCase();
      const query = searchQuery.toLowerCase();

      const matchesSearch =
        fullName.includes(query) ||
        username.includes(query) ||
        orgName.includes(query);

      const matchesOrgType =
        selectedOrgType === "ALL" ||
        (req.organization_type || "")
          .toUpperCase()
          .includes(selectedOrgType.toUpperCase());

      return matchesSearch && matchesOrgType;
    });
  };

  const nothingLoaded =
    pendingRequests.length + approvedRequests.length + rejectedRequests.length === 0;
  const filteredPending = filterRequests(pendingRequests);
  const filteredApproved = filterRequests(approvedRequests);
  const filteredRejected = filterRequests(rejectedRequests);

  useEffect(() => {
    let cancelled = false;

    const loadAllApprovals = async () => {
      try {
        setLoading(true);
        setError("");
        setNetworkError(false);
        const [pending, approved, rejected] = await Promise.all([
          getAdminApprovals(),
          getApprovedOrgAdmins(),
          getRejectedOrgAdmins(),
        ]);

        if (cancelled) return;

        setPendingRequests(sortByNewest(pending));
        setApprovedRequests(sortByNewest(approved));
        setRejectedRequests(sortByNewest(rejected));
      } catch (err: unknown) {
        if (!cancelled) {
          if (isNetworkApiError(err)) {
            setNetworkError(true);
          } else {
            setError("Failed to load approval requests");
          }
          console.error(err);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    void loadAllApprovals();

    return () => {
      cancelled = true;
    };
  }, [retryTick]);

  useConnectionRecovery(() => {
    setRetryTick((t) => t + 1);
  });

  const handleApprove = async (id: number) => {
    const request = pendingRequests.find((r) => r.id === id);
    if (!request) return;

    setConfirmDialog({
      isOpen: true,
      type: "approve",
      userId: id,
      userName: `${request.first_name} ${request.last_name}`,
    });
  };

  const handleApproveConfirm = async () => {
    if (!confirmDialog.userId) return;

    try {
      const result = await approveOrgAdmin(confirmDialog.userId);
      setPendingRequests((current) =>
        current.filter((r) => r.id !== confirmDialog.userId),
      );
      const approvedUser = result.user;
      if (approvedUser) {
        setApprovedRequests((current) => [...current, approvedUser]);
      }
      setConfirmDialog({
        isOpen: false,
        type: null,
        userId: null,
        userName: "",
      });
      setError("");
      setNotice("Admin approved successfully!");
    } catch (err: unknown) {
      setNotice("");
      setError(err instanceof Error ? err.message : "Failed to approve");
      setConfirmDialog({
        isOpen: false,
        type: null,
        userId: null,
        userName: "",
      });
    }
  };

  const handleReject = async (id: number) => {
    const request = pendingRequests.find((r) => r.id === id);
    if (!request) return;

    setRejectionError("");
    setRejectingId(id);
  };

  const handleRejectConfirm = async () => {
    if (!rejectionReason.trim()) {
      setRejectionError("Rejection reason is required.");
      return;
    }
    setRejectionError("");

    const request = pendingRequests.find((r) => r.id === rejectingId);
    if (!request) return;

    setConfirmDialog({
      isOpen: true,
      type: "reject",
      userId: rejectingId,
      userName: `${request.first_name} ${request.last_name}`,
    });
  };

  const handleRejectConfirmationAccept = async () => {
    if (!confirmDialog.userId) return;

    try {
      const result = await rejectOrgAdmin(
        confirmDialog.userId,
        rejectionReason,
      );
      setPendingRequests((current) =>
        current.filter((r) => r.id !== confirmDialog.userId),
      );
      const rejectedUser = result.user;
      if (rejectedUser) {
        setRejectedRequests((current) => [...current, rejectedUser]);
      }
      setRejectingId(null);
      setRejectionReason("");
      setConfirmDialog({
        isOpen: false,
        type: null,
        userId: null,
        userName: "",
      });
      setError("");
      setNotice("Request rejected successfully!");
    } catch (err: unknown) {
      setNotice("");
      setError(err instanceof Error ? err.message : "Failed to reject");
      setConfirmDialog({
        isOpen: false,
        type: null,
        userId: null,
        userName: "",
      });
      setRejectingId(null);
      setRejectionReason("");
    }
  };

  const handleConfirmCancel = () => {
    setConfirmDialog({ isOpen: false, type: null, userId: null, userName: "" });
  };

  useEscapeKey(confirmDialog.isOpen, handleConfirmCancel);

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
        title="Organization Admin Approvals"
        subtitle="Review and approve organization admins"
      />

      <div className="w-full px-5 sm:px-6 lg:px-8 py-5">
        {notice && (
          <div
            role="status"
            className="mb-4 bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-3 rounded-lg text-sm font-medium"
          >
            {notice}
          </div>
        )}
        {error && !nothingLoaded && (
          <div className="mb-4 bg-rose-50 border border-rose-200 text-rose-700 px-4 py-3 rounded-lg text-xs font-medium">
            {error}
          </div>
        )}

        {/* Tab Navigation */}
        <div className="mb-5 border-b border-slate-200 bg-white rounded-t-xl px-4">
          <div className="flex gap-6 overflow-x-auto">
            <button
              type="button"
              onClick={() => setActiveTab("pending")}
              className={`px-1 py-3.5 font-semibold text-xs sm:text-sm border-b-2 whitespace-nowrap transition-colors cursor-pointer ${
                activeTab === "pending"
                  ? "border-primary text-primary"
                  : "border-transparent text-slate-500 hover:text-slate-800 hover:border-slate-300"
              }`}
            >
              Pending ({pendingRequests.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("approved")}
              className={`px-1 py-3.5 font-semibold text-xs sm:text-sm border-b-2 whitespace-nowrap transition-colors cursor-pointer ${
                activeTab === "approved"
                  ? "border-primary text-primary"
                  : "border-transparent text-slate-500 hover:text-slate-800 hover:border-slate-300"
              }`}
            >
              Approved ({approvedRequests.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("rejected")}
              className={`px-1 py-3.5 font-semibold text-xs sm:text-sm border-b-2 whitespace-nowrap transition-colors cursor-pointer ${
                activeTab === "rejected"
                  ? "border-primary text-primary"
                  : "border-transparent text-slate-500 hover:text-slate-800 hover:border-slate-300"
              }`}
            >
              Rejected ({rejectedRequests.length})
            </button>
          </div>
        </div>

        {loading ? (
          <StandardLoader variant="section" />
        ) : networkError ? (
          <LostConnectionState
            variant="section"
            onRetry={() => setRetryTick((t) => t + 1)}
          />
        ) : error && nothingLoaded ? (
          <LoadErrorState
            variant="section"
            message={error}
            onRetry={() => setRetryTick((t) => t + 1)}
          />
        ) : (
          <>
            {/* Search and Filters */}
            <div className="bg-white rounded-xl p-3 mb-5 border border-slate-200 flex flex-col md:flex-row gap-3 items-center justify-between">
              <SearchBar
                value={searchQuery}
                onChange={setSearchQuery}
                placeholder="Search by organization admin name or organization name..."
                containerClassName="flex-1"
              />

              <div className="relative w-full md:w-64 shrink-0">
                <span className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none text-slate-400">
                  <Filter className="w-4 h-4" />
                </span>
                <select
                  value={selectedOrgType}
                  onChange={(e) => setSelectedOrgType(e.target.value)}
                  className="form-select pl-9 pr-10"
                >
                  {ORG_TYPES.map((type) => (
                    <option key={type.value} value={type.value}>
                      {type.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Pending Requests Tab */}
            {activeTab === "pending" && (
              <div>
                {pendingRequests.length === 0 ? (
                  <div className="text-center py-16 bg-white rounded-2xl border border-dashed border-slate-200 flex flex-col items-center justify-center p-6 shadow-xs">
                    <div className="w-12 h-12 bg-emerald-50 text-emerald-600 rounded-full flex items-center justify-center mb-3">
                      <CheckCircle2 size={24} />
                    </div>
                    <p className="text-base font-bold text-slate-800">
                      No Pending Approval Requests
                    </p>
                    <p className="text-xs sm:text-sm text-slate-500 mt-1 max-w-sm">
                      All organization administrator applications have been
                      processed.
                    </p>
                  </div>
                ) : filteredPending.length === 0 ? (
                  <div className="text-center py-16 bg-white rounded-2xl border border-dashed border-slate-200 flex flex-col items-center justify-center p-6 shadow-xs">
                    <div className="w-12 h-12 bg-slate-50 text-slate-400 rounded-full flex items-center justify-center mb-3">
                      <Search size={24} />
                    </div>
                    <p className="text-base font-bold text-slate-800">
                      No Matching Pending Requests
                    </p>
                    <p className="text-xs sm:text-sm text-slate-500 mt-1 max-w-sm">
                      Try changing your search query or organization type
                      filter.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {filteredPending.map((req) => (
                      <RequestCard
                        key={req.id}
                        req={req}
                        isPending={true}
                        isExpanded={expandedCardId === req.id}
                        onToggleExpand={() =>
                          setExpandedCardId(
                            expandedCardId === req.id ? null : req.id,
                          )
                        }
                        rejectingId={rejectingId}
                        rejectionReason={rejectionReason}
                        rejectionError={rejectionError}
                        onApprove={handleApprove}
                        onRejectStart={() => handleReject(req.id)}
                        onRejectCancel={() => {
                          setRejectingId(null);
                          setRejectionReason("");
                          setRejectionError("");
                        }}
                        onRejectSubmit={handleRejectConfirm}
                        onReasonChange={(reason) => {
                          setRejectionReason(reason);
                          if (rejectionError) {
                            setRejectionError(
                              reason.trim()
                                ? ""
                                : "Rejection reason is required.",
                            );
                          }
                        }}
                        onReasonBlur={() => {
                          if (!rejectionReason.trim()) {
                            setRejectionError("Rejection reason is required.");
                          }
                        }}
                      />
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Approved Requests Tab */}
            {activeTab === "approved" && (
              <div>
                {approvedRequests.length === 0 ? (
                  <div className="text-center py-16 bg-white rounded-2xl border border-dashed border-slate-200 flex flex-col items-center justify-center p-6 shadow-xs">
                    <div className="w-12 h-12 bg-slate-50 text-slate-400 rounded-full flex items-center justify-center mb-3">
                      <ShieldCheck size={24} />
                    </div>
                    <p className="text-base font-bold text-slate-800">
                      No Approved Requests
                    </p>
                    <p className="text-xs sm:text-sm text-slate-500 mt-1 max-w-sm">
                      Approved organization administrator accounts will appear
                      here.
                    </p>
                  </div>
                ) : filteredApproved.length === 0 ? (
                  <div className="text-center py-16 bg-white rounded-2xl border border-dashed border-slate-200 flex flex-col items-center justify-center p-6 shadow-xs">
                    <div className="w-12 h-12 bg-slate-50 text-slate-400 rounded-full flex items-center justify-center mb-3">
                      <Search size={24} />
                    </div>
                    <p className="text-base font-bold text-slate-800">
                      No Matching Approved Requests
                    </p>
                    <p className="text-xs sm:text-sm text-slate-500 mt-1 max-w-sm">
                      Try changing your search query or organization type
                      filter.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {filteredApproved.map((req) => (
                      <RequestCard
                        key={req.id}
                        req={req}
                        isPending={false}
                        isExpanded={expandedCardId === req.id}
                        onToggleExpand={() =>
                          setExpandedCardId(
                            expandedCardId === req.id ? null : req.id,
                          )
                        }
                      />
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Rejected Requests Tab */}
            {activeTab === "rejected" && (
              <div>
                {rejectedRequests.length === 0 ? (
                  <div className="text-center py-16 bg-white rounded-2xl border border-dashed border-slate-200 flex flex-col items-center justify-center p-6 shadow-xs">
                    <div className="w-12 h-12 bg-slate-50 text-slate-400 rounded-full flex items-center justify-center mb-3">
                      <XCircle size={24} />
                    </div>
                    <p className="text-base font-bold text-slate-800">
                      No Rejected Requests
                    </p>
                    <p className="text-xs sm:text-sm text-slate-500 mt-1 max-w-sm">
                      No organization registration requests have been rejected.
                    </p>
                  </div>
                ) : filteredRejected.length === 0 ? (
                  <div className="text-center py-16 bg-white rounded-2xl border border-dashed border-slate-200 flex flex-col items-center justify-center p-6 shadow-xs">
                    <div className="w-12 h-12 bg-slate-50 text-slate-400 rounded-full flex items-center justify-center mb-3">
                      <Search size={24} />
                    </div>
                    <p className="text-base font-bold text-slate-800">
                      No Matching Rejected Requests
                    </p>
                    <p className="text-xs sm:text-sm text-slate-500 mt-1 max-w-sm">
                      Try changing your search query or organization type
                      filter.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {filteredRejected.map((req) => (
                      <RequestCard
                        key={req.id}
                        req={req}
                        isPending={false}
                        isExpanded={expandedCardId === req.id}
                        onToggleExpand={() =>
                          setExpandedCardId(
                            expandedCardId === req.id ? null : req.id,
                          )
                        }
                        showReason={true}
                      />
                    ))}
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {/* Confirmation Modal */}
        {confirmDialog.isOpen && (
          <div className="fixed inset-0 bg-slate-900/50 flex items-center justify-center z-[1100]">
            <div {...popupProps("Confirm decision")} className="bg-white rounded-2xl shadow-2xl p-6 max-w-md mx-4 transform transition-all">
              <h2 className="text-xl font-bold text-gray-900 mb-4">
                {confirmDialog.type === "approve"
                  ? "Confirm Approval"
                  : "Confirm Rejection"}
              </h2>
              <p className="text-gray-700 mb-8 text-base leading-relaxed">
                {confirmDialog.type === "approve"
                  ? `Do you want to approve ${confirmDialog.userName} as an Organization Administrator?`
                  : `Do you want to reject ${confirmDialog.userName}'s application?`}
              </p>
              <div className="flex gap-3">
                <button
                  onClick={() => {
                    if (confirmDialog.type === "approve") {
                      handleApproveConfirm();
                    } else {
                      handleRejectConfirmationAccept();
                    }
                  }}
                  className={`btn btn-fit flex-1 ${
                    confirmDialog.type === "approve" ? "btn-primary" : "btn-delete"
                  }`}
                >
                  Yes, {confirmDialog.type === "approve" ? "Approve" : "Reject"}
                </button>
                <button
                  onClick={handleConfirmCancel}
                  className="btn btn-secondary btn-fit flex-1"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// Request Card Component
interface RequestCardProps {
  req: ApprovalRequest;
  isPending: boolean;
  isExpanded?: boolean;
  onToggleExpand?: () => void;
  rejectingId?: number | null;
  rejectionReason?: string;
  rejectionError?: string;
  onApprove?: (id: number) => void;
  onRejectStart?: () => void;
  onRejectCancel?: () => void;
  onRejectSubmit?: () => void;
  onReasonChange?: (reason: string) => void;
  onReasonBlur?: () => void;
  showReason?: boolean;
}

function RequestCard({
  req,
  isPending,
  isExpanded = true,
  onToggleExpand,
  rejectingId,
  rejectionReason,
  rejectionError,
  onApprove,
  onRejectStart,
  onRejectCancel,
  onRejectSubmit,
  onReasonChange,
  onReasonBlur,
  showReason = false,
}: RequestCardProps) {
  return (
    <div className="card-container overflow-hidden">
      <div className="flex items-start justify-between mb-4 gap-2.5 sm:gap-4">
        <div className="flex-1 min-w-0">
          <h3
            className="text-base sm:text-lg font-bold text-gray-900 truncate"
            title={`${req.first_name} ${req.last_name}`}
          >
            {req.first_name} {req.last_name}
          </h3>
          <p
            className="text-xs sm:text-sm text-gray-600 truncate mt-0.5"
            title={req.email}
          >
            {req.email}
          </p>
          <p className="text-xs text-gray-400 mt-0.5 truncate font-medium">
            @{req.username}
          </p>
        </div>
        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0 ml-1">
          <span
            className={`px-2.5 py-1 rounded-full text-xs font-bold uppercase tracking-wider shrink-0 border ${
              req.approval_status === "PENDING"
                ? "bg-amber-50 text-amber-800 border-amber-200"
                : req.approval_status === "APPROVED"
                  ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                  : "bg-rose-50 text-rose-800 border-rose-200"
            }`}
          >
            {req.approval_status}
          </span>
          <button
            onClick={onToggleExpand}
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors shrink-0 cursor-pointer touch-manipulation"
            title={isExpanded ? "Collapse" : "Expand"}
            aria-label={isExpanded ? "Collapse" : "Expand"}
          >
            <ChevronDown
              size={18}
              className={`transition-transform duration-200 ${
                isExpanded ? "rotate-180" : ""
              }`}
            />
          </button>
        </div>
      </div>

      {isExpanded && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6 pb-6 border-b border-gray-200">
            <div>
              <label className="form-label mb-1">Organization Name</label>
              <p className="text-gray-900">{req.organization_name}</p>
            </div>
            <div>
              <label className="form-label mb-1">Organization Type</label>
              <p className="text-gray-900">{req.organization_type}</p>
            </div>
            <div>
              <label className="form-label mb-1">Phone</label>
              <p className="text-gray-900">{req.phone_number || "N/A"}</p>
            </div>
            {req.approval_requested_at && (
              <div>
                <label className="form-label mb-1">Requested On</label>
                <p className="text-gray-900">
                  {new Date(req.approval_requested_at).toLocaleDateString(
                    "en-US",
                    {
                      year: "numeric",
                      month: "short",
                      day: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    },
                  )}
                </p>
              </div>
            )}
            {req.approval_decided_at && (
              <div>
                <label className="form-label mb-1">Decided On</label>
                <p className="text-gray-900">
                  {new Date(req.approval_decided_at).toLocaleDateString(
                    "en-US",
                    {
                      year: "numeric",
                      month: "short",
                      day: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    },
                  )}
                </p>
              </div>
            )}
            {req.approval_decided_by_username && (
              <div>
                <label className="form-label mb-1">Decided By</label>
                <p className="text-gray-900">
                  {req.approval_decided_by_username === "admin" ||
                  req.approval_decided_by_username === "system_admin"
                    ? "System Admin"
                    : req.approval_decided_by_username}
                </p>
              </div>
            )}
          </div>

          {isPending && rejectingId !== req.id ? (
            <div className="flex gap-3">
              <button
                onClick={() => onApprove && onApprove(req.id)}
                className="btn btn-success flex-1"
              >
                <Check size={18} />
                Approve
              </button>
              <button
                onClick={() => onRejectStart && onRejectStart()}
                className="btn btn-danger flex-1"
              >
                <X size={18} />
                Reject
              </button>
            </div>
          ) : isPending && rejectingId === req.id ? (
            <div className="space-y-3">
              <div>
                <label
                  htmlFor={`reject-reason-${req.id}`}
                  className="block text-sm font-medium text-gray-700 mb-1"
                >
                  Rejection Reason
                  <RequiredAsterisk />
                </label>
                <textarea
                  id={`reject-reason-${req.id}`}
                  value={rejectionReason}
                  {...getFieldAriaProps(
                    rejectionError,
                    `reject-reason-error-${req.id}`,
                    true,
                  )}
                  onChange={(e) =>
                    onReasonChange && onReasonChange(e.target.value)
                  }
                  onBlur={() => onReasonBlur && onReasonBlur()}
                  placeholder="Reason for rejection..."
                  rows={3}
                  className={`form-input w-full resize-none ${getFieldBorderClass(
                    rejectionError,
                    "",
                  )}`}
                />
                <FieldError
                  id={`reject-reason-error-${req.id}`}
                  error={rejectionError}
                />
              </div>
              <div className="flex gap-3">
                <button
                  onClick={() => onRejectSubmit && onRejectSubmit()}
                  className="btn btn-danger flex-1"
                >
                  Confirm Rejection
                </button>
                <button
                  onClick={() => onRejectCancel && onRejectCancel()}
                  className="btn btn-secondary flex-1"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : null}

          {showReason &&
            req.approval_status === "REJECTED" &&
            req.rejection_reason && (
              <div className="bg-red-50 border border-red-200 p-3 rounded">
                <p className="text-sm text-red-800">
                  <strong>Rejection Reason:</strong> {req.rejection_reason}
                </p>
              </div>
            )}
        </>
      )}
    </div>
  );
}
