export type ThemeKey =
  | "purple" | "blue" | "emerald" | "rose" | "amber"
  | "indigo" | "teal" | "slate" | "custom";

export type SidebarKey =
  | "slate" | "zinc" | "neutral" | "stone" | "gray"
  | "navy" | "plum" | "forest";

export interface ThemePalette {
  primary: string;
  primaryHover: string;
  primaryLight: string;
  primaryText: string;
  primaryBorder: string;
  primaryRing: string;
  primaryMuted: string;
}

export interface SidebarPalette {
  bg: string;
  border: string;
  hover: string;
  muted: string;
  label: string;
}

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

export const SIDEBAR_PRESETS: Record<SidebarKey, SidebarPalette> = {
  slate:   { bg: "#0f172a", border: "#1e293b", hover: "#1e293b", muted: "#94a3b8", label: "Slate" },
  zinc:    { bg: "#18181b", border: "#27272a", hover: "#27272a", muted: "#a1a1aa", label: "Zinc" },
  neutral: { bg: "#171717", border: "#262626", hover: "#262626", muted: "#a3a3a3", label: "Charcoal" },
  stone:   { bg: "#1c1917", border: "#292524", hover: "#292524", muted: "#a8a29e", label: "Umber" },
  gray:    { bg: "#111827", border: "#1f2937", hover: "#1f2937", muted: "#9ca3af", label: "Graphite" },
  navy:    { bg: "#172554", border: "#1e3a8a", hover: "#1e3a8a", muted: "#93c5fd", label: "Midnight" },
  plum:    { bg: "#3b0764", border: "#581c87", hover: "#581c87", muted: "#d8b4fe", label: "Plum" },
  forest:  { bg: "#052e16", border: "#14532d", hover: "#14532d", muted: "#86efac", label: "Forest" },
};

export function getPalette(theme: ThemeKey | string, customHex?: string): ThemePalette {
  if (theme === "custom" && customHex && /^#[0-9a-fA-F]{6}$/.test(customHex)) {
    const hex = customHex;
    return {
      primary: hex, primaryHover: darken(hex, 15), primaryLight: lighten(hex, 92),
      primaryText: hex, primaryBorder: lighten(hex, 80), primaryRing: hex, primaryMuted: lighten(hex, 88),
    };
  }
  return THEME_PRESETS[(theme as Exclude<ThemeKey, "custom">) || "purple"];
}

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

export function applySidebarTheme(key: SidebarKey) {
  const p = SIDEBAR_PRESETS[key] || SIDEBAR_PRESETS.slate;
  const root = document.documentElement;
  root.style.setProperty("--theme-sidebar-bg", p.bg);
  root.style.setProperty("--theme-sidebar-border", p.border);
  root.style.setProperty("--theme-sidebar-hover", p.hover);
  root.style.setProperty("--theme-sidebar-muted", p.muted);
}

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