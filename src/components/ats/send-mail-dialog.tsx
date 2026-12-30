"use client";

import { useEffect, useState, type FormEvent } from "react";
import { LoaderCircle, Send, X } from "lucide-react";
import type { RecordRow } from "@/lib/ats-data";
import { DEFAULT_EMAIL_TEMPLATES, mergeTemplateText, type EmailTemplate } from "@/lib/email-templates";

export function SendMailDialog({
  moduleName,
  record,
  onClose,
  onSent,
}: {
  moduleName: string;
  record: RecordRow | null;
  onClose: () => void;
  onSent: (message: string) => void;
}) {
  const [templates, setTemplates] = useState<EmailTemplate[]>(DEFAULT_EMAIL_TEMPLATES);
  const [templateId, setTemplateId] = useState("");
  const [to, setTo] = useState(record?.email ?? "");
  const [subject, setSubject] = useState(record ? `${moduleName}: ${record.name}` : "");
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    fetch("/backend-api/email-templates", { cache: "no-store" })
      .then((res) => res.json())
      .then((body: { templates?: EmailTemplate[] }) => {
        if (active && Array.isArray(body?.templates)) setTemplates(body.templates);
      })
      .catch(() => undefined);
    return () => { active = false; };
  }, []);

  const moduleTemplates = templates.filter((t) => t.module === moduleName);
  const availableTemplates = moduleTemplates.length > 0 ? moduleTemplates : templates;

  function applyTemplate(nextId: string) {
    setTemplateId(nextId);
    const tpl = templates.find((t) => t.id === nextId);
    if (!tpl) return;
    setSubject(mergeTemplateText(tpl.subject, record, moduleName));
    setText(mergeTemplateText(tpl.body, record, moduleName));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSending(true);
    setError("");
    try {
      const res = await fetch("/backend-api/send-mail", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ to, subject, text }),
      });
      const body = await res.json().catch(() => null) as { message?: string } | null;
      if (!res.ok) throw new Error(body?.message || "Could not send email.");
      onSent(`Email sent to ${to.trim()}.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not send email.");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="modal-backdrop company-form-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget && !sending) onClose(); }}>
      <section className="company-form-dialog" role="dialog" aria-modal="true" aria-labelledby="send-mail-heading">
        <header className="company-form-header">
          <div>
            <h2 id="send-mail-heading">Send email{record ? ` · ${record.name}` : ""}</h2>
            <p>Use the record’s email or enter custom recipient addresses separated by commas.</p>
          </div>
          <button type="button" className="icon-button" onClick={onClose} disabled={sending} aria-label="Close mail dialog"><X size={19} /></button>
        </header>
        <form className="company-form-body" onSubmit={(e) => void submit(e)}>
          <div className="company-form-grid">
            <label className="company-form-field" style={{ gridColumn: "1 / -1" }}>
              <span>To (email address) <b>*</b></span>
              <input
                required
                value={to}
                onChange={(e) => setTo(e.target.value)}
                placeholder="recipient@company.com, second@company.com"
              />
            </label>
            <label className="company-form-field" style={{ gridColumn: "1 / -1" }}>
              <span>Email template (optional)</span>
              <select value={templateId} onChange={(e) => applyTemplate(e.target.value)}>
                <option value="">Choose a template…</option>
                {availableTemplates.map((tpl) => (
                  <option key={tpl.id} value={tpl.id}>
                    {tpl.name}{tpl.module !== moduleName ? ` (${tpl.module})` : ""}
                  </option>
                ))}
              </select>
            </label>
            <label className="company-form-field" style={{ gridColumn: "1 / -1" }}>
              <span>Subject <b>*</b></span>
              <input required maxLength={240} value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Email subject" />
            </label>
          </div>
          <label className="company-form-field">
            <span>Message <b>*</b></span>
            <textarea required rows={9} value={text} onChange={(e) => setText(e.target.value)} placeholder="Write your message or choose a template above…" />
          </label>
          {error && <p className="auth-form-error" role="alert">{error}</p>}
          <footer className="company-form-actions">
            <button type="button" className="secondary-button" onClick={onClose} disabled={sending}>Cancel</button>
            <span />
            <button type="submit" className="primary-button" disabled={sending}>
              {sending ? <LoaderCircle className="spin" size={15} /> : <Send size={15} />}
              {sending ? "Sending…" : "Send email"}
            </button>
          </footer>
        </form>
      </section>
    </div>
  );
}

