"use client";

import { useState } from "react";
import { Camera } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import ReportIssueModal from "./ReportIssueModal";

export default function FloatingReportIssueButton() {
  const { user } = useAuth();
  const [isOpen, setIsOpen] = useState(false);

  // Hide on system admin / org admin dashboards since they have dedicated management panels
  const isStaff = user?.role === "ADMIN" || user?.role === "ORG_ADMIN";
  if (isStaff) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className="fixed bottom-14 sm:bottom-16 right-5 z-[1040] inline-flex items-center gap-2 px-4 py-3 rounded-full bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white font-bold text-xs sm:text-sm shadow-lg shadow-emerald-900/30 border border-emerald-400/40 transition-all hover:scale-105 active:scale-95 cursor-pointer whitespace-nowrap"
        aria-label="Report Organization Issue"
        title="Spot something that needs fixing? Snap a photo & alert the organization"
      >
        <Camera className="w-4 h-4 shrink-0" />
        <span>Report Organization Issue</span>
      </button>

      <ReportIssueModal isOpen={isOpen} onClose={() => setIsOpen(false)} />
    </>
  );
}
