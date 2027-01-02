"use client";

import { Info } from "lucide-react";
import ModalCloseButton from "@/components/ModalCloseButton";
import { msg, useT } from "@/lib/i18n";

const PASSWORD_INSTRUCTIONS = [
  msg("At least 8 characters long"),
  msg("No leading or trailing spaces"),
  msg("Cannot be entirely numbers"),
  msg("Not similar to your name, username, or email"),
  msg("Avoid common or easily guessed passwords (e.g., abc12345)"),
];

interface PasswordInfoButtonProps {
  open: boolean;
  onToggle: () => void;
  controlsId: string;
}

export function PasswordInfoButton({
  open,
  onToggle,
  controlsId,
}: PasswordInfoButtonProps) {
  const t = useT();
  return (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onToggle();
      }}
      aria-label={t("Password instructions")}
      aria-expanded={open}
      aria-controls={controlsId}
      title={t("Password instructions")}
      className={`inline-flex items-center justify-center w-4 h-4 rounded-full transition-colors cursor-pointer shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
        open ? "text-primary" : "text-slate-400 hover:text-primary"
      }`}
    >
      <Info className="w-3.5 h-3.5 shrink-0" />
    </button>
  );
}

interface PasswordGuidelinesPanelProps {
  id: string;
  onClose: () => void;
  className?: string;
}

export function PasswordGuidelinesPanel({
  id,
  onClose,
  className = "",
}: PasswordGuidelinesPanelProps) {
  const t = useT();
  return (
    <div
      id={id}
      role="region"
      aria-label={t("Password instructions")}
      className={`w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-left normal-case tracking-normal ${className}`}
    >
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <div className="flex items-center gap-1.5 min-w-0">
          <Info className="w-3.5 h-3.5 text-primary shrink-0" />
          <p className="text-xs font-semibold text-slate-900 leading-normal">
            {t("Password Guidelines")}
          </p>
        </div>
        <ModalCloseButton onClick={onClose} ariaLabel={t("Close password instructions")} />
      </div>
      <ul className="space-y-1 text-xs  text-slate-600 leading-snug list-disc pl-5">
        {PASSWORD_INSTRUCTIONS.map((item) => (
          <li key={item}>{t(item)}</li>
        ))}
      </ul>
    </div>
  );
}
