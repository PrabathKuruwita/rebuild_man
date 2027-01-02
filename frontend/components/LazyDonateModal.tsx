"use client";

import dynamic from "next/dynamic";
import { useT } from "@/lib/i18n";
import { useEscapeKey } from "@/lib/useEscapeKey";
import { attachPopup } from "@/lib/popup";

// The donation form brings the phone rules and flags of every country, so it
// is downloaded only when a donor opens it.
const LazyDonateModal = dynamic(
  () =>
    import("@/components/DonateModal").catch(() => ({
      default: DonateModalLoadError,
    })),
  {
    ssr: false,
    loading: () => <DonateModalLoading />,
  },
);

function DonateModalLoading() {
  const t = useT();

  return (
    <div
      role="status"
      aria-label={t("Opening the donation form")}
      className="fixed inset-0 z-[2000] flex items-center justify-center bg-slate-900/50"
    >
      <div className="h-10 w-10 animate-spin rounded-full border-4 border-white/40 border-t-white" />
    </div>
  );
}

function DonateModalLoadError({ onClose }: { onClose: () => void }) {
  const t = useT();
  useEscapeKey(true, onClose);

  return (
    <div className="fixed inset-0 z-[2000] flex items-center justify-center bg-slate-900/50 p-4">
      <div
        ref={attachPopup}
        tabIndex={-1}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="donate-load-error"
        className="w-full max-w-sm rounded-2xl bg-white p-6 text-center shadow-2xl"
      >
        <p id="donate-load-error" className="text-sm text-gray-700">
          {t("The donation form could not be loaded. Please check your connection and reload the page.")}
        </p>
        <button
          type="button"
          onClick={onClose}
          className="btn btn-primary mt-5 px-8"
        >
          {t("Close")}
        </button>
      </div>
    </div>
  );
}

export default LazyDonateModal;
