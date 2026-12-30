"use client";

import { useEffect, useState } from "react";
import { Mail, Plus, Save, Trash2 } from "lucide-react";
import {
  DEFAULT_EMAIL_TEMPLATES,
  EMAIL_TEMPLATE_MODULES,
  MERGE_TAGS,
  type EmailTemplate,
} from "@/lib/email-templates";

export function EmailTemplatesManager() {
  const [templates, setTemplates] = useState<EmailTemplate[]>([]);
  const [selectedModule, setSelectedModule] = useState<string>("Candidates");
  const [selectedId, setSelectedId] = useState<string>("");
  const [draft, setDraft] = useState<EmailTemplate | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    fetch("/backend-api/email-templates", { cache: "no-store" })
      .then(async (res) => {
        const body = await res.json().catch(() => null) as { templates?: EmailTemplate[]; message?: string } | null;
        if (!res.ok) throw new Error(body?.message || "Could not load email templates.");
        const loaded = Array.isArray(body?.templates) ? body.templates : DEFAULT_EMAIL_TEMPLATES;
        if (!active) return;
        setTemplates(loaded);
        const firstForMod = loaded.find((t) => t.module === "Candidates") ?? loaded[0] ?? null;
        setSelectedId(firstForMod?.id ?? "");
        setDraft(firstForMod ? { ...firstForMod } : null);
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : "Could not load email templates.");
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const moduleTemplates = templates.filter((t) => t.module === selectedModule);

  function chooseModule(mod: string) {
    setSelectedModule(mod);
    const first = templates.find((t) => t.module === mod) ?? null;
    setSelectedId(first?.id ?? "");
    setDraft(first ? { ...first } : null);
    setNotice("");
    setError("");
  }

  function createTemplate() {
    const newTpl: EmailTemplate = {
      id: `tpl-${Date.now().toString(36)}`,
      module: selectedModule,
      name: `New ${selectedModule} template`,
      subject: `${selectedModule}: {{name}}`,
      body: "Hello {{name}},\n\nUpdate regarding {{detail}} (Status: {{status}}).\n\nBest regards,\n{{owner}}",
      updatedAt: new Date().toISOString(),
    };
    setSelectedId(newTpl.id);
    setDraft(newTpl);
    setNotice("");
    setError("");
  }

  async function persistList(nextList: EmailTemplate[], successMessage: string) {
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch("/backend-api/email-templates", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ templates: nextList }),
      });
      const body = await res.json().catch(() => null) as { templates?: EmailTemplate[]; message?: string } | null;
      if (!res.ok) throw new Error(body?.message || "Could not save email templates.");
      setTemplates(body?.templates ?? nextList);
      setNotice(successMessage);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save email templates.");
    } finally {
      setSaving(false);
    }
  }

  async function saveDraft() {
    if (!draft) return;
    if (!draft.name.trim() || !draft.subject.trim()) {
      setError("Enter both a template name and email subject.");
      return;
    }
    const updated: EmailTemplate = {
      ...draft,
      name: draft.name.trim(),
      subject: draft.subject.trim(),
      updatedAt: new Date().toISOString(),
    };
    const exists = templates.some((t) => t.id === updated.id);
    const nextList = exists
      ? templates.map((t) => (t.id === updated.id ? updated : t))
      : [...templates, updated];
    await persistList(nextList, `Saved template "${updated.name}".`);
    setDraft(updated);
    setSelectedId(updated.id);
  }

  async function deleteDraft() {
    if (!draft) return;
    const nextList = templates.filter((t) => t.id !== draft.id);
    await persistList(nextList, `Deleted template "${draft.name}".`);
    const next = nextList.find((t) => t.module === selectedModule) ?? null;
    setSelectedId(next?.id ?? "");
    setDraft(next ? { ...next } : null);
  }

  function insertTag(tag: string) {
    if (!draft) return;
    setDraft({ ...draft, body: `${draft.body}${draft.body.endsWith(" ") || !draft.body ? "" : " "}${tag}` });
  }

  return (
    <section className="role-access-manager">
      <div className="role-access-intro">
        <span><Mail size={17} /></span>
        <div>
          <h2>Email Templates</h2>
          <p>Design reusable email templates for every ATS module. Use merge tags like <code>{"{{name}}"}</code> and <code>{"{{status}}"}</code> to auto-fill record details.</p>
        </div>
      </div>

      {error && <p className="auth-form-error" role="alert">{error}</p>}
      {notice && <p className="company-form-success" role="status">{notice}</p>}

      <div className="admin-tabs" role="tablist" aria-label="Select module for email templates" style={{ flexWrap: "wrap" }}>
        {EMAIL_TEMPLATE_MODULES.map((mod) => (
          <button
            key={mod}
            type="button"
            role="tab"
            aria-selected={selectedModule === mod}
            className={selectedModule === mod ? "active" : ""}
            onClick={() => chooseModule(mod)}
          >
            {mod}
          </button>
        ))}
      </div>

      {loading ? (
        <p className="company-empty-state">Loading email templates…</p>
      ) : (
        <div className="role-access-layout">
          <section className="role-panel">
            <header>
              <div><h3>{selectedModule} ({moduleTemplates.length})</h3><p>Select a template to edit.</p></div>
              <button type="button" className="secondary-button" onClick={createTemplate}><Plus size={14} /> New template</button>
            </header>
            <div className="role-list">
              {moduleTemplates.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  className={selectedId === tpl.id ? "active" : ""}
                  onClick={() => { setSelectedId(tpl.id); setDraft({ ...tpl }); setNotice(""); setError(""); }}
                >
                  <strong>{tpl.name}</strong>
                  <small>{tpl.subject}</small>
                </button>
              ))}
              {moduleTemplates.length === 0 && <p className="company-empty-state">No templates for {selectedModule} yet. Click “New template”.</p>}
            </div>
          </section>

          <section className="role-panel role-permission-panel">
            <header>
              <div><h3>{draft ? draft.name : "Choose or create a template"}</h3><p>Changes save to PostgreSQL and are available immediately in Send Mail.</p></div>
              {draft && (
                <div style={{ display: "flex", gap: 8 }}>
                  {templates.some((t) => t.id === draft.id) && (
                    <button type="button" className="secondary-button" disabled={saving} onClick={() => void deleteDraft()}><Trash2 size={14} /> Delete</button>
                  )}
                  <button type="button" className="primary-button" disabled={saving} onClick={() => void saveDraft()}><Save size={14} /> {saving ? "Saving…" : "Save template"}</button>
                </div>
              )}
            </header>
            {draft && (
              <div className="company-form-grid" style={{ display: "grid", gap: 14 }}>
                <label className="company-form-field">
                  <span>Template name <b>*</b></span>
                  <input maxLength={120} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
                </label>
                <label className="company-form-field">
                  <span>Email subject <b>*</b></span>
                  <input maxLength={240} value={draft.subject} onChange={(e) => setDraft({ ...draft, subject: e.target.value })} />
                </label>
                <div className="company-form-field" style={{ gridColumn: "1 / -1" }}>
                  <span>Insert merge tag</span>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 6 }}>
                    {MERGE_TAGS.map(({ tag, label }) => (
                      <button key={tag} type="button" className="secondary-button" style={{ padding: "4px 10px", fontSize: 12 }} onClick={() => insertTag(tag)}>
                        {tag} <small style={{ opacity: 0.7 }}>({label})</small>
                      </button>
                    ))}
                  </div>
                </div>
                <label className="company-form-field" style={{ gridColumn: "1 / -1" }}>
                  <span>Message body</span>
                  <textarea rows={10} value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })} />
                </label>
              </div>
            )}
          </section>
        </div>
      )}
    </section>
  );
}

