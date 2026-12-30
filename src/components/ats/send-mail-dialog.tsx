"use client";

import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { Code2, Eye, FileText, Image as ImageIcon, LoaderCircle, Paperclip, Send, Trash2, Upload, X } from "lucide-react";
import type { RecordRow } from "@/lib/ats-data";
import {
  DEFAULT_EMAIL_TEMPLATES,
  HTML_EMAIL_STARTERS,
  htmlToPlainText,
  mergeTemplateText,
  type EmailTemplate,
} from "@/lib/email-templates";

type StoredDocument = {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  label?: string;
};

function formatFileSize(bytes: number): string {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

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
  const [cc, setCc] = useState("");
  const [showCc, setShowCc] = useState(false);
  const [subject, setSubject] = useState(record ? `${moduleName}: ${record.name}` : "");
  const [isHtml, setIsHtml] = useState(false);
  const [text, setText] = useState("");
  const [html, setHtml] = useState("");
  const [tab, setTab] = useState<"compose" | "preview">("compose");

  const [recordDocs, setRecordDocs] = useState<StoredDocument[]>([]);
  const [workspaceDocs, setWorkspaceDocs] = useState<StoredDocument[]>([]);
  const [docsLoading, setDocsLoading] = useState(false);
  const [showLibrary, setShowLibrary] = useState(false);
  const [selectedExistingIds, setSelectedExistingIds] = useState<string[]>([]);
  const [newFiles, setNewFiles] = useState<File[]>([]);

  const [showImageBar, setShowImageBar] = useState(false);
  const [imageUrl, setImageUrl] = useState("");
  const [imageAlt, setImageAlt] = useState("Image");

  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const htmlFileInputRef = useRef<HTMLInputElement | null>(null);
  const inlineImgInputRef = useRef<HTMLInputElement | null>(null);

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

  useEffect(() => {
    let active = true;
    setDocsLoading(true);
    const params = new URLSearchParams({ module: moduleName });
    if (record?.id) params.set("recordId", record.id);
    fetch(`/backend-api/record-documents?${params.toString()}`, { cache: "no-store" })
      .then((res) => res.json())
      .then((body: { recordDocuments?: StoredDocument[]; workspaceDocuments?: StoredDocument[] }) => {
        if (!active) return;
        const recDocs = Array.isArray(body?.recordDocuments) ? body.recordDocuments : [];
        setRecordDocs(recDocs);
        setWorkspaceDocs(Array.isArray(body?.workspaceDocuments) ? body.workspaceDocuments : []);
        // Automatically pre-select documents uploaded on this record.
        if (recDocs.length > 0) setSelectedExistingIds(recDocs.map((d) => d.id));
      })
      .catch(() => undefined)
      .finally(() => { if (active) setDocsLoading(false); });
    return () => { active = false; };
  }, [moduleName, record?.id]);

  const moduleTemplates = templates.filter((t) => t.module === moduleName);
  const availableTemplates = moduleTemplates.length > 0 ? moduleTemplates : templates;

  function applyTemplate(nextId: string) {
    setTemplateId(nextId);
    const tpl = templates.find((t) => t.id === nextId);
    if (!tpl) return;
    setSubject(mergeTemplateText(tpl.subject, record, moduleName));
    setText(mergeTemplateText(tpl.body, record, moduleName));
    if (tpl.isHtml && tpl.html) {
      setIsHtml(true);
      setHtml(mergeTemplateText(tpl.html, record, moduleName));
    } else if (tpl.html && isHtml) {
      setHtml(mergeTemplateText(tpl.html, record, moduleName));
    }
  }

  function loadHtmlStarter(starterId: string) {
    const starter = HTML_EMAIL_STARTERS.find((s) => s.id === starterId);
    if (!starter) return;
    setIsHtml(true);
    setHtml(mergeTemplateText(starter.html, record, moduleName));
    if (!subject.trim()) setSubject(mergeTemplateText(starter.subject, record, moduleName));
    setTab("preview");
    setError("");
  }

  function handleHtmlFileUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (file.size > 200 * 1024) {
      setError("HTML template file must be under 200 KB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setIsHtml(true);
        setHtml(mergeTemplateText(reader.result, record, moduleName));
        setTab("preview");
        setError("");
      }
    };
    reader.readAsText(file);
  }

  function insertImageSnippet(src: string, alt: string) {
    const safeAlt = alt.replaceAll('"', "&quot;");
    const snippet = `<div style="margin:14px 0;text-align:center;"><img src="${src}" alt="${safeAlt}" style="max-width:100%;height:auto;border-radius:8px;display:inline-block;" /></div>`;
    setIsHtml(true);
    setHtml((prev) => (prev.includes("</body>") ? prev.replace("</body>", `${snippet}\n</body>`) : `${prev}\n${snippet}`));
    setShowImageBar(false);
    setImageUrl("");
  }

  function handleInlineImageUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/") || file.size > 1.5 * 1024 * 1024) {
      setError("Inline image must be a PNG/JPG/GIF/WEBP under 1.5 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        insertImageSnippet(reader.result, imageAlt || file.name);
        setError("");
      }
    };
    reader.readAsDataURL(file);
  }

  function handleAddFiles(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (!files.length) return;
    setError("");
    const oversized = files.find((f) => f.size > 10 * 1024 * 1024);
    if (oversized) {
      setError(`"${oversized.name}" exceeds the 10 MB per-file limit.`);
      return;
    }
    setNewFiles((prev) => [...prev, ...files].slice(0, 10));
  }

  function toggleExistingDoc(id: string) {
    setSelectedExistingIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  }

  const totalAttachments = selectedExistingIds.length + newFiles.length;
  const totalNewBytes = newFiles.reduce((acc, f) => acc + f.size, 0);

  const previewHtml = isHtml
    ? html || HTML_EMAIL_STARTERS[0].html
    : `<html><body style="font-family:sans-serif;padding:20px;line-height:1.6;color:#1e293b;white-space:pre-wrap;">${text.replaceAll("<", "&lt;").replaceAll(">", "&gt;")}</body></html>`;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSending(true);
    setError("");
    try {
      const formData = new FormData();
      formData.set("to", to);
      if (cc.trim()) formData.set("cc", cc.trim());
      if (record?.id) formData.set("recordId", record.id);
      formData.set("subject", subject);
      formData.set("text", text || (isHtml ? htmlToPlainText(html) : ""));
      if (isHtml && html.trim()) formData.set("html", html);
      formData.set("existingUploadIds", JSON.stringify(selectedExistingIds));
      for (const file of newFiles) formData.append("attachments", file);

      const res = await fetch("/backend-api/send-mail", { method: "POST", body: formData });
      const body = await res.json().catch(() => null) as { message?: string; attachmentsCount?: number } | null;
      if (!res.ok) throw new Error(body?.message || "Could not send email.");
      const count = body?.attachmentsCount ?? 0;
      onSent(`Email sent to ${to.trim()}${count > 0 ? ` with ${count} attachment${count > 1 ? "s" : ""}` : ""}.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not send email.");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="modal-backdrop company-form-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget && !sending) onClose(); }}>
      <section className="company-form-dialog" role="dialog" aria-modal="true" aria-labelledby="send-mail-heading" style={{ maxWidth: 760, width: "96vw" }}>
        <header className="company-form-header">
          <div>
            <h2 id="send-mail-heading">Send email{record ? ` · ${record.name}` : ""}</h2>
            <p>Send plain text or rich HTML emails with inline images, uploaded record documents, and extra attachments.</p>
          </div>
          <button type="button" className="icon-button" onClick={onClose} disabled={sending} aria-label="Close mail dialog"><X size={19} /></button>
        </header>

        <form className="company-form-body" onSubmit={(e) => void submit(e)}>
          <div className="company-form-grid">
            <label className="company-form-field" style={{ gridColumn: "1 / -1" }}>
              <span style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span>To (email address) <b>*</b></span>
                <button type="button" onClick={() => setShowCc((v) => !v)} style={{ background: "none", border: "none", color: "#2563eb", cursor: "pointer", fontSize: 12, padding: 0 }}>
                  {showCc ? "Hide CC" : "+ Add CC"}
                </button>
              </span>
              <input
                required
                value={to}
                onChange={(e) => setTo(e.target.value)}
                placeholder="recipient@company.com, second@company.com"
              />
            </label>

            {showCc && (
              <label className="company-form-field" style={{ gridColumn: "1 / -1" }}>
                <span>CC</span>
                <input value={cc} onChange={(e) => setCc(e.target.value)} placeholder="manager@company.com" />
              </label>
            )}

            <label className="company-form-field">
              <span>Saved template</span>
              <select value={templateId} onChange={(e) => applyTemplate(e.target.value)}>
                <option value="">Choose a template…</option>
                {availableTemplates.map((tpl) => (
                  <option key={tpl.id} value={tpl.id}>
                    {tpl.name}{tpl.isHtml ? " [HTML]" : ""}{tpl.module !== moduleName ? ` (${tpl.module})` : ""}
                  </option>
                ))}
              </select>
            </label>

            <label className="company-form-field">
              <span>Load HTML starter</span>
              <select defaultValue="" onChange={(e) => { if (e.target.value) { loadHtmlStarter(e.target.value); e.target.value = ""; } }}>
                <option value="">Pick an HTML design…</option>
                {HTML_EMAIL_STARTERS.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </label>

            <label className="company-form-field" style={{ gridColumn: "1 / -1" }}>
              <span>Subject <b>*</b></span>
              <input required maxLength={240} value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Email subject" />
            </label>
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", justifyContent: "space-between", padding: "8px 10px", background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: 8 }}>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
              <button type="button" className={!isHtml ? "primary-button" : "secondary-button"} style={{ padding: "4px 10px", fontSize: 12 }} onClick={() => setIsHtml(false)}>Text</button>
              <button type="button" className={isHtml ? "primary-button" : "secondary-button"} style={{ padding: "4px 10px", fontSize: 12 }} onClick={() => { setIsHtml(true); if (!html.trim()) setHtml(mergeTemplateText(HTML_EMAIL_STARTERS[0].html, record, moduleName)); }}>
                <Code2 size={13} /> HTML
              </button>
              <button type="button" className="secondary-button" style={{ padding: "4px 10px", fontSize: 12 }} onClick={() => htmlFileInputRef.current?.click()}>
                <Upload size={13} /> Load .html
              </button>
              <input ref={htmlFileInputRef} type="file" accept=".html,.htm,text/html" hidden onChange={handleHtmlFileUpload} />
              <button type="button" className="secondary-button" style={{ padding: "4px 10px", fontSize: 12 }} onClick={() => setShowImageBar((v) => !v)}>
                <ImageIcon size={13} /> Add image
              </button>
            </div>
            <div style={{ display: "flex", gap: 4 }}>
              <button type="button" className={tab === "compose" ? "primary-button" : "secondary-button"} style={{ padding: "4px 10px", fontSize: 12 }} onClick={() => setTab("compose")}>Compose</button>
              <button type="button" className={tab === "preview" ? "primary-button" : "secondary-button"} style={{ padding: "4px 10px", fontSize: 12 }} onClick={() => setTab("preview")}>
                <Eye size={13} /> Preview
              </button>
            </div>
          </div>

          {showImageBar && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", padding: 10, background: "#eff6ff", border: "1px solid #bfdbfe", borderRadius: 8 }}>
              <input value={imageAlt} onChange={(e) => setImageAlt(e.target.value)} placeholder="Alt text" style={{ width: 120, padding: "5px 8px", borderRadius: 6, border: "1px solid #cbd5e1", fontSize: 12 }} />
              <input value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} placeholder="https://example.com/logo.png" style={{ flex: 1, minWidth: 180, padding: "5px 8px", borderRadius: 6, border: "1px solid #cbd5e1", fontSize: 12 }} />
              <button type="button" className="primary-button" style={{ padding: "5px 10px", fontSize: 12 }} onClick={() => { if (imageUrl.trim()) insertImageSnippet(imageUrl.trim(), imageAlt); }}>Insert URL</button>
              <button type="button" className="secondary-button" style={{ padding: "5px 10px", fontSize: 12 }} onClick={() => inlineImgInputRef.current?.click()}>Upload image</button>
              <input ref={inlineImgInputRef} type="file" accept="image/png,image/jpeg,image/gif,image/webp" hidden onChange={handleInlineImageUpload} />
            </div>
          )}

          {tab === "compose" ? (
            <label className="company-form-field">
              <span>{isHtml ? "HTML message body" : "Message"} <b>*</b></span>
              {isHtml ? (
                <textarea
                  required
                  rows={10}
                  value={html}
                  onChange={(e) => setHtml(e.target.value)}
                  style={{ fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace", fontSize: 12 }}
                  placeholder="Edit HTML or load a starter layout above…"
                />
              ) : (
                <textarea required rows={8} value={text} onChange={(e) => setText(e.target.value)} placeholder="Write your message or choose a template above…" />
              )}
            </label>
          ) : (
            <div className="company-form-field">
              <span>Live preview (exactly how recipients see it)</span>
              <iframe
                title="Email live preview"
                sandbox=""
                srcDoc={previewHtml}
                style={{ width: "100%", height: 280, border: "1px solid #cbd5e1", borderRadius: 8, background: "#fff" }}
              />
            </div>
          )}

          <div style={{ border: "1px solid #e2e8f0", borderRadius: 8, padding: 12, background: "#f8fafc", display: "grid", gap: 10 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
              <strong style={{ fontSize: 13, display: "flex", alignItems: "center", gap: 6 }}>
                <Paperclip size={14} /> Documents &amp; attachments {totalAttachments > 0 ? `(${totalAttachments})` : ""}
              </strong>
              <div style={{ display: "flex", gap: 8 }}>
                {workspaceDocs.length > 0 && (
                  <button type="button" className="secondary-button" style={{ padding: "4px 10px", fontSize: 12 }} onClick={() => setShowLibrary((v) => !v)}>
                    {showLibrary ? "Hide uploaded library" : `Choose from uploaded (${workspaceDocs.length})`}
                  </button>
                )}
                <button type="button" className="secondary-button" style={{ padding: "4px 10px", fontSize: 12 }} onClick={() => fileInputRef.current?.click()}>
                  <Upload size={13} /> Upload document / image
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.txt,.png,.jpg,.jpeg,.gif,.webp"
                  hidden
                  onChange={handleAddFiles}
                />
              </div>
            </div>

            {docsLoading && <small style={{ color: "#64748b" }}>Loading record documents…</small>}

            {recordDocs.length > 0 && (
              <div style={{ display: "grid", gap: 4 }}>
                <small style={{ color: "#475569", fontWeight: 600 }}>Uploaded on this record:</small>
                {recordDocs.map((doc) => (
                  <label key={doc.id} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, background: "#fff", padding: "6px 10px", borderRadius: 6, border: "1px solid #e2e8f0", cursor: "pointer" }}>
                    <input type="checkbox" checked={selectedExistingIds.includes(doc.id)} onChange={() => toggleExistingDoc(doc.id)} />
                    <FileText size={13} color="#2563eb" />
                    <span style={{ flex: 1 }}>{doc.name}</span>
                    {doc.label && <span style={{ color: "#64748b" }}>{doc.label}</span>}
                    <span style={{ color: "#94a3b8" }}>{formatFileSize(doc.size)}</span>
                  </label>
                ))}
              </div>
            )}

            {showLibrary && workspaceDocs.length > 0 && (
              <div style={{ display: "grid", gap: 4, maxHeight: 140, overflowY: "auto" }}>
                <small style={{ color: "#475569", fontWeight: 600 }}>Recent workspace uploads:</small>
                {workspaceDocs.map((doc) => (
                  <label key={doc.id} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, background: "#fff", padding: "5px 10px", borderRadius: 6, border: "1px solid #e2e8f0", cursor: "pointer" }}>
                    <input type="checkbox" checked={selectedExistingIds.includes(doc.id)} onChange={() => toggleExistingDoc(doc.id)} />
                    <FileText size={13} color="#64748b" />
                    <span style={{ flex: 1 }}>{doc.name}</span>
                    <span style={{ color: "#94a3b8" }}>{formatFileSize(doc.size)}</span>
                  </label>
                ))}
              </div>
            )}

            {newFiles.length > 0 && (
              <div style={{ display: "grid", gap: 4 }}>
                <small style={{ color: "#475569", fontWeight: 600 }}>Added from your computer ({formatFileSize(totalNewBytes)}):</small>
                {newFiles.map((file, idx) => (
                  <div key={`${file.name}-${idx}`} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, background: "#fff", padding: "6px 10px", borderRadius: 6, border: "1px solid #bfdbfe" }}>
                    <FileText size={13} color="#1d4ed8" />
                    <span style={{ flex: 1 }}>{file.name}</span>
                    <span style={{ color: "#64748b" }}>{formatFileSize(file.size)}</span>
                    <button type="button" onClick={() => setNewFiles((prev) => prev.filter((_, i) => i !== idx))} aria-label={`Remove ${file.name}`} style={{ background: "none", border: "none", cursor: "pointer", color: "#dc2626", display: "flex" }}>
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {!docsLoading && recordDocs.length === 0 && newFiles.length === 0 && !showLibrary && (
              <small style={{ color: "#64748b" }}>No documents attached yet. Click “Upload document / image” to attach resumes, offer letters, PDFs, or images.</small>
            )}
          </div>

          {error && <p className="auth-form-error" role="alert">{error}</p>}
          <footer className="company-form-actions">
            <button type="button" className="secondary-button" onClick={onClose} disabled={sending}>Cancel</button>
            <span style={{ fontSize: 12, color: "#64748b" }}>{totalAttachments > 0 ? `${totalAttachments} attachment${totalAttachments > 1 ? "s" : ""} ready` : ""}</span>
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
