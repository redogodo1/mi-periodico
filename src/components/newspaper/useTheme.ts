import { useEffect, useState } from "react";
import type { ThemeMode } from "@/lib/types";

export function useTheme() {
  const [theme, setTheme] = useState<ThemeMode>("warm");

  // Restore saved theme on mount
  useEffect(() => {
    const saved = localStorage.getItem("mp_theme") as ThemeMode | null;
    const chosen: ThemeMode =
      saved === "light" || saved === "warm" || saved === "dark" ? saved : "warm";
    setTheme(chosen);
    document.documentElement.dataset.theme = chosen;
  }, []);

  const changeTheme = (next: ThemeMode) => {
    setTheme(next);
    document.documentElement.dataset.theme = next;
    localStorage.setItem("mp_theme", next);
  };

  return { theme, changeTheme };
}
