"use client";

import { AlertCircle, RefreshCw } from "lucide-react";
import { useT } from "@/lib/i18n";

interface LoadErrorStateProps {
  /** What the server said went wrong */
  message?: string | null;
  onRetry: () => void;
  variant?: "page" | "section";
}

/**
 * Shown when the server answered with an error. Without it, a page would look
 * empty ("no needs found"), which is not true. For a lost connection use
 * LostConnectionState.
 */
export default function LoadErrorState({
  message,
  onRetry,
  variant = "page",
}: LoadErrorStateProps) {
  const t = useT();
  return (
    <div
      role="alert"
      className={`w-full flex flex-col items-center justify-center bg-slate-50 px-4 py-12 text-center ${
        variant === "page" ? "min-h-[calc(100vh-5rem)]" : "rounded-xl"
      }`}
    >
      <AlertCircle className="w-10 h-10 text-rose-500" />
      <h2 className="mt-4 text-xl font-bold text-slate-900 tracking-tight">
        {t("This page could not be loaded")}
      </h2>
      <p className="mt-2 text-sm text-slate-500 max-w-sm leading-relaxed">
        {message || t("Something went wrong. Please try again.")}
      </p>
      <button type="button" onClick={onRetry} className="mt-6 btn btn-primary">
        <RefreshCw className="w-4 h-4" />
        <span>{t("Retry")}</span>
      </button>
    </div>
  );
}
