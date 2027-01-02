"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  DocumentUpload,
  getDocuments,
  getOrganizations,
  sortSectionsByName,
  Organization,
  processDocumentWithAI,
  statusColors,
  uploadDocument,
  isNetworkApiError,
} from "@/lib/api";
import DocumentUploadForm from "@/components/DocumentUploadForm";
import DocumentReviewModal from "@/components/DocumentReviewModal";
import ManualNeedEntryForm from "@/components/ManualNeedEntryForm";
import StandardLoader from "@/components/StandardLoader";
import LostConnectionState from "@/components/LostConnectionState";
import { useConnectionRecovery } from "@/lib/useNetworkStatus";
import { useAdminGuard } from "@/lib/useAuthGuard";
import { useAuth } from "@/lib/AuthContext";
import { Plus, FileText, FileCheck2 } from "lucide-react";

export default function DocumentsPage() {
  const router = useRouter();
  const { user } = useAuth();
  const { authorized, isLoading: authLoading } = useAdminGuard();
  const [documents, setDocuments] = useState<DocumentUpload[]>([]);
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [reviewing, setReviewing] = useState<DocumentUpload | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [networkError, setNetworkError] = useState(false);
  const [showManualForm, setShowManualForm] = useState(false);

  const loadDocuments = useCallback(async (showSpinner = true) => {
    if (showSpinner) {
      setLoading(true);
      setFetchError(null);
      setNetworkError(false);
    }
    try {
      const [docs, orgs] = await Promise.all([
        getDocuments(),
        getOrganizations(),
      ]);
      setDocuments(docs);
      setOrganizations(sortSectionsByName(orgs));
      setFetchError(null);
      setNetworkError(false);
    } catch (error) {
      if (isNetworkApiError(error)) {
        setNetworkError(true);
      }
      setFetchError(
        error instanceof Error
          ? error.message
          : "Failed to load documents. Please check your connection and try again.",
      );
      console.error("Failed to fetch documents:", error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!authorized) return;
    const t = setTimeout(() => {
      void loadDocuments(false);
    }, 0);
    return () => clearTimeout(t);
  }, [authorized, loadDocuments]);

  useConnectionRecovery(() => {
    if (authorized) {
      void loadDocuments(false);
    }
  });

  if (authLoading || !authorized) {
    return <StandardLoader />;
  }

  const handleUpload = async (file: File, orgId: number) => {
    setNotice(null);
    if (!user) {
      throw new Error("You must be signed in to upload documents.");
    }
    const uploaded = await uploadDocument(file, orgId, user.id);

    try {
      await processDocumentWithAI(uploaded.id);
    } finally {
      const docs = await getDocuments().catch(() => null);
      if (docs) setDocuments(docs);
    }
  };

  const organizationName = (id: number) =>
    organizations.find((org) => org.id === id)?.name ?? `Organization #${id}`;

  const handleApproved = (itemsCreated: number) => {
    if (!reviewing) return;
    setNotice(
      `${itemsCreated} ${itemsCreated === 1 ? "item was" : "items were"} added to ${organizationName(reviewing.organization)}.`,
    );
    setReviewing(null);
    void loadDocuments(false);
  };

  const statusLabels = {
    PENDING: "Pending Processing",
    PROCESSED: "Processed by AI",
    APPROVED: "Approved",
    FAILED: "Failed",
  };

  if (loading) return <StandardLoader />;

  return (
    <div className="admin-flat min-h-screen bg-slate-50 pb-8 font-sans">
      {/* Compact Enterprise Header */}
      <div className="bg-white border-b border-slate-200 px-5 sm:px-6 lg:px-8 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
            Document Processing
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Upload PDF documents for AI-powered needs extraction
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowManualForm(true)}
          className="h-9 px-3.5 bg-primary hover:bg-teal-700 text-white text-xs font-semibold leading-none whitespace-nowrap rounded-lg transition-colors inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5 shrink-0" />
          <span>Add Need Manually</span>
        </button>
      </div>

      {/* Manual Need Entry side panel */}
      {showManualForm && (
        <ManualNeedEntryForm
          onClose={() => setShowManualForm(false)}
          onSuccess={() => router.push("/needs")}
        />
      )}

      {reviewing && (
        <DocumentReviewModal
          document={reviewing}
          organizationName={organizationName(reviewing.organization)}
          onClose={() => setReviewing(null)}
          onApproved={handleApproved}
        />
      )}

      <div className="w-full px-5 sm:px-6 lg:px-8 py-5 grid gap-5 lg:grid-cols-12 items-start">
        {/* Upload Form + How it works */}
        <div className="lg:col-span-4 space-y-4">
          <DocumentUploadForm
            onUpload={handleUpload}
            organizations={organizations}
            canChooseOrganization={user?.role === "ADMIN"}
          />

          <div className="bg-teal-50 border border-teal-200/70 rounded-xl p-4">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-primary mb-2.5">
              How it works
            </h4>
            <ol className="space-y-2.5 text-xs text-slate-700">
              <li className="flex items-start gap-2.5">
                <span className="shrink-0 w-5 h-5 bg-white border border-teal-200/70 rounded-md flex items-center justify-center text-primary text-xs font-semibold">
                  1
                </span>
                <span>
                  Upload a PDF document containing your organization&apos;s needs
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="shrink-0 w-5 h-5 bg-white border border-teal-200/70 rounded-md flex items-center justify-center text-primary text-xs font-semibold">
                  2
                </span>
                <span>
                  Our AI analyzes and extracts items with quantities and priorities
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="shrink-0 w-5 h-5 bg-white border border-teal-200/70 rounded-md flex items-center justify-center text-primary text-xs font-semibold">
                  3
                </span>
                <span>
                  Review and approve the extracted data before adding to the system
                </span>
              </li>
            </ol>
          </div>
        </div>

        {/* Documents List */}
        <div className="lg:col-span-8">
          {notice && (
            <p
              role="status"
              className="mb-3 p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-sm text-emerald-800 font-medium"
            >
              {notice}
            </p>
          )}
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                Uploaded Documents
              </h3>
              <span className="text-xs text-slate-500 font-medium tabular-nums">
                {documents.length} files
              </span>
            </div>

            {networkError && documents.length === 0 ? (
              <LostConnectionState
                variant="section"
                onRetry={() => void loadDocuments(true)}
              />
            ) : fetchError ? (
              <div className="px-6 py-12 text-center">
                <p className="font-semibold text-gray-900">Unable to load documents</p>
                <p className="text-sm text-rose-600 mt-1">{fetchError}</p>
                <button
                  type="button"
                  onClick={() => void loadDocuments(true)}
                  className="mt-4 btn btn-primary"
                >
                  Retry
                </button>
              </div>
            ) : documents.length > 0 ? (
              <div className="divide-y divide-slate-100">
                {documents.map((doc) => (
                  <div
                    key={doc.id}
                    className="px-4 py-3 hover:bg-slate-50 transition-colors"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-8 h-8 bg-rose-50 border border-rose-200/70 rounded-lg flex items-center justify-center shrink-0">
                          <FileText className="w-4 h-4 text-rose-600" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs sm:text-sm font-semibold text-slate-900 truncate">
                            Document #{doc.id}
                          </p>
                          <p className="text-xs text-slate-500 tabular-nums">
                            {organizationName(doc.organization)} · Uploaded{" "}
                            {new Date(doc.uploaded_at).toLocaleDateString()}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`px-2 py-0.5 text-xs font-semibold rounded-md ${statusColors[doc.status]}`}
                        >
                          {statusLabels[doc.status]}
                        </span>

                        {doc.status === "PROCESSED" && (
                          <button
                            type="button"
                            onClick={() => {
                              setNotice(null);
                              setReviewing(doc);
                            }}
                            className="px-2.5 py-1 text-xs font-semibold text-primary bg-teal-50 border border-teal-200/70 rounded-lg hover:bg-teal-100 transition-colors cursor-pointer"
                          >
                            Review
                          </button>
                        )}

                        {doc.status === "APPROVED" && (
                          <button
                            type="button"
                            onClick={() => setReviewing(doc)}
                            className="px-2.5 py-1 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200/70 rounded-lg hover:bg-emerald-100 transition-colors cursor-pointer"
                          >
                            View Items
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="px-6 py-10 text-center">
                <FileCheck2 className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                <p className="text-sm font-semibold text-slate-800">
                  No documents uploaded yet
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  Upload a PDF to get started
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
