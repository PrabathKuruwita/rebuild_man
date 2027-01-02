"use client";

import { useState } from "react";
import {
  approveDocument,
  downloadDocument,
  DocumentUpload,
  priorityColors,
  priorityLabels,
  unitLabels,
} from "@/lib/api";
import ModalCloseButton from "@/components/ModalCloseButton";
import { useEscapeKey } from "@/lib/useEscapeKey";
import { attachPopup } from "@/lib/popup";

interface DocumentReviewModalProps {
  document: DocumentUpload;
  organizationName: string;
  onClose: () => void;
  onApproved: (itemsCreated: number) => void;
}

/**
 * Shows the items the AI found, and creates them only after an admin approves.
 * For a document that is already approved, it only lists the items.
 */
export default function DocumentReviewModal({
  document: doc,
  organizationName,
  onClose,
  onApproved,
}: DocumentReviewModalProps) {
  const [approving, setApproving] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isApproved = doc.status === "APPROVED";
  const itemCount = doc.review_sections.reduce(
    (total, section) => total + section.items.length,
    0,
  );

  useEscapeKey(true, () => {
    if (!approving) onClose();
  });

  const handleApprove = async () => {
    setApproving(true);
    setError(null);
    try {
      const result = await approveDocument(doc.id);
      onApproved(result.items_created);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not approve this document.",
      );
      setApproving(false);
    }
  };

  const handleDownload = async () => {
    setDownloading(true);
    setError(null);
    try {
      await downloadDocument(doc.id);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not download this PDF.",
      );
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[1100] flex items-center justify-center bg-slate-900/50 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !approving) onClose();
      }}
    >
      <div
        ref={attachPopup}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="document-review-title"
        className="w-full max-w-2xl max-h-[85dvh] flex flex-col bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden"
      >
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-slate-200">
          <div className="min-w-0">
            <h2
              id="document-review-title"
              className="text-base font-bold text-slate-900"
            >
              {isApproved ? "Items From" : "Review"} Document #{doc.id}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 break-words">
              {isApproved ? "Approving added" : "Approving adds"} {itemCount} {itemCount === 1 ? "item" : "items"} to{" "}
              <strong className="text-slate-700">{organizationName}</strong>.
              {!isApproved && " Check them against the PDF first."}
            </p>
          </div>
          <ModalCloseButton onClick={onClose} disabled={approving} />
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          {itemCount === 0 && (
            <p className="text-sm text-slate-600">
              The AI did not find any need items in this document. You can add
              them with &ldquo;Add Need Manually&rdquo;.
            </p>
          )}
          {doc.review_sections.map((section, sectionIndex) => (
            <section key={sectionIndex}>
              <h3 className="text-sm font-semibold text-slate-900 mb-2">
                {section.name}
              </h3>
              <ul className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                {section.items.map((item, itemIndex) => (
                  <li
                    key={itemIndex}
                    className="flex items-start justify-between gap-3 px-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 break-words">
                        {item.name}
                      </p>
                      {item.description && (
                        <p className="text-xs text-slate-500 break-words">
                          {item.description}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-xs font-semibold text-slate-700 tabular-nums">
                        {item.quantity_required.toLocaleString()}{" "}
                        {unitLabels[item.unit]}
                      </span>
                      <span
                        className={`px-2 py-0.5 text-xs font-semibold rounded-md border ${priorityColors[item.priority]}`}
                      >
                        {priorityLabels[item.priority]}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>

        <div className="px-5 py-4 border-t border-slate-200 bg-slate-50">
          {error && (
            <p role="alert" className="mb-3 text-sm text-rose-700">
              {error}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-3">
            <button
              type="button"
              onClick={() => void handleDownload()}
              disabled={downloading || approving}
              className="btn btn-secondary mr-auto"
            >
              {downloading ? "Downloading…" : "Download PDF"}
            </button>
            <button
              type="button"
              onClick={onClose}
              disabled={approving}
              className="btn btn-secondary"
            >
              {isApproved ? "Close" : "Cancel"}
            </button>
            {!isApproved && (
              <button
                type="button"
                onClick={() => void handleApprove()}
                disabled={approving || itemCount === 0}
                className="btn btn-primary disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {approving ? "Adding…" : "Approve & Add Items"}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
