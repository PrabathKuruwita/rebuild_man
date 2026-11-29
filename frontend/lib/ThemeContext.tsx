"use client";

import React, { createContext, useContext, useEffect, useState } from "react";

type Theme = "light" | "dark";

interface ThemeContextType {
  theme: Theme;
  toggleTheme: () => void;
  setTheme: (theme: Theme) => void;
}

const ThemeContext = createContext<ThemeContextType>({
  theme: "light",
  toggleTheme: () => {},
  setTheme: () => {},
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
  // Always initialize as "light" so Server-Side Rendering (SSR) and initial Client Hydration match 100%
  const [theme, setThemeState] = useState<Theme>("light");

  // After hydration on the client, sync state from localStorage
  useEffect(() => {
    const saved = localStorage.getItem("parithyaga-theme");
    const resolvedTheme: Theme = saved === "dark" ? "dark" : "light";
    applyThemeToDOM(resolvedTheme);
    if (resolvedTheme !== "light") {
      const t = setTimeout(() => setThemeState(resolvedTheme), 0);
      return () => clearTimeout(t);
    }
  }, []);

  const setTheme = (newTheme: Theme) => {
    setThemeState(newTheme);
    applyThemeToDOM(newTheme);
    if (typeof window !== "undefined") {
      localStorage.setItem("parithyaga-theme", newTheme);
    }
  };

  const toggleTheme = () => {
    setThemeState((prev) => {
      const next: Theme = prev === "dark" ? "light" : "dark";
      applyThemeToDOM(next);
      if (typeof window !== "undefined") {
        localStorage.setItem("parithyaga-theme", next);
      }
      return next;
    });
  };

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
