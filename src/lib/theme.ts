export const THEME_STORAGE_KEY = "mp_theme";
export const DEFAULT_THEME = "warm";

// Runs inline in <head> before first paint. Keep it in sync with useTheme.
export const THEME_INIT_SCRIPT = `try{var t=localStorage.getItem("${THEME_STORAGE_KEY}");document.documentElement.dataset.theme=t==="light"||t==="warm"||t==="dark"?t:"${DEFAULT_THEME}"}catch(e){}`;
