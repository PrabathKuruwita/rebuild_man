"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Building2, Plus } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import { Organization, getOrganizations, isNetworkApiError } from "@/lib/api";
import { useConnectionRecovery } from "@/lib/useNetworkStatus";
import StandardLoader from "@/components/StandardLoader";
import LostConnectionState from "@/components/LostConnectionState";
import PageHeader from "@/components/PageHeader";
import CommunityIssuesTable from "@/components/CommunityIssuesTable";

export default function OrgAdminCommunityIssuesPage() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const [organization, setOrganization] = useState<Organization | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [networkError, setNetworkError] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!authLoading && user?.role !== "ORG_ADMIN") {
      router.push("/");
    }
  }, [user, authLoading, router]);

  const fetchOrganization = useCallback(async () => {
    if (!user || user.role !== "ORG_ADMIN") return;

    setIsLoading(true);
    setError("");
    setNetworkError(false);

    try {
      const orgs = await getOrganizations();
      if (orgs.length === 0) {
        setOrganization(null);
        return;
      }

      const userOrgId = (user as unknown as { organization?: number })?.organization;
      const myOrg = userOrgId
        ? orgs.find((o) => o.id === userOrgId) || orgs[0]
        : orgs[0];
      setOrganization(myOrg);
    } catch (err) {
      if (isNetworkApiError(err)) {
        setNetworkError(true);
      } else {
        setError(
          err instanceof Error
            ? err.message
            : "Failed to load organization details.",
        );
      }
    } finally {
      setIsLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (!authLoading && user?.role === "ORG_ADMIN") {
      queueMicrotask(() => {
        void fetchOrganization();
      });
    }
  }, [authLoading, user, fetchOrganization]);

  useConnectionRecovery(() => {
    if (user?.role === "ORG_ADMIN") {
      void fetchOrganization();
    }
  });

  if (authLoading || isLoading) {
    return <StandardLoader />;
  }

  if (networkError && !organization) {
    return (
      <LostConnectionState
        variant="page"
        onRetry={() => void fetchOrganization()}
      />
    );
  }

  if (user?.role !== "ORG_ADMIN") {
    return null;
  }

  return (
    <div className="admin-flat min-h-screen bg-slate-50 pb-8 font-sans">
      <PageHeader
        title="Community Issues"
        subtitle={
          organization
            ? `Review, verify, and resolve community reports for ${organization.name}`
            : "Review, verify, and resolve issues reported by visitors and donors"
        }
      />

      <div className="w-full px-5 sm:px-6 lg:px-8 py-5 space-y-5">
        {error && (
          <div className="bg-rose-50 border border-rose-200 text-rose-700 rounded-lg px-4 py-3 text-xs font-medium flex items-center justify-between gap-3">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => void fetchOrganization()}
              className="inline-flex items-center justify-center h-8 px-3 rounded-lg bg-white border border-rose-200 text-rose-700 text-xs font-semibold leading-none whitespace-nowrap hover:bg-rose-50 transition-colors cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}

        {organization ? (
          <CommunityIssuesTable
            roleView="ORG_ADMIN"
            organizationId={organization.id}
            title={`${organization.name} — Reported Community Issues`}
          />
        ) : (
          !error && (
            <div className="bg-white rounded-xl border border-slate-200 p-10 text-center">
              <div className="w-12 h-12 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-center mx-auto mb-3 text-slate-400">
                <Building2 className="w-6 h-6" />
              </div>
              <h2 className="text-sm font-semibold text-slate-900 mb-1">
                No Organization Found
              </h2>
              <p className="text-xs text-slate-500 mb-5">
                Register an organization first to start tracking community issue reports.
              </p>
              <Link
                href="/organizations/new"
                className="inline-flex items-center justify-center gap-1.5 h-9 px-4 bg-primary text-white text-xs font-semibold leading-none whitespace-nowrap rounded-lg hover:bg-teal-700 transition-colors"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <span>Add Organization</span>
              </Link>
            </div>
          )
        )}
      </div>
    </div>
  );
}
