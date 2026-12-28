"use client";

import { useEffect, useState } from "react";
import { isValidElement } from "react";
import { BriefcaseBusiness, Pencil, X } from "lucide-react";
import { downloadDocument, getRecordActivity } from "@/lib/ats-api";
import type { FormConfig, RecordActivity, RecordFile, RequirementRecord } from "@/lib/ats-data";
import { CustomFieldsView } from "@/components/ats/custom-fields-section";
import { DeleteRecordAction } from "@/components/ats/delete-record-action";

type RequirementTab = "Overview" | "Team" | "Activity";

function display(value: unknown) {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (Array.isArray(value)) return value.join(", ") || "—";
  return String(value);
}

function displayDate(value: string | null) {
  if (!value) return "—";
  const date = new Date(value.length === 10 ? `${value}T00:00:00.000Z` : value);
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat("en-US", { timeZone: "UTC", dateStyle: "medium" }).format(date);
}

function RecordFields({ rows }: { rows: Array<[string, unknown]> }) {
  return <dl className="company-record-fields">{rows.map(([label, value]) => {
    const formatted = isValidElement(value) ? value : /rate|salary/i.test(label) && value !== null && value !== undefined && value !== ""
      ? new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(Number(value))
      : display(value);
    return <div key={label}><dt>{label}</dt><dd>{formatted}</dd></div>;
  })}</dl>;
}

