"use client";

import { useState } from "react";
import { Section, updateSection } from "@/lib/api";
import StandardLoader from "@/components/StandardLoader";
import {
  FieldError,
  RequiredAsterisk,
  getFieldAriaProps,
  getFieldBorderClass,
} from "@/components/FormPrimitives";

interface EditSectionModalProps {
  section: Section;
  onClose: () => void;
  onSuccess: () => void;
}

export default function EditSectionModal({
  section,
  onClose,
  onSuccess,
}: EditSectionModalProps) {
  const [name, setName] = useState(section.name);
  const [headOfSection, setHeadOfSection] = useState(
    section.head_of_section ?? "",
  );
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
      await updateSection(section.id, {
        name: name.trim(),
        head_of_section: headOfSection.trim(),
      });
      onSuccess();
      onClose();
    } catch {
      setError("Failed to update section. Please try again.");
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
            <h2 className="text-lg font-semibold text-gray-900">
              Edit Section
            </h2>
            <p className="text-sm text-gray-500 mt-0.5">
              Update department or ward details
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
            <label htmlFor="edit-section-name" className="block text-sm font-medium text-gray-700 mb-1.5">
              Section Name
              <RequiredAsterisk />
            </label>
            <input
              id="edit-section-name"
              name="name"
              autoComplete="off"
              type="text"
              value={name}
              {...getFieldAriaProps(nameError, "edit-section-name-error", true)}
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
                "border-gray-200 focus:ring-2 focus:ring-blue-500"
              )}`}
            />
            <FieldError id="edit-section-name-error" error={nameError} />
          </div>

          {/* Head of Section */}
          <div>
            <label htmlFor="edit-head-of-section" className="block text-sm font-medium text-gray-700 mb-1.5">
              Head of Section{" "}
              <span className="text-gray-400 font-normal">(optional)</span>
            </label>
            <input
              id="edit-head-of-section"
              name="head_of_section"
              autoComplete="name"
              type="text"
              value={headOfSection}
              onChange={(e) => setHeadOfSection(e.target.value)}
              placeholder="e.g., Dr. Smith"
              className="w-full px-3 py-2.5 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 text-gray-900 placeholder:text-gray-400"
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
              className="flex-1 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-lg text-sm font-medium transition-colors flex items-center justify-center gap-2"
            >
              {submitting ? (
                <>
                  <StandardLoader variant="inline" className="w-4 h-4" />
                  Saving…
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
                      d="M5 13l4 4L19 7"
                    />
                  </svg>
                  Save Changes
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
