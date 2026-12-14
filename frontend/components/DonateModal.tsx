"use client";

import { useState } from "react";
import { Donation, NeedItem } from "@/lib/api";
import {
  AlertCircle,
  CheckCircle2,
  ChevronUp,
  ChevronDown,
} from "lucide-react";
import StandardLoader from "@/components/StandardLoader";
import SuccessCheckmark from "@/components/SuccessCheckmark";
import {
  FieldError,
  RequiredAsterisk,
  getFieldAriaProps,
  getFieldBorderClass,
  isValidEmail,
} from "@/components/FormPrimitives";

export interface DonationFormData {
  quantity: number;
  message: string;
  estimatedDeliveryDate: string;
  donorType: "private" | "organization";
  donorName: string;
  donorEmail: string;
  donorPhone: string;
  donorOrganization?: string;
  donorAddress: string;
  donorContact?: string;
  organizationName?: string;
  organizationProgram?: string;
  organizationOfficerName?: string;
  organizationOfficerDesignation?: string;
  organizationOfficerContact?: string;
  organizationEmail?: string;
  governmentDepartment?: string;
  governmentProgram?: string;
  governmentOfficerName?: string;
  governmentOfficerDesignation?: string;
  governmentOfficerContact?: string;
  governmentEmail?: string;
}

