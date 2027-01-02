"use client";

import LostConnectionPlaceholder from "@/components/LostConnectionPlaceholder";
import { useLanguage, useT } from "@/lib/i18n";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const t = useT();
  const language = useLanguage();
  const isNetworkOrChunk =
    (typeof navigator !== "undefined" && !navigator.onLine) ||
    error.name === "ChunkLoadError" ||
    /failed to fetch|network|offline|load chunk|loading chunk/i.test(
      error.message || "",
    );

  return (
    <html lang={language}>
      <body className="bg-slate-50 text-slate-900 antialiased">
        {isNetworkOrChunk ? (
          <LostConnectionPlaceholder
            variant="page"
            onRetry={() => reset()}
          />
        ) : (
          <div className="min-h-screen w-full flex flex-col items-center justify-center px-4 py-12 text-center">
            <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-6 shadow-sm">
              <h2 className="text-lg font-bold text-slate-900">
                {t("Something went wrong")}
              </h2>
              <p className="mt-2 text-sm text-slate-500">
                {t("An unexpected error occurred. Please retry.")}
              </p>
              <button
                type="button"
                onClick={() => reset()}
                className="mt-5 px-5 py-2.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold transition cursor-pointer"
              >
                {t("Try again")}
              </button>
            </div>
          </div>
        )}
      </body>
    </html>
  );
}
