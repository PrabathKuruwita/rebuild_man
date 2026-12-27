"use client";

import { useRef, useState } from "react";
import { createSection } from "@/lib/api";
import {
  FieldError,
  RequiredAsterisk,
  getFieldAriaProps,
  getFieldBorderClass,
} from "@/components/FormPrimitives";

interface AddSectionModalProps {
  organizationId: number;
  onClose: () => void;
  onSuccess: () => void;
}

export default function AddSectionModal({
  organizationId,
  onClose,
  onSuccess,
}: AddSectionModalProps) {
  const [name, setName] = useState("");
  const [headOfSection, setHeadOfSection] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);
  const isClosingRef = useRef(false);

  const handleClose = (e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    isClosingRef.current = true;
    setName("");
    setHeadOfSection("");
    setError(null);
    setNameError(null);
    onClose();
  };

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setNameError("Section name is required.");
      return;
    }
    setNameError(null);
    setSubmitting(true);
    setError(null);
    try {
      await createSection({
        organization: organizationId,
        name: name.trim(),
        head_of_section: headOfSection.trim(),
      });
      onSuccess();
      onClose();
    } catch {
      setError("Failed to create section. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[2000] flex items-center justify-center bg-black/40"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          isClosingRef.current = true;
        }
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose(e);
      }}
    >
      <div className="bg-white rounded-xl shadow-xl w-full max-w-md mx-4 p-6">
        {/* Header */}
        <div className="flex items-center justify-between mb-5">
          <div>
            <h2 className="text-lg font-semibold text-gray-900">Add Section</h2>
            <p className="text-sm text-gray-500 mt-0.5">
              Create a new department or ward
            </p>
          </div>
          <button
            type="button"
            data-modal-close="true"
            onMouseDown={() => {
              isClosingRef.current = true;
            }}
            onClick={handleClose}
            aria-label="Close dialog"
            className="w-8 h-8 inline-flex items-center justify-center rounded-full hover:bg-gray-100 text-gray-500 transition-colors cursor-pointer"
          >
            <svg
              className="w-4 h-4"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M6 18L18 6M6 6l12 12"
              />
            </svg>
          </button>
        </div>

        {error && (
          <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
            {error}
          </div>
        )}

        <form noValidate onSubmit={handleSubmit} className="space-y-4">
          {/* Section Name */}
          <div>
            <label htmlFor="add-section-name" className="block text-sm font-medium text-gray-700 mb-1.5">
              Section Name
              <RequiredAsterisk />
            </label>
            <input
              id="add-section-name"
              name="name"
              autoComplete="off"
              type="text"
              value={name}
              {...getFieldAriaProps(nameError, "add-section-name-error", true)}
              onChange={(e) => {
                const val = e.target.value;
                setName(val);
                if (nameError) {
                  setNameError(val.trim() ? null : "Section name is required.");
                }
              }}
              onFocus={() => {
                isClosingRef.current = false;
              }}
              onBlur={(e) => {
                if (
                  isClosingRef.current ||
                  (e.relatedTarget as HTMLElement | null)?.getAttribute?.(
                    "data-modal-close"
                  ) === "true"
                ) {
                  return;
                }
                setNameError(name.trim() ? null : "Section name is required.");
              }}
              placeholder="e.g., OPD, Kitchen, Maternity Ward"
              autoFocus
              className={`w-full px-3 py-2.5 border rounded-lg text-sm focus:outline-none text-gray-900 placeholder:text-gray-400 ${getFieldBorderClass(
                nameError,
                "border-gray-200 focus:ring-2 focus:ring-primary"
              )}`}
            />
            <FieldError id="add-section-name-error" error={nameError} />
          </div>

          {/* Head of Section */}
          <div>
            <label htmlFor="add-head-of-section" className="block text-sm font-medium text-gray-700 mb-1.5">
              Head of Section{" "}
              <span className="text-gray-400 font-normal">(optional)</span>
            </label>
            <input
              id="add-head-of-section"
              name="head_of_section"
              autoComplete="name"
              type="text"
              value={headOfSection}
              onChange={(e) => setHeadOfSection(e.target.value)}
              placeholder="e.g., Dr. Smith"
              className="w-full px-3 py-2.5 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary text-gray-900 placeholder:text-gray-400"
            />
          </div>

          {/* Actions */}
          <div className="flex gap-3 pt-2">
            <button
              type="button"
              data-modal-close="true"
              onMouseDown={() => {
                isClosingRef.current = true;
              }}
              onClick={handleClose}
              className="btn btn-secondary flex-1"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="btn btn-primary flex-1 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {submitting ? (
                "Creating…"
              ) : (
                <>
                  <svg
                    className="w-4 h-4"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M12 4v16m8-8H4"
                    />
                  </svg>
                  Add Section
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
