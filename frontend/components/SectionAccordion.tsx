"use client";

import { useState } from "react";
import { Section } from "@/lib/api";
import NeedCard from "./NeedCard";
import { Layers, ChevronDown, Plus, Pencil, Trash2, Inbox } from "lucide-react";

interface SectionAccordionProps {
  section: Section;
  organizationName?: string;
  defaultOpen?: boolean;
  onAddNeed?: () => void;
  onEditNeed?: (needId: number) => void;
  onDeleteNeed?: (needId: number) => void;
  onEditSection?: () => void;
  onDeleteSection?: () => Promise<void>;
}

export default function SectionAccordion({
  section,
  organizationName,
  defaultOpen = false,
  onAddNeed,
  onEditNeed,
  onDeleteNeed,
  onEditSection,
  onDeleteSection,
}: SectionAccordionProps) {
  const [prevDefaultOpen, setPrevDefaultOpen] = useState(defaultOpen);
  const [isOpen, setIsOpen] = useState(defaultOpen);

  if (defaultOpen !== prevDefaultOpen) {
    setPrevDefaultOpen(defaultOpen);
    setIsOpen(defaultOpen);
  }

  const criticalCount =
    section.needs?.filter((n) => n.priority === "CRITICAL").length || 0;
  const essentialCount =
    section.needs?.filter((n) => n.priority === "ESSENTIAL").length || 0;
  const niceCount =
    section.needs?.filter((n) => n.priority === "NICE").length || 0;

  return (
    <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="w-full px-4 py-3 flex items-center justify-between hover:bg-slate-50 transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-teal-50 text-primary border border-teal-200/70 flex items-center justify-center shrink-0">
            <Layers className="w-4 h-4" />
          </div>
          <div className="text-left min-w-0">
            <h3 className="text-sm font-semibold text-slate-900 truncate">
              {section.name}
            </h3>
            {section.head_of_section && (
              <p className="text-xs text-slate-500 truncate">
                Head: {section.head_of_section}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {/* Priority badges */}
          <div className="hidden sm:flex items-center gap-1.5">
            {criticalCount > 0 && (
              <span className="px-2 py-0.5 text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200 rounded-md">
                {criticalCount} Critical
              </span>
            )}
            {essentialCount > 0 && (
              <span className="px-2 py-0.5 text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200 rounded-md">
                {essentialCount} Essential
              </span>
            )}
            {niceCount > 0 && (
              <span className="px-2 py-0.5 text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-md">
                {niceCount} Nice
              </span>
            )}
          </div>

          <span className="text-xs text-slate-500 font-medium tabular-nums">
            {section.needs?.length || 0} items
          </span>

          <ChevronDown
            className={`w-4 h-4 text-slate-400 transition-transform ${
              isOpen ? "rotate-180" : ""
            }`}
          />
        </div>
      </button>

      {isOpen && (
        <div className="px-4 pb-4 border-t border-slate-200">
          <div className="flex items-center justify-between mb-3 pt-3">
            {onAddNeed && (
              <button
                type="button"
                onClick={onAddNeed}
                className="inline-flex items-center justify-center gap-1.5 h-8 px-3 text-xs font-semibold leading-none whitespace-nowrap text-primary bg-teal-50 hover:bg-teal-100 border border-teal-200/70 rounded-lg transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <span>Add Need</span>
              </button>
            )}
            <div className="flex items-center gap-1.5 ml-auto">
              {onEditSection && (
                <button
                  type="button"
                  onClick={onEditSection}
                  title="Edit section"
                  aria-label="Edit section"
                  className="p-1.5 text-slate-500 hover:text-slate-800 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
              )}
              {onDeleteSection && (
                <button
                  type="button"
                  onClick={onDeleteSection}
                  title="Delete section"
                  aria-label="Delete section"
                  className="p-1.5 text-rose-600 hover:text-rose-700 bg-white hover:bg-rose-50 border border-rose-200 rounded-lg transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {section.needs && section.needs.length > 0 ? (
            <div className="grid gap-3 mt-3 grid-cols-1 md:grid-cols-2 xl:grid-cols-3">
              {section.needs.map((need) => (
                <NeedCard
                  key={need.id}
                  need={need}
                  sectionName={section.name}
                  organizationName={organizationName}
                  onEdit={onEditNeed ? () => onEditNeed(need.id) : undefined}
                  onDelete={
                    onDeleteNeed ? () => onDeleteNeed(need.id) : undefined
                  }
                />
              ))}
            </div>
          ) : (
            <div className="py-6 text-center text-slate-500 bg-slate-50 rounded-lg border border-dashed border-slate-200">
              <Inbox className="w-7 h-7 mx-auto text-slate-300 mb-1.5" />
              <p className="text-xs font-medium">
                No needs registered for this section
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
