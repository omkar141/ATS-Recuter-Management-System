"use client";

import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { Code2, Eye, FileCode, Image as ImageIcon, Mail, Plus, Save, Trash2, Upload, X } from "lucide-react";
import {
  DEFAULT_EMAIL_TEMPLATES,
  EMAIL_TEMPLATE_MODULES,
  HTML_EMAIL_STARTERS,
  MERGE_TAGS,
  SAMPLE_PREVIEW_RECORD,
  mergeTemplateText,
  type EmailTemplate,
} from "@/lib/email-templates";

const MAX_INLINE_IMAGE_BYTES = 1.5 * 1024 * 1024;

export function EmailTemplatesManager() {
  const [templates, setTemplates] = useState<EmailTemplate[]>([]);
  const [selectedModule, setSelectedModule] = useState<string>("Candidates");
  const [selectedId, setSelectedId] = useState<string>("");
  const [draft, setDraft] = useState<EmailTemplate | null>(null);
  const [viewMode, setViewMode] = useState<"edit" | "preview" | "split">("edit");
  const [showImageModal, setShowImageModal] = useState(false);
  const [imageUrl, setImageUrl] = useState("");
  const [imageAlt, setImageAlt] = useState("Company banner");
  const [imageWidth, setImageWidth] = useState("100%");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const htmlFileInputRef = useRef<HTMLInputElement | null>(null);
  const imageFileInputRef = useRef<HTMLInputElement | null>(null);
  const htmlTextareaRef = useRef<HTMLTextAreaElement | null>(null);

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
      html: HTML_EMAIL_STARTERS[0].html,
      isHtml: true,
      updatedAt: new Date().toISOString(),
    };
    setSelectedId(newTpl.id);
    setDraft(newTpl);
    setViewMode("split");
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

  function insertIntoHtml(snippet: string) {
    if (!draft) return;
    const current = draft.html ?? "";
    const el = htmlTextareaRef.current;
    if (el && typeof el.selectionStart === "number") {
      const start = el.selectionStart;
      const end = el.selectionEnd;
      const updated = `${current.slice(0, start)}${snippet}${current.slice(end)}`;
      setDraft({ ...draft, isHtml: true, html: updated });
      return;
    }
    if (current.includes("</body>")) {
      setDraft({ ...draft, isHtml: true, html: current.replace("</body>", `${snippet}\n</body>`) });
    } else {
      setDraft({ ...draft, isHtml: true, html: `${current}${current ? "\n" : ""}${snippet}` });
    }
  }

  function insertTag(tag: string) {
    if (!draft) return;
    if (draft.isHtml) {
      insertIntoHtml(tag);
    } else {
      setDraft({ ...draft, body: `${draft.body}${draft.body.endsWith(" ") || !draft.body ? "" : " "}${tag}` });
    }
  }

  function loadHtmlStarter(starterId: string) {
    if (!draft) return;
    const starter = HTML_EMAIL_STARTERS.find((s) => s.id === starterId);
    if (!starter) return;
    setDraft({
      ...draft,
      isHtml: true,
      html: starter.html,
      subject: draft.subject.trim() || starter.subject,
    });
    setViewMode("split");
    setNotice(`Loaded "${starter.name}" HTML layout. Click "Save template" to keep changes.`);
    setError("");
  }

  function handleHtmlFileUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !draft) return;
    if (file.size > 200 * 1024) {
      setError("HTML template file must be under 200 KB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === "string" ? reader.result : "";
      setDraft({ ...draft, isHtml: true, html: content });
      setViewMode("split");
      setNotice(`Loaded HTML from "${file.name}".`);
      setError("");
    };
    reader.onerror = () => setError("Could not read the HTML file.");
    reader.readAsText(file);
  }

  function handleInsertImageUrl() {
    const url = imageUrl.trim();
    if (!url || (!/^https?:\/\//i.test(url) && !/^data:image\//i.test(url))) {
      setError("Enter a valid https:// image URL or upload an image file.");
      return;
    }
    const safeAlt = imageAlt.replaceAll('"', "&quot;");
    const snippet = `<div style="margin:16px 0;text-align:center;"><img src="${url}" alt="${safeAlt}" style="max-width:${imageWidth || "100%"};height:auto;border-radius:8px;display:inline-block;" /></div>`;
    insertIntoHtml(snippet);
    setShowImageModal(false);
    setImageUrl("");
    setNotice("Image tag inserted into HTML template.");
    setError("");
  }

  function handleImageFileUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Select a valid image file (PNG, JPG, GIF, WEBP).");
      return;
    }
    if (file.size > MAX_INLINE_IMAGE_BYTES) {
      setError("Inline image must be under 1.5 MB so email clients load it reliably.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === "string" ? reader.result : "";
      if (!dataUrl) return;
      const safeAlt = (imageAlt || file.name).replaceAll('"', "&quot;");
      const snippet = `<div style="margin:16px 0;text-align:center;"><img src="${dataUrl}" alt="${safeAlt}" style="max-width:${imageWidth || "100%"};height:auto;border-radius:8px;display:inline-block;" /></div>`;
      insertIntoHtml(snippet);
      setShowImageModal(false);
      setNotice(`Embedded "${file.name}" into HTML template.`);
      setError("");
    };
    reader.onerror = () => setError("Could not read the selected image.");
    reader.readAsDataURL(file);
  }

  const previewHtml = draft?.isHtml
    ? mergeTemplateText(draft.html ?? "", SAMPLE_PREVIEW_RECORD, selectedModule)
    : `<html><body style="font-family:sans-serif;padding:20px;line-height:1.6;color:#1e293b;white-space:pre-wrap;">${mergeTemplateText(draft?.body ?? "", SAMPLE_PREVIEW_RECORD, selectedModule).replaceAll("<", "&lt;").replaceAll(">", "&gt;")}</body></html>`;

  return (
    <section className="role-access-manager">
      <div className="role-access-intro">
        <span><Mail size={17} /></span>
        <div>
          <h2>Email Templates</h2>
          <p>Design reusable Plain Text or rich <strong>HTML</strong> email templates with embedded images, starter layouts, and live preview for every ATS module.</p>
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
              <button type="button" className="secondary-button" onClick={createTemplate}><Plus size={14} /> New</button>
            </header>
            <div className="role-list">
              {moduleTemplates.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  className={selectedId === tpl.id ? "active" : ""}
                  onClick={() => { setSelectedId(tpl.id); setDraft({ ...tpl }); setNotice(""); setError(""); }}
                >
                  <strong style={{ display: "flex", alignItems: "center", gap: 6, justifyContent: "space-between" }}>
                    <span>{tpl.name}</span>
                    <span style={{ fontSize: 10, padding: "2px 6px", borderRadius: 999, background: tpl.isHtml ? "#dbeafe" : "#f1f5f9", color: tpl.isHtml ? "#1d4ed8" : "#475569", fontWeight: 700 }}>
                      {tpl.isHtml ? "HTML" : "TEXT"}
                    </span>
                  </strong>
                  <small>{tpl.subject}</small>
                </button>
              ))}
              {moduleTemplates.length === 0 && <p className="company-empty-state">No templates for {selectedModule} yet. Click “New”.</p>}
            </div>
          </section>

          <section className="role-panel role-permission-panel">
            <header>
              <div><h3>{draft ? draft.name : "Choose or create a template"}</h3><p>Saved to PostgreSQL and available immediately in Send Mail.</p></div>
              {draft && (
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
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

                <div style={{ gridColumn: "1 / -1", display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", justifyContent: "space-between", padding: "10px 12px", background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: 8 }}>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
                    <button
                      type="button"
                      className={!draft.isHtml ? "primary-button" : "secondary-button"}
                      style={{ padding: "5px 12px", fontSize: 12 }}
                      onClick={() => setDraft({ ...draft, isHtml: false })}
                    >
                      Plain Text
                    </button>
                    <button
                      type="button"
                      className={draft.isHtml ? "primary-button" : "secondary-button"}
                      style={{ padding: "5px 12px", fontSize: 12 }}
                      onClick={() => setDraft({ ...draft, isHtml: true, html: draft.html || HTML_EMAIL_STARTERS[0].html })}
                    >
                      <Code2 size={13} /> HTML Template
                    </button>

                    {draft.isHtml && (
                      <>
                        <select
                          aria-label="Load HTML starter template"
                          defaultValue=""
                          onChange={(e) => { if (e.target.value) { loadHtmlStarter(e.target.value); e.target.value = ""; } }}
                          style={{ padding: "5px 10px", fontSize: 12, borderRadius: 6, border: "1px solid #cbd5e1", background: "#fff" }}
                        >
                          <option value="">Load HTML starter…</option>
                          {HTML_EMAIL_STARTERS.map((s) => (
                            <option key={s.id} value={s.id}>{s.name}</option>
                          ))}
                        </select>
                        <button type="button" className="secondary-button" style={{ padding: "5px 10px", fontSize: 12 }} onClick={() => htmlFileInputRef.current?.click()}>
                          <Upload size={13} /> Upload .html
                        </button>
                        <input ref={htmlFileInputRef} type="file" accept=".html,.htm,text/html" hidden onChange={handleHtmlFileUpload} />
                        <button type="button" className="secondary-button" style={{ padding: "5px 10px", fontSize: 12 }} onClick={() => setShowImageModal(true)}>
                          <ImageIcon size={13} /> Insert image
                        </button>
                      </>
                    )}
                  </div>

                  <div style={{ display: "flex", gap: 4 }}>
                    <button type="button" className={viewMode === "edit" ? "primary-button" : "secondary-button"} style={{ padding: "4px 9px", fontSize: 12 }} onClick={() => setViewMode("edit")}>
                      <FileCode size={13} /> Edit
                    </button>
                    <button type="button" className={viewMode === "split" ? "primary-button" : "secondary-button"} style={{ padding: "4px 9px", fontSize: 12 }} onClick={() => setViewMode("split")}>
                      Split
                    </button>
                    <button type="button" className={viewMode === "preview" ? "primary-button" : "secondary-button"} style={{ padding: "4px 9px", fontSize: 12 }} onClick={() => setViewMode("preview")}>
                      <Eye size={13} /> Preview
                    </button>
                  </div>
                </div>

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

                <div style={{ gridColumn: "1 / -1", display: "grid", gap: 14, gridTemplateColumns: viewMode === "split" ? "1fr 1fr" : "1fr" }}>
                  {viewMode !== "preview" && (
                    <label className="company-form-field">
                      <span>{draft.isHtml ? "HTML source code" : "Plain text message body"}</span>
                      {draft.isHtml ? (
                        <textarea
                          ref={htmlTextareaRef}
                          rows={16}
                          value={draft.html ?? ""}
                          onChange={(e) => setDraft({ ...draft, html: e.target.value })}
                          style={{ fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace", fontSize: 12, lineHeight: 1.5 }}
                          placeholder="Paste HTML email template or click 'Load HTML starter' above…"
                        />
                      ) : (
                        <textarea
                          rows={14}
                          value={draft.body}
                          onChange={(e) => setDraft({ ...draft, body: e.target.value })}
                        />
                      )}
                    </label>
                  )}

                  {viewMode !== "edit" && (
                    <div className="company-form-field">
                      <span>Live preview (sample {selectedModule} record)</span>
                      <iframe
                        title="Email template live preview"
                        sandbox=""
                        srcDoc={previewHtml}
                        style={{ width: "100%", height: 390, border: "1px solid #cbd5e1", borderRadius: 8, background: "#fff" }}
                      />
                    </div>
                  )}
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {showImageModal && (
        <div className="modal-backdrop company-form-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) setShowImageModal(false); }}>
          <section className="company-form-dialog" role="dialog" aria-modal="true" aria-labelledby="insert-img-title" style={{ maxWidth: 460 }}>
            <header className="company-form-header">
              <div>
                <h2 id="insert-img-title">Insert image into template</h2>
                <p>Upload an image file to embed directly, or enter an image URL.</p>
              </div>
              <button type="button" className="icon-button" onClick={() => setShowImageModal(false)} aria-label="Close"><X size={18} /></button>
            </header>
            <div className="company-form-body" style={{ display: "grid", gap: 14 }}>
              <label className="company-form-field">
                <span>Alt text (description)</span>
                <input value={imageAlt} onChange={(e) => setImageAlt(e.target.value)} placeholder="Company logo or banner" />
              </label>
              <label className="company-form-field">
                <span>Max width</span>
                <select value={imageWidth} onChange={(e) => setImageWidth(e.target.value)}>
                  <option value="100%">Full width (100%)</option>
                  <option value="420px">Medium (420px)</option>
                  <option value="220px">Logo / Small (220px)</option>
                </select>
              </label>
              <div style={{ padding: 14, border: "1px dashed #cbd5e1", borderRadius: 8, textAlign: "center", background: "#f8fafc" }}>
                <button type="button" className="secondary-button" onClick={() => imageFileInputRef.current?.click()}>
                  <Upload size={14} /> Upload image (PNG/JPG/GIF/WEBP, max 1.5 MB)
                </button>
                <input ref={imageFileInputRef} type="file" accept="image/png,image/jpeg,image/gif,image/webp" hidden onChange={handleImageFileUpload} />
              </div>
              <div style={{ textAlign: "center", fontSize: 12, color: "#64748b" }}>— OR —</div>
              <label className="company-form-field">
                <span>Image URL (https://)</span>
                <input value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} placeholder="https://yourcompany.com/banner.png" />
              </label>
              <footer className="company-form-actions">
                <button type="button" className="secondary-button" onClick={() => setShowImageModal(false)}>Cancel</button>
                <span />
                <button type="button" className="primary-button" onClick={handleInsertImageUrl}>Insert URL image</button>
              </footer>
            </div>
          </section>
        </div>
      )}
    </section>
  );
}
