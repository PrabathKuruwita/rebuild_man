"use client";

import { useState } from "react";
import { createSection } from "@/lib/api";
import StandardLoader from "@/components/StandardLoader";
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
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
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
            onClick={onClose}
            aria-label="Close dialog"
            className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-gray-100 text-gray-500 transition-colors"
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
              onBlur={() =>
                setNameError(name.trim() ? null : "Section name is required.")
              }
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
              onClick={onClose}
              className="flex-1 px-4 py-2.5 border border-gray-200 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-100 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex-1 px-4 py-2.5 bg-primary hover:bg-teal-700 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-lg text-sm font-medium transition-colors flex items-center justify-center gap-2"
            >
              {submitting ? (
                <>
                  <StandardLoader variant="inline" className="w-4 h-4" />
                  Creating…
                </>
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
