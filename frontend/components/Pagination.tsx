"use client";

import React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import T from "@/components/T";
import { useT } from "@/lib/i18n";

export interface PaginationProps {
  currentPage: number;
  totalItems: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  onPageSizeChange?: (pageSize: number) => void;
  pageSizeOptions?: number[];
  itemLabel?: string;
}

export function paginateItems<T>(
  items: T[],
  currentPage: number,
  pageSize: number,
): { pageItems: T[]; safePage: number; totalPages: number } {
  const safeSize = Math.max(1, pageSize);
  const totalPages = Math.max(1, Math.ceil(items.length / safeSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const startIndex = (safePage - 1) * safeSize;
  return {
    pageItems: items.slice(startIndex, startIndex + safeSize),
    safePage,
    totalPages,
  };
}

function getVisiblePages(
  currentPage: number,
  totalPages: number,
): (number | "ellipsis-left" | "ellipsis-right")[] {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }

  const pages: (number | "ellipsis-left" | "ellipsis-right")[] = [1];

  const start = Math.max(2, currentPage - 1);
  const end = Math.min(totalPages - 1, currentPage + 1);

  if (start > 2) {
    pages.push("ellipsis-left");
  }

  for (let p = start; p <= end; p++) {
    pages.push(p);
  }

  if (end < totalPages - 1) {
    pages.push("ellipsis-right");
  }

  pages.push(totalPages);
  return pages;
}

/**
 * Canonical card-grid pagination footer aligned with the system design tokens.
 * Supports range summary, optional per-page selector, and numbered page buttons.
 */
export default function Pagination({
  currentPage,
  totalItems,
  pageSize,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [6, 12, 24, 48],
  itemLabel = "items",
}: PaginationProps) {
  const t = useT();
  if (totalItems <= 0) return null;

  const safeSize = Math.max(1, pageSize);
  const totalPages = Math.max(1, Math.ceil(totalItems / safeSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const startItem = (safePage - 1) * safeSize + 1;
  const endItem = Math.min(totalItems, safePage * safeSize);
  const visiblePages = getVisiblePages(safePage, totalPages);

  return (
    <div className="bg-white rounded-xl border border-slate-200 px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
      {/* Left: Range Summary & Optional Page Size Selector */}
      <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
        <span className="tabular-nums whitespace-nowrap">
          <T
            text="Showing {from}–{to} of {total} {items}"
            values={{
              from: <strong className="text-slate-900">{startItem}</strong>,
              to: <strong className="text-slate-900">{endItem}</strong>,
              total: <strong className="text-slate-900">{totalItems}</strong>,
              items: itemLabel,
            }}
          />
        </span>

        {onPageSizeChange && (
          <div className="flex items-center gap-2">
            <label
              htmlFor={`page-size-${itemLabel.replace(/\s+/g, "-")}`}
              className="text-xs text-slate-500 font-medium whitespace-nowrap"
            >
              {t("Per page:")}
            </label>
            <select
              id={`page-size-${itemLabel.replace(/\s+/g, "-")}`}
              value={safeSize}
              onChange={(e) => onPageSizeChange(Number(e.target.value))}
              className="form-select w-auto min-w-[76px]"
            >
              {pageSizeOptions.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Right: Prev / Page Numbers / Next */}
      <nav
        aria-label={t("Page navigation")}
        className="flex flex-wrap items-center gap-1.5"
      >
        <button
          type="button"
          onClick={() => onPageChange(safePage - 1)}
          disabled={safePage <= 1}
          aria-label={t("Previous page")}
          className="inline-flex items-center justify-center gap-1 h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-semibold leading-none whitespace-nowrap text-slate-700 hover:bg-slate-50 transition-colors disabled:opacity-45 disabled:cursor-not-allowed disabled:hover:bg-white cursor-pointer"
        >
          <ChevronLeft className="w-3.5 h-3.5 shrink-0" />
          <span className="hidden sm:inline">{t("Previous")}</span>
        </button>

        {visiblePages.map((entry) =>
          typeof entry === "number" ? (
            <button
              key={entry}
              type="button"
              onClick={() => onPageChange(entry)}
              aria-label={t("Page {n}", { n: entry })}
              aria-current={entry === safePage ? "page" : undefined}
              className={`inline-flex items-center justify-center h-9 min-w-[36px] px-2.5 rounded-lg border text-xs font-semibold leading-none tabular-nums transition-colors cursor-pointer ${
                entry === safePage
                  ? "bg-primary border-primary text-white"
                  : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
              }`}
            >
              {entry}
            </button>
          ) : (
            <span
              key={entry}
              aria-hidden="true"
              className="inline-flex items-center justify-center h-9 w-6 text-xs text-slate-400 select-none"
            >
              …
            </span>
          ),
        )}

        <button
          type="button"
          onClick={() => onPageChange(safePage + 1)}
          disabled={safePage >= totalPages}
          aria-label={t("Next page")}
          className="inline-flex items-center justify-center gap-1 h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-semibold leading-none whitespace-nowrap text-slate-700 hover:bg-slate-50 transition-colors disabled:opacity-45 disabled:cursor-not-allowed disabled:hover:bg-white cursor-pointer"
        >
          <span className="hidden sm:inline">{t("Next")}</span>
          <ChevronRight className="w-3.5 h-3.5 shrink-0" />
        </button>
      </nav>
    </div>
  );
}
