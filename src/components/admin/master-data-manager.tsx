"use client";

import { useState } from "react";
import { Mail, ShieldCheck, SlidersHorizontal } from "lucide-react";
import { FormBuilder } from "@/components/admin/form-builder";
import { RoleAccessManager } from "@/components/admin/role-access-manager";
import { SmtpSettingsPanel } from "@/components/admin/smtp-settings-panel";

type SettingsTab = "forms" | "access" | "smtp";

export function MasterDataManager({ onConfigSaved }: { onConfigSaved?: (moduleName: string) => void | Promise<void> }) {
  const [tab, setTab] = useState<SettingsTab>("forms");
  return <section className="master-data-page">
    <div className="module-heading"><div>
      <div className="breadcrumb">Workspace <span>›</span> Settings</div>
      <h1>Workspace settings</h1>
      <p>Configure forms and dropdown fields, assign role access, and connect outgoing email.</p>
    </div></div>
    <div className="admin-tabs" role="tablist" aria-label="Workspace settings">
      <button type="button" role="tab" aria-selected={tab === "forms"} className={tab === "forms" ? "active" : ""} onClick={() => setTab("forms")}><SlidersHorizontal size={15} />Forms &amp; Permissions</button>
      <button type="button" role="tab" aria-selected={tab === "access"} className={tab === "access" ? "active" : ""} onClick={() => setTab("access")}><ShieldCheck size={15} />Roles &amp; Users</button>
      <button type="button" role="tab" aria-selected={tab === "smtp"} className={tab === "smtp" ? "active" : ""} onClick={() => setTab("smtp")}><Mail size={15} />SMTP Settings</button>
    </div>
    {tab === "forms" ? <FormBuilder onConfigSaved={onConfigSaved} /> : tab === "access" ? <RoleAccessManager /> : <SmtpSettingsPanel />}
  </section>;
}
