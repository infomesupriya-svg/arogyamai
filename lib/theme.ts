// lib/theme.ts

export type ThemeKey =
  | "purple" | "blue" | "emerald" | "rose" | "amber"
  | "indigo" | "teal" | "slate" | "custom";

export interface ThemePalette {
  primary: string;        // main bg (e.g. bg-purple-600)
  primaryHover: string;   // hover state (e.g. bg-purple-700)
  primaryLight: string;   // light bg (e.g. bg-purple-50)
  primaryText: string;    // text color (e.g. text-purple-600)
  primaryBorder: string;  // border (e.g. border-purple-200)
  primaryRing: string;    // ring (e.g. ring-purple-500)
  primaryMuted: string;   // muted text (e.g. text-purple-100)
}

// Curated presets with all shades pre-computed
export const THEME_PRESETS: Record<Exclude<ThemeKey, "custom">, ThemePalette> = {
  purple: {
    primary: "#7c3aed", primaryHover: "#6d28d9", primaryLight: "#f5f3ff",
    primaryText: "#7c3aed", primaryBorder: "#ddd6fe", primaryRing: "#a855f7", primaryMuted: "#f3e8ff",
  },
  blue: {
    primary: "#2563eb", primaryHover: "#1d4ed8", primaryLight: "#eff6ff",
    primaryText: "#2563eb", primaryBorder: "#bfdbfe", primaryRing: "#3b82f6", primaryMuted: "#dbeafe",
  },
  emerald: {
    primary: "#059669", primaryHover: "#047857", primaryLight: "#ecfdf5",
    primaryText: "#059669", primaryBorder: "#a7f3d0", primaryRing: "#10b981", primaryMuted: "#d1fae5",
  },
  rose: {
    primary: "#e11d48", primaryHover: "#be123c", primaryLight: "#fff1f2",
    primaryText: "#e11d48", primaryBorder: "#fecdd3", primaryRing: "#f43f5e", primaryMuted: "#ffe4e6",
  },
  amber: {
    primary: "#d97706", primaryHover: "#b45309", primaryLight: "#fffbeb",
    primaryText: "#d97706", primaryBorder: "#fde68a", primaryRing: "#f59e0b", primaryMuted: "#fef3c7",
  },
  indigo: {
    primary: "#4f46e5", primaryHover: "#4338ca", primaryLight: "#eef2ff",
    primaryText: "#4f46e5", primaryBorder: "#c7d2fe", primaryRing: "#6366f1", primaryMuted: "#e0e7ff",
  },
  teal: {
    primary: "#0d9488", primaryHover: "#0f766e", primaryLight: "#f0fdfa",
    primaryText: "#0d9488", primaryBorder: "#99f6e4", primaryRing: "#14b8a6", primaryMuted: "#ccfbf1",
  },
  slate: {
    primary: "#475569", primaryHover: "#334155", primaryLight: "#f8fafc",
    primaryText: "#475569", primaryBorder: "#cbd5e1", primaryRing: "#64748b", primaryMuted: "#e2e8f0",
  },
};

export function getPalette(theme: ThemeKey | string, customHex?: string): ThemePalette {
  if (theme === "custom" && customHex && /^#[0-9a-fA-F]{6}$/.test(customHex)) {
    // Derive shades from custom hex (simple darken/lighten)
    const hex = customHex;
    return {
      primary: hex,
      primaryHover: darken(hex, 15),
      primaryLight: lighten(hex, 92),
      primaryText: hex,
      primaryBorder: lighten(hex, 80),
      primaryRing: hex,
      primaryMuted: lighten(hex, 88),
    };
  }
  return THEME_PRESETS[(theme as Exclude<ThemeKey, "custom">) || "purple"];
}

// Apply palette as CSS variables on document root
export function applyTheme(palette: ThemePalette) {
  const root = document.documentElement;
  root.style.setProperty("--theme-primary", palette.primary);
  root.style.setProperty("--theme-primary-hover", palette.primaryHover);
  root.style.setProperty("--theme-primary-light", palette.primaryLight);
  root.style.setProperty("--theme-primary-text", palette.primaryText);
  root.style.setProperty("--theme-primary-border", palette.primaryBorder);
  root.style.setProperty("--theme-primary-ring", palette.primaryRing);
  root.style.setProperty("--theme-primary-muted", palette.primaryMuted);
}

// Simple hex helpers
function hexToRgb(hex: string) {
  const h = hex.replace("#", "");
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}
function rgbToHex(r: number, g: number, b: number) {
  return "#" + [r, g, b].map(x => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, "0")).join("");
}
function darken(hex: string, percent: number) {
  const [r, g, b] = hexToRgb(hex);
  const f = 1 - percent / 100;
  return rgbToHex(r * f, g * f, b * f);
}
function lighten(hex: string, percent: number) {
  const [r, g, b] = hexToRgb(hex);
  const f = percent / 100;
  return rgbToHex(r + (255 - r) * f, g + (255 - g) * f, b + (255 - b) * f);
}