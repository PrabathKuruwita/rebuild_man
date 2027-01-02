"use client";

import { useEffect, useState } from "react";
import { ChevronDown, Globe } from "lucide-react";
import {
  LANGUAGES,
  followOtherTabs,
  restoreLanguage,
  setLanguage,
  useLanguage,
  useT,
  type Language,
} from "@/lib/i18n";

/** Loads the saved language once. Belongs in the root layout. */
export function LanguageLoader() {
  useEffect(() => {
    void restoreLanguage();
    return followOtherTabs();
  }, []);
  return null;
}

/** Small list for the top bar. */
export function LanguageSelect({ isSolid = true }: { isSolid?: boolean }) {
  const t = useT();
  const language = useLanguage();
  const [isLoading, setIsLoading] = useState(false);

  const handleChange = async (next: Language) => {
    setIsLoading(true);
    await setLanguage(next);
    setIsLoading(false);
  };

  return (
    <div
      className={`relative inline-flex items-center rounded-full border transition-colors ${
        isSolid
          ? "text-slate-700 border-slate-300 hover:bg-slate-50"
          : "text-white border-white/30 hover:bg-white/10"
      }`}
    >
      <Globe
        className="w-4 h-4 absolute left-2.5 pointer-events-none"
        aria-hidden="true"
      />
      <select
        value={language}
        disabled={isLoading}
        aria-label={t("Language")}
        onChange={(event) => void handleChange(event.target.value as Language)}
        style={{ color: "inherit" }}
        className="appearance-none bg-transparent text-sm font-medium pl-8 pr-7 py-2 rounded-full cursor-pointer disabled:opacity-50"
      >
        {LANGUAGES.map((item) => (
          <option key={item.code} value={item.code} className="text-slate-900">
            {item.name}
          </option>
        ))}
      </select>
      <ChevronDown
        className="w-3.5 h-3.5 absolute right-2.5 pointer-events-none"
        aria-hidden="true"
      />
    </div>
  );
}

/** Three buttons for the phone menu. */
export function LanguageButtons() {
  const t = useT();
  const language = useLanguage();

  return (
    <div
      role="group"
      aria-label={t("Language")}
      className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-xl"
    >
      {LANGUAGES.map((item) => (
        <button
          key={item.code}
          type="button"
          lang={item.code}
          aria-pressed={item.code === language}
          onClick={() => void setLanguage(item.code)}
          className={`py-2 text-sm font-semibold rounded-lg transition-colors touch-manipulation cursor-pointer ${
            item.code === language
              ? "bg-white text-primary shadow-xs"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          {item.name}
        </button>
      ))}
    </div>
  );
}
