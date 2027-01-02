"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Calendar, Sparkles } from "lucide-react";
import ModalCloseButton from "@/components/ModalCloseButton";
import { useAuth } from "@/lib/AuthContext";
import { useNetworkStatus } from "@/lib/useNetworkStatus";
import {
  getLatestPopupBroadcast,
  NewsBroadcast,
  NewsBroadcastCategory,
} from "@/lib/api";
import { useEscapeKey } from "@/lib/useEscapeKey";
import { attachPopup } from "@/lib/popup";
import {
  inEnglish,
  msg,
  translateServerText,
  useT,
  type TextKey,
} from "@/lib/i18n";

const CATEGORY_BADGES: Record<
  NewsBroadcastCategory,
  { label: TextKey; className: string }
> = {
  SPECIAL_OCCASION: {
    label: msg("SPECIAL OCCASION"),
    className: "bg-purple-600/95 text-white border-purple-400/40",
  },
  FUNDRAISING: {
    label: msg("FUNDRAISING"),
    className: "bg-emerald-600/95 text-white border-emerald-400/40",
  },
  URGENT_NEED: {
    label: msg("URGENT NEED"),
    className: "bg-rose-600/95 text-white border-rose-400/40",
  },
  ANNOUNCEMENT: {
    label: msg("ANNOUNCEMENT"),
    className: "bg-sky-600/95 text-white border-sky-400/40",
  },
};

