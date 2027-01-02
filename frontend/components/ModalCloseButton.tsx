"use client";

import React from "react";
import { X } from "lucide-react";
import { useT } from "@/lib/i18n";

export interface ModalCloseButtonProps {
  onClick?: (e: React.MouseEvent<HTMLButtonElement>) => void;
  onMouseDown?: (e: React.MouseEvent<HTMLButtonElement>) => void;
  tone?: "light" | "inverse";
  ariaLabel?: string;
  title?: string;
  disabled?: boolean;
  dataModalClose?: boolean;
  className?: string;
}

/**
 * Single canonical close (X) icon button used across every modal, dialog,
 * drawer, and popup in the system. Icon size, stroke weight, box dimensions,
 * corner radius, and focus ring are strictly locked.
 */
export default function ModalCloseButton({
  onClick,
  onMouseDown,
  tone = "light",
  ariaLabel,
  title,
  disabled = false,
  dataModalClose = false,
  className = "",
}: ModalCloseButtonProps) {
  const t = useT();
  const toneClasses =
    tone === "inverse"
      ? "text-white/85 hover:text-white hover:bg-white/15 focus-visible:ring-white/60"
      : "text-slate-400 hover:text-slate-700 hover:bg-slate-100 focus-visible:ring-primary/40";

  return (
    <button
      type="button"
      onClick={onClick}
      onMouseDown={onMouseDown}
      disabled={disabled}
      aria-label={ariaLabel ?? t("Close")}
      title={title ?? t("Close")}
      {...(dataModalClose ? { "data-modal-close": "true" } : {})}
      className={`w-8 h-8 rounded-lg inline-flex items-center justify-center shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 disabled:opacity-50 disabled:cursor-not-allowed ${toneClasses} ${className}`.trim()}
    >
      <X className="w-4 h-4 shrink-0" strokeWidth={2} aria-hidden="true" />
    </button>
  );
}
