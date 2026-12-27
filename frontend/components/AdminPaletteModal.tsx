"use client";

import React, { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Palette, X, Check, RotateCcw, Sparkles } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import { useTheme } from "@/lib/ThemeContext";
import { useNetworkStatus } from "@/lib/useNetworkStatus";
import {
  PRESET_PALETTES,
  DEFAULT_PALETTE_ID,
  isValidHex,
  normalizeHex,
} from "@/lib/colorPalettes";

interface AdminPaletteModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function AdminPaletteModal({
  isOpen,
  onClose,
}: AdminPaletteModalProps) {
  const { user } = useAuth();
  const { isOffline } = useNetworkStatus();
  const {
    palette,
    customColor,
    setPalette,
    persistPalette,
    resetPalette,
    isSavingPalette,
    paletteSaveError,
    clearPaletteSaveError,
  } = useTheme();
  const [hexInput, setHexInput] = useState(customColor);
  const [hexError, setHexError] = useState("");
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, []);

  // Keep local text input in sync when modal opens
  const handleReset = () => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }
    clearPaletteSaveError();
    resetPalette();
    setHexError("");
  };

  useEffect(() => {
    if (!isOpen || user?.role !== "ADMIN") return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, onClose, user?.role]);

  // Strict role guard: only System Admins can view or use this modal
  // Also hide portal while offline so LostConnectionPlaceholder stays clear
  if (!isOpen || !mounted || user?.role !== "ADMIN" || isOffline) {
    return null;
  }

  const handleColorPickerChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const nextHex = e.target.value.toLowerCase();
    setHexInput(nextHex);
    setHexError("");
    clearPaletteSaveError();
    setPalette("custom", nextHex);
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }
    debounceTimerRef.current = setTimeout(() => {
      void persistPalette("custom", nextHex);
    }, 300);
  };

  const handleHexInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setHexInput(val);
    const formatted = val.trim().startsWith("#") ? val.trim() : `#${val.trim()}`;
    if (isValidHex(formatted)) {
      setHexError("");
    }
  };

  const handleApplyCustomHex = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = hexInput.trim();
    const withHash = trimmed.startsWith("#") ? trimmed : `#${trimmed}`;
    if (!isValidHex(withHash)) {
      setHexError("Enter a valid 6-digit hex color (e.g. #2563eb)");
      return;
    }
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }
    const normalized = normalizeHex(withHash);
    setHexInput(normalized);
    setHexError("");
    clearPaletteSaveError();
    void persistPalette("custom", normalized);
  };

  const activePickerHex = isValidHex(hexInput)
    ? hexInput.toLowerCase()
    : customColor;

  return createPortal(
    <div
      className="fixed inset-0 z-[1100] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-palette-modal-title"
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-900/55 backdrop-blur-sm animate-fade-in"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Modal Card */}
      <div className="relative z-10 w-full max-w-2xl bg-white border border-slate-200 rounded-xl shadow-2xl overflow-hidden animate-scale-up max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50 shrink-0">
          <div className="flex items-center gap-3">
            <div
              className="w-10 h-10 rounded-lg flex items-center justify-center text-white shrink-0"
              style={{ backgroundColor: "var(--color-primary, #0d9488)" }}
            >
              <Palette className="w-5 h-5" />
            </div>
            <div>
              <h2
                id="admin-palette-modal-title"
                className="text-lg font-bold text-slate-900 leading-tight"
              >
                System Color Palette
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Customize the platform accent colors across all views
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close palette settings"
            className="p-2 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-6 space-y-6 overflow-y-auto">
          {/* Preset Palettes */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Preset Color Themes
              </h3>
              <span className="text-xs text-slate-400">
                Click any theme to preview live
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {PRESET_PALETTES.map((preset) => {
                const isActive = palette === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      if (debounceTimerRef.current) {
                        clearTimeout(debounceTimerRef.current);
                      }
                      setHexError("");
                      clearPaletteSaveError();
                      void persistPalette(preset.id);
                    }}
                    className={`group text-left p-3.5 rounded-lg border transition-all cursor-pointer relative ${
                      isActive
                        ? "border-slate-900 bg-slate-50 shadow-sm ring-1 ring-slate-900/10"
                        : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-2.5">
                      {/* Hardcoded inline swatches so true colors remain visible regardless of active theme */}
                      <div className="flex items-center gap-1.5">
                        {preset.preview.map((swatchHex, idx) => (
                          <span
                            key={idx}
                            className="w-5 h-5 rounded-full border border-black/10 shadow-2xs inline-block"
                            style={{ backgroundColor: swatchHex }}
                          />
                        ))}
                      </div>

                      {isActive ? (
                        <span
                          className="w-5 h-5 rounded-full flex items-center justify-center text-white"
                          style={{ backgroundColor: preset.preview[0] }}
                        >
                          <Check className="w-3.5 h-3.5" />
                        </span>
                      ) : preset.id === DEFAULT_PALETTE_ID ? (
                        <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-600 border border-slate-200">
                          Default
                        </span>
                      ) : null}
                    </div>

                    <p className="text-sm font-bold text-slate-900 leading-snug">
                      {preset.name}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">
                      {preset.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Custom Color Picker */}
          <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-4">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-slate-600" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  Custom Color Picker
                </h3>
              </div>
              {palette === "custom" && (
                <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-md bg-slate-900 text-white">
                  <Check className="w-3 h-3" />
                  Active ({customColor.toUpperCase()})
                </span>
              )}
            </div>

            <form
              onSubmit={handleApplyCustomHex}
              className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3"
            >
              <div className="flex items-center gap-3 flex-1">
                <label className="relative cursor-pointer shrink-0">
                  <input
                    type="color"
                    value={activePickerHex}
                    onChange={handleColorPickerChange}
                    aria-label="Choose custom primary color"
                    className="w-11 h-10 p-0.5 rounded-md border border-slate-300 bg-white cursor-pointer"
                  />
                </label>

                <div className="flex-1">
                  <input
                    type="text"
                    value={hexInput}
                    onChange={handleHexInputChange}
                    placeholder="#2563eb"
                    maxLength={7}
                    aria-label="Custom hex color code"
                    className="w-full px-3 py-2 text-sm font-mono bg-white rounded-md border border-slate-300 text-slate-900 focus:outline-none focus:border-slate-500"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="px-4 py-2 text-sm font-semibold text-white bg-primary hover:bg-teal-700 rounded-md transition-colors cursor-pointer shrink-0"
              >
                Apply Custom Color
              </button>
            </form>

            {hexError && (
              <p className="text-xs font-medium text-rose-600 mt-2">
                {hexError}
              </p>
            )}
          </div>

          {/* Live Preview Strip */}
          <div className="rounded-lg border border-slate-200 overflow-hidden">
            <div className="bg-gradient-to-r from-emerald-600 to-teal-700 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-white">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest opacity-85">
                  Live Theme Preview
                </p>
                <p className="text-sm font-bold">
                  NeedMap Header &amp; Primary Accents
                </p>
              </div>
              <span className="px-2.5 py-1 text-xs font-semibold rounded-md bg-white/20 border border-white/30">
                Active Accent
              </span>
            </div>
            <div className="p-4 bg-white flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-3 py-1.5 text-xs font-semibold text-white bg-primary rounded-md">
                  Primary Button
                </span>
                <span className="px-3 py-1.5 text-xs font-semibold bg-teal-50 text-teal-700 border border-teal-100 rounded-md">
                  Accent Badge
                </span>
              </div>
              <span className="text-xs text-slate-500">
                Status greens &amp; critical reds remain unchanged
              </span>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleReset}
              disabled={palette === DEFAULT_PALETTE_ID || isSavingPalette}
              className="inline-flex items-center justify-center gap-1.5 h-9 px-3 text-xs font-semibold leading-none whitespace-nowrap text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset to Default (Green)
            </button>
            {isSavingPalette ? (
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-teal-700">
                Broadcasting theme to all users...
              </span>
            ) : paletteSaveError ? (
              <span className="text-[11px] font-medium text-rose-600">
                {paletteSaveError}
              </span>
            ) : (
              <span className="text-[11px] text-slate-500 hidden sm:inline">
                Saved globally — broadcasts live to all users &amp; browsers.
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-full sm:w-auto btn btn-primary"
          >
            Done
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
