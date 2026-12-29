"use client";

import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  getCountries,
  getCountryCallingCode,
  parsePhoneNumberFromString,
  type CountryCode,
} from "libphonenumber-js/max";
import fullMetadata from "libphonenumber-js/metadata.full.json";
import mobileExamples from "libphonenumber-js/examples.mobile.json";
import * as Flags from "country-flag-icons/react/3x2";
import { Check, ChevronDown, Globe } from "lucide-react";
import SearchBar from "@/components/SearchBar";
import ModalCloseButton from "@/components/ModalCloseButton";
import { getFieldAriaProps } from "@/components/FormPrimitives";

export const DEFAULT_PHONE_COUNTRY: CountryCode = "LK";

const PINNED_COUNTRIES: CountryCode[] = [
  "LK",
  "IN",
  "GB",
  "US",
  "CA",
  "AU",
  "SG",
  "AE",
  "DE",
  "FR",
  "JP",
];

type RawCountryMeta = [
  callingCode: string,
  iddPrefix: string,
  nationalNumberPattern: string,
  possibleLengths: number[],
  ...rest: unknown[],
];

const METADATA_COUNTRIES = (
  fullMetadata as unknown as { countries: Record<string, RawCountryMeta> }
).countries;

const EXAMPLE_NUMBERS = mobileExamples as Record<string, string>;

const FLAG_MAP = Flags as Record<
  string,
  React.ComponentType<React.SVGProps<SVGSVGElement>>
>;

function renderCountryFlag(code: CountryCode, className: string) {
  const FlagComponent = FLAG_MAP[code];
  if (!FlagComponent) {
    return (
      <Globe className={`${className} text-slate-400 shrink-0`} aria-hidden="true" />
    );
  }
  return React.createElement(FlagComponent, {
    className: `${className} rounded-[2px] shadow-[0_0_0_1px_rgba(15,23,42,0.08)] shrink-0`,
    "aria-hidden": true,
  });
}

const REGION_NAMES =
  typeof Intl !== "undefined" && typeof Intl.DisplayNames === "function"
    ? new Intl.DisplayNames(["en"], { type: "region" })
    : null;

export function getCountryName(country: CountryCode): string {
  try {
    return REGION_NAMES?.of(country) || country;
  } catch {
    return country;
  }
}

export interface CountryDigitInfo {
  min: number;
  max: number;
  allowed: number[];
  label: string;
  example: string;
}

export function getCountryDigitInfo(country: CountryCode): CountryDigitInfo {
  const entry = METADATA_COUNTRIES[country];
  let lengths: number[] = [];

  if (entry) {
    // Index 11 holds [fixed_line, mobile] type tuples where index [1] is possibleLengths
    const types = Array.isArray(entry[11]) ? entry[11] : [];
    const fixedLengths = Array.isArray(types[0]?.[1])
      ? (types[0][1] as number[])
      : [];
    const mobileLengths = Array.isArray(types[1]?.[1])
      ? (types[1][1] as number[])
      : [];
    const combined = Array.from(new Set([...fixedLengths, ...mobileLengths]))
      .filter((n) => typeof n === "number" && n > 0)
      .sort((a, b) => a - b);

    if (combined.length > 0) {
      lengths = combined;
    } else if (Array.isArray(entry[3]) && entry[3].length > 0) {
      lengths = [...entry[3]]
        .filter((n) => typeof n === "number" && n > 0)
        .sort((a, b) => a - b);
    }
  }

  if (lengths.length === 0) {
    lengths = [7, 8, 9, 10, 11, 12, 13, 14, 15];
  }

  const min = lengths[0];
  const max = lengths[lengths.length - 1];
  const label = min === max ? `${min} digits` : `${min}–${max} digits`;

  const rawExample = (EXAMPLE_NUMBERS[country] || "").replace(/\D/g, "");
  const example =
    rawExample.length >= min && rawExample.length <= max
      ? rawExample
      : "7".repeat(Math.min(max, Math.max(min, 9)));

  return { min, max, allowed: lengths, label, example };
}

export interface ParsedPhoneValue {
  country: CountryCode;
  digits: string;
}

