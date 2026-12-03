import { useEffect, useState } from "react";
import type { ThemeMode } from "@/lib/types";
import { DEFAULT_THEME, THEME_STORAGE_KEY } from "@/lib/theme";

export function useTheme() {
  const [theme, setTheme] = useState<ThemeMode>(DEFAULT_THEME);

  // The inline script in layout.tsx already set the attribute before paint; this syncs React state.
  useEffect(() => {
    const saved = localStorage.getItem(THEME_STORAGE_KEY) as ThemeMode | null;
    const chosen: ThemeMode =
      saved === "light" || saved === "warm" || saved === "dark" ? saved : DEFAULT_THEME;
    setTheme(chosen);
    document.documentElement.dataset.theme = chosen;
  }, []);

  const changeTheme = (next: ThemeMode) => {
    setTheme(next);
    document.documentElement.dataset.theme = next;
    localStorage.setItem(THEME_STORAGE_KEY, next);
  };

  return { theme, changeTheme };
}
