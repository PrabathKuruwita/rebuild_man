"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Send,
  X,
  AlertCircle,
  CheckCircle2,
  Image as ImageIcon,
  Upload,
  Link as LinkIcon,
  Mail,
  Sparkles,
  Trash2,
  Power,
  Megaphone,
  CalendarHeart,
  HandCoins,
  AlertTriangle,
  History,
  PlusCircle,
} from "lucide-react";
import {
  createNewsBroadcast,
  getNewsBroadcasts,
  updateNewsBroadcast,
  deleteNewsBroadcast,
  NewsBroadcast,
  NewsBroadcastCategory,
} from "@/lib/api";

interface BroadcastModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const CATEGORIES: {
  value: NewsBroadcastCategory;
  label: string;
  badgeClass: string;
  icon: React.ReactNode;
}[] = [
  {
    value: "SPECIAL_OCCASION",
    label: "Special Occasion",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
    icon: <CalendarHeart className="w-4 h-4 shrink-0" />,
  },
  {
    value: "FUNDRAISING",
    label: "Fundraising Event",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
    icon: <HandCoins className="w-4 h-4 shrink-0" />,
  },
  {
    value: "URGENT_NEED",
    label: "Urgent Need Alert",
    badgeClass: "bg-rose-50 text-rose-700 border-rose-200",
    icon: <AlertTriangle className="w-4 h-4 shrink-0" />,
  },
  {
    value: "ANNOUNCEMENT",
    label: "General News",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
    icon: <Megaphone className="w-4 h-4 shrink-0" />,
  },
];

