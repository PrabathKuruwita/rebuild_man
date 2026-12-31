"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/AuthContext";
import StandardLoader from "@/components/StandardLoader";
import PageHeader from "@/components/PageHeader";
import CommunityIssuesTable from "@/components/CommunityIssuesTable";

export default function AdminCommunityIssuesPage() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!authLoading && user?.role !== "ADMIN") {
      router.push("/");
    }
  }, [user, authLoading, router]);

  if (authLoading) {
    return <StandardLoader />;
  }

  if (user?.role !== "ADMIN") {
    return null;
  }

  return (
    <div className="admin-flat min-h-screen bg-slate-50 pb-8 font-sans">
      <PageHeader
        title="Community Issues"
        subtitle="Monitor, verify, and moderate community issue reports across all organizations"
      />

      <div className="w-full px-5 sm:px-6 lg:px-8 py-5">
        <CommunityIssuesTable roleView="ADMIN" />
      </div>
    </div>
  );
}
