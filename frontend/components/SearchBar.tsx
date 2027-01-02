"use client";

import React from "react";
import { Search, X } from "lucide-react";
import { useT } from "@/lib/i18n";

export interface SearchBarProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  id?: string;
  name?: string;
  ariaLabel?: string;
  disabled?: boolean;
  /** Optional layout wrapper sizing class (e.g. "flex-1 max-w-md"). Does not alter input styling. */
  containerClassName?: string;
}

/**
 * Single canonical search bar used across every dashboard, table, list, and map filter.
 * Height, padding, border, icon sizing, focus ring, and clear button are strictly locked.
 */
export default function SearchBar({
  value,
  onChange,
  placeholder,
  id,
  name,
  ariaLabel,
  disabled = false,
  containerClassName = "",
}: SearchBarProps) {
  const t = useT();
  const hint = placeholder ?? t("Search...");
  return (
    <div className={`relative w-full min-w-0 ${containerClassName}`.trim()}>
      <Search
        className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none shrink-0"
        aria-hidden="true"
      />
      <input
        id={id}
        name={name}
        type="text"
        autoComplete="off"
        disabled={disabled}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={hint}
        title={hint}
        aria-label={ariaLabel || hint}
        className="search-bar-input disabled:opacity-60 disabled:cursor-not-allowed"
      />
      {value && !disabled && (
        <button
          type="button"
          onClick={() => onChange("")}
          aria-label={t("Clear search")}
          title={t("Clear search")}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      )}
    </div>
  );
}
