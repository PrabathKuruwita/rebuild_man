"use client";

import { useState } from "react";
import { useAuth } from "@/lib/AuthContext";
import {
  NeedItem,
  priorityColors,
  priorityLabels,
  unitLabels,
} from "@/lib/api";
import DonateModal from "./LazyDonateModal";
import NeedDetailsModal from "./NeedDetailsModal";
import { Heart, LogIn, ArrowRight, Pencil, Trash2 } from "lucide-react";
import Link from "next/link";
import "./NeedCard.css";
import { useT } from "@/lib/i18n";

interface NeedCardProps {
  need: NeedItem;
  showSection?: boolean;
  sectionName?: string;
  organizationName?: string;
  onDonationSuccess?: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
}

export default function NeedCard({
  need,
  sectionName,
  organizationName,
  onDonationSuccess,
  onEdit,
  onDelete,
}: NeedCardProps) {
  const t = useT();
  const { user } = useAuth();
  const [isDonateModalOpen, setIsDonateModalOpen] = useState(false);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);

  const progress =
    need.quantity_required > 0
      ? Math.min(((need.quantity_received || 0) / need.quantity_required) * 100, 100)
      : 0;

  const remaining = need.quantity_required - need.quantity_confirmed;

  const handleDonationSuccess = () => {
    onDonationSuccess?.();
  };

  return (
    <>
      <div
        onClick={() => setIsDetailModalOpen(true)}
        className="bg-white rounded-xl border border-slate-200 hover:border-slate-300 p-3.5 transition-colors overflow-hidden cursor-pointer group flex flex-col justify-between"
      >
        <div>
          <div className="flex items-start justify-between gap-2.5 mb-2">
            <div className="flex-1 min-w-0">
              <h3
                className="text-sm font-semibold text-slate-900 group-hover:text-primary transition-colors break-words line-clamp-2 leading-snug"
                title={need.name}
              >
                {need.name}
              </h3>
              {(organizationName || need.section_detail?.organization_name) && (
                <p
                  className="text-xs text-slate-600 font-medium mt-0.5 truncate"
                  title={`${organizationName || need.section_detail?.organization_name || ""}${(sectionName || need.section_detail?.name) ? ` • ${sectionName || need.section_detail?.name}` : ""}`}
                >
                  {organizationName || need.section_detail?.organization_name}
                  {(sectionName || need.section_detail?.name) && (
                    <span className="text-slate-400 font-normal">
                      {` • ${sectionName || need.section_detail?.name}`}
                    </span>
                  )}
                </p>
              )}
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <span
                className={`px-2 py-0.5 text-xs font-semibold rounded-md border shrink-0 ${priorityColors[need.priority]}`}
              >
                {t(priorityLabels[need.priority])}
              </span>
              {onEdit && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onEdit();
                  }}
                  className="p-1 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
                  title="Edit"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
              )}
              {onDelete && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDelete();
                  }}
                  className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors cursor-pointer"
                  title="Delete"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {need.description && (
            <p
              className="text-xs text-slate-600 mb-2.5 line-clamp-2 break-words"
              title={need.description}
            >
              {need.description}
            </p>
          )}
        </div>

        <div>
          {/* Progress Bar */}
          <div className="mb-2.5">
            <div className="flex justify-between text-xs mb-1">
              <span className="text-slate-500">{t("Fulfillment Progress")}</span>
              <span className="font-semibold text-slate-900 tabular-nums">
                {progress.toFixed(0)}%
              </span>
            </div>
            <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
              <div
                className={`need-card__progress-fill ${
                  progress >= 100
                    ? "need-card__progress-fill--complete"
                    : progress >= 75
                      ? "need-card__progress-fill--75to100"
                      : progress >= 50
                        ? "need-card__progress-fill--50to75"
                        : progress >= 25
                          ? "need-card__progress-fill--25to50"
                          : "need-card__progress-fill--0to25"
                }`}
                data-progress={Math.round(progress)}
              />
            </div>
          </div>

          {/* Quantities */}
          <div className="flex justify-between items-center text-xs mb-2.5 tabular-nums gap-2">
            <div className="truncate">
              <span className="text-slate-500">{t("Confirmed:")} </span>
              <span className="font-semibold text-emerald-700">
                {need.quantity_confirmed} {t(unitLabels[need.unit])}
              </span>
              <span className="text-xs text-slate-400 ml-1">
                {t("({n} rcvd)", { n: need.quantity_received })}
              </span>
            </div>
            <div className="shrink-0">
              <span className="text-slate-500">{t("Left:")} </span>
              <span
                className={`font-semibold ${
                  remaining > 0 ? "text-rose-700" : "text-emerald-700"
                }`}
              >
                {remaining > 0 ? remaining : 0} {t(unitLabels[need.unit])}
              </span>
            </div>
          </div>

          {/* Donate Button - Hide for ADMIN and ORG_ADMIN users */}
          {remaining > 0 &&
            user?.role !== "ADMIN" &&
            user?.role !== "ORG_ADMIN" && (
              <div className="pt-2.5 border-t border-slate-100">
                {user ? (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setIsDonateModalOpen(true);
                    }}
                    className="w-full h-9 px-3 bg-primary text-white rounded-lg hover:bg-teal-700 transition-colors font-semibold text-xs leading-none whitespace-nowrap inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Heart className="w-3.5 h-3.5 shrink-0" />
                    {t("Donate")}
                  </button>
                ) : (
                  <Link
                    href="/login"
                    onClick={(e) => e.stopPropagation()}
                    className="w-full h-9 px-3 bg-slate-700 text-white rounded-lg hover:bg-slate-800 transition-colors font-semibold text-xs leading-none whitespace-nowrap inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <LogIn className="w-3.5 h-3.5 shrink-0" />
                    {t("Sign in to Donate")}
                  </Link>
                )}
                <div className="mt-3 flex items-center justify-end text-xs text-slate-400 group-hover:text-primary font-medium transition-colors">
                  <span className="inline-flex items-center gap-1">
                    {t("View full details")}
                    <ArrowRight className="w-3 h-3" />
                  </span>
                </div>
              </div>
            )}
          {remaining <= 0 && (
            <div className="pt-2.5 border-t border-slate-100">
              <div className="w-full h-9 px-3 bg-emerald-50 text-emerald-700 border border-emerald-200/70 rounded-lg text-center font-semibold text-xs inline-flex items-center justify-center">
                {t("Requirement Fulfilled")}
              </div>
              <div className="mt-3 flex items-center justify-end text-xs text-slate-400 group-hover:text-primary font-medium transition-colors">
                <span className="inline-flex items-center gap-1">
                  {t("View full details")}
                  <ArrowRight className="w-3 h-3" />
                </span>
              </div>
            </div>
          )}

          {/* Admin view without donate button (e.g. Org Admin / Admin console) */}
          {(user?.role === "ADMIN" || user?.role === "ORG_ADMIN") && remaining > 0 && (
            <div className="flex items-center justify-end pt-2 border-t border-slate-100 text-xs text-slate-400 group-hover:text-primary font-medium transition-colors">
              <span className="inline-flex items-center gap-1">
                {t("View full details")}
                <ArrowRight className="w-3 h-3" />
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Donate Modal */}
      {isDonateModalOpen && (
        <DonateModal
          needItem={need}
          onClose={() => setIsDonateModalOpen(false)}
          onSuccess={handleDonationSuccess}
        />
      )}

      {/* Need Details Modal */}
      <NeedDetailsModal
        need={need}
        isOpen={isDetailModalOpen}
        sectionName={sectionName}
        organizationName={organizationName}
        onClose={() => setIsDetailModalOpen(false)}
        onOpenDonate={() => setIsDonateModalOpen(true)}
        onEdit={onEdit}
      />
    </>
  );
}
