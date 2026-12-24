"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { usePathname } from "next/navigation";
import {
  PaletteId,
  DEFAULT_PALETTE_ID,
  DEFAULT_CUSTOM_HEX,
  PALETTE_STORAGE_KEY,
  PRESET_PALETTES,
  applyPaletteToDOM,
  getSavedPalette,
  isValidHex,
  savePalette,
  normalizeHex,
} from "./colorPalettes";
import { getPlatformTheme, updatePlatformTheme } from "./api";

type Theme = "light" | "dark";

const VALID_PALETTE_IDS = new Set<PaletteId>([
  ...PRESET_PALETTES.map((p) => p.id),
  "custom",
]);
const THEME_POLL_INTERVAL_MS = 15000;

interface ThemeContextType {
  theme: Theme;
  toggleTheme: () => void;
  setTheme: (theme: Theme) => void;
  palette: PaletteId;
  customColor: string;
  setPalette: (palette: PaletteId, customHex?: string) => void;
  persistPalette: (palette: PaletteId, customHex?: string) => Promise<boolean>;
  resetPalette: () => void;
  isSavingPalette: boolean;
  paletteSaveError: string;
  clearPaletteSaveError: () => void;
}

const ThemeContext = createContext<ThemeContextType>({
  theme: "light",
  toggleTheme: () => {},
  setTheme: () => {},
  palette: DEFAULT_PALETTE_ID,
  customColor: DEFAULT_CUSTOM_HEX,
  setPalette: () => {},
  persistPalette: async () => false,
  resetPalette: () => {},
  isSavingPalette: false,
  paletteSaveError: "",
  clearPaletteSaveError: () => {},
});

