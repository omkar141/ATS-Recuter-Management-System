"use client";

import { useEffect, useState } from "react";
import { Building2, Pencil, X } from "lucide-react";
import { ApiError, downloadDocument, getRecordActivity } from "@/lib/ats-api";
import type { CompanyRecord, FormConfig, RecordActivity, RecordFile } from "@/lib/ats-data";
import { CustomFieldsView } from "@/components/ats/custom-fields-section";
import { DeleteRecordAction } from "@/components/ats/delete-record-action";

type CompanyTab = "Overview" | "Locations" | "Contacts" | "Contracts" | "Activity";

const overviewFields: Array<[keyof CompanyRecord, string]> = [
  ["dba", "Trade name / DBA"],
  ["type", "Company type"],
  ["industry", "Industry"],
  ["website", "Website"],
  ["status", "Status"],
  ["parent_id", "Parent account"],
  ["owner", "Owner"],
  ["owner_id", "Owner ID"],
  ["address", "Address"],
  ["city", "City"],
  ["state", "State"],
  ["zip", "ZIP"],
  ["country", "Country"],
  ["payment_terms", "Payment terms"],
  ["billing_email", "Billing email"],
  ["vms_name", "VMS"],
  ["vms_fee_pct", "VMS fee"],
  ["allowed_types", "Allowed engagement types"],
  ["visa_restrictions", "Visa restrictions"],
  ["bg_check", "Background check"],
  ["drug_test", "Drug test"],
  ["interview_process", "Interview process"],
  ["submission_format", "Submission format"],
  ["submission_limit", "Submission limit"],
  ["conversion_terms", "Conversion terms"],
  ["vendor_type", "Vendor type"],
  ["coi_expiry", "COI expiry"],
  ["tier", "Tier"],
  ["skills", "Skills"],
  ["hotlist_opt_in", "Hotlist opt-in"],
];

function displayValue(value: unknown) {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (Array.isArray(value)) return value.join(", ") || "—";
  return String(value);
}

