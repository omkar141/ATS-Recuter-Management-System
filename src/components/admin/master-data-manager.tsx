"use client";

import { useState } from "react";
import { Mail, Palette } from "lucide-react";
import { BrandingThemePanel } from "@/components/admin/branding-theme-panel";
import { SmtpSettingsPanel } from "@/components/admin/smtp-settings-panel";
import type { WorkspaceBranding } from "@/lib/workspace-branding";

type SettingsTab = "branding" | "smtp";

export function MasterDataManager({
  branding,
  onBrandingChange,
}: {
  branding: WorkspaceBranding;
  onBrandingChange: (next: WorkspaceBranding) => void;
}) {
  const [tab, setTab] = useState<SettingsTab>("branding");
  return <section className="master-data-page">
    <div className="module-heading"><div>
      <div className="breadcrumb">Operations <span>›</span> Settings</div>
      <h1>Workspace settings</h1>
      <p>Customize theme and company branding, and connect outgoing email (SMTP). Form Builder and Roles &amp; Users have their own dedicated modules in the sidebar.</p>
    </div></div>
    <div className="admin-tabs" role="tablist" aria-label="Workspace settings">
      <button type="button" role="tab" aria-selected={tab === "branding"} className={tab === "branding" ? "active" : ""} onClick={() => setTab("branding")}><Palette size={15} />Theme &amp; Branding</button>
      <button type="button" role="tab" aria-selected={tab === "smtp"} className={tab === "smtp" ? "active" : ""} onClick={() => setTab("smtp")}><Mail size={15} />SMTP Settings</button>
    </div>
    {tab === "branding" ? <BrandingThemePanel value={branding} onChange={onBrandingChange} /> : <SmtpSettingsPanel />}
  </section>;
}
