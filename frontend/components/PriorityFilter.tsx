"use client";

import { msg, useT } from "@/lib/i18n";

interface PriorityFilterProps {
  selected: string | null;
  onChange: (priority: string | null) => void;
}

const priorities = [
  {
    value: null,
    label: msg("All"),
    activeClass: "bg-primary text-white border-primary",
  },
  {
    value: "CRITICAL",
    label: msg("Critical"),
    activeClass: "bg-rose-600 text-white border-rose-600",
  },
  {
    value: "ESSENTIAL",
    label: msg("Essential"),
    activeClass: "bg-amber-500 text-white border-amber-500",
  },
  {
    value: "NICE",
    label: msg("Nice to Have"),
    activeClass: "bg-emerald-600 text-white border-emerald-600",
  },
];

export default function PriorityFilter({
  selected,
  onChange,
}: PriorityFilterProps) {
  const t = useT();
  return (
    <div className="flex flex-wrap gap-1.5">
      {priorities.map((priority) => {
        const isActive = selected === priority.value;
        return (
          <button
            key={priority.value || "all"}
            type="button"
            onClick={() => onChange(priority.value)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
              isActive
                ? priority.activeClass
                : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50 hover:text-slate-900"
            }`}
          >
            {t(priority.label)}
          </button>
        );
      })}
    </div>
  );
}
