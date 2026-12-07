export const THEME_STORAGE_KEY = "mp_theme";
export const DEFAULT_THEME = "warm";

export const ACCENT_STORAGE_KEY = "mp_accent";
// "default" keeps each theme's own accent; the other ids have their colors in globals.css.
export const ACCENTS = [
  { id: "default", label: "El del tema" },
  { id: "blue", label: "Azul" },
  { id: "green", label: "Verde" },
  { id: "purple", label: "Morado" },
  { id: "teal", label: "Turquesa" },
] as const;
export type AccentId = (typeof ACCENTS)[number]["id"];

export const toAccentId = (value: string | null): AccentId =>
  ACCENTS.find((a) => a.id === value)?.id ?? "default";

// Runs inline in <head> before first paint. Keep it in sync with useTheme.
export const THEME_INIT_SCRIPT = `try{var t=localStorage.getItem("${THEME_STORAGE_KEY}");document.documentElement.dataset.theme=t==="light"||t==="warm"||t==="dark"?t:"${DEFAULT_THEME}";var a=localStorage.getItem("${ACCENT_STORAGE_KEY}");if(${JSON.stringify(ACCENTS.map((a) => a.id))}.indexOf(a)>=0)document.documentElement.dataset.accent=a}catch(e){}`;
