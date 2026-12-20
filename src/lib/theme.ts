export type ThemePreference = "light" | "dark" | "system";

export const THEME_STORAGE_KEY = "parqueo_theme";
export const THEME_CHANGE_EVENT = "parqueo-theme-change";

export function normalizeThemePreference(raw: unknown): ThemePreference {
  if (raw === "light" || raw === "dark" || raw === "system") {
    return raw;
  }
  return "system";
}

export function resolveIsDark(
  preference: ThemePreference,
  systemPrefersDark: boolean
): boolean {
  if (preference === "dark") return true;
  if (preference === "light") return false;
  return systemPrefersDark;
}

/**
 * Script inline que corre antes del primer pintado para evitar parpadeo blanco
 * al recargar en modo oscuro o automático.
 */
export const THEME_INIT_SCRIPT = `
(function() {
  try {
    var stored = localStorage.getItem("${THEME_STORAGE_KEY}");
    var pref = (stored === "light" || stored === "dark" || stored === "system") ? stored : "system";
    var prefersDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
    var isDark = pref === "dark" || (pref === "system" && prefersDark);
    document.documentElement.classList.toggle("dark", isDark);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", isDark ? "#020617" : "#0f766e");
  } catch (e) {}
})();
`;
