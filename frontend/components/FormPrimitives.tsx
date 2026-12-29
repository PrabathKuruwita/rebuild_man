"use client";

import React from "react";

/**
 * Standard required indicator rendered next to required form field labels.
 */
export function RequiredAsterisk() {
  return (
    <span aria-hidden="true" className="text-red-600 ml-0.5 font-semibold">
      *
    </span>
  );
}

interface FieldErrorProps {
  id?: string;
  error?: string | null;
  className?: string;
}

/**
 * Standard inline validation message rendered directly below an invalid form control.
 */
export function FieldError({ id, error, className = "" }: FieldErrorProps) {
  if (!error) return null;
  return (
    <p
      id={id}
      role="alert"
      className={`mt-1.5 text-xs font-medium text-red-600 ${className}`.trim()}
    >
      {error}
    </p>
  );
}

/**
 * Returns standard border and focus-ring classes when a field has an active validation error.
 * Uses `!border-red-500` so red border precedence wins over base `.form-input` / `border-slate-*` styles.
 */
export function getFieldBorderClass(
  hasError: boolean | string | null | undefined,
  defaultClasses: string,
  errorClasses = "!border-red-500 focus:!border-red-500 focus:!ring-2 focus:!ring-red-500/20"
): string {
  return hasError ? errorClasses : defaultClasses;
}

/**
 * Returns standard ARIA attributes for form controls supporting validation feedback.
 */
export function getFieldAriaProps(
  error: string | null | undefined,
  errorId: string,
  isRequired = false
) {
  return {
    ...(isRequired ? { required: true, "aria-required": true as const } : {}),
    "aria-invalid": Boolean(error) || undefined,
    "aria-describedby": error ? errorId : undefined,
  };
}

export function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export function isValidUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function validateRequired(value: string, message = "This field is required."): string | null {
  return value.trim() ? null : message;
}

/**
 * Returns today's local date formatted as "YYYY-MM-DD" for `<input type="date" min={...} />`
 * so past dates stay disabled across all timezones (avoids UTC offset drift).
 */
export function getTodayLocalDateString(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Locked shared design-system class tokens for forms, surfaces, and actions.
 */
export const STANDARD_LABEL_CLASS =
  "block text-xs font-semibold text-slate-700 mb-1.5";
export const STANDARD_INPUT_CLASS =
  "w-full h-10 px-3.5 bg-slate-50 border border-slate-200 rounded-lg text-sm text-slate-900 placeholder:text-slate-400 hover:border-slate-300 focus:bg-white focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-colors disabled:opacity-60 disabled:cursor-not-allowed";
export const STANDARD_SELECT_CLASS = "form-select";
export const STANDARD_TEXTAREA_CLASS =
  "w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-sm text-slate-900 placeholder:text-slate-400 hover:border-slate-300 focus:bg-white focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-colors disabled:opacity-60 disabled:cursor-not-allowed";
export const STANDARD_CARD_CLASS =
  "bg-white rounded-xl border border-slate-200";
export const STANDARD_BTN_PRIMARY = "btn btn-primary";
export const STANDARD_BTN_SECONDARY = "btn btn-secondary";
export const STANDARD_BTN_DANGER = "btn btn-danger";