export default function NewsBroadcastPopup() {
  const { user, loading: authLoading } = useAuth();
  const translate = useT();
  // Admins read the site in English.
  const t = user?.role === "DONOR" ? translate : inEnglish;
  const { isOffline } = useNetworkStatus();
  const [broadcast, setBroadcast] = useState<NewsBroadcast | null>(null);
  const [isVisible, setIsVisible] = useState(false);
  const [animateIn, setAnimateIn] = useState(false);

  useEffect(() => {
    if (authLoading || !user || isOffline) {
      return;
    }

    let timerId: ReturnType<typeof setTimeout> | null = null;
    let animId: ReturnType<typeof setTimeout> | null = null;
    let isMounted = true;

    const checkLatestPopup = async () => {
      try {
        const latest = await getLatestPopupBroadcast();
        if (!isMounted || !latest || !latest.id) return;

        const isActive = latest.isActive ?? latest.is_active ?? true;
        const showPopup = latest.showPopup ?? latest.show_popup ?? true;
        if (!isActive || !showPopup) return;

        const storageKey = `dismissed_broadcast_${latest.id}`;
        if (typeof window !== "undefined" && localStorage.getItem(storageKey)) {
          return;
        }

        setBroadcast(latest);

        // 3.5 second (3500ms) delay after login/mount before smoothly animating into view
        timerId = setTimeout(() => {
          if (!isMounted) return;
          setIsVisible(true);
          animId = setTimeout(() => {
            if (isMounted) setAnimateIn(true);
          }, 30);
        }, 3500);
      } catch {
        // Ignore network errors silently so user flow is never interrupted
      }
    };

    void checkLatestPopup();

    return () => {
      isMounted = false;
      if (timerId) clearTimeout(timerId);
      if (animId) clearTimeout(animId);
    };
  }, [user, authLoading, isOffline]);

  const handleDismiss = () => {
    setAnimateIn(false);
    if (broadcast?.id && typeof window !== "undefined") {
      localStorage.setItem(`dismissed_broadcast_${broadcast.id}`, "true");
    }
    setTimeout(() => {
      setIsVisible(false);
    }, 200);
  };

  useEscapeKey(
    isVisible && !isOffline && Boolean(user) && broadcast !== null,
    handleDismiss,
  );

  if (authLoading || !user || isOffline || !isVisible || !broadcast) return null;

  const badge =
    CATEGORY_BADGES[broadcast.category] || CATEGORY_BADGES.ANNOUNCEMENT;
  const bannerUrl = broadcast.imageUrl || broadcast.image_url || "";
  // Only the standard button texts are translated; an admin's own text stays.
  const ctaText = translateServerText(
    t,
    broadcast.ctaText || broadcast.cta_text || msg("View Campaign / Donate Now"),
  );
  const ctaLink = broadcast.ctaLink || broadcast.cta_link || "/needs";
  const publishedDate = broadcast.createdAt || broadcast.created_at;

  return (
    <div
      className={`fixed inset-0 bg-slate-900/50 z-[2500] flex items-center justify-center p-4 transition-opacity duration-300 ${
        animateIn ? "opacity-100" : "opacity-0"
      }`}
      ref={attachPopup}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-labelledby="news-broadcast-popup-title"
    >
      <div
        className={`max-w-lg w-full rounded-2xl bg-white shadow-2xl overflow-hidden border border-slate-100 relative transition-all duration-300 transform ${
          animateIn ? "scale-100 translate-y-0" : "scale-95 translate-y-2"
        }`}
      >
        {/* Top-Right Cross (X) Button */}
        <ModalCloseButton
          tone="inverse"
          onClick={handleDismiss}
          ariaLabel={t("Close announcement")}
          title={t("Close announcement")}
          className="bg-black/50 hover:bg-black/70 absolute top-3 right-3 z-10"
        />

        {/* Banner Image Header with Floating Category Pill Badge */}
        <div className="relative h-52 w-full bg-gradient-to-br from-emerald-800 via-teal-800 to-slate-900 overflow-hidden">
          {bannerUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={bannerUrl}
              alt={broadcast.title}
              className="h-52 w-full object-cover"
            />
          ) : (
            <div className="h-full w-full flex flex-col items-center justify-center p-6 text-center text-white/90">
              <div className="w-12 h-12 rounded-lg bg-white/10 border border-white/20 flex items-center justify-center mb-3">
                <Sparkles className="w-6 h-6 text-emerald-300" />
              </div>
              <p className="text-xs font-bold uppercase tracking-widest text-emerald-300">
                {t("NeedMap Official Broadcast")}
              </p>
              <p className="text-sm text-slate-200 mt-1 max-w-xs line-clamp-2">
                {broadcast.title}
              </p>
            </div>
          )}

          {/* Floating Category Pill Badge in Top-Left Corner */}
          <span
            className={`absolute top-3 left-3 z-10 px-3 py-1 rounded-md text-xs font-extrabold uppercase tracking-wider border shadow-md ${badge.className}`}
          >
            {t(badge.label)}
          </span>
        </div>

        {/* Body Content */}
        <div className="p-6 space-y-3">
          <div className="flex items-center justify-between gap-2 text-xs text-slate-400 font-medium">
            <span className="inline-flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-emerald-600" />
              {publishedDate
                ? new Date(publishedDate).toLocaleDateString(undefined, {
                    year: "numeric",
                    month: "short",
                    day: "numeric",
                  })
                : t("Latest Update")}
            </span>
            <span className="text-emerald-700 font-semibold">
              {t("Verified NeedMap Campaign")}
            </span>
          </div>

          <h3
            id="news-broadcast-popup-title"
            className="text-lg font-bold text-slate-900 leading-snug"
          >
            {broadcast.title}
          </h3>

          <div className="text-xs sm:text-sm text-slate-600 max-h-48 overflow-y-auto leading-relaxed whitespace-pre-line pr-1">
            {broadcast.content}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleDismiss}
            className="px-4 py-2.5 rounded-lg text-xs sm:text-sm font-semibold text-slate-600 hover:text-slate-900 bg-white hover:bg-slate-100 border border-slate-200 transition-colors cursor-pointer"
          >
            {t("Close / Maybe Later")}
          </button>

          <Link
            href={ctaLink}
            onClick={handleDismiss}
            className="btn btn-primary btn-fit"
          >
            <span>{ctaText}</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>
    </div>
  );
}
