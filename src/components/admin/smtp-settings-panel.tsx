"use client";

import { useEffect, useState, type FormEvent } from "react";
import { MailCheck, Save, Send } from "lucide-react";
import { ToggleSwitch } from "@/components/ui/smart-controls";

type Settings = { host: string; port: number; secure: boolean; username: string; fromEmail: string; passwordConfigured: boolean; source: "workspace" | "environment" | "none" };
const EMPTY: Settings = { host: "", port: 587, secure: false, username: "", fromEmail: "", passwordConfigured: false, source: "none" };

export function SmtpSettingsPanel() {
  const [settings, setSettings] = useState<Settings>(EMPTY);
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    fetch("/backend-api/admin/smtp", { cache: "no-store" })
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.message || "Could not load SMTP settings.");
        if (active) setSettings(body as Settings);
      })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : "Could not load SMTP settings."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/backend-api/admin/smtp", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...settings, password }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.message || "Could not save SMTP settings.");
      setSettings(body as Settings);
      setPassword("");
      setNotice("SMTP settings saved securely for this workspace.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save SMTP settings.");
    } finally {
      setSaving(false);
    }
  }

  async function testConnection() {
    setTesting(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/backend-api/admin/smtp", { method: "POST" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.message || "SMTP connection failed.");
      setNotice(body.message || "SMTP connection verified.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "SMTP connection failed.");
    } finally {
      setTesting(false);
    }
  }

  return <section className="smtp-settings-panel">
    <header className="smtp-settings-heading"><span className="smtp-settings-icon"><MailCheck size={19} /></span><div><h2>Outgoing email (SMTP)</h2><p>Configure password setup and reset email delivery for this workspace.</p></div>{settings.source !== "none" && <span className="smtp-configured-badge">{settings.source === "workspace" ? "Workspace settings" : "Using environment settings"}</span>}</header>
    {error && <p className="auth-form-error" role="alert">{error}</p>}
    {notice && <p className="company-form-success" role="status">{notice}</p>}
    {loading ? <p className="company-empty-state">Loading SMTP settings…</p> : <form className="company-form-grid smtp-settings-form" onSubmit={(event) => void save(event)}>
      <label className="company-form-field"><span>SMTP host <b>*</b></span><input required maxLength={255} value={settings.host} onChange={(event) => setSettings((current) => ({ ...current, host: event.target.value }))} placeholder="smtp.example.com" /></label>
      <label className="company-form-field"><span>Port <b>*</b></span><input required type="number" min={1} max={65535} value={settings.port} onChange={(event) => setSettings((current) => ({ ...current, port: Number(event.target.value) }))} /></label>
      <label className="company-form-field"><span>SMTP username <b>*</b></span><input required maxLength={255} autoComplete="off" value={settings.username} onChange={(event) => setSettings((current) => ({ ...current, username: event.target.value }))} /></label>
      <label className="company-form-field"><span>From email <b>*</b></span><input required type="email" maxLength={254} value={settings.fromEmail} onChange={(event) => setSettings((current) => ({ ...current, fromEmail: event.target.value }))} placeholder="no-reply@example.com" /></label>
      <label className="company-form-field"><span>SMTP password / app password <b>{settings.passwordConfigured ? "(optional to keep current)" : "*"}</b></span><input required={!settings.passwordConfigured} type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder={settings.passwordConfigured ? "Saved securely — leave blank to keep it" : "Enter SMTP password"} /></label>
      <div className="company-form-field smtp-secure-toggle"><ToggleSwitch label="Use secure TLS connection" description="Usually enabled for port 465; usually off for STARTTLS on port 587." checked={settings.secure} onChange={(secure) => setSettings((current) => ({ ...current, secure }))} /></div>
      <div className="smtp-settings-actions"><button className="primary-button" type="submit" disabled={saving || loading}><Save size={15} />{saving ? "Saving…" : "Save SMTP settings"}</button><button className="secondary-button" type="button" onClick={() => void testConnection()} disabled={testing || saving || loading || settings.source === "none"}><Send size={14} />{testing ? "Testing…" : "Test connection"}</button></div>
      <p className="smtp-settings-note">Credentials are encrypted before they are stored. The password is never shown again in the UI.</p>
    </form>}
  </section>;
}