function RequirementFile({ file }: { file: RecordFile | null }) {
  const [error, setError] = useState("");
  if (!file) return <span>—</span>;
  return <span className="company-file-value">
    <button type="button" className="text-button" onClick={() => void downloadDocument(file.id).then((blob) => {
      const url = URL.createObjectURL(blob);
      window.open(url, "_blank", "noopener,noreferrer");
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    }).catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Could not open the file."))}>{file.name}</button>
    {error && <small className="field-error" role="alert">{error}</small>}
  </span>;
}

export function RequirementRecordDrawer({
  record,
  formConfig,
  userRole = "user",
  onClose,
  onEdit,
  onDelete,
}: {
  record: RequirementRecord;
  formConfig?: FormConfig;
  userRole?: string;
  onClose: () => void;
  onEdit: () => void;
  onDelete?: () => Promise<void>;
}) {
  const [tab, setTab] = useState<RequirementTab>("Overview");
  const [activity, setActivity] = useState<RecordActivity[]>([]);
  const [activityError, setActivityError] = useState("");
  const [loadingActivity, setLoadingActivity] = useState(true);

  useEffect(() => {
    let active = true;
    getRecordActivity(record.id)
      .then((events) => { if (active) setActivity(events); })
      .catch((cause: unknown) => { if (active) setActivityError(cause instanceof Error ? cause.message : "Could not load activity."); })
      .finally(() => { if (active) setLoadingActivity(false); });
    return () => { active = false; };
  }, [record.id]);

  return <div className="drawer-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <aside className="record-drawer company-record-drawer" role="dialog" aria-modal="true" aria-labelledby="requirement-record-heading">
      <header className="drawer-header">
        <div className="drawer-title"><span className="drawer-record-icon"><BriefcaseBusiness size={18} /></span><div><p>Requirement · {record.id}</p><h2 id="requirement-record-heading">{record.title || record.name}</h2></div></div>
        <div className="company-record-actions"><button className="secondary-button" onClick={onEdit}><Pencil size={14} />Edit</button>{onDelete && <DeleteRecordAction onDelete={onDelete} label="Delete" />}<button className="icon-button" onClick={onClose} aria-label="Close requirement"><X size={18} /></button></div>
      </header>
      <div className="company-record-meta"><span>{record.status}</span><span>{record.is_draft ? "Draft" : "Saved"}</span><span>Owner: {record.owner}</span><span>Updated {displayDate(record.updated)}</span></div>
      <nav className="company-record-tabs" aria-label="Requirement record sections">{(["Overview", "Team", "Activity"] as const).map((item) => <button type="button" key={item} className={tab === item ? "active" : ""} onClick={() => setTab(item)}>{item}</button>)}</nav>
      <div className="drawer-scroll company-record-content">
        {tab === "Overview" && <>
          <section className="company-record-section"><h3>Client and job</h3><RecordFields rows={[
            ["Client", record.client_name], ["End client", record.end_client_name], ["Vendor", record.vendor_name],
            ["Client contact ID", record.contact_id], ["Client job ID", record.client_ref], ["Source", record.source],
            ["Received on", displayDate(record.received_on)], ["Title", record.title], ["Domain", record.domain],
            ["Job description", record.jd_html], ["Job description file", <RequirementFile key="jd-file" file={record.jd_file} />],
            ["Must-have skills", record.must_skills], ["Nice-to-have skills", record.nice_skills],
            ["Minimum experience", record.min_exp], ["Maximum experience", record.max_exp], ["Education", record.education],
            ["Certifications", record.certifications],
          ]} /></section>
          <section className="company-record-section"><h3>Location and terms</h3><RecordFields rows={[
            ["City", record.city], ["State", record.state], ["Work mode", record.work_mode], ["Local only", record.local_only],
            ["Engagement types", record.engagement_types], ["Duration (months)", record.duration_months],
            ["Extension possible", record.extension_possible], ["Start date", displayDate(record.start_date)],
            ["Openings", record.openings], ["Priority", record.priority], ["Deadline", displayDate(record.deadline_at)],
            ["Maximum submissions", record.max_submissions],
          ]} /></section>
          <section className="company-record-section"><h3>Rates and screening</h3><RecordFields rows={[
            ["Minimum bill rate", record.bill_rate_min], ["Maximum bill rate", record.bill_rate_max],
            ["Pay rate cap", record.pay_rate_cap], ["Minimum salary", record.salary_min],
            ["Maximum salary", record.salary_max], ["Overtime rate", record.ot_rate],
            ["Visa allowed", record.visa_allowed], ["Clearance", record.clearance],
            ["Interview rounds", record.interview_rounds], ["Interview mode", record.interview_mode],
            ["Background check", record.bg_check], ["Drug test", record.drug_test],
            ["Status", record.status], ["Created by", record.created_by],
            ["Created at", displayDate(record.created_at)], ["Updated by", record.updated_by],
            ["Version", record.version],
          ]} /></section>
          <CustomFieldsView formConfig={formConfig} values={record.custom_fields} userRole={userRole} />
        </>}
        {tab === "Team" && <section className="company-record-section"><h3>Recruiter assignments</h3>
          <RecordFields rows={[
            ["Owner ID", record.owner_id],
            ...record.recruiters.map((item, index): [string, unknown] => [
              `Recruiter ${index + 1}`,
              `${item.user_id} · ${item.role} · ${Number(item.credit_pct).toFixed(2)}%`,
            ]),
          ]} />
          {record.recruiters.length === 0 && <p className="company-empty-state">No additional recruiter assignments.</p>}
        </section>}
        {tab === "Activity" && <section className="company-record-section"><h3>Activity history</h3>
          {loadingActivity && <p className="company-empty-state">Loading activity…</p>}
          {activityError && <p className="auth-form-error" role="alert">{activityError}</p>}
          {!loadingActivity && !activityError && activity.length === 0 && <p className="company-empty-state">No activity recorded.</p>}
          {activity.map((entry) => <article className="company-activity-entry" key={entry.id}>
            <strong>{entry.actor} {entry.action} this requirement</strong><time>{new Date(entry.createdAt).toLocaleString("en-US")}</time>
            {Object.entries(entry.changes).map(([key, change]) => <p key={key}><b>{key.replaceAll("_", " ")}:</b> {display(change.from)} → {display(change.to)}</p>)}
          </article>)}
        </section>}
      </div>
    </aside>
  </div>;
}
