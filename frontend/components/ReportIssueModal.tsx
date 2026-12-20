"use client";

import { useCallback, useEffect, useState, useRef } from "react";
import { createPortal } from "react-dom";
import {
  Camera,
  X,
  Upload,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Building2,
  MapPin,
  Sparkles,
  Loader2,
  UserCheck,
  ChevronDown,
} from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import {
  Organization,
  getOrganizations,
  getIssueChallenge,
  submitIssueReport,
  IssueReportCategory,
  issueCategoryLabels,
  CommunityIssueReport,
} from "@/lib/api";

interface ReportIssueModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultOrganizationId?: number;
  onSubmitted?: (report: CommunityIssueReport) => void;
}

const CATEGORY_OPTIONS: { value: IssueReportCategory; label: string }[] = [
  { value: "BROKEN_EQUIPMENT", label: issueCategoryLabels.BROKEN_EQUIPMENT },
  { value: "FACILITY_REPAIR", label: issueCategoryLabels.FACILITY_REPAIR },
  { value: "SUPPLY_SHORTAGE", label: issueCategoryLabels.SUPPLY_SHORTAGE },
  { value: "SANITATION_SAFETY", label: issueCategoryLabels.SANITATION_SAFETY },
  { value: "IMPROVEMENT", label: issueCategoryLabels.IMPROVEMENT },
  { value: "OTHER", label: issueCategoryLabels.OTHER },
];

/**
 * Client-side HTML5 Canvas image compressor:
 * Resizes 5-12MB smartphone camera photos down to max 1280px (~150-250KB WebP/JPEG)
 * before uploading, saving mobile bandwidth and protecting server disk space.
 */
async function compressImageInBrowser(file: File): Promise<{
  compressedFile: File;
  previewUrl: string;
  originalKB: number;
  compressedKB: number;
}> {
  const originalKB = Math.max(1, Math.round(file.size / 1024));
  const objectUrl = URL.createObjectURL(file);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Could not decode image."));
      el.src = objectUrl;
    });

    const maxDim = 1280;
    let { width, height } = img;
    if (width > maxDim || height > maxDim) {
      if (width >= height) {
        height = Math.round((height * maxDim) / width);
        width = maxDim;
      } else {
        width = Math.round((width * maxDim) / height);
        height = maxDim;
      }
    }

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Canvas unavailable");
    }
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), "image/webp", 0.78),
    );
    const finalBlob =
      blob ||
      (await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), "image/jpeg", 0.78),
      ));

    if (!finalBlob) {
      return {
        compressedFile: file,
        previewUrl: objectUrl,
        originalKB,
        compressedKB: originalKB,
      };
    }

    const ext = finalBlob.type === "image/webp" ? "webp" : "jpg";
    const compressedFile = new File([finalBlob], `issue_${Date.now()}.${ext}`, {
      type: finalBlob.type,
    });
    const previewUrl = URL.createObjectURL(compressedFile);
    URL.revokeObjectURL(objectUrl);

    return {
      compressedFile,
      previewUrl,
      originalKB,
      compressedKB: Math.max(1, Math.round(compressedFile.size / 1024)),
    };
  } catch {
    return {
      compressedFile: file,
      previewUrl: objectUrl,
      originalKB,
      compressedKB: originalKB,
    };
  }
}