interface DonateModalProps {
  needItem: NeedItem;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export default function DonateModal({
  needItem,
  isOpen,
  onClose,
  onSuccess,
}: DonateModalProps) {
  const [quantity, setQuantity] = useState<number | string>(1);
  const [message, setMessage] = useState("");
  const [estimatedDeliveryDate, setEstimatedDeliveryDate] = useState("");
  const [donorType, setDonorType] = useState<"private" | "organization">(
    "private",
  );

  // Private donor fields
  const [donorName, setDonorName] = useState("");
  const [donorEmail, setDonorEmail] = useState("");
  const [donorPhone, setDonorPhone] = useState("");
  const [donorAddress, setDonorAddress] = useState("");

  // Organization donor fields
  const [organizationName, setOrganizationName] = useState("");
  const [organizationProgram, setOrganizationProgram] = useState("");
  const [organizationOfficerName, setOrganizationOfficerName] = useState("");
  const [organizationOfficerDesignation, setOrganizationOfficerDesignation] =
    useState("");
  const [organizationOfficerContact, setOrganizationOfficerContact] =
    useState("");
  const [organizationEmail, setOrganizationEmail] = useState("");

  const [isLoading, setIsLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<
    "donate" | "cancel" | null
  >(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  if (!isOpen) return null;

  const validateField = (
    field: string,
    value: string,
  ): string | undefined => {
    switch (field) {
      case "quantity": {
        const maxVal =
          needItem.quantity_required - needItem.quantity_confirmed;
        const num = parseInt(value, 10);
        if (!value.trim() || isNaN(num) || num < 1) {
          return "Quantity must be at least 1.";
        }
        if (maxVal > 0 && num > maxVal) {
          return `Quantity cannot exceed remaining need (${maxVal}).`;
        }
        return undefined;
      }
      case "estimatedDeliveryDate":
        return value.trim()
          ? undefined
          : "Estimated delivery date is required.";
      case "donorName":
        return value.trim() ? undefined : "Full name is required.";
      case "donorPhone":
        return value.trim() ? undefined : "Contact number is required.";
      case "donorEmail":
        if (!value.trim()) return "Email address is required.";
        if (!isValidEmail(value)) return "Please enter a valid email address.";
        return undefined;
      case "donorAddress":
        return value.trim() ? undefined : "Address is required.";
      case "organizationName":
        return value.trim() ? undefined : "Organization name is required.";
      case "organizationOfficerContact":
        return value.trim()
          ? undefined
          : "Organization contact number is required.";
      case "organizationOfficerName":
        return value.trim()
          ? undefined
          : "Contact person's full name is required.";
      case "organizationOfficerDesignation":
        return value.trim()
          ? undefined
          : "Contact person's designation is required.";
      case "organizationEmail":
        if (!value.trim()) return "Organization email address is required.";
        if (!isValidEmail(value)) return "Please enter a valid email address.";
        return undefined;
      default:
        return undefined;
    }
  };

  const clearOrRevalidateField = (field: string, value: string) => {
    if (!fieldErrors[field]) return;
    const err = validateField(field, value);
    setFieldErrors((prev) => {
      const next = { ...prev };
      if (err) next[field] = err;
      else delete next[field];
      return next;
    });
  };

  const handleFieldBlur = (field: string, value: string) => {
    const err = validateField(field, value);
    setFieldErrors((prev) => {
      const next = { ...prev };
      if (err) next[field] = err;
      else delete next[field];
      return next;
    });
  };

  const handleDonorTypeChange = (newType: "private" | "organization") => {
    setDonorType(newType);
    setFieldErrors((prev) => {
      const next: Record<string, string> = {};
      if (prev.quantity) next.quantity = prev.quantity;
      if (prev.estimatedDeliveryDate) {
        next.estimatedDeliveryDate = prev.estimatedDeliveryDate;
      }
      return next;
    });
    if (newType === "private") {
      setOrganizationName("");
      setOrganizationProgram("");
      setOrganizationOfficerName("");
      setOrganizationOfficerDesignation("");
      setOrganizationOfficerContact("");
      setOrganizationEmail("");
    } else {
      setDonorName("");
      setDonorEmail("");
      setDonorPhone("");
      setDonorAddress("");
    }
  };

  const hasEnteredData =
    (typeof quantity === "number"
      ? quantity > 1
      : (parseInt(String(quantity), 10) || 0) > 1) ||
    message.trim() !== "" ||
    estimatedDeliveryDate !== "" ||
    donorName.trim() !== "" ||
    donorEmail.trim() !== "" ||
    donorPhone.trim() !== "" ||
    donorAddress.trim() !== "" ||
    organizationName.trim() !== "" ||
    organizationProgram.trim() !== "" ||
    organizationOfficerName.trim() !== "" ||
    organizationOfficerDesignation.trim() !== "" ||
    organizationOfficerContact.trim() !== "" ||
    organizationEmail.trim() !== "";

  const handleDismiss = () => {
    setQuantity(1);
    setMessage("");
    setEstimatedDeliveryDate("");
    setDonorType("private");
    setDonorName("");
    setDonorEmail("");
    setDonorPhone("");
    setDonorAddress("");
    setOrganizationName("");
    setOrganizationProgram("");
    setOrganizationOfficerName("");
    setOrganizationOfficerDesignation("");
    setOrganizationOfficerContact("");
    setOrganizationEmail("");
    setSuccess(false);
    setSubmitError(null);
    setConfirmAction(null);
    setFieldErrors({});
    onClose();
  };

  const handleHeaderClose = () => {
    setSubmitError(null);
    if (confirmAction !== null) {
      setConfirmAction(null);
    } else if (hasEnteredData) {
      setConfirmAction("cancel");
    } else {
      handleDismiss();
    }
  };

  const handlePromptDonate = (e: React.FormEvent) => {
    e.preventDefault();
    const values: Record<string, string> = {
      quantity: String(quantity),
      estimatedDeliveryDate,
      ...(donorType === "private"
        ? { donorName, donorPhone, donorEmail, donorAddress }
        : {
            organizationName,
            organizationOfficerContact,
            organizationOfficerName,
            organizationOfficerDesignation,
            organizationEmail,
          }),
    };
    const nextErrors: Record<string, string> = {};
    for (const [k, v] of Object.entries(values)) {
      const err = validateField(k, v);
      if (err) nextErrors[k] = err;
    }
    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      return;
    }

    const maxVal = needItem.quantity_required - needItem.quantity_confirmed;
    const num =
      typeof quantity === "number" ? quantity : parseInt(String(quantity), 10);
    const validQty = isNaN(num) || num < 1 ? 1 : Math.min(maxVal, num);
    setQuantity(validQty);
    setSubmitError(null);
    setConfirmAction("donate");
  };

  const handleActualSubmit = async () => {
    setIsLoading(true);
    setSubmitError(null);

    // Check if user is authenticated
    const token = localStorage.getItem("accessToken");
    if (!token) {
      window.location.href = "/login";
      setIsLoading(false);
      return;
    }

    try {
      const { createDonation } = await import("@/lib/api");

      const maxVal = needItem.quantity_required - needItem.quantity_confirmed;
      const num =
        typeof quantity === "number"
          ? quantity
          : parseInt(String(quantity), 10);
      const finalQuantity = isNaN(num) || num < 1 ? 1 : Math.min(maxVal, num);

      const donationData: Partial<Donation> = {
        need_item: needItem.id,
        quantity: finalQuantity,
        status: "PENDING",
        message: message,
        estimated_delivery_date: estimatedDeliveryDate || null,
        donor_type: donorType,
      };

      if (donorType === "private") {
        donationData.donor_name = donorName;
        donationData.donor_email = donorEmail;
        donationData.donor_phone = donorPhone;
        donationData.donor_address = donorAddress;
        donationData.organization_name = "";
        donationData.organization_program = "";
        donationData.organization_officer_name = "";
        donationData.organization_officer_designation = "";
        donationData.organization_officer_contact = "";
        donationData.organization_email = "";
      } else {
        donationData.organization_name = organizationName;
        donationData.organization_program = organizationProgram;
        donationData.organization_officer_name = organizationOfficerName;
        donationData.organization_officer_designation =
          organizationOfficerDesignation;
        donationData.organization_officer_contact = organizationOfficerContact;
        donationData.organization_email = organizationEmail;
        donationData.donor_name = "";
        donationData.donor_email = "";
        donationData.donor_phone = "";
        donationData.donor_address = "";
      }

      await createDonation(donationData);

      setSuccess(true);
      setSubmitError(null);
      setConfirmAction(null);
      setIsLoading(false);
      onSuccess();
    } catch (err: unknown) {
      setIsLoading(false);
      setSubmitError(
        err instanceof Error
          ? err.message
          : "Failed to submit donation. Please check your connection and try again.",
      );
      console.error("Donation creation error:", err);
    }
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          handleHeaderClose();
        }
      }}
      className="fixed inset-0 z-[2000] bg-black/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 transition-all duration-200"
    >
      <div className="bg-white rounded-2xl sm:rounded-3xl shadow-2xl max-w-2xl w-full max-h-[92vh] sm:max-h-[88vh] flex flex-col overflow-hidden animate-scale-up">
        {success ? (
          <div className="flex flex-col items-center justify-center py-12 px-6 text-center animate-fade-in my-auto">
            <div className="mb-5 flex items-center justify-center">
              <SuccessCheckmark size="xl" />
            </div>
            <div className="animate-success-content space-y-2 max-w-md">
              <h3 className="text-2xl font-bold text-gray-900 tracking-tight">
                Donation Submitted Successfully!
              </h3>
              <p className="text-gray-600 leading-relaxed text-sm sm:text-base">
                Thank you for your generous donation. The organization will
                review and confirm your pledge shortly.
              </p>
            </div>
            <button
              type="button"
              onClick={handleDismiss}
              className="mt-8 px-8 py-3 bg-blue-600 text-white rounded-xl font-bold hover:bg-blue-700 transition active:scale-95 shadow-sm cursor-pointer"
            >
              Done
            </button>
          </div>
        ) : confirmAction === "cancel" ? (
          /* Cancel Confirmation View */
          <div className="flex flex-col flex-1 overflow-hidden animate-fade-in">
            {/* Sticky Header */}
            <div className="sticky top-0 bg-white border-b border-gray-200 p-5 sm:p-6 shrink-0 z-10">
              <h2 className="text-xl sm:text-2xl font-bold text-gray-900">
                Cancel Donation?
              </h2>
              <p className="text-gray-800 font-semibold mt-0.5">
                {needItem.name}
              </p>
              {needItem.section_detail && (
                <p className="text-gray-500 text-xs sm:text-sm mt-0.5">
                  {needItem.section_detail.organization_name}{" "}
                  {needItem.section_detail.name
                    ? `• ${needItem.section_detail.name}`
                    : ""}
                </p>
              )}
            </div>

            {/* Middle Scrollable Content */}
            <div className="flex-1 overflow-y-auto px-6 sm:px-10 py-10 flex flex-col items-center justify-center text-center">
              <div className="w-16 h-16 bg-rose-100 text-rose-600 rounded-full flex items-center justify-center mx-auto mb-4 shadow-xs">
                <AlertCircle size={32} />
              </div>
              <h4 className="text-xl font-bold text-gray-900 mb-2">
                Are you sure you want to cancel?
              </h4>
              <p className="text-sm text-gray-600 max-w-md leading-relaxed mb-2">
                Any information you have filled in this donation form will be
                lost and your pledge will not be submitted.
              </p>
            </div>

            {/* Sticky Footer */}
            <div className="px-6 py-4 border-t border-gray-100 shrink-0 bg-slate-50/80 sm:bg-white flex gap-3 z-10">
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                className="flex-1 px-4 py-3 rounded-xl border border-gray-200 text-gray-700 font-semibold hover:bg-gray-50 transition active:scale-95 cursor-pointer text-sm"
              >
                Keep Editing
              </button>
              <button
                type="button"
                onClick={handleDismiss}
                className="flex-1 px-4 py-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold transition shadow-sm active:scale-95 cursor-pointer text-sm"
              >
                Yes, Cancel
              </button>
            </div>
          </div>
        ) : confirmAction === "donate" ? (
          /* Donate Confirmation View */
          <div className="flex flex-col flex-1 overflow-hidden animate-fade-in">
            {/* Sticky Header */}
            <div className="sticky top-0 bg-white border-b border-gray-200 p-5 sm:p-6 shrink-0 z-10">
              <h2 className="text-xl sm:text-2xl font-bold text-gray-900">
                Confirm Donation Pledge
              </h2>
              <p className="text-gray-800 font-semibold mt-0.5">
                {needItem.name}
              </p>
              {needItem.section_detail && (
                <p className="text-gray-500 text-xs sm:text-sm mt-0.5">
                  {needItem.section_detail.organization_name}{" "}
                  {needItem.section_detail.name
                    ? `• ${needItem.section_detail.name}`
                    : ""}
                </p>
              )}
            </div>

            {/* Middle Scrollable Content */}
            <div className="flex-1 overflow-y-auto px-6 sm:px-8 py-6 space-y-4">
              <div className="text-center mb-2">
                <div className="w-14 h-14 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center mx-auto mb-3 shadow-xs">
                  <CheckCircle2 size={30} />
                </div>
                <h4 className="text-xl font-bold text-gray-900 mb-1">
                  Ready to confirm your donation?
                </h4>
                <p className="text-xs sm:text-sm text-gray-500 max-w-md mx-auto leading-relaxed">
                  Please review your pledge details before final submission. The
                  recipient hospital will be notified immediately.
                </p>
              </div>

              {/* Summary Details Card */}
              <div className="bg-slate-50 rounded-2xl p-4 sm:p-5 text-left w-full space-y-2.5 border border-slate-200/80 text-xs sm:text-sm shadow-xs">
                <div className="flex justify-between items-start py-1 border-b border-slate-200/50 gap-3">
                  <span className="text-slate-500 font-medium shrink-0">
                    Need Item:
                  </span>
                  <span className="font-bold text-slate-900 text-right">
                    {needItem.name}
                  </span>
                </div>
                <div className="flex justify-between items-start py-1 border-b border-slate-200/50 gap-3">
                  <span className="text-slate-500 font-medium shrink-0">
                    Recipient Organization:
                  </span>
                  <span className="font-semibold text-slate-800 text-right">
                    {needItem.section_detail?.organization_name || "Hospital"}
                    {needItem.section_detail?.name
                      ? ` • ${needItem.section_detail.name}`
                      : ""}
                  </span>
                </div>
                <div className="flex justify-between items-center py-1 border-b border-slate-200/50 gap-3">
                  <span className="text-slate-500 font-medium shrink-0">
                    Pledged Quantity:
                  </span>
                  <span className="font-bold text-blue-700 text-right">
                    {quantity} {needItem.unit}
                  </span>
                </div>
                <div className="flex justify-between items-center py-1 border-b border-slate-200/50 gap-3">
                  <span className="text-slate-500 font-medium shrink-0">
                    Estimated Delivery:
                  </span>
                  <span className="font-semibold text-slate-800 text-right">
                    {estimatedDeliveryDate
                      ? new Date(estimatedDeliveryDate).toLocaleDateString()
                      : "Not specified"}
                  </span>
                </div>
                <div className="flex justify-between items-center py-1 border-b border-slate-200/50 gap-3">
                  <span className="text-slate-500 font-medium shrink-0">
                    Donor Type:
                  </span>
                  <span className="font-semibold text-slate-800 text-right capitalize">
                    {donorType === "private" ? "Private Donor" : "Organization"}
                  </span>
                </div>
                <div className="flex justify-between items-start py-1 border-b border-slate-200/50 gap-3">
                  <span className="text-slate-500 font-medium shrink-0">
                    {donorType === "private"
                      ? "Donor Name:"
                      : "Organization Name:"}
                  </span>
                  <span className="font-semibold text-slate-800 text-right">
                    {donorType === "private" ? donorName : organizationName}
                  </span>
                </div>
                <div className="flex justify-between items-center py-1 border-b border-slate-200/50 gap-3">
                  <span className="text-slate-500 font-medium shrink-0">
                    Contact Number:
                  </span>
                  <span className="font-semibold text-slate-800 text-right">
                    {donorType === "private"
                      ? donorPhone
                      : organizationOfficerContact}
                  </span>
                </div>
                <div className="flex justify-between items-start py-1 border-b border-slate-200/50 gap-3">
                  <span className="text-slate-500 font-medium shrink-0">
                    Email Address:
                  </span>
                  <span className="font-semibold text-slate-800 text-right break-all">
                    {donorType === "private" ? donorEmail : organizationEmail}
                  </span>
                </div>
                {donorType === "private" && donorAddress && (
                  <div className="flex justify-between items-start py-1 border-b border-slate-200/50 gap-3">
                    <span className="text-slate-500 font-medium shrink-0">
                      Address:
                    </span>
                    <span className="font-semibold text-slate-800 text-right">
                      {donorAddress}
                    </span>
                  </div>
                )}
                {donorType === "organization" && organizationProgram && (
                  <div className="flex justify-between items-start py-1 border-b border-slate-200/50 gap-3">
                    <span className="text-slate-500 font-medium shrink-0">
                      Program:
                    </span>
                    <span className="font-semibold text-slate-800 text-right">
                      {organizationProgram}
                    </span>
                  </div>
                )}
                {message && (
                  <div className="flex justify-between items-start pt-1 gap-3">
                    <span className="text-slate-500 font-medium shrink-0">
                      Message:
                    </span>
                    <span className="text-slate-700 text-right italic">
                      &ldquo;{message}&rdquo;
                    </span>
                  </div>
                )}
              </div>

              {submitError && (
                <div
                  role="alert"
                  className="p-3.5 bg-red-50 border border-red-200 rounded-xl flex items-start gap-2.5 text-xs sm:text-sm text-red-700 font-medium"
                >
                  <AlertCircle size={18} className="text-red-500 shrink-0 mt-0.5" />
                  <span>{submitError}</span>
                </div>
              )}
            </div>

            {/* Sticky Footer */}
            <div className="px-6 py-4 border-t border-gray-100 shrink-0 bg-slate-50/80 sm:bg-white flex gap-3 z-10">
              <button
                type="button"
                onClick={() => {
                  setSubmitError(null);
                  setConfirmAction(null);
                }}
                disabled={isLoading}
                className="flex-1 px-4 py-3 rounded-xl border border-gray-200 text-gray-700 font-semibold hover:bg-gray-50 transition active:scale-95 cursor-pointer text-sm"
              >
                Review & Edit
              </button>
              <button
                type="button"
                onClick={handleActualSubmit}
                disabled={isLoading}
                className="flex-1 px-4 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold transition shadow-sm active:scale-95 flex items-center justify-center gap-2 cursor-pointer text-sm disabled:opacity-50"
              >
                {isLoading && <StandardLoader variant="inline" className="w-4 h-4" />}
                {isLoading ? "Submitting..." : "Yes, Confirm Donation"}
              </button>
            </div>
          </div>
        ) : (
          /* Main Donation Form View */
          <>
            {/* Sticky Header */}
            <div className="sticky top-0 bg-white border-b border-gray-200 p-5 sm:p-6 shrink-0 z-10">
              <h2 className="text-xl sm:text-2xl font-bold text-gray-900">
                Make a Donation
              </h2>
              <p className="text-gray-800 font-semibold mt-0.5">
                {needItem.name}
              </p>
              {needItem.section_detail && (
                <p className="text-gray-500 text-xs sm:text-sm mt-0.5">
                  {needItem.section_detail.organization_name}{" "}
                  {needItem.section_detail.name
                    ? `• ${needItem.section_detail.name}`
                    : ""}
                </p>
              )}
            </div>

            {/* Form wrapping scrollable middle content & sticky footer */}
            <form
              noValidate
              onSubmit={handlePromptDonate}
              className="flex flex-col flex-1 overflow-hidden min-h-0"
            >
              {/* Scrollable Form Body */}
              <div className="overflow-y-auto p-5 sm:p-6 space-y-5 flex-1 overscroll-contain">
                {/* Quantity Section */}
                <div>
                  <label
                    htmlFor="donate-quantity"
                    className="block text-sm font-semibold text-gray-700 mb-2"
                  >
                    Quantity to Donate ({needItem.unit})
                    <RequiredAsterisk />
                  </label>
                  <div className="flex items-center gap-3 sm:gap-4">
                    <div className="relative flex-1">
                      <input
                        id="donate-quantity"
                        name="quantity"
                        autoComplete="off"
                        type="number"
                        min="1"
                        max={
                          needItem.quantity_required -
                          needItem.quantity_confirmed
                        }
                        {...getFieldAriaProps(
                          fieldErrors.quantity,
                          "donate-quantity-error",
                          true,
                        )}
                        value={quantity}
                        onChange={(e) => {
                          const raw = e.target.value;
                          if (raw === "") {
                            setQuantity("");
                            clearOrRevalidateField("quantity", "");
                            return;
                          }
                          const parsed = parseInt(raw, 10);
                          if (!isNaN(parsed)) {
                            const maxVal =
                              needItem.quantity_required -
                              needItem.quantity_confirmed;
                            const clamped =
                              maxVal > 0 && parsed > maxVal ? maxVal : parsed;
                            setQuantity(clamped);
                            clearOrRevalidateField("quantity", String(clamped));
                          }
                        }}
                        onBlur={() =>
                          handleFieldBlur("quantity", String(quantity))
                        }
                        onFocus={(e) => e.target.select()}
                        aria-label="Quantity to donate"
                        className={`w-full pl-3.5 pr-8 py-2.5 border rounded-xl focus:outline-none bg-white text-gray-900 font-medium [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none ${getFieldBorderClass(
                          fieldErrors.quantity,
                          "border-gray-300 focus:ring-2 focus:ring-blue-500",
                        )}`}
                      />
                      {/* Embedded Stepper Arrows - always visible on all devices (Mobile, Foldables, Tablets, Smart Displays, Desktop) */}
                      <div className="absolute right-1.5 top-1 bottom-1 flex flex-col justify-center select-none pointer-events-auto">
                        <button
                          type="button"
                          onClick={() => {
                            const maxVal =
                              needItem.quantity_required -
                              needItem.quantity_confirmed;
                            const current =
                              typeof quantity === "number"
                                ? quantity
                                : parseInt(String(quantity), 10) || 0;
                            const nextVal = Math.min(
                              maxVal,
                              Math.max(1, current + 1),
                            );
                            setQuantity(nextVal);
                            clearOrRevalidateField("quantity", String(nextVal));
                          }}
                          className="h-4 w-5 flex items-center justify-center text-gray-500 hover:text-blue-600 active:text-blue-700 active:scale-90 transition cursor-pointer"
                          aria-label="Increase quantity"
                        >
                          <ChevronUp size={13} strokeWidth={2.8} />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const current =
                              typeof quantity === "number"
                                ? quantity
                                : parseInt(String(quantity), 10) || 1;
                            const nextVal = Math.max(1, current - 1);
                            setQuantity(nextVal);
                            clearOrRevalidateField("quantity", String(nextVal));
                          }}
                          className="h-4 w-5 flex items-center justify-center text-gray-500 hover:text-blue-600 active:text-blue-700 active:scale-90 transition cursor-pointer"
                          aria-label="Decrease quantity"
                        >
                          <ChevronDown size={13} strokeWidth={2.8} />
                        </button>
                      </div>
                    </div>
                    <span className="text-xs sm:text-sm text-gray-500 font-medium bg-gray-50 px-3 py-2.5 rounded-xl border border-gray-200 shrink-0">
                      Required:{" "}
                      {needItem.quantity_required - needItem.quantity_confirmed}{" "}
                      {needItem.unit}
                    </span>
                  </div>
                  <FieldError
                    id="donate-quantity-error"
                    error={fieldErrors.quantity}
                  />
                </div>

