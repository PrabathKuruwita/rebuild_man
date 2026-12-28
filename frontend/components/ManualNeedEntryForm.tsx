"use client";

import { useEffect, useState } from "react";
import {
  getOrganizations,
  createNeed,
  Organization,
  unitLabels,
  sortSectionsByName,
} from "@/lib/api";
import { useAuth } from "@/lib/AuthContext";
import StandardLoader from "@/components/StandardLoader";
import SuccessCheckmark from "@/components/SuccessCheckmark";

interface ManualNeedEntryFormProps {
  onClose: () => void;
  onSuccess: () => void;
  initialOrgId?: number;
  initialSectionId?: number;
}

const defaultForm = {
  name: "",
  priority: "CRITICAL" as "CRITICAL" | "ESSENTIAL" | "NICE",
  quantity_required: "1" as number | string,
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
  const { user } = useAuth();
  const isAdmin = user?.role === "ADMIN";
  const [form, setForm] = useState({
    ...defaultForm,
    organization_id: initialOrgId ? String(initialOrgId) : "",
    section_id: initialSectionId ? String(initialSectionId) : "",
  });
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [loadingOrgs, setLoadingOrgs] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    getOrganizations()
      .then((orgs) => {
        const sortedOrgs = sortSectionsByName(orgs);
        setOrganizations(sortedOrgs);
        const targetOrg = initialOrgId
          ? sortedOrgs.find((o) => o.id === initialOrgId) ||
            (isAdmin ? undefined : sortedOrgs[0])
          : isAdmin
            ? undefined
            : sortedOrgs[0];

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
  }, [initialOrgId, initialSectionId, isAdmin]);

  const selectedOrg =
    Array.isArray(organizations) && organizations.length > 0 && form.organization_id
      ? organizations.find((o) => o.id.toString() === form.organization_id)
      : undefined;
  const sections = selectedOrg?.sections
    ? sortSectionsByName(selectedOrg.sections)
    : [];

  async function submitForm() {
    setError(null);

    const parsedQuantity =
      typeof form.quantity_required === "number"
        ? form.quantity_required
        : parseInt(String(form.quantity_required), 10);

    if (!form.organization_id) {
      setError("Please select an organization.");
      return;
    }
    if (!form.section_id) {
      setError("Please select a section / department.");
      return;
    }
    if (!form.name.trim()) {
      setError("Need name is required.");
      return;
    }
    if (form.name.trim().length > 75) {
      setError("Need name cannot exceed 75 characters.");
      return;
    }
    if (form.description.trim().length > 300) {
      setError("Description cannot exceed 300 characters.");
      return;
    }
    if (isNaN(parsedQuantity) || parsedQuantity < 1) {
      setError("Quantity must be at least 1.");
      return;
    }

    setSubmitting(true);
    try {
      await createNeed({
        name: form.name.trim(),
        priority: form.priority,
        quantity_required: parsedQuantity,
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
              onSubmit={(e) => {
                e.preventDefault();
                submitForm();
              }}
              className="space-y-5"
            >
              {/* Organization */}
              <div>
                <label className="form-label">
                  Organization <span className="text-red-500">*</span>
                </label>
                {loadingOrgs ? (
                  <div className="rounded-lg border border-gray-200 overflow-hidden bg-slate-50">
                    <StandardLoader variant="section" />
                  </div>
                ) : organizations.length === 0 ? (
                  <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-sm text-amber-800">
                    No organizations found. Please create an organization first.
                  </div>
                ) : isAdmin ? (
                  <select
                    value={form.organization_id}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        organization_id: e.target.value,
                        section_id: "",
                      }))
                    }
                    required
                    aria-label="Organization"
                    title="Organization"
                    className="form-select"
                  >
                    <option value="">Select organization…</option>
                    {organizations.map((org) => (
                      <option key={org.id} value={org.id}>
                        {org.name}
                        {org.district ? ` — ${org.district}` : ""}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    readOnly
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
                <label className="form-label">
                  Section <span className="text-red-500">*</span>
                </label>
                <select
                  value={form.section_id}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, section_id: e.target.value }))
                  }
                  required
                  disabled={!form.organization_id || sections.length === 0}
                  aria-label="Section"
                  title="Section"
                  className="form-select"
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
              </div>

              <hr className="border-gray-100" />

              {/* Need Name */}
              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="form-label mb-0">
                    Need Item Name <span className="text-red-500">*</span>
                  </label>
                  <span className="text-xs text-gray-400">
                    {form.name.length}/75
                  </span>
                </div>
                <input
                  type="text"
                  maxLength={75}
                  value={form.name}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, name: e.target.value }))
                  }
                  placeholder="e.g., Saline Bottles, Surgical Gloves, Rice Bags…"
                  required
                  className="form-input w-full text-gray-900 placeholder:text-gray-400"
                />
              </div>

              {/* Priority */}
              <div>
                <label className="form-label mb-2">
                  Priority Level <span className="text-red-500">*</span>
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
                  <label className="form-label">
                    Quantity Required <span className="text-red-500">*</span>
                  </label>
                  <div className="flex items-stretch border border-slate-200 bg-slate-50 focus-within:bg-white focus-within:border-teal-600 focus-within:ring-2 focus-within:ring-teal-500/20">
                    <button
                      type="button"
                      onClick={() =>
                        setForm((f) => {
                          const cur = parseInt(String(f.quantity_required), 10) || 1;
                          return { ...f, quantity_required: Math.max(1, cur - 1) };
                        })
                      }
                      aria-label="Decrease quantity"
                      className="px-3 text-slate-600 hover:bg-slate-200/70 font-bold text-base transition-colors select-none cursor-pointer border-r border-slate-200"
                    >
                      −
                    </button>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={1}
                      step={1}
                      value={form.quantity_required}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val === "") {
                          setForm((f) => ({ ...f, quantity_required: "" }));
                        } else {
                          const num = parseInt(val, 10);
                          if (!isNaN(num) && num >= 0) {
                            setForm((f) => ({ ...f, quantity_required: num }));
                          }
                        }
                      }}
                      onBlur={() => {
                        setForm((f) => {
                          const num = parseInt(String(f.quantity_required), 10);
                          return {
                            ...f,
                            quantity_required: isNaN(num) || num < 1 ? 1 : num,
                          };
                        });
                      }}
                      required
                      title="Quantity Required"
                      placeholder="Enter quantity"
                      className="w-full py-2 px-2 text-center bg-transparent text-sm font-semibold text-gray-900 focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setForm((f) => {
                          const cur = parseInt(String(f.quantity_required), 10) || 0;
                          return { ...f, quantity_required: cur + 1 };
                        })
                      }
                      aria-label="Increase quantity"
                      className="px-3 text-slate-600 hover:bg-slate-200/70 font-bold text-base transition-colors select-none cursor-pointer border-l border-slate-200"
                    >
                      +
                    </button>
                  </div>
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
                    className="form-select"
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
              className="btn btn-primary flex-1 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {submitting ? (
                "Saving…"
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