function dateValue(value: string) {
  if (!value) return "—";
  const date = new Date(`${value.slice(0, 10)}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat("en-US", { timeZone: "UTC" }).format(date);
}

async function openFile(file: RecordFile) {
  const popup = window.open("", "_blank");
  try {
    const blob = await downloadDocument(file.id);
    const url = URL.createObjectURL(blob);
    if (popup) popup.location.href = url;
    else window.location.href = url;
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  } catch (error) {
    popup?.close();
    throw error;
  }
}

function FileValue({ file }: { file: RecordFile | null }) {
  const [error, setError] = useState("");
  if (!file) return <span>—</span>;
  return <span className="company-file-value">
    <button type="button" className="text-button" onClick={() => void openFile(file).catch((cause: unknown) => setError(cause instanceof ApiError ? cause.message : "Could not open this file."))}>{file.name}</button>
    {error && <small className="field-error">{error}</small>}
  </span>;
}

function CompanyFieldList({ record, fields }: { record: CompanyRecord; fields: Array<[keyof CompanyRecord, string]> }) {
  return <dl className="company-record-fields">{fields.map(([key, label]) => <div key={key}><dt>{label}</dt><dd>{displayValue(record[key])}</dd></div>)}</dl>;
}

export function CompanyRecordDrawer({
  record,
  formConfig,
  userRole = "user",
  onClose,
  onEdit,
  onDelete,
}: {
  record: CompanyRecord;
  formConfig?: FormConfig;
  userRole?: string;
  onClose: () => void;
  onEdit: () => void;
  onDelete?: () => Promise<void>;
}) {
  const [tab, setTab] = useState<CompanyTab>("Overview");
  const [activity, setActivity] = useState<RecordActivity[]>([]);
  const [activityError, setActivityError] = useState("");
  const [isLoadingActivity, setIsLoadingActivity] = useState(true);

  useEffect(() => {
    let current = true;
    getRecordActivity(record.id)
      .then((events) => { if (current) setActivity(events); })
      .catch((error: unknown) => { if (current) setActivityError(error instanceof Error ? error.message : "Could not load activity."); })
      .finally(() => { if (current) setIsLoadingActivity(false); });
    return () => { current = false; };
  }, [record.id]);

  const tabs: CompanyTab[] = ["Overview", "Locations", "Contacts", "Contracts", "Activity"];
  return <div className="drawer-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <aside className="record-drawer company-record-drawer" role="dialog" aria-modal="true" aria-labelledby="company-record-heading">
      <header className="drawer-header">
        <div className="drawer-title"><span className="drawer-record-icon"><Building2 size={18} /></span><div><p>{record.entity_type === "client" ? "Client" : "Vendor"} record</p><h2 id="company-record-heading">{record.name}</h2></div></div>
        <div className="company-record-actions"><button className="secondary-button" onClick={onEdit}><Pencil size={14} />Edit</button>{onDelete && <DeleteRecordAction onDelete={onDelete} label="Delete" />}<button className="icon-button" onClick={onClose} aria-label="Close record"><X size={18} /></button></div>
      </header>
      <div className="company-record-meta"><span>{record.id}</span><span>{record.status}</span><span>{record.is_draft ? "Draft" : "Saved"}</span><span>Updated {new Intl.DateTimeFormat("en-US", { dateStyle: "medium" }).format(new Date(record.updated))}</span></div>
      <nav className="company-record-tabs" aria-label="Company record sections">{tabs.map((item) => <button type="button" className={tab === item ? "active" : ""} key={item} onClick={() => setTab(item)}>{item}</button>)}</nav>
      <div className="drawer-content company-record-content">
        {tab === "Overview" && <>
          <section className="company-record-section"><h3>Company profile</h3><CompanyFieldList record={record} fields={overviewFields.slice(0, 12)} /></section>
          <section className="company-record-section"><h3>Commercial and compliance</h3><CompanyFieldList record={record} fields={overviewFields.slice(12)} />
            <dl className="company-record-fields">
              <div><dt>EIN / tax ID</dt><dd>{record.tax_id ?? "—"}</dd></div>
              <div><dt>W-9 document</dt><dd><FileValue file={record.w9_file} /></dd></div>
              <div><dt>Certificate of insurance</dt><dd><FileValue file={record.coi_file} /></dd></div>
            </dl>
          </section>
          <section className="company-record-section"><h3>Record details</h3><dl className="company-record-fields">
            <div><dt>Created by</dt><dd>{record.created_by}</dd></div><div><dt>Created at</dt><dd>{new Date(record.created_at).toLocaleString()}</dd></div>
            <div><dt>Updated by</dt><dd>{record.updated_by}</dd></div><div><dt>Version</dt><dd>{record.version}</dd></div>
          </dl></section>
          <CustomFieldsView formConfig={formConfig} values={record.custom_fields} userRole={userRole} />
        </>}
        {tab === "Locations" && <section className="company-record-section"><h3>Locations</h3>{record.repeats.locations.length ? record.repeats.locations.map((location, index) => <article className="company-repeat-view" key={location.id ?? index}><strong>Location {index + 1}</strong><p>{[location.address, location.city, location.state, location.zip, location.country].filter(Boolean).join(", ") || "No location details"}</p></article>) : <p className="company-empty-state">No additional locations.</p>}</section>}
        {tab === "Contacts" && <section className="company-record-section"><h3>Contacts</h3>{record.repeats.contacts.length ? record.repeats.contacts.map((contact, index) => <article className="company-repeat-view" key={contact.id ?? index}><strong>{contact.name || `Contact ${index + 1}`}{contact.primary_contact ? " · Primary" : ""}</strong><p>{[contact.title, contact.role].filter(Boolean).join(" · ")}</p><p>{[contact.email, contact.phone, contact.extension].filter(Boolean).join(" · ")}</p>{contact.linkedin_url && <a href={contact.linkedin_url} target="_blank" rel="noreferrer">{contact.linkedin_url}</a>}</article>) : <p className="company-empty-state">No contacts saved.</p>}</section>}
        {tab === "Contracts" && <section className="company-record-section"><h3>Contracts</h3>{record.repeats.contracts.length ? record.repeats.contracts.map((contract, index) => <article className="company-repeat-view" key={contract.id ?? index}><strong>{contract.type || `Contract ${index + 1}`}</strong><p>Signed: {dateValue(contract.signed_date ?? "")} · Expires: {dateValue(contract.expiry ?? "")}</p>{contract.file && <FileValue file={contract.file} />}</article>) : <p className="company-empty-state">No contracts saved.</p>}</section>}
        {tab === "Activity" && <section className="company-record-section"><h3>Activity history</h3>{isLoadingActivity && <p className="company-empty-state">Loading activity…</p>}{activityError && <p className="auth-form-error" role="alert">{activityError}</p>}{!isLoadingActivity && !activityError && activity.length === 0 && <p className="company-empty-state">No activity recorded.</p>}{activity.map((entry) => <article className="company-activity-entry" key={entry.id}><strong>{entry.actor} {entry.action} this record</strong><time>{new Date(entry.createdAt).toLocaleString()}</time>{Object.entries(entry.changes).map(([key, change]) => <p key={key}><b>{key.replaceAll("_", " ")}:</b> {displayValue(change.from)} → {displayValue(change.to)}</p>)}</article>)}</section>}
      </div>
    </aside>
  </div>;
}
