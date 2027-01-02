"use client";

import { useState, useRef } from "react";
import { UploadCloud, CheckCircle2, WifiOff } from "lucide-react";
import { useNetworkStatus } from "@/lib/useNetworkStatus";
import { isNetworkApiError, type Organization } from "@/lib/api";

interface DocumentUploadFormProps {
  onUpload: (file: File, organizationId: number) => Promise<void>;
  organizations: Organization[];
  /** System admins pick the hospital. Hospital admins always use their own. */
  canChooseOrganization: boolean;
}

export default function DocumentUploadForm({
  onUpload,
  organizations,
  canChooseOrganization,
}: DocumentUploadFormProps) {
  const [chosenId, setChosenId] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const { isOffline } = useNetworkStatus();

  const organization = canChooseOrganization
    ? organizations.find((org) => String(org.id) === chosenId)
    : organizations[0];

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const droppedFile = e.dataTransfer.files[0];
    if (droppedFile && droppedFile.type === "application/pdf") {
      setFile(droppedFile);
      setError(null);
    } else {
      setError("Please upload a PDF file");
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    if (selectedFile) {
      if (selectedFile.type === "application/pdf") {
        setFile(selectedFile);
        setError(null);
      } else {
        setError("Please upload a PDF file");
      }
    }
  };

  const handleSubmit = async () => {
    if (!file || isOffline) return;
    if (!organization) {
      setError(
        canChooseOrganization
          ? "Please select the organization this document belongs to."
          : "No organization found for your account.",
      );
      return;
    }

    setIsUploading(true);
    setError(null);

    try {
      await onUpload(file, organization.id);
      setFile(null);
      if (inputRef.current) {
        inputRef.current.value = "";
      }
    } catch (err) {
      if (isNetworkApiError(err)) {
        setError(
          "Lost connection while uploading. Your selected PDF is preserved — check your connection and try again.",
        );
      } else {
        setError(err instanceof Error ? err.message : "Upload failed");
      }
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-4">
      <h3 className="text-sm font-semibold text-slate-900 mb-1">
        Upload Needs Document
      </h3>
      <p className="text-xs text-slate-500 mb-3">
        Upload a PDF document containing your organization&apos;s needs. Our AI will extract and categorize items automatically.
      </p>

      <div className="mb-3">
        <label htmlFor="document-organization" className="form-label">
          Organization <span className="text-red-500">*</span>
        </label>
        {canChooseOrganization ? (
          <select
            id="document-organization"
            value={chosenId}
            onChange={(e) => {
              setChosenId(e.target.value);
              setError(null);
            }}
            disabled={isUploading}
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
            id="document-organization"
            type="text"
            readOnly
            value={organization?.name ?? "No organization assigned"}
            className="form-input w-full bg-gray-50 text-gray-800 cursor-default"
          />
        )}
      </div>

      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={() => inputRef.current?.click()}
        className={`border border-dashed rounded-xl p-5 text-center cursor-pointer transition-colors ${
          isDragging
            ? "border-primary bg-teal-50"
            : file
              ? "border-emerald-500 bg-emerald-50"
              : "border-slate-300 hover:border-slate-400 hover:bg-slate-50"
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".pdf"
          onChange={handleFileSelect}
          className="hidden"
          aria-label="Upload PDF document"
        />

        {file ? (
          <div className="flex flex-col items-center gap-1.5">
            <CheckCircle2 className="w-8 h-8 text-emerald-600" />
            <p className="text-xs font-semibold text-slate-900">{file.name}</p>
            <p className="text-xs text-slate-500 tabular-nums">
              {(file.size / 1024 / 1024).toFixed(2)} MB
            </p>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-1.5">
            <UploadCloud className="w-8 h-8 text-slate-400" />
            <p className="text-xs font-semibold text-slate-800">
              Drop your PDF here or click to browse
            </p>
            <p className="text-xs text-slate-500">
              Only PDF files are supported
            </p>
          </div>
        )}
      </div>

      {isOffline && (
        <div
          role="status"
          aria-live="polite"
          className="mt-3 p-2.5 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-800 font-medium flex items-center gap-2"
        >
          <WifiOff className="w-3.5 h-3.5 shrink-0 text-amber-600" />
          <span>
            You are offline. Your selected PDF is preserved — reconnect before uploading.
          </span>
        </div>
      )}

      {error && (
        <div className="mt-3 p-2.5 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-700 font-medium">
          {error}
        </div>
      )}

      {file && (
        <div className="mt-3 flex gap-2">
          <button
            type="button"
            onClick={handleSubmit}
            disabled={isUploading || isOffline}
            className="flex-1 h-9 px-3 bg-primary text-white rounded-lg text-xs font-semibold leading-none whitespace-nowrap hover:bg-teal-700 disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center justify-center transition-colors cursor-pointer"
          >
            {isUploading ? "Processing..." : "Upload & Process"}
          </button>
          <button
            type="button"
            onClick={() => setFile(null)}
            disabled={isUploading}
            className="px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 transition-colors cursor-pointer"
          >
            Cancel
          </button>
        </div>
      )}
    </div>
  );
}