                {/* Message */}
                <div>
                  <div className="flex justify-between items-center mb-2">
                    <label
                      htmlFor="donate-message"
                      className="block text-sm font-semibold text-gray-700"
                    >
                      Message
                    </label>
                    <span
                      className={`text-xs font-medium ${message.length >= 500 ? "text-red-500" : message.length >= 450 ? "text-amber-500" : "text-gray-400"}`}
                    >
                      {message.length}/500
                    </span>
                  </div>
                  <textarea
                    id="donate-message"
                    name="message"
                    autoComplete="off"
                    maxLength={500}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Add an optional message with your donation (max 500 characters)..."
                    aria-label="Donation message"
                    rows={3}
                    className="w-full px-3.5 py-2.5 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white text-gray-900 font-medium resize-y"
                  />
                </div>

                {/* Delivery Date */}
                <div>
                  <label
                    htmlFor="donate-delivery-date"
                    className="block text-sm font-semibold text-gray-700 mb-2"
                  >
                    Estimated Delivery Date
                    <RequiredAsterisk />
                  </label>
                  <input
                    id="donate-delivery-date"
                    name="delivery_date"
                    autoComplete="off"
                    type="date"
                    {...getFieldAriaProps(
                      fieldErrors.estimatedDeliveryDate,
                      "donate-delivery-date-error",
                      true,
                    )}
                    value={estimatedDeliveryDate}
                    onChange={(e) => {
                      const val = e.target.value;
                      setEstimatedDeliveryDate(val);
                      clearOrRevalidateField("estimatedDeliveryDate", val);
                    }}
                    onBlur={() =>
                      handleFieldBlur(
                        "estimatedDeliveryDate",
                        estimatedDeliveryDate,
                      )
                    }
                    aria-label="Estimated delivery date"
                    className={`w-full px-3.5 py-2.5 border rounded-xl focus:outline-none bg-white text-gray-900 font-medium ${getFieldBorderClass(
                      fieldErrors.estimatedDeliveryDate,
                      "border-gray-300 focus:ring-2 focus:ring-blue-500",
                    )}`}
                  />
                  <FieldError
                    id="donate-delivery-date-error"
                    error={fieldErrors.estimatedDeliveryDate}
                  />
                </div>

