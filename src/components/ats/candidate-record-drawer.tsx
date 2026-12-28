"use client";

import { useEffect, useState } from "react";
import { FileUser, Pencil, X } from "lucide-react";
import { downloadDocument, getRecordActivity } from "@/lib/ats-api";
import type { CandidateRecord, FormConfig, RecordActivity, RecordFile } from "@/lib/ats-data";
import { CustomFieldsView } from "@/components/ats/custom-fields-section";
import { DeleteRecordAction } from "@/components/ats/delete-record-action";

type CandidateTab = "Overview" | "Resumes" | "Skills" | "Submissions" | "Interviews" | "Documents" | "Activity";

function text(value: unknown) {
  if (value === null || value === undefined || value === "") return "—";
  if (Array.isArray(value)) return value.map((item) => typeof item === "object" && item !== null && "name" in item ? `${String(item.name)} (${String(item.years)} yrs)` : String(item)).join(", ") || "—";
  return typeof value === "boolean" ? value ? "Yes" : "No" : String(value);
}

function displayDate(value: string | null) {
  if (!value) return "—";
  const date = new Date(`${value.slice(0, 10)}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat("en-US", { timeZone: "UTC" }).format(date);
}

function CandidateFile({ file }: { file: RecordFile | null }) {
  const [error, setError] = useState("");
  if (!file) return <span>—</span>;
  return <span className="company-file-value">
    <button type="button" className="text-button" onClick={() => void downloadDocument(file.id).then((blob) => {
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    }).catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Could not open this file."))}>{file.name}</button>
    {error && <small className="field-error" role="alert">{error}</small>}
  </span>;
}

function CandidateFieldList({ values }: { values: Array<[string, unknown]> }) {
  return <dl className="company-record-fields">{values.map(([label, value]) => {
    const formatted = label.includes("rate") || label.includes("salary")
      ? value === null || value === undefined || value === "" ? "—" : new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(Number(value))
      : text(value);
    return <div key={label}><dt>{label}</dt><dd>{formatted}</dd></div>;
  })}</dl>;
}

export function CandidateRecordDrawer({
  record,
  formConfig,
  userRole = "user",
  onClose,
  onEdit,
  onDelete,
}: {
  record: CandidateRecord;
  formConfig?: FormConfig;
  userRole?: string;
  onClose: () => void;
  onEdit: () => void;
  onDelete?: () => Promise<void>;
}) {
  const [tab, setTab] = useState<CandidateTab>("Overview");
  const [activity, setActivity] = useState<RecordActivity[]>([]);
  const [activityError, setActivityError] = useState("");
  const [loadingActivity, setLoadingActivity] = useState(true);
  const tabs: CandidateTab[] = ["Overview", "Resumes", "Skills", "Submissions", "Interviews", "Documents", "Activity"];

  useEffect(() => {
    let current = true;
    getRecordActivity(record.id)
      .then((events) => { if (current) setActivity(events); })
      .catch((cause: unknown) => { if (current) setActivityError(cause instanceof Error ? cause.message : "Could not load activity."); })
      .finally(() => { if (current) setLoadingActivity(false); });
    return () => { current = false; };
  }, [record.id]);

  return <div className="drawer-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <aside className="record-drawer company-record-drawer" role="dialog" aria-modal="true" aria-labelledby="candidate-record-heading">
      <header className="drawer-header"><div className="drawer-title"><span className="drawer-record-icon"><FileUser size={18} /></span><div><p>Candidate record · {record.id}</p><h2 id="candidate-record-heading">{record.name}</h2></div></div><div className="company-record-actions"><button className="secondary-button" onClick={onEdit}><Pencil size={14} />Edit</button>{onDelete && <DeleteRecordAction onDelete={onDelete} label="Delete" />}<button className="icon-button" onClick={onClose} aria-label="Close candidate"><X size={18} /></button></div></header>
      <div className="company-record-meta"><span>{record.status}</span><span>{record.is_draft ? "Draft" : "Saved"}</span><span>Owner: {record.owner}</span><span>Updated {new Date(record.updated).toLocaleDateString("en-US")}</span></div>
      <nav className="company-record-tabs" aria-label="Candidate record sections">{tabs.map((item) => <button type="button" key={item} className={item === tab ? "active" : ""} onClick={() => setTab(item)}>{item}</button>)}</nav>
      <div className="drawer-scroll company-record-content">
        {tab === "Overview" && <>
          <section className="company-record-section"><h3>Personal and contact</h3><CandidateFieldList values={[
            ["First name", record.first_name], ["Middle name", record.middle_name], ["Last name", record.last_name], ["Email", record.email],
            ["Alternate email", record.alt_email], ["Phone", record.phone], ["Alternate phone", record.alt_phone], ["LinkedIn", record.linkedin_url],
            ["Address", record.address], ["City", record.city], ["State", record.state], ["ZIP", record.zip], ["Country", record.country],
            ["Relocation", record.relocation], ["Preferred locations", record.preferred_locations], ["Work mode", record.work_mode_pref],
          ]} /></section>
          <section className="company-record-section"><h3>Work authorization and professional</h3><CandidateFieldList values={[
            ["Work authorization", record.work_auth], ["Visa expiry", displayDate(record.visa_expiry)], ["Sponsor", record.visa_sponsor],
            ["Current title", record.current_title], ["Current employer", record.current_employer], ["Total experience", record.total_exp],
            ["US experience", record.us_exp], ["Relevant experience", record.relevant_exp], ["Summary", record.summary],
            ["Certifications", record.certifications],
          ]} /></section>
          <section className="company-record-section"><h3>Rates, availability, and consent</h3><CandidateFieldList values={[
            ["Engagement types", record.engagement_prefs], ["W2 rate (USD)", record.rate_w2], ["C2C rate (USD)", record.rate_c2c],
            ["FTE salary (USD)", record.salary_fte], ["Current rate (USD)", record.current_rate], ["Availability", record.availability],
            ["Available on", displayDate(record.available_on)], ["Notice days", record.notice_days], ["Source", record.source],
            ["Referred by", record.referred_by], ["Consent", record.consent_given], ["Do not contact", record.do_not_contact],
            ["Consent date", record.consent_date ? new Date(record.consent_date).toLocaleString("en-US") : "—"], ["Owner", record.owner],
            ["Tags", record.tags], ["Notes", record.notes],
          ]} /></section>
          <section className="company-record-section"><h3>Record history</h3><CandidateFieldList values={[
            ["Created by", record.created_by], ["Created at", new Date(record.created_at).toLocaleString("en-US")],
            ["Updated by", record.updated_by], ["Version", record.version],
          ]} /></section>
          <CustomFieldsView formConfig={formConfig} values={record.custom_fields} userRole={userRole} />
        </>}
        {tab === "Resumes" && <section className="company-record-section"><h3>Resume</h3><CandidateFile file={record.resume_file} /></section>}
        {tab === "Skills" && <section className="company-record-section"><h3>Skills</h3><CandidateFieldList values={[["Primary skills", record.primary_skills], ["Secondary skills", record.secondary_skills]]} /></section>}
        {tab === "Submissions" && <section className="company-record-section"><h3>Submissions</h3><p className="company-empty-state">Submissions linked to this candidate appear here.</p></section>}
        {tab === "Interviews" && <section className="company-record-section"><h3>Interviews</h3><p className="company-empty-state">Interviews linked to this candidate appear here.</p></section>}
        {tab === "Documents" && <section className="company-record-section"><h3>Documents</h3>{record.repeats.documents.length ? record.repeats.documents.map((item, index) => <article className="company-repeat-view" key={item.id ?? index}><strong>{item.type || `Document ${index + 1}`}</strong><p>Expires: {displayDate(item.expiry ?? null)}</p><CandidateFile file={item.file ?? null} /></article>) : <p className="company-empty-state">No additional documents.</p>}</section>}
        {tab === "Activity" && <section className="company-record-section"><h3>Activity history</h3>{loadingActivity && <p className="company-empty-state">Loading activity…</p>}{activityError && <p className="auth-form-error" role="alert">{activityError}</p>}{!loadingActivity && !activityError && activity.length === 0 && <p className="company-empty-state">No activity recorded.</p>}{activity.map((event) => <article className="company-activity-entry" key={event.id}><strong>{event.actor} {event.action} this record</strong><time>{new Date(event.createdAt).toLocaleString("en-US")}</time>{Object.entries(event.changes).map(([key, change]) => <p key={key}><b>{key.replaceAll("_", " ")}:</b> {text(change.from)} → {text(change.to)}</p>)}</article>)}</section>}
      </div>
    </aside>
  </div>;
}