export default function ReportIssueModal({
  isOpen,
  onClose,
  defaultOrganizationId,
  onSubmitted,
}: ReportIssueModalProps) {
  const { user } = useAuth();
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [orgSearch, setOrgSearch] = useState("");
  const [selectedOrgId, setSelectedOrgId] = useState<string>(
    defaultOrganizationId ? String(defaultOrganizationId) : "",
  );
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<IssueReportCategory>("FACILITY_REPAIR");
  const [locationDetail, setLocationDetail] = useState("");
  const [message, setMessage] = useState("");

  // Reporter fields (auto-filled when logged in as Donor/Admin, editable by guests)
  const [reporterName, setReporterName] = useState("");
  const [reporterContact, setReporterContact] = useState("");
  const [reporterEmail, setReporterEmail] = useState("");

  // Photo state
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string>("");
  const [compressionStats, setCompressionStats] = useState<string>("");
  const [isCompressing, setIsCompressing] = useState(false);

  // Desktop/laptop live webcam state (mobile keeps native capture="environment")
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [isStartingCamera, setIsStartingCamera] = useState(false);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  // Anti-bot challenge state (only required for unauthenticated guests)
  const [challengeToken, setChallengeToken] = useState("");
  const [challengeQuestion, setChallengeQuestion] = useState("");
  const [challengeAnswer, setChallengeAnswer] = useState("");
  const [loadingChallenge, setLoadingChallenge] = useState(false);
  const [honeypot, setHoneypot] = useState("");

  // Submission state
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [submittedReport, setSubmittedReport] = useState<CommunityIssueReport | null>(null);

  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  const stopCameraTracks = useCallback(() => {
    if (cameraStreamRef.current) {
      cameraStreamRef.current.getTracks().forEach((track) => track.stop());
      cameraStreamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const stopCamera = useCallback(() => {
    stopCameraTracks();
    setIsCameraOpen(false);
    setIsStartingCamera(false);
  }, [stopCameraTracks]);

  // Attach active webcam stream once the <video> element is mounted
  useEffect(() => {
    if (isCameraOpen && videoRef.current && cameraStreamRef.current) {
      videoRef.current.srcObject = cameraStreamRef.current;
      void videoRef.current.play().catch(() => {});
    }
  }, [isCameraOpen]);

  // Ensure camera light/stream turns off immediately when modal closes or unmounts
  useEffect(() => {
    if (!isOpen) {
      stopCameraTracks();
      queueMicrotask(() => {
        setIsCameraOpen(false);
        setIsStartingCamera(false);
      });
    }
    return () => {
      stopCameraTracks();
    };
  }, [isOpen, stopCameraTracks]);

  const loadChallenge = async () => {
    try {
      setLoadingChallenge(true);
      const data = await getIssueChallenge();
      setChallengeToken(data.challenge_token);
      setChallengeQuestion(data.question);
      setChallengeAnswer("");
    } catch {
      setChallengeQuestion("");
    } finally {
      setLoadingChallenge(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;

    let cancelled = false;

    const timer = setTimeout(() => {
      if (cancelled) return;
      setError("");
      setSubmittedReport(null);

      if (defaultOrganizationId) {
        setSelectedOrgId(String(defaultOrganizationId));
      }

      if (user) {
        const full = `${user.first_name || ""} ${user.last_name || ""}`.trim() || user.username;
        setReporterName(full);
        setReporterEmail(user.email || "");
        setReporterContact(user.phone_number || user.email || "");
      } else {
        void loadChallenge();
      }
    }, 0);

    getOrganizations()
      .then((orgs) => {
        if (!cancelled) {
          setOrganizations(orgs);
        }
      })
      .catch(() => {
        if (!cancelled) setOrganizations([]);
      });

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [isOpen, user, defaultOrganizationId]);

  useEffect(() => {
    return () => {
      if (photoPreview) URL.revokeObjectURL(photoPreview);
    };
  }, [photoPreview]);

  if (!isOpen || typeof document === "undefined") return null;

  const filteredOrgs = organizations.filter((o) => {
    if (!orgSearch.trim()) return true;
    const q = orgSearch.toLowerCase();
    return (
      o.name.toLowerCase().includes(q) ||
      o.district.toLowerCase().includes(q) ||
      (o.org_type || "").toLowerCase().includes(q)
    );
  });

  const handlePhotoSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Please select a valid image file (JPG, PNG, or WebP).");
      return;
    }
    setError("");
    setIsCompressing(true);
    try {
      if (photoPreview) URL.revokeObjectURL(photoPreview);
      const { compressedFile, previewUrl, originalKB, compressedKB } =
        await compressImageInBrowser(file);
      setPhotoFile(compressedFile);
      setPhotoPreview(previewUrl);
      setCompressionStats(
        originalKB > compressedKB
          ? `Optimized ${originalKB} KB -> ${compressedKB} KB`
          : `${compressedKB} KB`,
      );
    } finally {
      setIsCompressing(false);
    }
  };

  const handleTakePhotoClick = async () => {
    setError("");
    const isMobile =
      typeof navigator !== "undefined" &&
      /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);

    // On mobile devices, keep native rear camera app via capture="environment"
    if (isMobile) {
      cameraInputRef.current?.click();
      return;
    }

    // Desktop/laptop browsers ignore capture="environment", so use WebRTC webcam stream
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      setError(
        "Live camera is not available in this browser or requires HTTPS. Use Choose from Gallery instead.",
      );
      return;
    }

    setIsStartingCamera(true);
    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
          audio: false,
        });
      } catch {
        stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: false,
        });
      }
      cameraStreamRef.current = stream;
      setIsCameraOpen(true);
    } catch {
      setError(
        "Could not access camera. Please allow camera permission or use Choose from Gallery instead.",
      );
    } finally {
      setIsStartingCamera(false);
    }
  };

  const handleCaptureFromWebcam = async () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) {
      setError("Camera is still warming up. Please try capturing again.");
      return;
    }

    setError("");
    setIsCompressing(true);
    try {
      const canvas = document.createElement("canvas");
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        throw new Error("Could not capture image frame.");
      }
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

      const rawBlob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/jpeg", 0.9),
      );
      if (!rawBlob) {
        throw new Error("Failed to capture photo from camera.");
      }

      const capturedFile = new File([rawBlob], `camera_${Date.now()}.jpg`, {
        type: "image/jpeg",
      });

      stopCamera();

      if (photoPreview) URL.revokeObjectURL(photoPreview);
      const { compressedFile, previewUrl, originalKB, compressedKB } =
        await compressImageInBrowser(capturedFile);
      setPhotoFile(compressedFile);
      setPhotoPreview(previewUrl);
      setCompressionStats(
        originalKB > compressedKB
          ? `Optimized ${originalKB} KB -> ${compressedKB} KB`
          : `${compressedKB} KB`,
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to capture photo from camera.",
      );
    } finally {
      setIsCompressing(false);
    }
  };

  const resetForm = () => {
    stopCamera();
    setTitle("");
    setLocationDetail("");
    setMessage("");
    setCategory("FACILITY_REPAIR");
    if (photoPreview) URL.revokeObjectURL(photoPreview);
    setPhotoFile(null);
    setPhotoPreview("");
    setCompressionStats("");
    setSubmittedReport(null);
    setError("");
    if (!user) {
      void loadChallenge();
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!selectedOrgId) {
      setError("Please select the organization where you spotted this issue.");
      return;
    }
    if (!title.trim() || !message.trim()) {
      setError("Please provide a short title and description of the issue.");
      return;
    }
    if (!reporterName.trim()) {
      setError("Please enter your name so the organization knows who reported it.");
      return;
    }
    if (!user && !challengeAnswer.trim()) {
      setError("Please answer the quick human verification question before submitting.");
      return;
    }

    setSubmitting(true);
    try {
      const created = await submitIssueReport({
        organization: Number(selectedOrgId),
        title: title.trim(),
        category,
        location_detail: locationDetail.trim(),
        message: message.trim(),
        photoFile,
        reporter_name: reporterName.trim(),
        reporter_contact: reporterContact.trim(),
        reporter_email: reporterEmail.trim(),
        challenge_token: user ? undefined : challengeToken,
        challenge_answer: user ? undefined : challengeAnswer.trim(),
        website_url: honeypot,
      });

      setSubmittedReport(created);
      onSubmitted?.(created);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to submit issue report.");
      if (!user) {
        void loadChallenge();
      }
    } finally {
      setSubmitting(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[10050] flex items-end sm:items-center justify-center bg-slate-950/70 backdrop-blur-sm p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-xl bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl border border-slate-200 max-h-[94vh] flex flex-col overflow-hidden animate-in fade-in slide-in-from-bottom-4 duration-200">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 bg-gradient-to-r from-emerald-600 to-teal-600 text-white shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <Camera className="w-5 h-5 text-white" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-extrabold leading-tight text-white">
                Report an Issue or Improvement
              </h2>
              <p className="text-[11px] sm:text-xs text-emerald-100">
                Snap a photo &amp; alert an organization directly — mobile &amp; web friendly
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-white/80 hover:text-white hover:bg-white/15 transition-colors cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {submittedReport ? (
            <div className="py-6 text-center space-y-4">
              <div className="w-16 h-16 mx-auto rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center">
                <CheckCircle2 className="w-9 h-9" />
              </div>
              <div>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 mb-2">
                  Reference: {submittedReport.reference_code}
                </span>
                <h3 className="text-xl font-extrabold text-slate-900">
                  Issue Sent to {submittedReport.organization_name}
                </h3>
                <p className="text-sm text-slate-600 mt-1.5 max-w-md mx-auto">
                  Thank you! The organization&apos;s administrators and platform governance team have been notified. Once verified, registered donors will also be able to see and help fix this issue.
                </p>
              </div>
              {user && (
                <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-800 max-w-md mx-auto">
                  You can track live verification and resolution updates anytime inside your{" "}
                  <strong>My Reported Issues</strong> tab on your dashboard.
                </div>
              )}
              <div className="flex flex-col sm:flex-row gap-2.5 justify-center pt-2">
                <button
                  type="button"
                  onClick={resetForm}
                  className="px-4 py-2.5 rounded-xl text-sm font-semibold border border-slate-300 text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  Report Another Issue
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-5 py-2.5 rounded-xl text-sm font-bold bg-emerald-600 hover:bg-emerald-700 text-white transition-colors cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          ) : (
            <form id="report-issue-form" onSubmit={handleSubmit} className="space-y-4">
              {/* Role Badge */}
              {user ? (
                <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
                  <div className="flex items-center gap-2 font-semibold">
                    <UserCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>
                      Reporting as Verified{" "}
                      {user.role === "DONOR"
                        ? "Donor"
                        : user.role === "ORG_ADMIN"
                          ? "Org Admin"
                          : "Admin"}{" "}
                      ({user.username})
                    </span>
                  </div>
                  <span className="text-[11px] font-bold text-emerald-700 bg-white px-2 py-0.5 rounded-full border border-emerald-200">
                    Fast-Track
                  </span>
                </div>
              ) : (
                <div className="flex items-start gap-2.5 px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
                  <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>
                    <strong>No account required.</strong> Reports go directly to the selected organization for verification before appearing to donors.
                  </span>
                </div>
              )}

              {error && (
                <div className="flex items-start gap-2 p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
                  <span>{error}</span>
                </div>
              )}

              {/* Step 1: Mobile-First Camera / Photo Capture */}
              <div className="space-y-2">
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                  1. Attach Photo Evidence (Recommended)
                </label>

                <input
                  ref={cameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handlePhotoSelected}
                  className="hidden"
                />
                <input
                  ref={galleryInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoSelected}
                  className="hidden"
                />

                {isCameraOpen ? (
                  <div className="relative rounded-2xl overflow-hidden border border-slate-300 bg-slate-950">
                    <video
                      ref={videoRef}
                      autoPlay
                      playsInline
                      muted
                      className="w-full h-56 object-cover bg-slate-950"
                    />
                    <div className="p-3 bg-slate-900/95 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={stopCamera}
                        className="px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-200 bg-white/10 hover:bg-white/20 transition-colors cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleCaptureFromWebcam()}
                        disabled={isCompressing}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 transition-colors cursor-pointer"
                      >
                        {isCompressing ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Camera className="w-4 h-4" />
                        )}
                        <span>Capture Photo</span>
                      </button>
                    </div>
                  </div>
                ) : photoPreview ? (
                  <div className="relative rounded-2xl overflow-hidden border border-slate-200 bg-slate-100">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={photoPreview}
                      alt="Issue preview"
                      className="w-full h-48 object-cover"
                    />
                    <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between gap-2">
                      <span className="px-2.5 py-1 rounded-lg bg-slate-900/80 text-white text-[11px] font-semibold backdrop-blur-sm">
                        {compressionStats || "Photo attached"}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          if (photoPreview) URL.revokeObjectURL(photoPreview);
                          setPhotoPreview("");
                          setPhotoFile(null);
                          setCompressionStats("");
                        }}
                        className="px-2.5 py-1 rounded-lg bg-red-600/90 hover:bg-red-700 text-white text-[11px] font-bold cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => void handleTakePhotoClick()}
                      disabled={isCompressing || isStartingCamera}
                      className="flex flex-col items-center justify-center gap-1.5 py-4 px-3 rounded-xl border-2 border-dashed border-emerald-300 bg-emerald-50/60 hover:bg-emerald-50 text-emerald-700 transition-colors cursor-pointer"
                    >
                      {isCompressing || isStartingCamera ? (
                        <Loader2 className="w-6 h-6 animate-spin" />
                      ) : (
                        <Camera className="w-6 h-6" />
                      )}
                      <span className="text-xs font-bold">
                        {isStartingCamera ? "Opening Camera..." : "Take Photo (Camera)"}
                      </span>
                      <span className="text-[10px] text-emerald-600">Camera / Webcam</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => galleryInputRef.current?.click()}
                      disabled={isCompressing}
                      className="flex flex-col items-center justify-center gap-1.5 py-4 px-3 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-700 transition-colors cursor-pointer"
                    >
                      <Upload className="w-6 h-6 text-slate-500" />
                      <span className="text-xs font-bold">Choose from Gallery</span>
                      <span className="text-[10px] text-slate-500">Auto-compressed &lt;250KB</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Step 2: Select Organization */}
              <div className="space-y-1.5">
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                  2. Target Organization *
                </label>
                <div className="relative">
                  <Building2 className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={orgSearch}
                    onChange={(e) => setOrgSearch(e.target.value)}
                    placeholder="Filter organizations by name or district..."
                    className="w-full pl-9 pr-3 py-2 text-xs rounded-t-xl border border-b-0 border-slate-300 bg-slate-50 text-slate-800 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  />
                </div>
                <div className="relative">
                  <select
                    required
                    value={selectedOrgId}
                    onChange={(e) => setSelectedOrgId(e.target.value)}
                    className="w-full appearance-none pl-3.5 pr-10 py-2.5 text-sm rounded-b-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer"
                  >
                    <option value="">-- Select Hospital / School / Organization --</option>
                    {filteredOrgs.map((org) => (
                      <option key={org.id} value={org.id}>
                        {org.name} ({org.district})
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>

              {/* Step 3: Issue Details */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                    Category *
                  </label>
                  <div className="relative">
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value as IssueReportCategory)}
                      className="w-full appearance-none pl-3.5 pr-10 py-2.5 text-sm rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer"
                    >
                      {CATEGORY_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                    Specific Ward / Location
                  </label>
                  <div className="relative">
                    <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={locationDetail}
                      onChange={(e) => setLocationDetail(e.target.value)}
                      placeholder="e.g., OPD Waiting Area, Ward 4"
                      className="w-full pl-9 pr-3 py-2.5 text-sm rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  Issue Title *
                </label>
                <input
                  type="text"
                  required
                  maxLength={180}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., 3 Broken Patient Wheelchairs Near Main Entrance"
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  Describe What Needs Fixing or Improvement *
                </label>
                <textarea
                  required
                  rows={3}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Briefly explain what you observed and how it affects patients, students, or visitors..."
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 resize-none"
                />
              </div>

              {/* Step 4: Reporter Contact Info */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                    Your Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={reporterName}
                    onChange={(e) => setReporterName(e.target.value)}
                    placeholder="Your full name"
                    className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                    Phone or Email (Optional)
                  </label>
                  <input
                    type="text"
                    value={reporterContact}
                    onChange={(e) => setReporterContact(e.target.value)}
                    placeholder="07X-XXXXXXX or email"
                    className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>

              {/* Hidden Anti-Bot Honeypot Field (real users never see or fill this) */}
              <div
                style={{ position: "absolute", left: "-9999px", opacity: 0, height: 0, overflow: "hidden" }}
                aria-hidden="true"
              >
                <label htmlFor="website_url_trap">Website</label>
                <input
                  id="website_url_trap"
                  name="website_url"
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  value={honeypot}
                  onChange={(e) => setHoneypot(e.target.value)}
                />
              </div>

              {/* Anti-Bot Human Verification (Guest Users Only) */}
              {!user && (
                <div className="p-3.5 rounded-xl bg-amber-50/80 border border-amber-200 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-amber-900 flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-amber-600" />
                      Anti-Bot Human Check
                    </span>
                    <button
                      type="button"
                      onClick={() => void loadChallenge()}
                      className="text-[11px] font-semibold text-amber-700 hover:text-amber-900 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <RefreshCw className={`w-3 h-3 ${loadingChallenge ? "animate-spin" : ""}`} />
                      New Question
                    </button>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="px-3 py-2 rounded-lg bg-white border border-amber-300 text-sm font-extrabold text-slate-900 whitespace-nowrap">
                      {challengeQuestion || "Loading..."}
                    </span>
                    <input
                      type="number"
                      inputMode="numeric"
                      required
                      value={challengeAnswer}
                      onChange={(e) => setChallengeAnswer(e.target.value)}
                      placeholder="Enter answer"
                      className="flex-1 px-3 py-2 text-sm rounded-lg border border-amber-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                  </div>
                </div>
              )}
            </form>
          )}
        </div>

        {/* Footer Submit Bar */}
        {!submittedReport && (
          <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-4 shrink-0">
            <p className="text-[11px] leading-snug text-slate-500 hidden sm:block min-w-0 flex-1">
              Auto-cleaned from server storage after resolution.
            </p>
            <div className="flex items-center gap-2.5 w-full sm:w-auto justify-end shrink-0">
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center justify-center px-4 py-2.5 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-200/70 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Cancel
              </button>
              <button
                type="submit"
                form="report-issue-form"
                disabled={submitting || isCompressing}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white shadow-sm transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                    <span>Sending...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4 shrink-0" />
                    <span>Submit Issue Report</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
