"use client";

import { useEffect } from "react";
import LostConnectionPlaceholder from "@/components/LostConnectionPlaceholder";
import { useT } from "@/lib/i18n";
import { useNetworkStatus } from "@/lib/useNetworkStatus";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const t = useT();
  const { isOffline } = useNetworkStatus();

  const isChunkOrNetworkError =
    isOffline ||
    error.name === "ChunkLoadError" ||
    /failed to fetch|network|offline|load chunk|loading chunk/i.test(
      error.message || "",
    );

  useEffect(() => {
    console.error("Route error boundary caught:", error);
  }, [error]);

  if (isChunkOrNetworkError) {
    return (
      <LostConnectionPlaceholder
        variant="page"
        onRetry={() => {
          reset();
        }}
      />
    );
  }

  return (
    <div
      role="alert"
      className="min-h-[calc(100vh-5rem)] w-full flex flex-col items-center justify-center bg-slate-50 px-4 py-12 text-center"
    >
      <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-6 shadow-sm">
        <h2 className="text-lg font-bold text-slate-900">
          {t("Something went wrong")}
        </h2>
        <p className="mt-2 text-sm text-slate-500">
          {t("An unexpected error occurred while loading this page.")}
        </p>
        <button
          type="button"
          onClick={reset}
          className="mt-5 px-5 py-2.5 rounded-lg bg-primary hover:opacity-90 text-white text-sm font-semibold transition cursor-pointer"
        >
          {t("Try again")}
        </button>
      </div>
    </div>
  );
}
