"use client";

import { Info } from "lucide-react";
import ModalCloseButton from "@/components/ModalCloseButton";

const PASSWORD_INSTRUCTIONS = [
  "At least 8 characters long",
  "No leading or trailing spaces",
  "Cannot be entirely numbers",
  "Not similar to your name, username, or email",
  "Avoid common or easily guessed passwords (e.g., abc12345)",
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
  return (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onToggle();
      }}
      aria-label="Password instructions"
      aria-expanded={open}
      aria-controls={controlsId}
      title="Password instructions"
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
  return (
    <div
      id={id}
      role="region"
      aria-label="Password instructions"
      className={`w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-left normal-case tracking-normal ${className}`}
    >
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <div className="flex items-center gap-1.5 min-w-0">
          <Info className="w-3.5 h-3.5 text-primary shrink-0" />
          <p className="text-xs font-semibold text-slate-900 leading-normal">
            Password Guidelines
          </p>
        </div>
        <ModalCloseButton onClick={onClose} ariaLabel="Close password instructions" />
      </div>
      <ul className="space-y-1 text-[11px] sm:text-xs text-slate-600 leading-snug list-disc pl-5">
        {PASSWORD_INSTRUCTIONS.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </div>
  );
}