export function parsePhoneValue(
  rawValue: string | null | undefined,
  fallbackCountry: CountryCode = DEFAULT_PHONE_COUNTRY,
): ParsedPhoneValue {
  const trimmed = (rawValue || "").trim();
  if (!trimmed) {
    return { country: fallbackCountry, digits: "" };
  }

  if (trimmed.startsWith("+")) {
    const allDigits = trimmed.slice(1).replace(/\D/g, "");
    const fallbackDial = getCountryCallingCode(fallbackCountry);

    // Prefer fallbackCountry when it matches the calling code (handles shared codes like +1, +44, +61)
    if (fallbackDial && allDigits.startsWith(fallbackDial)) {
      const parsed = parsePhoneNumberFromString(trimmed);
      if (parsed?.country === fallbackCountry) {
        return {
          country: fallbackCountry,
          digits: String(parsed.nationalNumber || "").replace(/\D/g, ""),
        };
      }
      const local = allDigits.slice(fallbackDial.length);
      const info = getCountryDigitInfo(fallbackCountry);
      return { country: fallbackCountry, digits: local.slice(0, info.max) };
    }

    const parsed = parsePhoneNumberFromString(trimmed);
    if (parsed?.country) {
      return {
        country: parsed.country,
        digits: String(parsed.nationalNumber || "").replace(/\D/g, ""),
      };
    }

    // Fallback: match longest known calling code prefix for partial/legacy numbers
    const sortedCountries = getCountries().sort(
      (a, b) =>
        getCountryCallingCode(b).length - getCountryCallingCode(a).length,
    );
    for (const c of sortedCountries) {
      const code = getCountryCallingCode(c);
      if (allDigits.startsWith(code)) {
        const local = allDigits.slice(code.length);
        const info = getCountryDigitInfo(c);
        return { country: c, digits: local.slice(0, info.max) };
      }
    }
    return { country: fallbackCountry, digits: allDigits.slice(0, 15) };
  }

  // Local number without leading +
  let digits = trimmed.replace(/\D/g, "");
  const info = getCountryDigitInfo(fallbackCountry);
  if (digits.startsWith("0") && digits.length === info.max + 1) {
    digits = digits.slice(1);
  }
  return {
    country: fallbackCountry,
    digits: digits.slice(0, info.max),
  };
}

export function formatPhoneE164(country: CountryCode, digits: string): string {
  const cleanDigits = digits.replace(/\D/g, "");
  if (!cleanDigits) return "";
  return `+${getCountryCallingCode(country)}${cleanDigits}`;
}

export function validatePhoneNumber(
  rawValue: string | null | undefined,
  options: {
    required?: boolean;
    fallbackCountry?: CountryCode;
    label?: string;
  } = {},
): string | undefined {
  const {
    required = true,
    fallbackCountry = DEFAULT_PHONE_COUNTRY,
    label = "Phone number",
  } = options;

  const trimmed = (rawValue || "").trim();
  if (!trimmed) {
    return required ? `${label} is required.` : undefined;
  }

  const { country, digits } = parsePhoneValue(trimmed, fallbackCountry);
  if (!digits) {
    return required ? `${label} is required.` : undefined;
  }

  const info = getCountryDigitInfo(country);
  const dialCode = getCountryCallingCode(country);
  const countryName = getCountryName(country);

  const isValidLength =
    info.allowed.includes(digits.length) ||
    (digits.length >= info.min && digits.length <= info.max);

  if (!isValidLength) {
    return `Enter ${info.label} for ${countryName} (+${dialCode}).`;
  }

  return undefined;
}

interface CountryOption {
  code: CountryCode;
  name: string;
  dialCode: string;
}

let cachedOptions: {
  pinned: CountryOption[];
  rest: CountryOption[];
  allSorted: CountryOption[];
} | null = null;

function getCountryOptions() {
  if (cachedOptions) return cachedOptions;
  const pinnedSet = new Set(PINNED_COUNTRIES);
  const allCountries = getCountries().map((code) => ({
    code,
    name: getCountryName(code),
    dialCode: getCountryCallingCode(code),
  }));
  const pinned = PINNED_COUNTRIES.map((code) =>
    allCountries.find((c) => c.code === code),
  ).filter((c): c is CountryOption => Boolean(c));
  const rest = allCountries
    .filter((c) => !pinnedSet.has(c.code))
    .sort((a, b) => a.name.localeCompare(b.name));
  const allSorted = [...allCountries].sort((a, b) =>
    a.name.localeCompare(b.name),
  );
  cachedOptions = { pinned, rest, allSorted };
  return cachedOptions;
}

interface PhoneNumberInputProps {
  id: string;
  name?: string;
  value: string;
  onChange: (value: string) => void;
  defaultCountry?: CountryCode;
  error?: string;
  errorId?: string;
  required?: boolean;
  disabled?: boolean;
  placeholder?: string;
  /** Compact sizing for modals/dense cards */
  size?: "sm" | "md";
  /** Match rounded-xl card style vs rounded-lg form style */
  rounded?: "lg" | "xl";
  className?: string;
}