function applyThemeToDOM(newTheme: Theme) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  if (newTheme === "dark") {
    root.classList.remove("light");
    root.classList.add("dark");
    root.style.colorScheme = "dark";
  } else {
    root.classList.remove("dark");
    root.classList.add("light");
    root.style.colorScheme = "light";
  }
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  // Always initialize as "light" and default palette so SSR and initial Client Hydration match 100%
  const pathname = usePathname();
  const isHomePage = pathname === "/";
  const [storedTheme, setStoredTheme] = useState<Theme>("light");
  const [palette, setPaletteState] = useState<PaletteId>(DEFAULT_PALETTE_ID);
  const [customColor, setCustomColorState] = useState<string>(DEFAULT_CUSTOM_HEX);
  const [isSavingPalette, setIsSavingPalette] = useState(false);
  const [paletteSaveError, setPaletteSaveError] = useState("");

  const paletteRef = useRef<PaletteId>(DEFAULT_PALETTE_ID);
  const customColorRef = useRef<string>(DEFAULT_CUSTOM_HEX);
  // Timestamp of the last local admin write so an in-flight GET poll doesn't overwrite it briefly
  const lastAdminWriteAtRef = useRef<number>(0);

  const effectiveTheme: Theme = isHomePage ? "light" : storedTheme;

  const commitPaletteLocally = useCallback(
    (nextPalette: PaletteId, nextHex: string) => {
      const normalizedHex = isValidHex(nextHex)
        ? normalizeHex(nextHex)
        : DEFAULT_CUSTOM_HEX;
      paletteRef.current = nextPalette;
      customColorRef.current = normalizedHex;
      setPaletteState(nextPalette);
      setCustomColorState(normalizedHex);
      applyPaletteToDOM(nextPalette, normalizedHex);
      savePalette(nextPalette, normalizedHex);
    },
    [],
  );

  const syncPaletteFromServer = useCallback(
    async (isMountedRef?: { current: boolean }) => {
      const startedAt = Date.now();
      try {
        const serverTheme = await getPlatformTheme();
        if (isMountedRef && !isMountedRef.current) return;
        // Ignore stale poll responses that began before an admin write on this tab
        if (lastAdminWriteAtRef.current > startedAt) return;

        const nextId: PaletteId = VALID_PALETTE_IDS.has(serverTheme.palette_id)
          ? serverTheme.palette_id
          : DEFAULT_PALETTE_ID;
        const nextHex = isValidHex(serverTheme.custom_hex)
          ? normalizeHex(serverTheme.custom_hex)
          : DEFAULT_CUSTOM_HEX;

        if (
          nextId !== paletteRef.current ||
          nextHex !== customColorRef.current
        ) {
          commitPaletteLocally(nextId, nextHex);
        }
      } catch {
        // Keep cached localStorage palette if the network/backend is temporarily unavailable
      }
    },
    [commitPaletteLocally],
  );

  // After hydration on the client, sync theme and color palette from localStorage cache,
  // then immediately pull the authoritative global theme from the backend and keep it synced.
  useEffect(() => {
    const isMountedRef = { current: true };
    const saved = localStorage.getItem("needmap-theme");
    const resolvedTheme: Theme = saved === "dark" ? "dark" : "light";
    const onHomePage = window.location.pathname === "/";
    applyThemeToDOM(onHomePage ? "light" : resolvedTheme);

    const savedPalette = getSavedPalette();
    paletteRef.current = savedPalette.id;
    customColorRef.current = savedPalette.customHex;
    applyPaletteToDOM(savedPalette.id, savedPalette.customHex);

    const t = setTimeout(() => {
      if (resolvedTheme !== "light") {
        setStoredTheme(resolvedTheme);
      }
      if (
        savedPalette.id !== DEFAULT_PALETTE_ID ||
        savedPalette.customHex !== DEFAULT_CUSTOM_HEX
      ) {
        setPaletteState(savedPalette.id);
        setCustomColorState(savedPalette.customHex);
      }
    }, 0);

    // Pull authoritative global palette from backend right away
    queueMicrotask(() => {
      if (isMountedRef.current) {
        void syncPaletteFromServer(isMountedRef);
      }
    });

    // Periodically sync so all open browsers/locations receive admin color broadcasts automatically
    const pollInterval = setInterval(() => {
      if (document.visibilityState === "visible") {
        void syncPaletteFromServer(isMountedRef);
      }
    }, THEME_POLL_INTERVAL_MS);

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === "visible") {
        void syncPaletteFromServer(isMountedRef);
      }
    };

    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === PALETTE_STORAGE_KEY) {
        const updated = getSavedPalette();
        paletteRef.current = updated.id;
        customColorRef.current = updated.customHex;
        applyPaletteToDOM(updated.id, updated.customHex);
        setPaletteState(updated.id);
        setCustomColorState(updated.customHex);
      } else if (e.key === "needmap-theme") {
        const nextTheme: Theme = e.newValue === "dark" ? "dark" : "light";
        setStoredTheme(nextTheme);
        applyThemeToDOM(window.location.pathname === "/" ? "light" : nextTheme);
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityOrFocus);
    window.addEventListener("focus", handleVisibilityOrFocus);
    window.addEventListener("storage", handleStorageChange);

    return () => {
      isMountedRef.current = false;
      clearTimeout(t);
      clearInterval(pollInterval);
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
      window.removeEventListener("focus", handleVisibilityOrFocus);
      window.removeEventListener("storage", handleStorageChange);
    };
  }, [syncPaletteFromServer]);

  // Keep DOM class synchronized with route and saved theme (Home page always stays in Light mode)
  useEffect(() => {
    applyThemeToDOM(effectiveTheme);
  }, [effectiveTheme]);

  const setTheme = (newTheme: Theme) => {
    setStoredTheme(newTheme);
    applyThemeToDOM(isHomePage ? "light" : newTheme);
    if (typeof window !== "undefined") {
      localStorage.setItem("needmap-theme", newTheme);
    }
  };

  const toggleTheme = () => {
    setStoredTheme((prev) => {
      const next: Theme = prev === "dark" ? "light" : "dark";
      applyThemeToDOM(isHomePage ? "light" : next);
      if (typeof window !== "undefined") {
        localStorage.setItem("needmap-theme", next);
      }
      return next;
    });
  };

  const setPalette = (nextPalette: PaletteId, customHex?: string) => {
    const resolvedHex = customHex
      ? normalizeHex(customHex)
      : customColorRef.current;
    lastAdminWriteAtRef.current = Date.now();
    commitPaletteLocally(nextPalette, resolvedHex);
  };

  const persistPalette = useCallback(
    async (nextPalette: PaletteId, customHex?: string): Promise<boolean> => {
      const resolvedHex = customHex
        ? normalizeHex(customHex)
        : customColorRef.current;
      const previousPalette = paletteRef.current;
      const previousHex = customColorRef.current;

      lastAdminWriteAtRef.current = Date.now();
      setPaletteSaveError("");
      setIsSavingPalette(true);
      commitPaletteLocally(nextPalette, resolvedHex);

      try {
        const saved = await updatePlatformTheme({
          palette_id: nextPalette,
          custom_hex: resolvedHex,
        });
        const confirmedId: PaletteId = VALID_PALETTE_IDS.has(saved.palette_id)
          ? saved.palette_id
          : nextPalette;
        const confirmedHex = isValidHex(saved.custom_hex)
          ? normalizeHex(saved.custom_hex)
          : resolvedHex;
        commitPaletteLocally(confirmedId, confirmedHex);
        lastAdminWriteAtRef.current = Date.now();
        return true;
      } catch (err) {
        // Revert local change if server rejected or could not save global theme
        commitPaletteLocally(previousPalette, previousHex);
        setPaletteSaveError(
          err instanceof Error
            ? err.message
            : "Could not broadcast color palette to all users.",
        );
        return false;
      } finally {
        setIsSavingPalette(false);
      }
    },
    [commitPaletteLocally],
  );

  const resetPalette = () => {
    void persistPalette(DEFAULT_PALETTE_ID, customColorRef.current);
  };

  const clearPaletteSaveError = useCallback(() => {
    setPaletteSaveError("");
  }, []);

  return (
    <ThemeContext.Provider
      value={{
        theme: effectiveTheme,
        toggleTheme,
        setTheme,
        palette,
        customColor,
        setPalette,
        persistPalette,
        resetPalette,
        isSavingPalette,
        paletteSaveError,
        clearPaletteSaveError,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
