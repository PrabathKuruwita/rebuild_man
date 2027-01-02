"use client";

import { useState } from "react";
import { Camera } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import { useNetworkStatus } from "@/lib/useNetworkStatus";
import ReportIssueModal from "./ReportIssueModal";
import { useT } from "@/lib/i18n";

export default function FloatingReportIssueButton() {
  const t = useT();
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
        className="group fixed bottom-5 right-5 z-[1040] inline-flex items-center justify-center h-11 min-w-[44px] px-3 sm:hover:px-4 sm:focus-visible:px-4 rounded-full bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 disabled:opacity-50 disabled:cursor-not-allowed disabled:sm:hover:px-3 text-white font-bold text-xs sm:text-sm leading-none shadow-lg shadow-emerald-900/30 border border-emerald-400/40 transition-all duration-200 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 focus-visible:ring-offset-2 cursor-pointer whitespace-nowrap"
        aria-label={t("Report Organization Issue")}
        title={
          isOffline
            ? t("Unavailable while offline")
            : t("Report Organization Issue — Spot something that needs fixing?")
        }
      >
        <Camera className="w-4 h-4 shrink-0" />
        <span
          className={`max-w-0 overflow-hidden opacity-0 py-1 leading-normal transition-all duration-200 ease-out whitespace-nowrap ${
            !isOffline
              ? "sm:group-hover:max-w-[240px] sm:group-hover:opacity-100 sm:group-hover:ml-2 sm:group-focus-visible:max-w-[240px] sm:group-focus-visible:opacity-100 sm:group-focus-visible:ml-2"
              : ""
          }`}
        >
          {t("Report Organization Issue")}
        </span>
      </button>

      <ReportIssueModal isOpen={isOpen} onClose={() => setIsOpen(false)} />
    </>
  );
}