export default function PhoneNumberInput({
  id,
  name,
  value,
  onChange,
  defaultCountry = DEFAULT_PHONE_COUNTRY,
  error,
  errorId,
  required = false,
  disabled = false,
  placeholder,
  size = "md",
  rounded = "lg",
  className = "",
}: PhoneNumberInputProps) {
  const [preferredCountry, setPreferredCountry] = useState<CountryCode>(
    () => parsePhoneValue(value, defaultCountry).country,
  );
  const [pickerOpen, setPickerOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const parsed = useMemo(
    () => parsePhoneValue(value, preferredCountry),
    [value, preferredCountry],
  );
  const country = parsed.country;
  const localDigits = parsed.digits;

  const { pinned, rest, allSorted } = useMemo(() => getCountryOptions(), []);
  const info = useMemo(() => getCountryDigitInfo(country), [country]);
  const dialCode = useMemo(() => getCountryCallingCode(country), [country]);
  const countryName = useMemo(() => getCountryName(country), [country]);

  const trimmedQuery = searchQuery.trim().toLowerCase();
  const numericQuery = trimmedQuery.replace(/^\+/, "");
  const filteredCountries = useMemo(() => {
    if (!trimmedQuery) return null;
    return allSorted.filter(
      (opt) =>
        opt.name.toLowerCase().includes(trimmedQuery) ||
        opt.code.toLowerCase().includes(trimmedQuery) ||
        opt.dialCode.includes(numericQuery) ||
        `+${opt.dialCode}`.includes(trimmedQuery),
    );
  }, [allSorted, trimmedQuery, numericQuery]);

  // Handle Escape key cleanly without closing parent modals
  useEffect(() => {
    if (!pickerOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        setPickerOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, [pickerOpen]);

  const heightClass = size === "sm" ? "h-9" : "h-10";
  const roundedClass = rounded === "xl" ? "rounded-xl" : "rounded-lg";
  const textSizeClass = size === "sm" ? "text-xs" : "text-sm";
  const resolvedErrorId = errorId ?? `${id}-error`;
  const isLengthValid =
    localDigits.length > 0 &&
    (info.allowed.includes(localDigits.length) ||
      (localDigits.length >= info.min && localDigits.length <= info.max));
  const countTarget =
    info.min === info.max ? `${info.max}` : `${info.min}–${info.max}`;

  const handleSelectCountry = (nextCountry: CountryCode) => {
    const nextInfo = getCountryDigitInfo(nextCountry);
    const trimmedDigits = localDigits.slice(0, nextInfo.max);
    setPreferredCountry(nextCountry);
    onChange(formatPhoneE164(nextCountry, trimmedDigits));
    setPickerOpen(false);
    setSearchQuery("");
  };

  const handleDigitsChange = (rawInput: string) => {
    const trimmed = rawInput.trim();

    // Support pasting a full international number starting with +
    if (trimmed.startsWith("+") && trimmed.length > 2) {
      const nextParsed = parsePhoneValue(trimmed, country);
      const nextInfo = getCountryDigitInfo(nextParsed.country);
      const clamped = nextParsed.digits.slice(0, nextInfo.max);
      setPreferredCountry(nextParsed.country);
      onChange(formatPhoneE164(nextParsed.country, clamped));
      return;
    }

    let digits = trimmed.replace(/\D/g, "");
    // Automatically strip leading trunk 0 when pasting a full local number (e.g., 0771234567 -> 771234567)
    if (digits.startsWith("0") && digits.length === info.max + 1) {
      digits = digits.slice(1);
    }
    const clamped = digits.slice(0, info.max);
    setPreferredCountry(country);
    onChange(formatPhoneE164(country, clamped));
  };

  const renderCountryRow = (opt: CountryOption, keyPrefix = "") => {
    const isSelected = opt.code === country;
    return (
      <button
        key={`${keyPrefix}${opt.code}`}
        type="button"
        role="option"
        aria-selected={isSelected}
        onClick={() => handleSelectCountry(opt.code)}
        className={`w-full flex items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors cursor-pointer ${
          isSelected
            ? "bg-teal-50/80 text-primary"
            : "text-slate-800 hover:bg-slate-50"
        }`}
      >
        <span className="flex items-center gap-3 min-w-0">
          {renderCountryFlag(opt.code, "w-6 h-4")}
          <span className="text-sm font-medium truncate">{opt.name}</span>
        </span>
        <span className="flex items-center gap-2 shrink-0">
          <span className="text-xs sm:text-sm font-semibold text-slate-500 tabular-nums">
            +{opt.dialCode}
          </span>
          {isSelected && (
            <Check className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
          )}
        </span>
      </button>
    );
  };

  const pickerModal =
    pickerOpen && typeof document !== "undefined"
      ? createPortal(
          <div
            className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-900/45 backdrop-blur-[1px] p-4"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) {
                setPickerOpen(false);
              }
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Select country code"
              className="w-full max-w-md max-h-[82dvh] flex flex-col bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden"
            >
              {/* Modal Header */}
              <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-slate-100 shrink-0">
                <h3 className="text-sm sm:text-base font-bold text-slate-900">
                  Select Country
                </h3>
                <ModalCloseButton
                  onClick={() => setPickerOpen(false)}
                  ariaLabel="Close country picker"
                />
              </div>

              {/* Sticky Search */}
              <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/70 shrink-0">
                <SearchBar
                  id={`${id}-country-search`}
                  value={searchQuery}
                  onChange={setSearchQuery}
                  placeholder="Search country or code..."
                />
              </div>

              {/* Country List */}
              <div
                role="listbox"
                aria-label="Countries"
                className="flex-1 overflow-y-auto divide-y divide-slate-100 overscroll-contain"
              >
                {filteredCountries ? (
                  filteredCountries.length > 0 ? (
                    filteredCountries.map((opt) => renderCountryRow(opt, "search-"))
                  ) : (
                    <div className="py-10 px-4 text-center">
                      <p className="text-sm font-medium text-slate-700">
                        No countries found
                      </p>
                      <p className="text-xs text-slate-500 mt-1">
                        Try searching by country name or dial code.
                      </p>
                    </div>
                  )
                ) : (
                  <>
                    <div className="px-4 py-1.5 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500 sticky top-0 z-10">
                      Common Countries
                    </div>
                    {pinned.map((opt) => renderCountryRow(opt, "pin-"))}
                    <div className="px-4 py-1.5 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500 sticky top-0 z-10">
                      All Countries
                    </div>
                    {rest.map((opt) => renderCountryRow(opt, "all-"))}
                  </>
                )}
              </div>
            </div>
          </div>,
          document.body,
        )
      : null;

  return (
    <div className={`w-full min-w-0 ${className}`}>
      {/* Single unified input container */}
      <div
        className={`flex items-center w-full min-w-0 ${heightClass} ${roundedClass} border bg-white transition-all overflow-hidden ${
          error
            ? "border-red-500 ring-1 ring-red-500/20 focus-within:border-red-500 focus-within:ring-2 focus-within:ring-red-500/25"
            : "border-slate-300 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20"
        } ${disabled ? "opacity-60 cursor-not-allowed bg-slate-50" : ""}`}
      >
        <button
          type="button"
          id={`${id}-country`}
          disabled={disabled}
          onClick={() => {
            setSearchQuery("");
            setPickerOpen(true);
          }}
          aria-haspopup="dialog"
          aria-expanded={pickerOpen}
          aria-label={`Select country code (currently ${countryName} +${dialCode})`}
          title={`${countryName} (+${dialCode})`}
          className="inline-flex items-center gap-1.5 h-full pl-3 pr-2.5 shrink-0 border-r border-slate-200 hover:bg-slate-50 active:bg-slate-100 transition-colors cursor-pointer disabled:cursor-not-allowed focus:outline-none focus-visible:bg-slate-100"
        >
          {renderCountryFlag(country, "w-5 h-3.5")}
          <span
            className={`${textSizeClass} font-medium text-slate-800 tabular-nums whitespace-nowrap leading-normal`}
          >
            +{dialCode}
          </span>
          <ChevronDown
            className="w-3.5 h-3.5 text-slate-400 shrink-0"
            aria-hidden="true"
          />
        </button>

        <input
          id={id}
          name={name}
          type="tel"
          inputMode="numeric"
          autoComplete="tel-national"
          disabled={disabled}
          maxLength={info.max}
          placeholder={placeholder || `e.g. ${info.example}`}
          value={localDigits}
          onChange={(e) => handleDigitsChange(e.target.value)}
          {...getFieldAriaProps(error, resolvedErrorId, required)}
          className={`flex-1 min-w-0 h-full px-3 bg-transparent text-slate-900 ${textSizeClass} font-medium tabular-nums placeholder:text-slate-400 placeholder:font-normal focus:outline-none disabled:cursor-not-allowed`}
        />
      </div>

      {/* Bottom row: submit-only error on left, live digit count on right */}
      <div className="mt-1 flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          {error ? (
            <p
              id={resolvedErrorId}
              role="alert"
              className="text-xs text-red-600 leading-snug"
            >
              {error}
            </p>
          ) : null}
        </div>
        <span
          className={`text-[11px] tabular-nums shrink-0 font-medium leading-snug ${
            isLengthValid ? "text-emerald-600" : "text-slate-400"
          }`}
        >
          {localDigits.length}/{countTarget}
        </span>
      </div>

      {pickerModal}
    </div>
  );
}
