"use client";

import { useState, type FormEvent } from "react";
import { Building2, Monitor, Moon, Palette, RotateCcw, Save, Sun } from "lucide-react";
import {
  ACCENT_PRESETS,
  clearWorkspaceBranding,
  DEFAULT_BRANDING,
  saveWorkspaceBranding,
  type ThemeMode,
  type WorkspaceBranding,
} from "@/lib/workspace-branding";

export function BrandingThemePanel({
  value,
  onChange,
}: {
  value: WorkspaceBranding;
  onChange: (next: WorkspaceBranding) => void;
}) {
  const [draft, setDraft] = useState<WorkspaceBranding>(value);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  function updateField<K extends keyof WorkspaceBranding>(key: K, fieldValue: WorkspaceBranding[K]) {
    setDraft((current) => ({ ...current, [key]: fieldValue }));
    setNotice("");
    setError("");
  }

  function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const logoUrl = draft.logoUrl.trim();
    if (logoUrl && !/^https?:\/\//i.test(logoUrl)) {
      setError("Logo URL must start with https:// or http://.");
      return;
    }
    const cleaned: WorkspaceBranding = {
      ...draft,
      brandName: draft.brandName.trim() || DEFAULT_BRANDING.brandName,
      brandSuffix: draft.brandSuffix.trim(),
      companyName: draft.companyName.trim() || DEFAULT_BRANDING.companyName,
      companyTagline: draft.companyTagline.trim() || DEFAULT_BRANDING.companyTagline,
      logoUrl,
    };
    saveWorkspaceBranding(cleaned);
    onChange(cleaned);
    setDraft(cleaned);
    setNotice("Theme and company branding updated.");
  }

  function handleReset() {
    clearWorkspaceBranding();
    setDraft(DEFAULT_BRANDING);
    onChange(DEFAULT_BRANDING);
    setError("");
    setNotice("Theme and branding reset to StaffFlow defaults.");
  }

  const modes: Array<{ id: ThemeMode; label: string; icon: typeof Sun }> = [
    { id: "light", label: "Light", icon: Sun },
    { id: "dark", label: "Dark", icon: Moon },
    { id: "system", label: "System", icon: Monitor },
  ];

  const activeColor = draft.accentId === "custom"
    ? draft.customAccent
    : (ACCENT_PRESETS.find((p) => p.id === draft.accentId)?.primary ?? ACCENT_PRESETS[0].primary);

  return (
    <section className="smtp-settings-panel">
      <header className="smtp-settings-heading">
        <span className="smtp-settings-icon"><Palette size={19} /></span>
        <div>
          <h2>Theme &amp; company branding</h2>
          <p>Customize workspace appearance, accent colors, logo, and company identity.</p>
        </div>
      </header>

      {error && <p className="auth-form-error" role="alert">{error}</p>}
      {notice && <p className="company-form-success" role="status">{notice}</p>}

      <form className="company-form-grid smtp-settings-form" onSubmit={handleSave}>
        <div className="company-form-field" style={{ gridColumn: "1 / -1" }}>
          <span>Color theme</span>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 6 }}>
            {modes.map(({ id, label, icon: Icon }) => {
              const active = draft.themeMode === id;
              return (
                <button
                  key={id}
                  type="button"
                  className={active ? "primary-button" : "secondary-button"}
                  onClick={() => updateField("themeMode", id)}
                >
                  <Icon size={14} /> {label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="company-form-field" style={{ gridColumn: "1 / -1" }}>
          <span>Brand accent color</span>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center", marginTop: 6 }}>
            {ACCENT_PRESETS.map((preset) => {
              const active = draft.accentId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => updateField("accentId", preset.id)}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 8,
                    padding: "7px 12px",
                    borderRadius: 8,
                    border: active ? `2px solid ${preset.primary}` : "1px solid var(--border)",
                    background: active ? preset.soft : "var(--surface)",
                    color: "var(--text)",
                    fontSize: 13,
                    fontWeight: active ? 650 : 500,
                  }}
                >
                  <span style={{ width: 14, height: 14, borderRadius: "50%", background: preset.primary, display: "inline-block" }} />
                  {preset.label}
                </button>
              );
            })}
            <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 13, color: "var(--muted)" }}>
              <input
                type="color"
                aria-label="Custom brand color"
                value={draft.customAccent}
                onChange={(e) => {
                  setDraft((c) => ({ ...c, accentId: "custom", customAccent: e.target.value }));
                  setNotice("");
                }}
                style={{ width: 30, height: 30, padding: 0, border: "1px solid var(--border)", borderRadius: 6, cursor: "pointer" }}
              />
              Custom
            </label>
          </div>
        </div>

        <label className="company-form-field">
          <span>Brand name <b>*</b></span>
          <input required maxLength={40} value={draft.brandName} onChange={(e) => updateField("brandName", e.target.value)} placeholder="StaffFlow" />
        </label>
        <label className="company-form-field">
          <span>Brand suffix</span>
          <input maxLength={20} value={draft.brandSuffix} onChange={(e) => updateField("brandSuffix", e.target.value)} placeholder="ATS" />
        </label>
        <label className="company-form-field">
          <span>Company name <b>*</b></span>
          <input required maxLength={80} value={draft.companyName} onChange={(e) => updateField("companyName", e.target.value)} placeholder="StaffFlow Inc." />
        </label>
        <label className="company-form-field">
          <span>Workspace tagline</span>
          <input maxLength={80} value={draft.companyTagline} onChange={(e) => updateField("companyTagline", e.target.value)} placeholder="Recruitment workspace" />
        </label>
        <label className="company-form-field" style={{ gridColumn: "1 / -1" }}>
          <span>Company logo URL (optional)</span>
          <input type="url" maxLength={500} value={draft.logoUrl} onChange={(e) => updateField("logoUrl", e.target.value)} placeholder="https://yourcompany.com/logo.png" />
        </label>

        <div className="company-form-field" style={{ gridColumn: "1 / -1" }}>
          <span>Live sidebar preview</span>
          <div style={{ marginTop: 6, padding: 14, borderRadius: 12, background: "#111a2e", color: "#fff", maxWidth: 280, display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              {draft.logoUrl && /^https?:\/\//i.test(draft.logoUrl) ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={draft.logoUrl} alt="" style={{ width: 27, height: 27, borderRadius: 8, objectFit: "cover" }} />
              ) : (
                <span style={{ width: 27, height: 27, borderRadius: 9, background: activeColor, display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 2 }}>
                  <span style={{ width: 3, height: 9, borderRadius: 3, background: "#fff", opacity: 0.76 }} />
                  <span style={{ width: 3, height: 15, borderRadius: 3, background: "#fff" }} />
                  <span style={{ width: 3, height: 11, borderRadius: 3, background: "#fff", opacity: 0.86 }} />
                </span>
              )}
              <strong style={{ fontSize: 16 }}>{draft.brandName || "StaffFlow"}<span style={{ color: "#a8c6df", marginLeft: 4, fontWeight: 500 }}>{draft.brandSuffix}</span></strong>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 10, padding: 8, borderRadius: 9, background: "#171f35", border: "1px solid #29354d" }}>
              <span style={{ width: 28, height: 28, borderRadius: 7, background: activeColor, display: "grid", placeItems: "center" }}><Building2 size={14} /></span>
              <span style={{ display: "flex", flexDirection: "column", fontSize: 12 }}>
                <strong>{draft.companyName || "StaffFlow Inc."}</strong>
                <small style={{ color: "#94a0b7", fontSize: 10 }}>{draft.companyTagline || "Recruitment workspace"}</small>
              </span>
            </div>
          </div>
        </div>

        <div className="smtp-settings-actions">
          <button className="primary-button" type="submit"><Save size={15} /> Save branding &amp; theme</button>
          <button className="secondary-button" type="button" onClick={handleReset}><RotateCcw size={14} /> Reset defaults</button>
        </div>
        <p className="smtp-settings-note">Branding and theme preferences apply immediately across the workspace and are saved in your browser.</p>
      </form>
    </section>
  );
}

