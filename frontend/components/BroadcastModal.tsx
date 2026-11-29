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
    badgeClass: "bg-purple-50 text-purple-700 border-purple-200",
    icon: <CalendarHeart className="w-4 h-4 text-purple-600" />,
  },
  {
    value: "FUNDRAISING",
    label: "Fundraising Event",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
    icon: <HandCoins className="w-4 h-4 text-emerald-600" />,
  },
  {
    value: "URGENT_NEED",
    label: "Urgent Need Alert",
    badgeClass: "bg-rose-50 text-rose-700 border-rose-200",
    icon: <AlertTriangle className="w-4 h-4 text-rose-600" />,
  },
  {
    value: "ANNOUNCEMENT",
    label: "General News",
    badgeClass: "bg-sky-50 text-sky-700 border-sky-200",
    icon: <Megaphone className="w-4 h-4 text-sky-600" />,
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
    <div className="fixed inset-0 z-[2000] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-3 sm:p-4 overflow-y-auto">
      <div className="bg-white border border-slate-200 shadow-2xl w-full max-w-3xl overflow-hidden my-auto animate-fade-in-up">
        {/* Top Argon Header */}
        <div className="bg-gradient-to-r from-emerald-700 via-teal-700 to-slate-900 px-6 py-4 text-white flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 bg-white/15 border border-white/25 flex items-center justify-center">
              <Send size={18} className="text-emerald-300" />
            </div>
            <div>
              <h2 className="text-lg font-bold tracking-tight text-white">
                News, Special Occasion &amp; Fundraising Broadcast
              </h2>
              <p className="text-xs text-emerald-100/90">
                Publish interactive login pop-ups and branded HTML email campaigns to donors
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Switch Tabs */}
            <div className="inline-flex bg-slate-900/50 p-1 border border-white/15">
              <button
                type="button"
                onClick={() => setActiveTab("compose")}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                  activeTab === "compose"
                    ? "bg-emerald-500 text-white"
                    : "text-slate-200 hover:text-white"
                }`}
              >
                <PlusCircle className="w-3.5 h-3.5" />
                Compose
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("history")}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                  activeTab === "history"
                    ? "bg-emerald-500 text-white"
                    : "text-slate-200 hover:text-white"
                }`}
              >
                <History className="w-3.5 h-3.5" />
                History ({broadcasts.length})
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="w-8 h-8 bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {activeTab === "compose" ? (
          <form onSubmit={handleSubmit} className="p-6 space-y-5 max-h-[82vh] overflow-y-auto">
            {error && (
              <div className="p-3.5 bg-rose-50 border border-rose-200 text-rose-700 text-sm font-medium flex items-center gap-2.5">
                <AlertCircle size={18} className="shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {toastMessage && (
              <div className="p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-semibold flex items-center justify-between gap-2.5">
                <div className="flex items-center gap-2">
                  <CheckCircle2 size={18} className="text-emerald-600 shrink-0" />
                  <span>{toastMessage}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab("history")}
                  className="text-xs font-bold underline text-emerald-700 hover:text-emerald-900 shrink-0 cursor-pointer"
                >
                  View History &rarr;
                </button>
              </div>
            )}

            {/* Category Badge Selector */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-2">
                Broadcast Category *
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {CATEGORIES.map((cat) => {
                  const isSelected = category === cat.value;
                  return (
                    <button
                      key={cat.value}
                      type="button"
                      onClick={() => setCategory(cat.value)}
                      className={`p-2.5 border text-left transition-all flex items-center gap-2 cursor-pointer ${
                        isSelected
                          ? "border-emerald-600 bg-emerald-50/70 shadow-xs ring-1 ring-emerald-600"
                          : "border-slate-200 bg-slate-50/60 hover:bg-slate-100"
                      }`}
                    >
                      {cat.icon}
                      <span className="text-xs font-bold text-slate-800 truncate">
                        {cat.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Post Title & Target Audience */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
              <div className="sm:col-span-8">
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                  Post Title / Headline *
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Vesak Poya Medical Aid Drive / Emergency Pediatric ICU Fundraiser"
                  maxLength={200}
                  required
                  className="w-full px-3.5 py-2.5 border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:border-emerald-600"
                />
              </div>

              <div className="sm:col-span-4">
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                  In-App Audience
                </label>
                <select
                  value={audience}
                  onChange={(e) => setAudience(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:border-emerald-600"
                >
                  <option value="ALL">All Registered Users</option>
                  <option value="DONOR">Registered Donors Only</option>
                  <option value="ORG_ADMIN">Organization Admins Only</option>
                </select>
              </div>
            </div>

            {/* Image Uploader & URL Input with Instant Preview */}
            <div className="border border-slate-200 bg-slate-50/70 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                  <ImageIcon className="w-4 h-4 text-emerald-600" />
                  Banner Image (Upload Poster or Paste Image URL)
                </label>
                {imagePreview && (
                  <button
                    type="button"
                    onClick={clearImage}
                    className="text-xs font-bold text-rose-600 hover:text-rose-700 cursor-pointer"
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
                    className="w-full px-3.5 py-2.5 bg-white hover:bg-emerald-50 border border-dashed border-emerald-500/60 text-emerald-700 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors"
                  >
                    <Upload className="w-4 h-4" />
                    {imageFile ? imageFile.name : "Upload Banner Photo"}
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
                    className="w-full px-3.5 py-2 bg-white border border-slate-300 text-xs sm:text-sm text-slate-900 focus:outline-none focus:border-emerald-600"
                  />
                </div>
              </div>

              {imagePreview && (
                <div className="relative h-40 w-full overflow-hidden border border-slate-200 bg-slate-900">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={imagePreview}
                    alt="Broadcast Banner Preview"
                    className="w-full h-full object-cover"
                  />
                  <span className="absolute top-2.5 left-2.5 px-2.5 py-1 bg-slate-900/80 text-emerald-300 text-[10px] font-bold uppercase tracking-wider border border-emerald-400/30">
                    {getCategoryMeta(category).label} Preview
                  </span>
                </div>
              )}
            </div>

            {/* News Content / Story Textarea */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                News Content / Campaign Story *
              </label>
              <textarea
                value={content}
                onChange={(e) => setContent(e.target.value)}
                rows={4}
                required
                placeholder="Write the special occasion message, fundraising goal, or urgent hospital requirement details..."
                className="w-full px-3.5 py-2.5 border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:border-emerald-600 resize-y"
              />
            </div>

            {/* Call-to-Action Button Label & Link */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                  CTA Button Label
                </label>
                <input
                  type="text"
                  value={ctaText}
                  onChange={(e) => setCtaText(e.target.value)}
                  placeholder="Support This Campaign"
                  className="w-full px-3.5 py-2.5 border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:border-emerald-600"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5 flex items-center gap-1">
                  <LinkIcon className="w-3.5 h-3.5 text-slate-400" />
                  CTA Destination Link
                </label>
                <input
                  type="text"
                  value={ctaLink}
                  onChange={(e) => setCtaLink(e.target.value)}
                  placeholder="/needs or /needs?priority=CRITICAL"
                  className="w-full px-3.5 py-2.5 border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:border-emerald-600"
                />
              </div>
            </div>

            {/* Delivery Checkboxes */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <label className="flex items-start gap-3 p-3.5 border border-slate-200 bg-slate-50/70 hover:bg-emerald-50/40 cursor-pointer transition-colors">
                <input
                  type="checkbox"
                  checked={sendEmail}
                  onChange={(e) => setSendEmail(e.target.checked)}
                  className="mt-0.5 w-4 h-4 accent-emerald-600"
                />
                <div>
                  <span className="text-xs sm:text-sm font-bold text-slate-900 flex items-center gap-1.5">
                    <Mail className="w-4 h-4 text-emerald-600" />
                    Email to all registered donors
                  </span>
                  <span className="block text-xs text-slate-500 mt-0.5">
                    Sends a branded HTML newsletter with banner &amp; CTA button
                  </span>
                </div>
              </label>

              <label className="flex items-start gap-3 p-3.5 border border-slate-200 bg-slate-50/70 hover:bg-emerald-50/40 cursor-pointer transition-colors">
                <input
                  type="checkbox"
                  checked={showPopup}
                  onChange={(e) => setShowPopup(e.target.checked)}
                  className="mt-0.5 w-4 h-4 accent-emerald-600"
                />
                <div>
                  <span className="text-xs sm:text-sm font-bold text-slate-900 flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-teal-600" />
                    Display as login pop-up modal
                  </span>
                  <span className="block text-xs text-slate-500 mt-0.5">
                    Shows 3.5s after login with one-click cross (✕) dismiss
                  </span>
                </div>
              </label>
            </div>

            {/* Footer Actions */}
            <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={onClose}
                disabled={loading}
                className="px-4 py-2.5 text-sm font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors cursor-pointer"
              >
                Close
              </button>
              <button
                type="submit"
                disabled={loading || !title.trim() || !content.trim()}
                className="px-6 py-2.5 text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700 shadow-md transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2 cursor-pointer"
              >
                {loading ? (
                  <>Publishing &amp; Queuing Emails...</>
                ) : (
                  <>
                    <Send size={16} /> Publish &amp; Broadcast
                  </>
                )}
              </button>
            </div>
          </form>
        ) : (
          /* Sent Broadcasts History Tab */
          <div className="p-6 max-h-[80vh] overflow-y-auto space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Published Broadcasts History
                </h3>
                <p className="text-xs text-slate-500">
                  Toggle active status to control which broadcast appears as the login pop-up modal.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab("compose")}
                className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                New Broadcast
              </button>
            </div>

            {historyLoading ? (
              <div className="py-12 text-center text-sm text-slate-500">
                Loading broadcast history...
              </div>
            ) : broadcasts.length === 0 ? (
              <div className="py-12 text-center border border-dashed border-slate-200 bg-slate-50">
                <Megaphone className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                <p className="text-sm font-bold text-slate-700">No broadcasts published yet</p>
                <p className="text-xs text-slate-500 mt-1">
                  Use the Compose tab to publish your first special occasion or fundraising post.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-200 border border-slate-200">
                {broadcasts.map((item) => {
                  const active = item.isActive ?? item.is_active ?? true;
                  const popup = item.showPopup ?? item.show_popup ?? true;
                  const queued = item.emailsQueued ?? item.emails_queued ?? 0;
                  const catMeta = getCategoryMeta(item.category);
                  const banner = item.imageUrl || item.image_url;

                  return (
                    <div
                      key={item.id}
                      className="p-4 bg-white hover:bg-slate-50/80 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="flex items-start gap-3.5 min-w-0">
                        {banner ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={banner}
                            alt={item.title}
                            className="w-16 h-16 object-cover border border-slate-200 shrink-0"
                          />
                        ) : (
                          <div className="w-16 h-16 bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0">
                            {catMeta.icon}
                          </div>
                        )}

                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`px-2 py-0.5 text-[10px] font-bold uppercase border ${catMeta.badgeClass}`}
                            >
                              {catMeta.label}
                            </span>
                            {active && popup ? (
                              <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 text-[10px] font-bold uppercase">
                                Active Login Pop-Up
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 bg-slate-100 text-slate-600 text-[10px] font-bold uppercase">
                                Inactive
                              </span>
                            )}
                            <span className="text-xs text-slate-400">
                              {new Date(item.createdAt || item.created_at || "").toLocaleDateString()}
                            </span>
                          </div>

                          <h4 className="text-sm font-bold text-slate-900 truncate">
                            {item.title}
                          </h4>
                          <p className="text-xs text-slate-600 line-clamp-2">
                            {item.content}
                          </p>
                          <div className="text-[11px] text-slate-500 font-medium">
                            Emails queued: <strong>{queued}</strong> • CTA:{" "}
                            <code>{item.ctaLink || item.cta_link || "/needs"}</code>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                        <button
                          type="button"
                          onClick={() => handleToggleActive(item)}
                          title={active ? "Deactivate Pop-Up" : "Activate Pop-Up"}
                          className={`px-3 py-1.5 text-xs font-bold border flex items-center gap-1.5 transition-colors cursor-pointer ${
                            active
                              ? "bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100"
                              : "bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100"
                          }`}
                        >
                          <Power className="w-3.5 h-3.5" />
                          {active ? "Disable" : "Enable"}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(item.id)}
                          title="Delete Broadcast"
                          className="p-1.5 text-rose-600 hover:bg-rose-50 border border-rose-200 transition-colors cursor-pointer"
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
        )}
      </div>
    </div>
  );
}
