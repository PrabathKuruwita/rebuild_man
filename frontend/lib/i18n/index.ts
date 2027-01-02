"use client";

import { useCallback, useSyncExternalStore } from "react";
import {
  fillParts,
  type Dictionary,
  type Language,
  type TextKey,
} from "./text";

export { msg, type Language, type TextKey } from "./text";

export const LANGUAGES: { code: Language; name: string }[] = [
  { code: "en", name: "English" },
  { code: "si", name: "සිංහල" },
  { code: "ta", name: "தமிழ்" },
];

const STORAGE_KEY = "needmap-language";

interface LanguageState {
  language: Language;
  /** null means: show the English text */
  dictionary: Dictionary | null;
}

const ENGLISH: LanguageState = { language: "en", dictionary: null };

let state = ENGLISH;
let latestRequest = 0;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function useLanguageState(): LanguageState {
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => ENGLISH,
  );
}

// Each language is its own file, so English visitors download neither.
async function loadDictionary(language: Language): Promise<Dictionary | null> {
  if (language === "si") return (await import("./si")).default;
  if (language === "ta") return (await import("./ta")).default;
  return null;
}

function savedLanguage(): Language | null {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return LANGUAGES.find((item) => item.code === saved)?.code ?? null;
  } catch {
    return null; // Storage is blocked: stay in English.
  }
}

// Starts the download at once, so the page waits for it as short as possible.
if (typeof window !== "undefined") {
  loadDictionary(savedLanguage() ?? "en").catch(() => {});
}

/** Shows the page in a language. Returns false when it could not be loaded. */
async function applyLanguage(language: Language): Promise<boolean> {
  const request = ++latestRequest;
  let dictionary: Dictionary | null;
  try {
    dictionary = await loadDictionary(language);
  } catch {
    return false;
  }
  // A newer choice was made while this one was loading.
  if (request !== latestRequest) return true;

  state = { language, dictionary };
  document.documentElement.lang = language;
  listeners.forEach((listener) => listener());
  return true;
}

export async function setLanguage(language: Language): Promise<boolean> {
  const applied = await applyLanguage(language);
  if (applied) {
    try {
      localStorage.setItem(STORAGE_KEY, language);
    } catch {
      // Storage is blocked: the choice lasts until the page is closed.
    }
  }
  return applied;
}

/** Loads the language saved on an earlier visit, then shows the page. */
export async function restoreLanguage(): Promise<void> {
  const saved = savedLanguage();
  if (saved && saved !== state.language) {
    const applied = await applyLanguage(saved);
    if (!applied) document.documentElement.lang = state.language;
  }
  document.documentElement.removeAttribute("data-lang-loading");
}

/** Follows a language change made in another tab. */
export function followOtherTabs(): () => void {
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY) void restoreLanguage();
  };
  window.addEventListener("storage", onStorage);
  return () => window.removeEventListener("storage", onStorage);
}

export function useLanguage(): Language {
  return useLanguageState().language;
}

export type Translate = (
  text: TextKey,
  values?: Record<string, string | number>,
) => string;

/** const t = useT();  t("Home")  t("{n} organizations", { n: 5 }) */
export function useT(): Translate {
  const { dictionary } = useLanguageState();
  return useCallback(
    (text, values) => {
      const translated = dictionary?.[text] || text;
      return values ? fillParts(translated, values).join("") : translated;
    },
    [dictionary],
  );
}

/** For parts shared with the admin pages, which stay in English. */
export const inEnglish: Translate = (text, values) =>
  values ? fillParts(text, values).join("") : text;

/**
 * Translates a message of the server or lib/api.ts. Those arrive in English; a
 * message that is not in the dictionary is shown as it is.
 */
export function translateServerText(t: Translate, message: string): string {
  const wait = message.match(/^Request was throttled\.\D*(\d+) second/);
  return wait
    ? t("Too many attempts. Please wait {n} seconds and try again.", {
        n: wait[1],
      })
    : t(message as TextKey);
}
