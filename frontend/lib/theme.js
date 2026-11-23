"use client";

import { createContext, useContext, useEffect, useState, useCallback, useMemo } from "react";

export const THEMES = {
  LIGHT: "light",
  DARK: "dark",
  SYSTEM: "system",
};

export const STORAGE_KEY = "thongvan_theme";

const ThemeContext = createContext({
  theme: THEMES.SYSTEM,
  resolvedTheme: THEMES.LIGHT,
  setTheme: () => {},
  isDark: false,
});

function getSystemTheme() {
  if (typeof window === "undefined") return THEMES.LIGHT;
  try {
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? THEMES.DARK : THEMES.LIGHT;
  } catch {
    return THEMES.LIGHT;
  }
}

function applyThemeToDocument(resolved) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.setAttribute("data-theme", resolved);
  root.style.colorScheme = resolved;

  // Sync meta tag for browser UI (scrollbars, form controls, canvas background)
  try {
    let meta = document.querySelector('meta[name="color-scheme"]');
    if (!meta) {
      meta = document.createElement("meta");
      meta.name = "color-scheme";
      document.head.appendChild(meta);
    }
    meta.content = resolved === THEMES.DARK ? "dark" : "light";
  } catch {}
}

export function ThemeProvider({ children }) {
  const [theme, setThemeState] = useState(() => {
    if (typeof window === "undefined") return THEMES.SYSTEM;
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored === THEMES.LIGHT || stored === THEMES.DARK || stored === THEMES.SYSTEM) {
        return stored;
      }
    } catch {}
    return THEMES.SYSTEM;
  });

  const [resolvedTheme, setResolvedTheme] = useState(() => {
    if (typeof window === "undefined") return THEMES.LIGHT;
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored === THEMES.DARK) return THEMES.DARK;
      if (stored === THEMES.LIGHT) return THEMES.LIGHT;
      return getSystemTheme();
    } catch {
      return THEMES.LIGHT;
    }
  });

  const setTheme = useCallback((nextTheme) => {
    if (nextTheme !== THEMES.LIGHT && nextTheme !== THEMES.DARK && nextTheme !== THEMES.SYSTEM) {
      return;
    }
    setThemeState(nextTheme);
    try {
      localStorage.setItem(STORAGE_KEY, nextTheme);
    } catch {}

    const nextResolved = nextTheme === THEMES.SYSTEM ? getSystemTheme() : nextTheme;
    setResolvedTheme(nextResolved);
    applyThemeToDocument(nextResolved);
  }, []);

  // Synchronize on mount and handle system theme changes
  useEffect(() => {
    const nextResolved = theme === THEMES.SYSTEM ? getSystemTheme() : theme;
    setResolvedTheme(nextResolved);
    applyThemeToDocument(nextResolved);

    // Listen to OS system color scheme changes
    let mql;
    try {
      mql = window.matchMedia("(prefers-color-scheme: dark)");
      const handleMediaChange = (e) => {
        if (theme === THEMES.SYSTEM) {
          const sys = e.matches ? THEMES.DARK : THEMES.LIGHT;
          setResolvedTheme(sys);
          applyThemeToDocument(sys);
        }
      };

      if (mql.addEventListener) {
        mql.addEventListener("change", handleMediaChange);
      } else if (mql.addListener) {
        mql.addListener(handleMediaChange);
      }

      return () => {
        if (mql.removeEventListener) {
          mql.removeEventListener("change", handleMediaChange);
        } else if (mql.removeListener) {
          mql.removeListener(handleMediaChange);
        }
      };
    } catch {}
  }, [theme]);

  // Cross-tab synchronization via storage event
  useEffect(() => {
    const handleStorage = (e) => {
      if (e.key === STORAGE_KEY) {
        const next = e.newValue;
        if (next === THEMES.LIGHT || next === THEMES.DARK || next === THEMES.SYSTEM) {
          setThemeState(next);
          const nextResolved = next === THEMES.SYSTEM ? getSystemTheme() : next;
          setResolvedTheme(nextResolved);
          applyThemeToDocument(nextResolved);
        }
      }
    };
    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, []);

  const value = useMemo(
    () => ({
      theme,
      resolvedTheme,
      setTheme,
      isDark: resolvedTheme === THEMES.DARK,
    }),
    [theme, resolvedTheme, setTheme]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error("useTheme must be used within a ThemeProvider");
  }
  return context;
}
