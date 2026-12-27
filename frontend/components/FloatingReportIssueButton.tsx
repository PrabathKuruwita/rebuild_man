"use client";

import { useState } from "react";
import { Camera } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import { useNetworkStatus } from "@/lib/useNetworkStatus";
import ReportIssueModal from "./ReportIssueModal";

export default function FloatingReportIssueButton() {
  const { user } = useAuth();
  const { isOffline } = useNetworkStatus();
  const [isOpen, setIsOpen] = useState(false);

  // Hide on system admin / org admin dashboards since they have dedicated management panels
  const isStaff = user?.role === "ADMIN" || user?.role === "ORG_ADMIN";
  if (isStaff) return null;

  return (
    <>
      <button
        type="button"
        disabled={isOffline}
        aria-disabled={isOffline}
        onClick={() => {
          if (isOffline) return;
          setIsOpen(true);
        }}
        className="fixed bottom-14 sm:bottom-16 right-5 z-[1040] inline-flex items-center justify-center gap-2 h-11 px-4 rounded-full bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold text-xs sm:text-sm leading-none shadow-lg shadow-emerald-900/30 border border-emerald-400/40 transition-all hover:scale-105 active:scale-95 disabled:hover:scale-100 cursor-pointer whitespace-nowrap"
        aria-label="Report Organization Issue"
        title={
          isOffline
            ? "Unavailable while offline"
            : "Spot something that needs fixing? Snap a photo & alert the organization"
        }
      >
        <Camera className="w-4 h-4 shrink-0" />
        <span>Report Organization Issue</span>
      </button>

      <ReportIssueModal isOpen={isOpen} onClose={() => setIsOpen(false)} />
    </>
  );
}