                {/* Donor Type */}
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2.5">
                    Donor Type
                  </label>
                  <div className="flex gap-6">
                    <label
                      htmlFor="donate-type-private"
                      className="flex items-center cursor-pointer select-none"
                    >
                      <input
                        id="donate-type-private"
                        name="donor_type"
                        type="radio"
                        value="private"
                        checked={donorType === "private"}
                        onChange={() => handleDonorTypeChange("private")}
                        className="mr-2 text-blue-600 focus:ring-blue-500"
                      />
                      <span className="text-sm font-medium text-gray-800">
                        Private Donor
                      </span>
                    </label>
                    <label
                      htmlFor="donate-type-org"
                      className="flex items-center cursor-pointer select-none"
                    >
                      <input
                        id="donate-type-org"
                        name="donor_type"
                        type="radio"
                        value="organization"
                        checked={donorType === "organization"}
                        onChange={() => handleDonorTypeChange("organization")}
                        className="mr-2 text-blue-600 focus:ring-blue-500"
                      />
                      <span className="text-sm font-medium text-gray-800">
                        Organization
                      </span>
                    </label>
                  </div>
                </div>

                {/* Conditional Donor Fields */}
                {donorType === "private" ? (
                  <div className="space-y-4 bg-blue-50/70 p-4 sm:p-5 rounded-2xl border border-blue-100">
                    <h3 className="font-bold text-gray-900 text-sm">
                      Donor Information
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div>
                        <label
                          htmlFor="donate-donor-name"
                          className="block text-xs font-semibold text-gray-700 mb-1.5"
                        >
                          Full Name
                          <RequiredAsterisk />
                        </label>
                        <input
                          id="donate-donor-name"
                          name="donor_name"
                          autoComplete="name"
                          type="text"
                          {...getFieldAriaProps(
                            fieldErrors.donorName,
                            "donate-donor-name-error",
                            true,
                          )}
                          placeholder="e.g., John Doe"
                          value={donorName}
                          onChange={(e) => {
                            const val = e.target.value;
                            setDonorName(val);
                            clearOrRevalidateField("donorName", val);
                          }}
                          onBlur={() =>
                            handleFieldBlur("donorName", donorName)
                          }
                          className={`w-full px-3.5 py-2.5 border rounded-xl focus:outline-none bg-white text-gray-900 text-sm font-medium placeholder:text-gray-400 placeholder:font-normal ${getFieldBorderClass(
                            fieldErrors.donorName,
                            "border-gray-300 focus:ring-2 focus:ring-blue-500",
                          )}`}
                        />
                        <FieldError
                          id="donate-donor-name-error"
                          error={fieldErrors.donorName}
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="donate-donor-phone"
                          className="block text-xs font-semibold text-gray-700 mb-1.5"
                        >
                          Contact Number
                          <RequiredAsterisk />
                        </label>
                        <input
                          id="donate-donor-phone"
                          name="donor_phone"
                          autoComplete="tel"
                          type="tel"
                          {...getFieldAriaProps(
                            fieldErrors.donorPhone,
                            "donate-donor-phone-error",
                            true,
                          )}
                          placeholder="+94 76 562 8940"
                          value={donorPhone}
                          onChange={(e) => {
                            const val = e.target.value;
                            setDonorPhone(val);
                            clearOrRevalidateField("donorPhone", val);
                          }}
                          onBlur={() =>
                            handleFieldBlur("donorPhone", donorPhone)
                          }
                          className={`w-full px-3.5 py-2.5 border rounded-xl focus:outline-none bg-white text-gray-900 text-sm font-medium placeholder:text-gray-400 placeholder:font-normal ${getFieldBorderClass(
                            fieldErrors.donorPhone,
                            "border-gray-300 focus:ring-2 focus:ring-blue-500",
                          )}`}
                        />
                        <FieldError
                          id="donate-donor-phone-error"
                          error={fieldErrors.donorPhone}
                        />
                      </div>
                    </div>
                    <div>
                      <label
                        htmlFor="donate-donor-email"
                        className="block text-xs font-semibold text-gray-700 mb-1.5"
                      >
                        Email Address
                        <RequiredAsterisk />
                      </label>
                      <input
                        id="donate-donor-email"
                        name="donor_email"
                        autoComplete="email"
                        type="email"
                        {...getFieldAriaProps(
                          fieldErrors.donorEmail,
                          "donate-donor-email-error",
                          true,
                        )}
                        placeholder="e.g., john.doe@example.com"
                        value={donorEmail}
                        onChange={(e) => {
                          const val = e.target.value;
                          setDonorEmail(val);
                          clearOrRevalidateField("donorEmail", val);
                        }}
                        onBlur={() =>
                          handleFieldBlur("donorEmail", donorEmail)
                        }
                        className={`w-full px-3.5 py-2.5 border rounded-xl focus:outline-none bg-white text-gray-900 text-sm font-medium placeholder:text-gray-400 placeholder:font-normal ${getFieldBorderClass(
                          fieldErrors.donorEmail,
                          "border-gray-300 focus:ring-2 focus:ring-blue-500",
                        )}`}
                      />
                      <FieldError
                        id="donate-donor-email-error"
                        error={fieldErrors.donorEmail}
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="donate-donor-address"
                        className="block text-xs font-semibold text-gray-700 mb-1.5"
                      >
                        Address
                        <RequiredAsterisk />
                      </label>
                      <textarea
                        id="donate-donor-address"
                        name="donor_address"
                        autoComplete="street-address"
                        {...getFieldAriaProps(
                          fieldErrors.donorAddress,
                          "donate-donor-address-error",
                          true,
                        )}
                        placeholder="e.g., No. 123, Galle Road, Colombo 03"
                        value={donorAddress}
                        onChange={(e) => {
                          const val = e.target.value;
                          setDonorAddress(val);
                          clearOrRevalidateField("donorAddress", val);
                        }}
                        onBlur={() =>
                          handleFieldBlur("donorAddress", donorAddress)
                        }
                        rows={2}
                        className={`w-full px-3.5 py-2.5 border rounded-xl focus:outline-none bg-white text-gray-900 text-sm font-medium placeholder:text-gray-400 placeholder:font-normal resize-y ${getFieldBorderClass(
                          fieldErrors.donorAddress,
                          "border-gray-300 focus:ring-2 focus:ring-blue-500",
                        )}`}
                      />
                      <FieldError
                        id="donate-donor-address-error"
                        error={fieldErrors.donorAddress}
                      />
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4 bg-emerald-50/70 p-4 sm:p-5 rounded-2xl border border-emerald-100">
                    <h3 className="font-bold text-gray-900 text-sm">
                      Organization Information
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div>
                        <label
                          htmlFor="donate-org-name"
                          className="block text-xs font-semibold text-gray-700 mb-1.5"
                        >
                          Organization Name
                          <RequiredAsterisk />
                        </label>
                        <input
                          id="donate-org-name"
                          name="organization_name"
                          autoComplete="organization"
                          type="text"
                          {...getFieldAriaProps(
                            fieldErrors.organizationName,
                            "donate-org-name-error",
                            true,
                          )}
                          placeholder="e.g., Rotary Club Colombo"
                          value={organizationName}
                          onChange={(e) => {
                            const val = e.target.value;
                            setOrganizationName(val);
                            clearOrRevalidateField("organizationName", val);
                          }}
                          onBlur={() =>
                            handleFieldBlur(
                              "organizationName",
                              organizationName,
                            )
                          }
                          className={`w-full px-3.5 py-2.5 border rounded-xl focus:outline-none bg-white text-gray-900 text-sm font-medium placeholder:text-gray-400 placeholder:font-normal ${getFieldBorderClass(
                            fieldErrors.organizationName,
                            "border-gray-300 focus:ring-2 focus:ring-blue-500",
                          )}`}
                        />
                        <FieldError
                          id="donate-org-name-error"
                          error={fieldErrors.organizationName}
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="donate-org-program"
                          className="block text-xs font-semibold text-gray-700 mb-1.5"
                        >
                          Program Name
                        </label>
                        <input
                          id="donate-org-program"
                          name="organization_program"
                          autoComplete="off"
                          type="text"
                          placeholder="e.g., Healthcare Aid Project"
                          value={organizationProgram}
                          onChange={(e) =>
                            setOrganizationProgram(e.target.value)
                          }
                          className="w-full px-3.5 py-2.5 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white text-gray-900 text-sm font-medium placeholder:text-gray-400 placeholder:font-normal"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="donate-officer-phone"
                          className="block text-xs font-semibold text-gray-700 mb-1.5"
                        >
                          Organization&apos;s Contact Number
                          <RequiredAsterisk />
                        </label>
                        <input
                          id="donate-officer-phone"
                          name="officer_phone"
                          autoComplete="tel"
                          type="tel"
                          {...getFieldAriaProps(
                            fieldErrors.organizationOfficerContact,
                            "donate-officer-phone-error",
                            true,
                          )}
                          placeholder="+94 76 562 8940"
                          value={organizationOfficerContact}
                          onChange={(e) => {
                            const val = e.target.value;
                            setOrganizationOfficerContact(val);
                            clearOrRevalidateField(
                              "organizationOfficerContact",
                              val,
                            );
                          }}
                          onBlur={() =>
                            handleFieldBlur(
                              "organizationOfficerContact",
                              organizationOfficerContact,
                            )
                          }
                          className={`w-full px-3.5 py-2.5 border rounded-xl focus:outline-none bg-white text-gray-900 text-sm font-medium placeholder:text-gray-400 placeholder:font-normal ${getFieldBorderClass(
                            fieldErrors.organizationOfficerContact,
                            "border-gray-300 focus:ring-2 focus:ring-blue-500",
                          )}`}
                        />
                        <FieldError
                          id="donate-officer-phone-error"
                          error={fieldErrors.organizationOfficerContact}
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="donate-officer-name"
                          className="block text-xs font-semibold text-gray-700 mb-1.5"
                        >
                          Contact Person&apos;s Full Name
                          <RequiredAsterisk />
                        </label>
                        <input
                          id="donate-officer-name"
                          name="officer_name"
                          autoComplete="name"
                          type="text"
                          {...getFieldAriaProps(
                            fieldErrors.organizationOfficerName,
                            "donate-officer-name-error",
                            true,
                          )}
                          placeholder="e.g., Dr. Kamal Perera"
                          value={organizationOfficerName}
                          onChange={(e) => {
                            const val = e.target.value;
                            setOrganizationOfficerName(val);
                            clearOrRevalidateField(
                              "organizationOfficerName",
                              val,
                            );
                          }}
                          onBlur={() =>
                            handleFieldBlur(
                              "organizationOfficerName",
                              organizationOfficerName,
                            )
                          }
                          className={`w-full px-3.5 py-2.5 border rounded-xl focus:outline-none bg-white text-gray-900 text-sm font-medium placeholder:text-gray-400 placeholder:font-normal ${getFieldBorderClass(
                            fieldErrors.organizationOfficerName,
                            "border-gray-300 focus:ring-2 focus:ring-blue-500",
                          )}`}
                        />
                        <FieldError
                          id="donate-officer-name-error"
                          error={fieldErrors.organizationOfficerName}
                        />
                      </div>
                    </div>
                    <div>
                      <label
                        htmlFor="donate-officer-designation"
                        className="block text-xs font-semibold text-gray-700 mb-1.5"
                      >
                        Contact Person&apos;s Designation
                        <RequiredAsterisk />
                      </label>
                      <input
                        id="donate-officer-designation"
                        name="officer_designation"
                        autoComplete="organization-title"
                        type="text"
                        {...getFieldAriaProps(
                          fieldErrors.organizationOfficerDesignation,
                          "donate-officer-designation-error",
                          true,
                        )}
                        placeholder="e.g., Project Director / Coordinator"
                        value={organizationOfficerDesignation}
                        onChange={(e) => {
                          const val = e.target.value;
                          setOrganizationOfficerDesignation(val);
                          clearOrRevalidateField(
                            "organizationOfficerDesignation",
                            val,
                          );
                        }}
                        onBlur={() =>
                          handleFieldBlur(
                            "organizationOfficerDesignation",
                            organizationOfficerDesignation,
                          )
                        }
                        className={`w-full px-3.5 py-2.5 border rounded-xl focus:outline-none bg-white text-gray-900 text-sm font-medium placeholder:text-gray-400 placeholder:font-normal ${getFieldBorderClass(
                          fieldErrors.organizationOfficerDesignation,
                          "border-gray-300 focus:ring-2 focus:ring-blue-500",
                        )}`}
                      />
                      <FieldError
                        id="donate-officer-designation-error"
                        error={fieldErrors.organizationOfficerDesignation}
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="donate-org-email"
                        className="block text-xs font-semibold text-gray-700 mb-1.5"
                      >
                        Organization&apos;s Email Address
                        <RequiredAsterisk />
                      </label>
                      <input
                        id="donate-org-email"
                        name="organization_email"
                        autoComplete="email"
                        type="email"
                        {...getFieldAriaProps(
                          fieldErrors.organizationEmail,
                          "donate-org-email-error",
                          true,
                        )}
                        placeholder="e.g., contact@rotarycolombo.org"
                        value={organizationEmail}
                        onChange={(e) => {
                          const val = e.target.value;
                          setOrganizationEmail(val);
                          clearOrRevalidateField("organizationEmail", val);
                        }}
                        onBlur={() =>
                          handleFieldBlur(
                            "organizationEmail",
                            organizationEmail,
                          )
                        }
                        className={`w-full px-3.5 py-2.5 border rounded-xl focus:outline-none bg-white text-gray-900 text-sm font-medium placeholder:text-gray-400 placeholder:font-normal ${getFieldBorderClass(
                          fieldErrors.organizationEmail,
                          "border-gray-300 focus:ring-2 focus:ring-blue-500",
                        )}`}
                      />
                      <FieldError
                        id="donate-org-email-error"
                        error={fieldErrors.organizationEmail}
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Sticky Footer buttons */}
              <div className="flex gap-3 px-5 sm:px-6 py-4 border-t border-gray-100 shrink-0 bg-slate-50/80 sm:bg-white z-10">
                <button
                  type="button"
                  onClick={() => setConfirmAction("cancel")}
                  className="flex-1 px-4 py-3 border border-gray-200 text-gray-700 rounded-xl hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200 font-semibold transition active:scale-95 cursor-pointer text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isLoading}
                  className="flex-1 px-4 py-3 bg-blue-600 text-white rounded-xl hover:bg-blue-700 font-bold transition shadow-sm active:scale-95 flex items-center justify-center gap-2 cursor-pointer text-sm"
                >
                  Donate
                </button>
              </div>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
