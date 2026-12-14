"use client";

import { useEffect, useState } from "react";
import {
  getOrganizations,
  createNeed,
  Organization,
  unitLabels,
} from "@/lib/api";
import SuccessCheckmark from "@/components/SuccessCheckmark";
import StandardLoader from "@/components/StandardLoader";
import {
  FieldError,
  RequiredAsterisk,
  getFieldAriaProps,
  getFieldBorderClass,
} from "@/components/FormPrimitives";

interface ManualNeedEntryFormProps {
  onClose: () => void;
  onSuccess: () => void;
  initialOrgId?: number;
  initialSectionId?: number;
}

const defaultForm = {
  name: "",
  priority: "CRITICAL" as "CRITICAL" | "ESSENTIAL" | "NICE",
  quantity_required: "1",
  unit: "UNIT" as "UNIT" | "BOX" | "KG" | "LITER",
  description: "",
  organization_id: "",
  section_id: "",
};

export default function ManualNeedEntryForm({
  onClose,
  onSuccess,
  initialOrgId,
  initialSectionId,
}: ManualNeedEntryFormProps) {
  const [form, setForm] = useState({
    ...defaultForm,
    organization_id: initialOrgId ? String(initialOrgId) : "",
    section_id: initialSectionId ? String(initialSectionId) : "",
  });
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [loadingOrgs, setLoadingOrgs] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{
    section_id?: string;
    name?: string;
    quantity_required?: string;
    description?: string;
  }>({});
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    getOrganizations()
      .then((orgs) => {
        setOrganizations(orgs);
        const targetOrg = initialOrgId
          ? orgs.find((o) => o.id === initialOrgId) || orgs[0]
          : orgs.length > 0
            ? orgs[0]
            : undefined;

        if (targetOrg) {
          setForm((f) => ({
            ...f,
            organization_id: String(targetOrg.id),
            section_id: initialSectionId
              ? String(initialSectionId)
              : f.section_id || "",
          }));
        }
      })
      .catch(() =>
        setError(
          "Could not load organizations. Make sure the backend is running.",
        ),
      )
      .finally(() => setLoadingOrgs(false));
  }, [initialOrgId, initialSectionId]);

  const selectedOrg = Array.isArray(organizations) && organizations.length > 0
    ? organizations.find((o) => o.id.toString() === form.organization_id) || organizations[0]
    : undefined;
  const sections = selectedOrg?.sections ?? [];

  const validateNeedField = (
    field: "section_id" | "name" | "quantity_required" | "description",
    value: string,
  ): string | undefined => {
    switch (field) {
      case "section_id":
        return value ? undefined : "Please select a section / department.";
      case "name":
        if (!value.trim()) return "Need item name is required.";
        if (value.trim().length > 75) return "Need name cannot exceed 75 characters.";
        return undefined;
      case "quantity_required": {
        const num = parseInt(value, 10);
        if (!value.trim() || isNaN(num) || num < 1) {
          return "Quantity must be at least 1.";
        }
        return undefined;
      }
      case "description":
        if (value.trim().length > 300) {
          return "Description cannot exceed 300 characters.";
        }
        return undefined;
    }
  };

  async function submitForm() {
    setError(null);

    const sectionErr = validateNeedField("section_id", form.section_id);
    const nameErr = validateNeedField("name", form.name);
    const qtyErr = validateNeedField("quantity_required", form.quantity_required);
    const descErr = validateNeedField("description", form.description);
    setFieldErrors({
      section_id: sectionErr,
      name: nameErr,
      quantity_required: qtyErr,
      description: descErr,
    });
    if (sectionErr || nameErr || qtyErr || descErr) {
      return;
    }

    const parsedQty = parseInt(form.quantity_required, 10);
    setSubmitting(true);
    try {
      await createNeed({
        name: form.name.trim(),
        priority: form.priority,
        quantity_required: parsedQty,
        unit: form.unit,
        description: form.description.trim(),
        section: parseInt(form.section_id),
      });

      setSuccess(true);
      setTimeout(() => {
        onSuccess();
        onClose();
      }, 1000);
    } catch (err: unknown) {
      console.error("Error saving need:", err);
      const errorMessage =
        err instanceof Error
          ? err.message
          : "Failed to save the need. Please check your inputs and try again.";
      setError(errorMessage);
    } finally {
      setSubmitting(false);
    }
  }

  const priorityConfig = {
    CRITICAL: {
      dot: "bg-red-500",
      ring: "ring-red-300",
      label: "Critical",
      desc: "Urgent — must be addressed immediately",
    },
    ESSENTIAL: {
      dot: "bg-yellow-500",
      ring: "ring-yellow-300",
      label: "Essential",
      desc: "Important but not life-threatening",
    },
    NICE: {
      dot: "bg-green-500",
      ring: "ring-green-300",
      label: "Nice to Have",
      desc: "Helpful but not urgent",
    },
  };

  return (
    /* Backdrop */
    <div
      className="fixed inset-0 z-[1100] flex items-center justify-end bg-black/40"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {/* Slide-in panel from the right */}
      <div className="h-full w-full max-w-lg bg-white shadow-2xl flex flex-col overflow-hidden animate-slide-in-right">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-gray-100 bg-gradient-to-r from-primary to-teal-700">
          <div>
            <h2 className="text-lg font-semibold text-white">
              Add Need Manually
            </h2>
            <p className="text-teal-200 text-sm mt-0.5">
              Enter a new need directly into the system
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="w-8 h-8 flex items-center justify-center rounded-full bg-white/20 hover:bg-white/30 text-white transition-colors"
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

        {/* Form body */}
        <div className="flex-1 overflow-y-auto px-6 py-6">
          {success ? (
            <div className="flex flex-col items-center justify-center h-full py-8 gap-4 text-center">
              <SuccessCheckmark size="lg" />
              <div className="animate-success-content space-y-1">
                <h3 className="text-xl font-bold text-gray-900">
                  Need Added!
                </h3>
                <p className="text-gray-500 text-sm">
                  Redirecting you to All Needs…
                </p>
              </div>
            </div>
          ) : (
            <form
              noValidate
              onSubmit={(e) => {
                e.preventDefault();
                submitForm();
              }}
              className="space-y-5"
            >
              {/* Organization */}
              <div>
                <label className="form-label">
                  Organization
                  <RequiredAsterisk />
                </label>
                {loadingOrgs ? (
                  <div className="h-10 bg-gray-100 rounded-lg animate-pulse" />
                ) : organizations.length === 0 ? (
                  <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-sm text-amber-800">
                    No organizations found. Please create an organization first.
                  </div>
                ) : (
                  <input
                    type="text"
                    readOnly
                    aria-required="true"
                    value={
                      selectedOrg
                        ? `${selectedOrg.name}${selectedOrg.district ? ` — ${selectedOrg.district}` : ""}`
                        : "No organization assigned"
                    }
                    className="form-input w-full bg-gray-50 border border-gray-200 text-gray-800 font-medium cursor-default select-none focus:outline-none focus:ring-0 focus:border-gray-200"
                    aria-label="Organization"
                    title="Organization"
                  />
                )}
              </div>

              {/* Section */}
              <div>
                <label htmlFor="manual-need-section" className="form-label">
                  Section
                  <RequiredAsterisk />
                </label>
                <select
                  id="manual-need-section"
                  value={form.section_id}
                  {...getFieldAriaProps(
                    fieldErrors.section_id,
                    "manual-need-section-error",
                    true,
                  )}
                  onChange={(e) => {
                    const val = e.target.value;
                    setForm((f) => ({ ...f, section_id: val }));
                    if (fieldErrors.section_id) {
                      setFieldErrors((prev) => ({
                        ...prev,
                        section_id: validateNeedField("section_id", val),
                      }));
                    }
                  }}
                  onBlur={() =>
                    setFieldErrors((prev) => ({
                      ...prev,
                      section_id: validateNeedField("section_id", form.section_id),
                    }))
                  }
                  disabled={!form.organization_id || sections.length === 0}
                  aria-label="Section"
                  title="Section"
                  className={`form-select w-full bg-white text-gray-900 disabled:opacity-50 disabled:cursor-not-allowed ${getFieldBorderClass(
                    fieldErrors.section_id,
                    "",
                  )}`}
                >
                  <option value="">
                    {!form.organization_id
                      ? "Select an organization first"
                      : sections.length === 0
                        ? "No sections in this organization"
                        : "Select section…"}
                  </option>
                  {sections.map((sec) => (
                    <option key={sec.id} value={sec.id}>
                      {sec.name}
                      {sec.head_of_section ? ` — ${sec.head_of_section}` : ""}
                    </option>
                  ))}
                </select>
                <FieldError
                  id="manual-need-section-error"
                  error={fieldErrors.section_id}
                />
              </div>

              <hr className="border-gray-100" />

              {/* Need Name */}
              <div>
                <div className="flex justify-between items-center mb-1">
                  <label htmlFor="manual-need-name" className="form-label mb-0">
                    Need Item Name
                    <RequiredAsterisk />
                  </label>
                  <span className="text-xs text-gray-400">
                    {form.name.length}/75
                  </span>
                </div>
                <input
                  id="manual-need-name"
                  type="text"
                  maxLength={75}
                  value={form.name}
                  {...getFieldAriaProps(
                    fieldErrors.name,
                    "manual-need-name-error",
                    true,
                  )}
                  onChange={(e) => {
                    const val = e.target.value;
                    setForm((f) => ({ ...f, name: val }));
                    if (fieldErrors.name) {
                      setFieldErrors((prev) => ({
                        ...prev,
                        name: validateNeedField("name", val),
                      }));
                    }
                  }}
                  onBlur={() =>
                    setFieldErrors((prev) => ({
                      ...prev,
                      name: validateNeedField("name", form.name),
                    }))
                  }
                  placeholder="e.g., Saline Bottles, Surgical Gloves, Rice Bags…"
                  className={`form-input w-full text-gray-900 placeholder:text-gray-400 ${getFieldBorderClass(
                    fieldErrors.name,
                    "",
                  )}`}
                />
                <FieldError
                  id="manual-need-name-error"
                  error={fieldErrors.name}
                />
              </div>

              {/* Priority */}
              <div>
                <label className="form-label mb-2">
                  Priority Level
                  <RequiredAsterisk />
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(["CRITICAL", "ESSENTIAL", "NICE"] as const).map((p) => {
                    const cfg = priorityConfig[p];
                    const selected = form.priority === p;
                    return (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setForm((f) => ({ ...f, priority: p }))}
                        className={`flex flex-col items-center gap-1.5 p-3 rounded-lg border-2 text-center transition-all ${
                          selected
                            ? `border-current ring-2 ${cfg.ring} bg-gray-50`
                            : "border-gray-200 hover:border-gray-300 bg-white"
                        }`}
                      >
                        <span className={`w-3 h-3 rounded-full ${cfg.dot}`} />
                        <span
                          className={`text-xs font-semibold ${selected ? "text-gray-900" : "text-gray-600"}`}
                        >
                          {cfg.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <p className="text-xs text-gray-500 mt-1.5">
                  {priorityConfig[form.priority].desc}
                </p>
              </div>

              {/* Quantity + Unit */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="manual-need-qty" className="form-label">
                    Quantity Required
                    <RequiredAsterisk />
                  </label>
                  <input
                    id="manual-need-qty"
                    type="number"
                    min={1}
                    value={form.quantity_required}
                    {...getFieldAriaProps(
                      fieldErrors.quantity_required,
                      "manual-need-qty-error",
                      true,
                    )}
                    onChange={(e) => {
                      const val = e.target.value;
                      setForm((f) => ({ ...f, quantity_required: val }));
                      if (fieldErrors.quantity_required) {
                        setFieldErrors((prev) => ({
                          ...prev,
                          quantity_required: validateNeedField(
                            "quantity_required",
                            val,
                          ),
                        }));
                      }
                    }}
                    onBlur={() =>
                      setFieldErrors((prev) => ({
                        ...prev,
                        quantity_required: validateNeedField(
                          "quantity_required",
                          form.quantity_required,
                        ),
                      }))
                    }
                    title="Quantity Required"
                    className={`form-input w-full text-gray-900 ${getFieldBorderClass(
                      fieldErrors.quantity_required,
                      "",
                    )}`}
                  />
                  <FieldError
                    id="manual-need-qty-error"
                    error={fieldErrors.quantity_required}
                  />
                </div>
                <div>
                  <label className="form-label">
                    Unit
                  </label>
                  <select
                    value={form.unit}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        unit: e.target.value as typeof form.unit,
                      }))
                    }
                    aria-label="Unit"
                    className="form-select w-full bg-white text-gray-900"
                  >
                    {Object.entries(unitLabels).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Description */}
              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="form-label mb-0">
                    Description
                  </label>
                  <span className="text-xs text-gray-400">
                    {form.description.length}/300
                  </span>
                </div>
                <textarea
                  rows={3}
                  maxLength={300}
                  value={form.description}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, description: e.target.value }))
                  }
                  placeholder="Optional details, specifications, context…"
                  className="form-input w-full text-gray-900 placeholder:text-gray-400 resize-none"
                />
              </div>

              {/* Error */}
              {error && (
                <div className="flex items-start gap-2 p-3 bg-red-50 border border-red-200 rounded-lg">
                  <svg
                    className="w-4 h-4 text-red-500 mt-0.5 flex-shrink-0"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M12 9v2m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                    />
                  </svg>
                  <p className="text-sm text-red-700">{error}</p>
                </div>
              )}
            </form>
          )}
        </div>

        {/* Footer actions */}
        {!success && (
          <div className="px-6 py-4 border-t border-gray-100 bg-gray-50 flex gap-3">
            <button
              type="button"
              onClick={onClose}
              className="btn btn-secondary flex-1"
            >
              Cancel
            </button>
            <button
              onClick={() => submitForm()}
              disabled={submitting || loadingOrgs}
              className="bg-primary hover:bg-teal-700 text-white px-5 py-2.5 rounded-xl font-semibold shadow-sm transition-colors flex items-center justify-center gap-2 flex-1 disabled:opacity-50 disabled:cursor-not-allowed"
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
                      d="M12 4v16m8-8H4"
                    />
                  </svg>
                  Add Need
                </>
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
