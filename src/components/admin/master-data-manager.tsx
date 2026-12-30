"use client";

import { SmtpSettingsPanel } from "@/components/admin/smtp-settings-panel";

export function MasterDataManager() {
  return <section className="master-data-page">
    <div className="module-heading"><div>
      <div className="breadcrumb">Operations <span>›</span> Settings</div>
      <h1>Workspace settings</h1>
      <p>Connect outgoing email (SMTP) for password setup, resets, and notifications. Form Builder and Roles &amp; Users now have their own dedicated modules in the sidebar.</p>
    </div></div>
    <SmtpSettingsPanel />
  </section>;
}