export default function BroadcastModal({ isOpen, onClose }: BroadcastModalProps) {
  const [activeTab, setActiveTab] = useState<"compose" | "history">("compose");

  // Composer form states
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<NewsBroadcastCategory>("SPECIAL_OCCASION");
  const [content, setContent] = useState("");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [filePreviewUrl, setFilePreviewUrl] = useState<string>("");
  const [imageUrl, setImageUrl] = useState("");
  const [ctaText, setCtaText] = useState("Support This Campaign");
  const [ctaLink, setCtaLink] = useState("/needs");
  const [audience, setAudience] = useState("ALL");
  const [sendEmail, setSendEmail] = useState(true);
  const [showPopup, setShowPopup] = useState(true);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [toastMessage, setToastMessage] = useState("");

  // History states
  const [broadcasts, setBroadcasts] = useState<NewsBroadcast[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadHistory = async () => {
    try {
      setHistoryLoading(true);
      const list = await getNewsBroadcasts();
      setBroadcasts(list);
    } catch (err) {
      console.error("Failed to load broadcasts history:", err);
    } finally {
      setHistoryLoading(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    queueMicrotask(() => {
      void loadHistory();
    });
  }, [isOpen]);

  // Close modal on Escape key
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  // Clean up object URL preview on unmount or change
  useEffect(() => {
    return () => {
      if (filePreviewUrl) {
        URL.revokeObjectURL(filePreviewUrl);
      }
    };
  }, [filePreviewUrl]);

  if (!isOpen) return null;

  const imagePreview = filePreviewUrl || imageUrl.trim();

  const deliverySummary =
    sendEmail && showPopup
      ? "Delivery: Email + Login pop-up"
      : sendEmail
        ? "Delivery: Email only"
        : showPopup
          ? "Delivery: Login pop-up only"
          : "Delivery: History log only";

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    if (file) {
      setImageFile(file);
      setFilePreviewUrl(URL.createObjectURL(file));
    }
  };

  const clearImage = () => {
    setImageFile(null);
    setFilePreviewUrl("");
    setImageUrl("");
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) {
      setError("Post title and news content are required.");
      return;
    }

    setError("");
    setToastMessage("");
    setLoading(true);

    try {
      const created = await createNewsBroadcast({
        title: title.trim(),
        category,
        content: content.trim(),
        imageFile,
        imageUrl: imageUrl.trim(),
        ctaText: ctaText.trim() || "Support This Campaign",
        ctaLink: ctaLink.trim() || "/needs",
        audience,
        sendEmail,
        showPopup,
        isActive: true,
      });

      const queuedCount = created.emailsQueued ?? created.emails_queued ?? 0;
      const emailSummary = sendEmail
        ? `${queuedCount} donor email${queuedCount === 1 ? "" : "s"} queued`
        : "email delivery skipped";
      const popupSummary = showPopup ? "login pop-up active" : "pop-up disabled";

      setToastMessage(
        `News broadcast published! (${emailSummary}, ${popupSummary})`
      );

      // Reset form fields
      setTitle("");
      setContent("");
      clearImage();
      setCtaText("Support This Campaign");
      setCtaLink("/needs");
      await loadHistory();
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to publish broadcast. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleToggleActive = async (item: NewsBroadcast) => {
    const currentActive = item.isActive ?? item.is_active ?? true;
    try {
      const updated = await updateNewsBroadcast(item.id, {
        isActive: !currentActive,
        is_active: !currentActive,
      });
      setBroadcasts((prev) =>
        prev.map((b) => (b.id === item.id ? updated : b))
      );
    } catch (err) {
      console.error("Failed to toggle broadcast status:", err);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteNewsBroadcast(id);
      setBroadcasts((prev) => prev.filter((b) => b.id !== id));
    } catch (err) {
      console.error("Failed to delete broadcast:", err);
    }
  };

  const getCategoryMeta = (cat: NewsBroadcastCategory) =>
    CATEGORIES.find((c) => c.value === cat) || CATEGORIES[3];

  return (
    <div
      className="fixed inset-0 z-[2000] flex items-center justify-center bg-slate-900/45 p-3 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="broadcast-modal-title"
      onClick={onClose}
    >
      <div
        className="admin-flat bg-white border border-slate-200 rounded-xl shadow-xl w-full max-w-2xl overflow-hidden my-auto flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Clean Enterprise Header */}
        <div className="px-6 py-4 bg-white border-b border-slate-200 flex items-start justify-between gap-4 shrink-0">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-slate-100 border border-slate-200 text-slate-600 flex items-center justify-center shrink-0 mt-0.5">
              <Send className="w-4 h-4" />
            </div>
            <div>
              <h2
                id="broadcast-modal-title"
                className="text-base font-semibold text-slate-900 leading-tight"
              >
                Broadcast Notification
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Publish login announcements and email campaigns to platform users
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Sub-header Tab Bar */}
        <div className="px-6 bg-slate-50 border-b border-slate-200 flex items-center gap-6 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab("compose")}
            className={`py-2.5 text-xs border-b-2 inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
              activeTab === "compose"
                ? "font-semibold text-slate-900 border-primary"
                : "font-medium text-slate-500 hover:text-slate-800 border-transparent"
            }`}
          >
            <PlusCircle className="w-3.5 h-3.5" />
            Compose
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("history")}
            className={`py-2.5 text-xs border-b-2 inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
              activeTab === "history"
                ? "font-semibold text-slate-900 border-primary"
                : "font-medium text-slate-500 hover:text-slate-800 border-transparent"
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>History</span>
            <span className="px-1.5 py-0.5 rounded-md text-[11px] font-semibold tabular-nums bg-slate-200 text-slate-700">
              {broadcasts.length}
            </span>
          </button>
        </div>

        {activeTab === "compose" ? (
          <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
            {/* Scrollable Form Body */}
            <div className="p-6 space-y-5 overflow-y-auto flex-1">
              {error && (
                <div className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs sm:text-sm font-medium flex items-center gap-2.5">
                  <AlertCircle size={17} className="shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {toastMessage && (
                <div className="p-3.5 rounded-lg bg-teal-50 border border-slate-200 text-slate-800 text-xs sm:text-sm font-medium flex items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 size={17} className="text-primary shrink-0" />
                    <span>{toastMessage}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab("history")}
                    className="text-xs font-semibold text-primary hover:text-teal-700 shrink-0 cursor-pointer"
                  >
                    View History &rarr;
                  </button>
                </div>
              )}

              {/* Broadcast Category Selector */}
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-2">
                  Broadcast Category *
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {CATEGORIES.map((cat) => {
                    const isSelected = category === cat.value;
                    return (
                      <button
                        key={cat.value}
                        type="button"
                        onClick={() => setCategory(cat.value)}
                        className={`px-3 py-2.5 rounded-lg border text-left transition-colors flex items-center gap-2 cursor-pointer ${
                          isSelected
                            ? "bg-teal-50 border-primary text-primary font-semibold"
                            : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900 font-medium"
                        }`}
                      >
                        {cat.icon}
                        <span className="text-xs truncate">{cat.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Post Title & Target Audience */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
                <div className="sm:col-span-8">
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      Post Title / Headline *
                    </label>
                    <span className="text-[11px] text-slate-400 tabular-nums">
                      {title.length}/200
                    </span>
                  </div>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g., Vesak Poya Medical Aid Drive / Emergency Pediatric ICU Fundraiser"
                    maxLength={200}
                    required
                    className="w-full px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:border-slate-400 transition-colors"
                  />
                </div>

                <div className="sm:col-span-4">
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                    In-App Audience
                  </label>
                  <select
                    value={audience}
                    onChange={(e) => setAudience(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:border-slate-400 transition-colors"
                  >
                    <option value="ALL">All Registered Users</option>
                    <option value="DONOR">Registered Donors Only</option>
                    <option value="ORG_ADMIN">Organization Admins Only</option>
                  </select>
                </div>
              </div>

              {/* Banner Image Uploader & URL Input */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                    <ImageIcon className="w-3.5 h-3.5 text-slate-400" />
                    Banner Image (Optional)
                  </label>
                  {imagePreview && (
                    <button
                      type="button"
                      onClick={clearImage}
                      className="text-xs font-semibold text-rose-600 hover:text-rose-700 cursor-pointer"
                    >
                      Remove Image
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
                  <div className="sm:col-span-5">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleFileChange}
                      className="hidden"
                      id="broadcast-image-upload"
                    />
                    <label
                      htmlFor="broadcast-image-upload"
                      className="w-full px-3.5 py-2 rounded-lg bg-white hover:bg-slate-100 border border-dashed border-slate-300 text-slate-700 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors truncate"
                    >
                      <Upload className="w-3.5 h-3.5 shrink-0 text-slate-500" />
                      <span className="truncate">
                        {imageFile ? imageFile.name : "Upload Banner Photo"}
                      </span>
                    </label>
                  </div>

                  <div className="sm:col-span-7">
                    <input
                      type="url"
                      value={imageUrl}
                      onChange={(e) => {
                        setImageFile(null);
                        setFilePreviewUrl("");
                        setImageUrl(e.target.value);
                      }}
                      placeholder="Or paste external image URL (https://...)"
                      className="w-full px-3.5 py-2 rounded-lg bg-white border border-slate-200 text-xs sm:text-sm text-slate-900 focus:outline-none focus:border-slate-400 transition-colors"
                    />
                  </div>
                </div>

                {imagePreview && (
                  <div className="relative h-40 w-full rounded-lg overflow-hidden border border-slate-200 bg-slate-900">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={imagePreview}
                      alt="Broadcast Banner Preview"
                      className="w-full h-full object-cover"
                    />
                    <span className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-md bg-slate-900/80 text-white text-[10px] font-semibold uppercase tracking-wider">
                      {getCategoryMeta(category).label} Preview
                    </span>
                  </div>
                )}
              </div>

              {/* News Content / Story Textarea */}
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                  News Content / Campaign Story *
                </label>
                <textarea
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  rows={4}
                  required
                  placeholder="Write the special occasion message, fundraising goal, or urgent hospital requirement details..."
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:border-slate-400 resize-y transition-colors"
                />
              </div>

              {/* Call-to-Action Button Label & Link */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                    CTA Button Label
                  </label>
                  <input
                    type="text"
                    value={ctaText}
                    onChange={(e) => setCtaText(e.target.value)}
                    placeholder="Support This Campaign"
                    className="w-full px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:border-slate-400 transition-colors"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1.5 flex items-center gap-1">
                    <LinkIcon className="w-3.5 h-3.5 text-slate-400" />
                    CTA Destination Link
                  </label>
                  <input
                    type="text"
                    value={ctaLink}
                    onChange={(e) => setCtaLink(e.target.value)}
                    placeholder="/needs or /needs?priority=CRITICAL"
                    className="w-full px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:border-slate-400 transition-colors"
                  />
                </div>
              </div>

              {/* Delivery Channels */}
              <div>
                <span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-2">
                  Delivery Channels
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label
                    className={`flex items-start gap-3 p-3.5 rounded-lg border cursor-pointer transition-colors ${
                      sendEmail
                        ? "border-slate-300 bg-white"
                        : "border-slate-200 bg-slate-50 hover:bg-white"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={sendEmail}
                      onChange={(e) => setSendEmail(e.target.checked)}
                      className="mt-0.5 w-4 h-4 rounded accent-[var(--color-primary)]"
                    />
                    <div>
                      <span className="text-xs sm:text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                        <Mail className="w-4 h-4 text-slate-500 shrink-0" />
                        Email to all registered donors
                      </span>
                      <span className="block text-xs text-slate-500 mt-0.5">
                        Sends a branded HTML newsletter with banner &amp; CTA button
                      </span>
                    </div>
                  </label>

                  <label
                    className={`flex items-start gap-3 p-3.5 rounded-lg border cursor-pointer transition-colors ${
                      showPopup
                        ? "border-slate-300 bg-white"
                        : "border-slate-200 bg-slate-50 hover:bg-white"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={showPopup}
                      onChange={(e) => setShowPopup(e.target.checked)}
                      className="mt-0.5 w-4 h-4 rounded accent-[var(--color-primary)]"
                    />
                    <div>
                      <span className="text-xs sm:text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                        <Sparkles className="w-4 h-4 text-slate-500 shrink-0" />
                        Display as login pop-up modal
                      </span>
                      <span className="block text-xs text-slate-500 mt-0.5">
                        Shows 3.5s after login with one-click cross (&times;) dismiss
                      </span>
                    </div>
                  </label>
                </div>
              </div>
            </div>

            {/* Pinned Footer Actions */}
            <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
              <span className="text-xs text-slate-500">{deliverySummary}</span>

              <div className="flex items-center gap-2.5 ml-auto">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={loading}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading || !title.trim() || !content.trim()}
                  className="px-4 py-2 text-xs font-semibold text-white bg-primary hover:bg-teal-700 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {loading ? (
                    <>Publishing &amp; Queuing Emails...</>
                  ) : (
                    <>
                      <Send className="w-3.5 h-3.5" />
                      Publish &amp; Broadcast
                    </>
                  )}
                </button>
              </div>
            </div>
          </form>
        ) : (
          /* Sent Broadcasts History Tab */
          <div className="flex flex-col flex-1 min-h-0">
            <div className="p-6 overflow-y-auto flex-1 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Published Broadcasts
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Toggle active status to control which broadcast appears as the login pop-up modal.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab("compose")}
                  className="px-3 py-1.5 rounded-lg bg-primary hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <PlusCircle className="w-3.5 h-3.5" />
                  New Broadcast
                </button>
              </div>

              {historyLoading ? (
                <div className="py-12 text-center text-xs sm:text-sm text-slate-500">
                  Loading broadcast history...
                </div>
              ) : broadcasts.length === 0 ? (
                <div className="py-12 px-4 text-center rounded-xl border border-dashed border-slate-200 bg-slate-50">
                  <Megaphone className="w-7 h-7 text-slate-300 mx-auto mb-2" />
                  <p className="text-sm font-semibold text-slate-800">
                    No broadcasts published yet
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    Use the Compose tab to publish your first special occasion or fundraising post.
                  </p>
                </div>
              ) : (
                <div className="rounded-xl border border-slate-200 divide-y divide-slate-200 overflow-hidden bg-white">
                  {broadcasts.map((item) => {
                    const active = item.isActive ?? item.is_active ?? true;
                    const popup = item.showPopup ?? item.show_popup ?? true;
                    const queued = item.emailsQueued ?? item.emails_queued ?? 0;
                    const catMeta = getCategoryMeta(item.category);
                    const banner = item.imageUrl || item.image_url;

                    return (
                      <div
                        key={item.id}
                        className="p-4 bg-white hover:bg-slate-50 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                      >
                        <div className="flex items-start gap-3.5 min-w-0">
                          {banner ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={banner}
                              alt={item.title}
                              className="w-14 h-14 rounded-lg object-cover border border-slate-200 shrink-0"
                            />
                          ) : (
                            <div className="w-14 h-14 rounded-lg bg-slate-100 border border-slate-200 text-slate-500 flex items-center justify-center shrink-0">
                              {catMeta.icon}
                            </div>
                          )}

                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`px-2 py-0.5 rounded-md text-[10px] font-semibold uppercase border ${catMeta.badgeClass}`}
                              >
                                {catMeta.label}
                              </span>
                              <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold border bg-white border-slate-200 text-slate-700 inline-flex items-center gap-1.5">
                                <span
                                  className={`w-1.5 h-1.5 rounded-full ${
                                    active && popup ? "bg-emerald-500" : "bg-slate-400"
                                  }`}
                                />
                                {active && popup ? "Active Login Pop-Up" : "Inactive"}
                              </span>
                              <span className="text-xs text-slate-400 tabular-nums">
                                {new Date(
                                  item.createdAt || item.created_at || ""
                                ).toLocaleDateString()}
                              </span>
                            </div>

                            <h4 className="text-sm font-semibold text-slate-900 truncate">
                              {item.title}
                            </h4>
                            <p className="text-xs text-slate-600 line-clamp-2">
                              {item.content}
                            </p>
                            <div className="text-[11px] text-slate-500 font-medium">
                              Emails queued: <strong className="tabular-nums">{queued}</strong> • CTA:{" "}
                              <code>{item.ctaLink || item.cta_link || "/needs"}</code>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                          <button
                            type="button"
                            onClick={() => handleToggleActive(item)}
                            title={active ? "Deactivate Pop-Up" : "Activate Pop-Up"}
                            className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 flex items-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <Power className="w-3.5 h-3.5 text-slate-500" />
                            {active ? "Disable" : "Enable"}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(item.id)}
                            title="Delete Broadcast"
                            className="p-1.5 rounded-lg bg-white hover:bg-rose-50 text-rose-600 border border-rose-200 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
