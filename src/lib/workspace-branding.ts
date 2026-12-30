export type ThemeMode = "light" | "dark" | "system";

export type AccentPreset = {
  id: string;
  label: string;
  primary: string;
  dark: string;
  soft: string;
  sidebarActive: string;
};

export const ACCENT_PRESETS: AccentPreset[] = [
  { id: "ocean", label: "Ocean Blue", primary: "#315d83", dark: "#244766", soft: "#eaf1f7", sidebarActive: "#2e5e84" },
  { id: "indigo", label: "Royal Indigo", primary: "#4353c6", dark: "#3240a0", soft: "#eef0fc", sidebarActive: "#3f4eb8" },
  { id: "emerald", label: "Emerald", primary: "#17865b", dark: "#116645", soft: "#e9f8f0", sidebarActive: "#157a53" },
  { id: "slate", label: "Slate Graphite", primary: "#334155", dark: "#1e293b", soft: "#eef2f6", sidebarActive: "#3b4c63" },
  { id: "amber", label: "Amber Copper", primary: "#b45309", dark: "#92400e", soft: "#fef3e2", sidebarActive: "#a14c0c" },
];

export type WorkspaceBranding = {
  brandName: string;
  brandSuffix: string;
  companyName: string;
  companyTagline: string;
  logoUrl: string;
  themeMode: ThemeMode;
  accentId: string;
  customAccent: string;
};

export const DEFAULT_BRANDING: WorkspaceBranding = {
  brandName: "StaffFlow",
  brandSuffix: "ATS",
  companyName: "StaffFlow Inc.",
  companyTagline: "Recruitment workspace",
  logoUrl: "",
  themeMode: "light",
  accentId: "ocean",
  customAccent: "#315d83",
};

const STORAGE_KEY = "staffflow_workspace_branding_v1";

export function loadWorkspaceBranding(): WorkspaceBranding {
  if (typeof window === "undefined") return DEFAULT_BRANDING;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_BRANDING;
    const parsed = JSON.parse(raw) as Partial<WorkspaceBranding>;
    return {
      brandName: typeof parsed.brandName === "string" && parsed.brandName.trim() ? parsed.brandName.trim().slice(0, 40) : DEFAULT_BRANDING.brandName,
      brandSuffix: typeof parsed.brandSuffix === "string" ? parsed.brandSuffix.trim().slice(0, 20) : DEFAULT_BRANDING.brandSuffix,
      companyName: typeof parsed.companyName === "string" && parsed.companyName.trim() ? parsed.companyName.trim().slice(0, 80) : DEFAULT_BRANDING.companyName,
      companyTagline: typeof parsed.companyTagline === "string" ? parsed.companyTagline.trim().slice(0, 80) : DEFAULT_BRANDING.companyTagline,
      logoUrl: typeof parsed.logoUrl === "string" ? parsed.logoUrl.trim().slice(0, 500) : "",
      themeMode: parsed.themeMode === "dark" || parsed.themeMode === "system" ? parsed.themeMode : "light",
      accentId: typeof parsed.accentId === "string" ? parsed.accentId : "ocean",
      customAccent: typeof parsed.customAccent === "string" && /^#[0-9a-fA-F]{6}$/.test(parsed.customAccent) ? parsed.customAccent : DEFAULT_BRANDING.customAccent,
    };
  } catch {
    return DEFAULT_BRANDING;
  }
}

export function saveWorkspaceBranding(branding: WorkspaceBranding): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(branding));
}

export function clearWorkspaceBranding(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(STORAGE_KEY);
}

export function resolveIsDark(themeMode: ThemeMode): boolean {
  if (themeMode === "dark") return true;
  if (themeMode === "light") return false;
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

export function applyBrandingCssVars(branding: WorkspaceBranding): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  const preset = ACCENT_PRESETS.find((p) => p.id === branding.accentId);
  const primary = branding.accentId === "custom" ? branding.customAccent : (preset?.primary ?? ACCENT_PRESETS[0].primary);
  const dark = branding.accentId === "custom" ? branding.customAccent : (preset?.dark ?? ACCENT_PRESETS[0].dark);
  const soft = branding.accentId === "custom" ? `${branding.customAccent}1f` : (preset?.soft ?? ACCENT_PRESETS[0].soft);

  root.style.setProperty("--indigo", primary);
  root.style.setProperty("--indigo-dark", dark);
  root.style.setProperty("--indigo-soft", soft);
}

