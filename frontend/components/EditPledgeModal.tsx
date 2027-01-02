"use client";

import { useRef, useState } from "react";
import { Donation, NeedItem, unitLabels, updateDonation } from "@/lib/api";
import { AlertCircle, CheckCircle2, ChevronDown, ChevronUp } from "lucide-react";
import ModalCloseButton from "@/components/ModalCloseButton";
import {
  getTodayLocalDateString,
  isValidEmail,
} from "@/components/FormPrimitives";
import PhoneNumberInput, {
  validatePhoneNumber,
} from "@/components/PhoneNumberInput";
import { translateServerText, useLanguage, useT } from "@/lib/i18n";
import { useEscapeKey } from "@/lib/useEscapeKey";
import { popupProps } from "@/lib/popup";

interface EditPledgeModalProps {
  donation: Donation;
  need: NeedItem | null;
  onClose: () => void;
  onSaved: () => void;
}

export default function EditPledgeModal({
  donation,
  need,
  onClose,
  onSaved,
}: EditPledgeModalProps) {
  const t = useT();
  const language = useLanguage();
  const initialEditValues = {
    quantity: donation.quantity,
    deliveryDate: donation.estimated_delivery_date ? donation.estimated_delivery_date.split("T")[0] : "",
    message: donation.message || "",
    donorName: donation.donor_name || "",
    donorPhone: donation.donor_phone || donation.donor_contact || "",
    donorEmail: donation.donor_email || "",
    donorAddress: donation.donor_address || "",
    orgName: donation.organization_name || donation.donor_organization || "",
    orgProgram: donation.organization_program || donation.government_program || "",
    officerName: donation.organization_officer_name || donation.government_officer_name || donation.donor_name || "",
    officerDesignation: donation.organization_officer_designation || donation.government_officer_designation || "",
    officerPhone: donation.organization_officer_contact || donation.government_officer_contact || donation.donor_phone || "",
    orgEmail: donation.organization_email || donation.government_email || donation.donor_email || "",
  };

  const [editQuantity, setEditQuantity] = useState<number | string>(initialEditValues.quantity);
  const [editDeliveryDate, setEditDeliveryDate] = useState(initialEditValues.deliveryDate);
  const [editMessage, setEditMessage] = useState(initialEditValues.message);
  const [editDonorName, setEditDonorName] = useState(initialEditValues.donorName);
  const [editDonorPhone, setEditDonorPhone] = useState(initialEditValues.donorPhone);
  const [editDonorEmail, setEditDonorEmail] = useState(initialEditValues.donorEmail);
  const [editDonorAddress, setEditDonorAddress] = useState(initialEditValues.donorAddress);
  const [editOrgName, setEditOrgName] = useState(initialEditValues.orgName);
  const [editOrgProgram, setEditOrgProgram] = useState(initialEditValues.orgProgram);
  const [editOfficerName, setEditOfficerName] = useState(initialEditValues.officerName);
  const [editOfficerDesignation, setEditOfficerDesignation] = useState(initialEditValues.officerDesignation);
  const [editOfficerPhone, setEditOfficerPhone] = useState(initialEditValues.officerPhone);
  const [editOrgEmail, setEditOrgEmail] = useState(initialEditValues.orgEmail);
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [editConfirmAction, setEditConfirmAction] = useState<"save" | "discard" | null>(null);
  const [error, setError] = useState("");
  const bodyRef = useRef<HTMLDivElement>(null);

  // The message is at the top of the form, the button at the bottom.
  const showFormError = (message: string) => {
    setError(message);
    bodyRef.current?.scrollTo({ top: 0, behavior: "smooth" });
  };

  const isEditOrg = donation.donor_type === "organization" || Boolean(donation.organization_name);
  const unitCode = need?.unit || donation.need_item_detail?.unit;
  const currentUnit = t(unitLabels[unitCode as NeedItem["unit"]] ?? "Units");
  const realTimeRequired = need ? Math.max(
    1,
    (need.quantity_required - (need.quantity_confirmed || 0)) +
      (donation.status === "CONFIRMED" ? donation.quantity : 0)
  ) : (donation.quantity || 1);

  const parsedEditQty = typeof editQuantity === "number" ? editQuantity : (parseInt(String(editQuantity), 10) || 0);
  const hasEditChanges = Boolean(
    (
      parsedEditQty !== initialEditValues.quantity ||
      editDeliveryDate !== initialEditValues.deliveryDate ||
      editMessage !== initialEditValues.message ||
      (isEditOrg ? (
        editOrgName !== initialEditValues.orgName ||
        editOrgProgram !== initialEditValues.orgProgram ||
        editOfficerName !== initialEditValues.officerName ||
        editOfficerDesignation !== initialEditValues.officerDesignation ||
        editOfficerPhone !== initialEditValues.officerPhone ||
        editOrgEmail !== initialEditValues.orgEmail
      ) : (
        editDonorName !== initialEditValues.donorName ||
        editDonorPhone !== initialEditValues.donorPhone ||
        editDonorEmail !== initialEditValues.donorEmail ||
        editDonorAddress !== initialEditValues.donorAddress
      ))
    )
  );

  const handlePromptDiscard = () => {
    if (!hasEditChanges) return;
    setEditConfirmAction("discard");
  };

  const handleConfirmDiscard = () => {
    onClose();
  };

  const handlePromptSave = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!hasEditChanges || isSavingEdit) return;
    const numQty = typeof editQuantity === "number" ? editQuantity : parseInt(String(editQuantity), 10);
    if (isNaN(numQty) || numQty < 1) {
      showFormError(t("Please enter a valid quantity of 1 or more."));
      return;
    }
    const validatedQty = realTimeRequired ? Math.min(realTimeRequired, numQty) : numQty;
    setEditQuantity(validatedQty);
    const todayDate = getTodayLocalDateString();
    if (
      editDeliveryDate &&
      editDeliveryDate !== initialEditValues.deliveryDate &&
      editDeliveryDate < todayDate
    ) {
      showFormError(t("Estimated delivery date cannot be in the past."));
      return;
    }
    if (isEditOrg) {
      if (!editOrgName.trim() || !editOfficerName.trim() || !editOfficerDesignation.trim() || !editOfficerPhone.trim() || !editOrgEmail.trim()) {
        showFormError(t("Please fill in all required organization contact fields."));
        return;
      }
      const officerPhoneErr = validatePhoneNumber(editOfficerPhone, {
        required: true,
        requiredMessage: t("Officer contact number is required."),
        translation: { t, language },
      });
      if (officerPhoneErr) {
        showFormError(officerPhoneErr);
        return;
      }
    } else {
      if (!editDonorName.trim() || !editDonorPhone.trim() || !editDonorEmail.trim() || !editDonorAddress.trim()) {
        showFormError(t("Please fill in all required donor contact fields."));
        return;
      }
      const donorPhoneErr = validatePhoneNumber(editDonorPhone, {
        required: true,
        requiredMessage: t("Contact number is required."),
        translation: { t, language },
      });
      if (donorPhoneErr) {
        showFormError(donorPhoneErr);
        return;
      }
    }
    if (!isValidEmail(isEditOrg ? editOrgEmail : editDonorEmail)) {
      showFormError(t("Please enter a valid email address."));
      return;
    }
    setEditConfirmAction("save");
  };

  const handleConfirmSave = async () => {
    setIsSavingEdit(true);
    setError("");

    try {
      const numQty = typeof editQuantity === "number" ? editQuantity : parseInt(String(editQuantity), 10) || 1;
      const updateData: Partial<Donation> = {
        quantity: numQty,
        estimated_delivery_date: editDeliveryDate || null,
        message: editMessage,
      };

      if (!isEditOrg) {
        updateData.donor_name = editDonorName;
        updateData.donor_phone = editDonorPhone;
        updateData.donor_email = editDonorEmail;
        updateData.donor_address = editDonorAddress;
      } else {
        updateData.organization_name = editOrgName;
        updateData.organization_program = editOrgProgram;
        updateData.organization_officer_name = editOfficerName;
        updateData.organization_officer_designation = editOfficerDesignation;
        updateData.organization_officer_contact = editOfficerPhone;
        updateData.organization_email = editOrgEmail;
        updateData.government_officer_name = editOfficerName;
        updateData.government_officer_contact = editOfficerPhone;
        updateData.government_email = editOrgEmail;
      }

      await updateDonation(donation.id, updateData);
      onSaved();
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? translateServerText(t, err.message)
          : t("Failed to update pledge."),
      );
      setEditConfirmAction(null);
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleCloseEditModal = () => {
    if (isSavingEdit) return;
    if (hasEditChanges) {
      setEditConfirmAction("discard");
    } else {
      onClose();
    }
  };

  useEscapeKey(true, () => {
    if (editConfirmAction !== null && !isSavingEdit) setEditConfirmAction(null);
    else handleCloseEditModal();
  });

  return (
    <div className="fixed inset-0 bg-slate-900/50 flex items-center justify-center p-3 sm:p-4 z-[1100] animate-fade-in">
      <div {...popupProps(t("Edit Donation Pledge"))} className="bg-white rounded-2xl max-w-lg w-full shadow-2xl animate-scale-up max-h-[92vh] sm:max-h-[88vh] flex flex-col overflow-hidden">
        {editConfirmAction === null ? (
          <>
            <div className="flex justify-between items-center px-5 sm:px-8 py-4 sm:py-5 border-b border-slate-100 shrink-0 bg-white z-10">
              <h3 className="text-base sm:text-lg font-bold text-slate-900">
                {t("Edit Donation Pledge")}
              </h3>
              <ModalCloseButton onClick={handleCloseEditModal} />
            </div>

            <form
              noValidate
              onSubmit={handlePromptSave}
              className="flex flex-col flex-1 overflow-hidden min-h-0"
            >
              <div
                ref={bodyRef}
                className="overflow-y-auto px-5 sm:px-8 py-4 sm:py-5 space-y-4 flex-1 overscroll-contain"
              >
                {error && (
                  <p
                    role="alert"
                    className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700"
                  >
                    {error}
                  </p>
                )}
                <div className="bg-slate-50 p-4 rounded-2xl space-y-2 border border-slate-100">
                  <div className="flex justify-between items-start gap-2">
                    <div>
                      <p className="text-xs text-slate-400 font-bold uppercase tracking-wider">
                        {t("Item Details")}
                      </p>
                      <p className="font-bold text-slate-800 text-sm mt-0.5">
                        {donation.need_item_detail?.name}
                      </p>
                    </div>
                    <span className="text-xs font-bold text-blue-700 bg-blue-50 px-2.5 py-1 rounded-lg border border-blue-100 shrink-0">
                      {t("{quantity} {unit} needed", {
                        quantity: realTimeRequired,
                        unit: currentUnit,
                      })}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 font-medium">
                    {t("Recipient:")}{" "}
                    {need?.section_detail
                      ?.organization_name || t("Organization")}{" "}
                    •{" "}
                    {need?.section_detail
                      ?.name || t("Section")}
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="edit-pledge-quantity"
                    className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2"
                  >
                    {t("Quantity ({unit})", { unit: currentUnit })}{" "}
                    <span className="text-red-500">*</span>
                  </label>
                  <div className="flex items-center gap-3 sm:gap-4">
                    <div className="relative flex-1">
                      <input
                        id="edit-pledge-quantity"
                        name="quantity"
                        autoComplete="off"
                        type="number"
                        min="1"
                        max={realTimeRequired}
                        value={editQuantity}
                        onChange={(e) => {
                          const val = e.target.value;
                          if (val === "") {
                            setEditQuantity("");
                            return;
                          }
                          const parsed = parseInt(val, 10);
                          if (!isNaN(parsed)) {
                            if (realTimeRequired && parsed > realTimeRequired) {
                              setEditQuantity(realTimeRequired);
                            } else {
                              setEditQuantity(parsed);
                            }
                          }
                        }}
                        onBlur={() => {
                          const num =
                            typeof editQuantity === "number"
                              ? editQuantity
                              : parseInt(String(editQuantity), 10);
                          if (isNaN(num) || num < 1) {
                            setEditQuantity(1);
                          } else if (realTimeRequired && num > realTimeRequired) {
                            setEditQuantity(realTimeRequired);
                          } else {
                            setEditQuantity(num);
                          }
                        }}
                        onFocus={(e) => e.target.select()}
                        className="w-full pl-4 pr-8 py-2.5 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm bg-white text-gray-900 font-medium [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                        required
                      />
                      <div className="absolute right-1.5 top-1 bottom-1 flex flex-col justify-center select-none pointer-events-auto">
                        <button
                          type="button"
                          onClick={() => {
                            const curr =
                              typeof editQuantity === "number"
                                ? editQuantity
                                : parseInt(String(editQuantity), 10) || 0;
                            setEditQuantity(
                              realTimeRequired
                                ? Math.min(realTimeRequired, curr + 1)
                                : curr + 1
                            );
                          }}
                          className="h-4 w-5 flex items-center justify-center text-gray-400 hover:text-blue-600 cursor-pointer"
                          aria-label={t("Increase quantity")}
                        >
                          <ChevronUp size={13} strokeWidth={2.8} />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const curr =
                              typeof editQuantity === "number"
                                ? editQuantity
                                : parseInt(String(editQuantity), 10) || 1;
                            setEditQuantity(Math.max(1, curr - 1));
                          }}
                          className="h-4 w-5 flex items-center justify-center text-gray-400 hover:text-blue-600 cursor-pointer"
                          aria-label={t("Decrease quantity")}
                        >
                          <ChevronDown size={13} strokeWidth={2.8} />
                        </button>
                      </div>
                    </div>
                    <span className="text-xs sm:text-sm text-gray-500 font-medium bg-gray-50 px-3 py-2.5 rounded-xl border border-gray-200 shrink-0">
                      {t("Required: {quantity} {unit}", {
                        quantity: realTimeRequired,
                        unit: currentUnit,
                      })}
                    </span>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="edit-pledge-delivery-date"
                    className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2"
                  >
                    {t("Estimated Delivery Date")}
                  </label>
                  <input
                    id="edit-pledge-delivery-date"
                    name="delivery_date"
                    autoComplete="off"
                    type="date"
                    min={getTodayLocalDateString()}
                    value={editDeliveryDate}
                    onChange={(e) => setEditDeliveryDate(e.target.value)}
                    className="w-full px-4 py-2.5 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm bg-white text-gray-900 font-medium"
                  />
                </div>

                <div>
                  <label
                    htmlFor="edit-pledge-message"
                    className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2"
                  >
                    {t("Message / Notes")}
                  </label>
                  <textarea
                    id="edit-pledge-message"
                    name="message"
                    autoComplete="off"
                    placeholder={t("Any additional messages or details...")}
                    value={editMessage}
                    onChange={(e) => setEditMessage(e.target.value)}
                    className="w-full px-4 py-2.5 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm bg-white text-gray-900 min-h-[85px] font-medium resize-y"
                  />
                </div>

                {/* Donor Information */}
                <div className="border-t border-slate-100 pt-4">
                  {isEditOrg ? (
                    <div className="bg-emerald-50/70 p-4 rounded-2xl border border-emerald-100/80 space-y-3">
                      <div className="flex items-center justify-between border-b border-emerald-100 pb-2">
                        <h4 className="text-xs font-bold text-emerald-900 uppercase tracking-wider">
                          {t("Organization Information")}
                        </h4>
                        <span className="text-xs font-bold bg-emerald-100 text-emerald-800 px-2.5 py-0.5 rounded-full">
                          {t("Organization")}
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label
                            htmlFor="edit-org-name"
                            className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-1.5"
                          >
                            {t("Organization Name")}{" "}
                            <span className="text-red-500">*</span>
                          </label>
                          <input
                            id="edit-org-name"
                            name="organization_name"
                            autoComplete="organization"
                            type="text"
                            value={editOrgName}
                            onChange={(e) => setEditOrgName(e.target.value)}
                            className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white text-gray-900 font-medium"
                            required
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="edit-org-program"
                            className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-1.5"
                          >
                            {t("Program Name")}
                          </label>
                          <input
                            id="edit-org-program"
                            name="organization_program"
                            autoComplete="off"
                            type="text"
                            value={editOrgProgram}
                            onChange={(e) => setEditOrgProgram(e.target.value)}
                            className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white text-gray-900 font-medium"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="edit-officer-name"
                            className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-1.5"
                          >
                            {t("Officer Name")}{" "}
                            <span className="text-red-500">*</span>
                          </label>
                          <input
                            id="edit-officer-name"
                            name="officer_name"
                            autoComplete="name"
                            type="text"
                            value={editOfficerName}
                            onChange={(e) => setEditOfficerName(e.target.value)}
                            className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white text-gray-900 font-medium"
                            required
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="edit-officer-designation"
                            className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-1.5"
                          >
                            {t("Officer Designation")}{" "}
                            <span className="text-red-500">*</span>
                          </label>
                          <input
                            id="edit-officer-designation"
                            name="officer_designation"
                            autoComplete="organization-title"
                            type="text"
                            value={editOfficerDesignation}
                            onChange={(e) =>
                              setEditOfficerDesignation(e.target.value)
                            }
                            className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white text-gray-900 font-medium"
                            required
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label
                            htmlFor="edit-officer-phone"
                            className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-1.5"
                          >
                            {t("Officer Contact Number")}{" "}
                            <span className="text-red-500">*</span>
                          </label>
                          <PhoneNumberInput
                            id="edit-officer-phone"
                            name="officer_phone"
                            size="sm"
                            rounded="xl"
                            required
                            value={editOfficerPhone}
                            onChange={(val) => setEditOfficerPhone(val)}
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="edit-org-email"
                            className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-1.5"
                          >
                            {t("Email Address")}{" "}
                            <span className="text-red-500">*</span>
                          </label>
                          <input
                            id="edit-org-email"
                            name="organization_email"
                            autoComplete="email"
                            type="email"
                            value={editOrgEmail}
                            onChange={(e) => setEditOrgEmail(e.target.value)}
                            className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white text-gray-900 font-medium"
                            required
                          />
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="bg-blue-50/70 p-4 rounded-2xl border border-blue-100/80 space-y-3">
                      <div className="flex items-center justify-between border-b border-blue-100 pb-2">
                        <h4 className="text-xs font-bold text-blue-900 uppercase tracking-wider">
                          {t("Donor Information")}
                        </h4>
                        <span className="text-xs font-bold bg-blue-100 text-blue-800 px-2.5 py-0.5 rounded-full">
                          {t("Private Donor")}
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label
                            htmlFor="edit-donor-name"
                            className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-1.5"
                          >
                            {t("Full Name")}{" "}
                            <span className="text-red-500">*</span>
                          </label>
                          <input
                            id="edit-donor-name"
                            name="donor_name"
                            autoComplete="name"
                            type="text"
                            value={editDonorName}
                            onChange={(e) => setEditDonorName(e.target.value)}
                            className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white text-gray-900 font-medium"
                            required
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label
                            htmlFor="edit-donor-phone"
                            className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-1.5"
                          >
                            {t("Contact Number")}{" "}
                            <span className="text-red-500">*</span>
                          </label>
                          <PhoneNumberInput
                            id="edit-donor-phone"
                            name="donor_phone"
                            size="sm"
                            rounded="xl"
                            required
                            value={editDonorPhone}
                            onChange={(val) => setEditDonorPhone(val)}
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label
                            htmlFor="edit-donor-email"
                            className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-1.5"
                          >
                            {t("Email Address")}{" "}
                            <span className="text-red-500">*</span>
                          </label>
                          <input
                            id="edit-donor-email"
                            name="donor_email"
                            autoComplete="email"
                            type="email"
                            value={editDonorEmail}
                            onChange={(e) => setEditDonorEmail(e.target.value)}
                            className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white text-gray-900 font-medium"
                            required
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label
                            htmlFor="edit-donor-address"
                            className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-1.5"
                          >
                            {t("Address")}{" "}
                            <span className="text-red-500">*</span>
                          </label>
                          <textarea
                            id="edit-donor-address"
                            name="donor_address"
                            autoComplete="street-address"
                            rows={2}
                            value={editDonorAddress}
                            onChange={(e) =>
                              setEditDonorAddress(e.target.value)
                            }
                            className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white text-gray-900 font-medium resize-y"
                            required
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div className="px-5 sm:px-8 py-3.5 sm:py-4 border-t border-slate-100 shrink-0 bg-slate-50/80 sm:bg-white flex gap-3 z-10">
                <button
                  type="button"
                  onClick={handlePromptDiscard}
                  disabled={!hasEditChanges || isSavingEdit}
                  className={`flex-1 px-4 py-3 rounded-xl text-xs sm:text-sm font-bold transition flex items-center justify-center gap-1.5 ${
                    hasEditChanges && !isSavingEdit
                      ? "bg-slate-100 hover:bg-rose-50 hover:text-rose-600 text-slate-700 border border-slate-200 cursor-pointer shadow-xs"
                      : "bg-slate-100/60 text-slate-400 border border-transparent cursor-not-allowed opacity-50"
                  }`}
                >
                  {t("Discard Changes")}
                </button>
                <button
                  type="submit"
                  disabled={!hasEditChanges || isSavingEdit}
                  className={`flex-1 px-4 py-3 rounded-xl text-xs sm:text-sm font-bold transition flex items-center justify-center gap-1.5 ${
                    hasEditChanges && !isSavingEdit
                      ? "bg-primary hover:bg-teal-700 text-white shadow-sm cursor-pointer"
                      : "bg-slate-200 text-slate-400 cursor-not-allowed opacity-50 shadow-none"
                  }`}
                >
                  {t("Save Changes")}
                </button>
              </div>
            </form>
          </>
        ) : editConfirmAction === "discard" ? (
          <div className="flex flex-col flex-1 overflow-hidden animate-fade-in">
            <div className="px-5 sm:px-8 py-4 sm:py-5 border-b border-slate-100 shrink-0 bg-white">
              <h3 className="text-base sm:text-lg font-bold text-slate-900">
                {t("Discard Changes?")}
              </h3>
            </div>
            <div className="flex-1 overflow-y-auto px-6 sm:px-8 py-8 flex flex-col items-center justify-center text-center">
              <div className="w-14 h-14 bg-rose-100 text-rose-600 rounded-full flex items-center justify-center mb-4 shadow-xs">
                <AlertCircle size={30} />
              </div>
              <h4 className="text-lg font-bold text-slate-900 mb-2">
                {t("Are you sure?")}
              </h4>
              <p className="text-sm text-slate-500 max-w-sm leading-relaxed mb-4">
                {t("All unsaved edits made to this pledge will be discarded.")}
              </p>
            </div>
            <div className="px-5 sm:px-8 py-4 border-t border-slate-100 shrink-0 bg-slate-50/80 sm:bg-white flex gap-3">
              <button
                type="button"
                onClick={() => setEditConfirmAction(null)}
                className="btn btn-secondary btn-fit flex-1"
              >
                {t("Keep Editing")}
              </button>
              <button
                type="button"
                onClick={handleConfirmDiscard}
                className="btn btn-delete btn-fit flex-1"
              >
                {t("Yes, Discard")}
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col flex-1 overflow-hidden animate-fade-in">
            <div className="px-5 sm:px-8 py-4 sm:py-5 border-b border-slate-100 shrink-0 bg-white">
              <h3 className="text-base sm:text-lg font-bold text-slate-900">
                {t("Confirm Changes")}
              </h3>
            </div>
            <div className="flex-1 overflow-y-auto px-6 sm:px-8 py-6 flex flex-col items-center justify-center text-center">
              <div className="w-14 h-14 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center mb-4 shadow-xs">
                <CheckCircle2 size={30} />
              </div>
              <h4 className="text-lg font-bold text-slate-900 mb-2">
                {t("Save Changes?")}
              </h4>
              <p className="text-sm text-slate-500 max-w-sm leading-relaxed mb-5">
                {t("Are you sure you want to update this donation pledge with the new details?")}
              </p>

              <div className="bg-slate-50 rounded-2xl p-4 text-left w-full max-w-sm space-y-2.5 border border-slate-100 text-xs shadow-xs">
                {parsedEditQty !== initialEditValues.quantity && (
                    <div className="flex justify-between items-start gap-2">
                      <span className="text-slate-500 shrink-0">
                        {t("Updated Quantity:")}
                      </span>
                      <span className="font-bold text-slate-800 text-right">
                        {editQuantity}{" "}
                        {currentUnit}
                      </span>
                    </div>
                  )}
                {editDeliveryDate !== initialEditValues.deliveryDate && (
                    <div className="flex justify-between items-start gap-2">
                      <span className="text-slate-500 shrink-0">
                        {t("Updated Est. Delivery:")}
                      </span>
                      <span className="font-bold text-slate-800 text-right">
                        {editDeliveryDate
                          ? new Date(editDeliveryDate).toLocaleDateString()
                          : t("Not specified")}
                      </span>
                    </div>
                  )}
                {editMessage !== initialEditValues.message && (
                    <div className="flex justify-between items-start gap-2">
                      <span className="text-slate-500 shrink-0">
                        {t("Updated Notes:")}
                      </span>
                      <span className="font-bold text-slate-800 text-right break-words">
                        {editMessage || t("None")}
                      </span>
                    </div>
                  )}
              </div>
            </div>
            <div className="px-5 sm:px-8 py-4 border-t border-slate-100 shrink-0 bg-slate-50/80 sm:bg-white flex gap-3">
              <button
                type="button"
                onClick={() => setEditConfirmAction(null)}
                className="btn btn-secondary btn-fit flex-1"
                disabled={isSavingEdit}
              >
                {t("Review & Edit")}
              </button>
              <button
                type="button"
                onClick={handleConfirmSave}
                disabled={isSavingEdit}
                className="btn btn-primary btn-fit flex-1"
              >
                {isSavingEdit ? t("Saving...") : t("Yes, Save")}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
