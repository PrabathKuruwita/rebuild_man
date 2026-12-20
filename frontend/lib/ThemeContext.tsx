"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import {
  PaletteId,
  DEFAULT_PALETTE_ID,
  DEFAULT_CUSTOM_HEX,
  PALETTE_STORAGE_KEY,
  applyPaletteToDOM,
  getSavedPalette,
  savePalette,
  normalizeHex,
} from "./colorPalettes";

type Theme = "light" | "dark";

interface ThemeContextType {
  theme: Theme;
  toggleTheme: () => void;
  setTheme: (theme: Theme) => void;
  palette: PaletteId;
  customColor: string;
  setPalette: (palette: PaletteId, customHex?: string) => void;
  resetPalette: () => void;
}

const ThemeContext = createContext<ThemeContextType>({
  theme: "light",
  toggleTheme: () => {},
  setTheme: () => {},
  palette: DEFAULT_PALETTE_ID,
  customColor: DEFAULT_CUSTOM_HEX,
  setPalette: () => {},
  resetPalette: () => {},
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

  const effectiveTheme: Theme = isHomePage ? "light" : storedTheme;

  // After hydration on the client, sync theme and color palette from localStorage
  useEffect(() => {
    const saved = localStorage.getItem("needmap-theme");
    const resolvedTheme: Theme = saved === "dark" ? "dark" : "light";
    const onHomePage = window.location.pathname === "/";
    applyThemeToDOM(onHomePage ? "light" : resolvedTheme);

    const savedPalette = getSavedPalette();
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

    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === PALETTE_STORAGE_KEY) {
        const updated = getSavedPalette();
        applyPaletteToDOM(updated.id, updated.customHex);
        setPaletteState(updated.id);
        setCustomColorState(updated.customHex);
      } else if (e.key === "needmap-theme") {
        const nextTheme: Theme = e.newValue === "dark" ? "dark" : "light";
        setStoredTheme(nextTheme);
        applyThemeToDOM(window.location.pathname === "/" ? "light" : nextTheme);
      }
    };

    window.addEventListener("storage", handleStorageChange);
    return () => {
      clearTimeout(t);
      window.removeEventListener("storage", handleStorageChange);
    };
  }, []);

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
    const resolvedHex = customHex ? normalizeHex(customHex) : customColor;
    setPaletteState(nextPalette);
    if (customHex) {
      setCustomColorState(resolvedHex);
    }
    applyPaletteToDOM(nextPalette, resolvedHex);
    savePalette(nextPalette, resolvedHex);
  };

  const resetPalette = () => {
    setPaletteState(DEFAULT_PALETTE_ID);
    applyPaletteToDOM(DEFAULT_PALETTE_ID, customColor);
    savePalette(DEFAULT_PALETTE_ID, customColor);
  };

  return (
    <ThemeContext.Provider
      value={{
        theme: effectiveTheme,
        toggleTheme,
        setTheme,
        palette,
        customColor,
        setPalette,
        resetPalette,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
