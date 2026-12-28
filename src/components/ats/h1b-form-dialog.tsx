"use client";

import { useEffect, useState, type FormEvent } from "react";
import { LoaderCircle, Plus, Upload, X } from "lucide-react";
import { ApiError, getH1BLookups, getMasterData, uploadDocument } from "@/lib/ats-api";
import type { CustomFieldValues, FormConfig, H1BCost, H1BDocument, H1BRecord, MasterDataOption } from "@/lib/ats-data";
import { ToggleSwitch } from "@/components/ui/smart-controls";
import { CustomFieldsSection } from "@/components/ats/custom-fields-section";
import { fieldLabel, fieldRule, isFieldHidden } from "@/lib/form-config-utils";

type H1BData = Record<string, unknown> & { personal: Record<string, string> };

const fieldGroups: Array<[string, Array<[string, string, string?]>]> = [
  ["Lead and personal", [
    ["source", "Source"], ["lead_date", "Lead date", "date"], ["legal_name", "Legal name"],
    ["birth_country", "Birth country"], ["citizenship_country", "Citizenship country"], ["passport_expiry", "Passport expiry", "date"],
  ]],
  ["Current status", [
    ["visa_type", "Visa type"], ["current_employer", "Current employer"], ["employer_city", "Employer city"],
    ["job_title", "Job title"], ["current_wage", "Current wage", "number"], ["receipt_no_current", "Current receipt number"],
    ["i797_from", "I-797 from", "date"], ["i797_to", "I-797 to", "date"], ["i94_no", "I-94 number"],
    ["i94_expiry", "I-94 expiry", "date"], ["h1b_first_start", "H1B first start", "date"], ["max_out_date", "Max-out date", "date"],
    ["last_pay_date", "Last pay date", "date"], ["dependents_count", "Dependents", "number"],
  ]],
  ["Offer and LCA", [
    ["offer_title", "Offer title"], ["offer_wage", "Offer wage", "number"], ["proposed_start", "Proposed start", "date"],
    ["worksite_address", "Worksite address"], ["lca_number", "LCA number"], ["soc_code", "SOC code"],
    ["wage_level", "Wage level"], ["prevailing_wage", "Prevailing wage", "number"],
    ["lca_filed_on", "LCA filed", "date"], ["lca_certified_on", "LCA certified", "date"],
  ]],
  ["Petition and RFE", [
    ["petition_type", "Petition type"], ["filed_on", "Petition filed", "date"], ["receipt_no", "Petition receipt number"],
    ["decided_on", "Decision date", "date"], ["approval_from", "Approval from", "date"], ["approval_to", "Approval to", "date"],
    ["rfe_received_on", "RFE received", "date"], ["rfe_due_on", "RFE due", "date"], ["rfe_responded_on", "RFE responded", "date"],
  ]],
  ["Joining and follow-up", [
    ["joined_on", "Joined on", "date"], ["next_action", "Next action"], ["next_action_due", "Next action due", "date"],
  ]],
];

const allKeys = fieldGroups.flatMap(([, fields]) => fields.map(([key]) => key)).concat([
  "owner_id", "client_id", "requirement_id", "attorney_id", "current_wage", "offer_wage", "prevailing_wage",
  "lca_status", "decision", "premium", "in_us", "counsel_confirmed", "stage", "receipt_no_current",
  "i94_no", "lca_number", "soc_code", "wage_level", "rfe_notes", "counsel_note", "drop_reason",
]);

function initialData(record?: H1BRecord): H1BData {
  const data: H1BData = { personal: { date_of_birth: "", passport_no: "", ssn: "" } };
  for (const key of allKeys) {
    const value = record?.[key];
    data[key] = typeof value === "string" && value.includes("T") ? value.slice(0, 10) : value ?? "";
  }
  data.stage = record?.stage ?? "Lead";
  data.owner_id = record?.owner_id ?? "";
  return data;
}

function text(value: unknown) {
  return typeof value === "string" || typeof value === "number" ? String(value) : "";
}

export function H1BFormDialog({
  initialRecord,
  userId,
  formConfig,
  onCancel,
  onSave,
  onSaved,
}: {
  initialRecord?: H1BRecord;
  userId: string;
  formConfig?: FormConfig;
  onCancel: () => void;
  onSave: (input: { data: H1BData; documents: H1BDocument[]; costs: H1BCost[]; draft: boolean; version?: number; custom_fields?: CustomFieldValues }) => Promise<H1BRecord>;
  onSaved: (record: H1BRecord) => void;
}) {
  const [data, setData] = useState<H1BData>(() => initialData(initialRecord));
  const [customFields, setCustomFields] = useState<CustomFieldValues>(() => ({ ...(initialRecord?.custom_fields ?? {}) }));
  const [masterData, setMasterData] = useState<Record<string, MasterDataOption[]>>({});
  const [personal, setPersonal] = useState({ date_of_birth: "", passport_no: "", ssn: "" });
  const [documents, setDocuments] = useState<H1BDocument[]>(() => initialRecord?.documents ?? []);
  const [costs, setCosts] = useState<H1BCost[]>(() => initialRecord?.costs ?? []);
  const [lookups, setLookups] = useState<Awaited<ReturnType<typeof getH1BLookups>> | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saveError, setSaveError] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([getH1BLookups(), getMasterData()])
      .then(([result, options]) => { if (active) { setLookups(result); setMasterData(options); } })
      .catch((cause: unknown) => { if (active) setSaveError(cause instanceof Error ? cause.message : "Could not load H1B lookups."); });
    return () => { active = false; };
  }, []);

  function setValue(key: string, value: unknown) {
    setData((current) => ({ ...current, [key]: value }));
    setErrors((current) => {
      if (!current[key]) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  }

  async function uploadDocumentForRow(index: number, file: File) {
    try {
      const uploaded = await uploadDocument(file);
      setDocuments((current) => current.map((item, rowIndex) => rowIndex === index ? { ...item, file: uploaded } : item));
    } catch (cause) {
      setSaveError(cause instanceof Error ? cause.message : "Could not upload file.");
    }
  }

  function field(key: string, label: string, type = "text") {
    const rule = fieldRule(formConfig, key);
    if (isFieldHidden(rule, "admin", Boolean(formConfig))) return null;
    return <label className="company-form-field" key={key}><span>{fieldLabel(rule, label)}</span>
      <input type={type} value={text(data[key])} onChange={(event) => setValue(key, type === "number" ? event.target.value ? Number(event.target.value) : null : event.target.value)} />
      {errors[key] && <small className="field-error" role="alert">{errors[key]}</small>}
    </label>;
  }

  function isConfiguredVisible(key: string) {
    return !isFieldHidden(fieldRule(formConfig, key), "admin", Boolean(formConfig));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const draft = submitter instanceof HTMLButtonElement && submitter.value === "draft";
    setIsSaving(true);
    setSaveError("");
    setErrors({});
    try {
      const suppliedPersonal = Object.fromEntries(Object.entries(personal).filter(([, value]) => value.trim()));
      const normalizedData = Object.fromEntries(
        Object.entries(data).map(([k, v]) => [k, v === "" ? null : v]),
      ) as H1BData;
      const saved = await onSave({
        data: { ...normalizedData, owner_id: normalizedData.owner_id || userId, personal: suppliedPersonal },
        documents,
        costs,
        draft,
        custom_fields: customFields,
        ...(initialRecord ? { version: initialRecord.version } : {}),
      });
      onSaved(saved);
    } catch (cause) {
      if (cause instanceof ApiError) {
        setSaveError(cause.message);
        setErrors(cause.fieldErrors ?? {});
      } else setSaveError(cause instanceof Error ? cause.message : "Could not save this H1B case.");
    } finally {
      setIsSaving(false);
    }
  }

  return <div className="modal-backdrop company-form-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !isSaving) onCancel(); }}>
    <section className="company-form-dialog" role="dialog" aria-modal="true" aria-labelledby="h1b-form-heading">
      <header className="company-form-header"><div><h2 id="h1b-form-heading">{initialRecord ? "Edit H1B case" : "Add H1B case"}</h2><p>Restricted immigration case data. Personal identifiers are encrypted when saved.</p></div><button type="button" className="icon-button" onClick={onCancel} aria-label="Close form"><X size={19} /></button></header>
      <form className="company-form-body" onSubmit={submit}>
        <details className="company-form-section" open><summary>Lead and personal information</summary><div className="company-form-grid">
          <label className="company-form-field"><span>Candidate</span><select value={text(data.candidate_id)} onChange={(event) => setValue("candidate_id", event.target.value || null)}><option value="">Select candidate…</option>{lookups?.candidates.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
          <label className="company-form-field"><span>Owner *</span><select required value={text(data.owner_id) || userId} onChange={(event) => setValue("owner_id", event.target.value)}><option value="">Select owner…</option>{lookups?.users.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
          {fieldGroups[0][1].map(([key, label, type]) => field(key, label, type))}
          {(["date_of_birth", "passport_no", "ssn"] as const).map((key) => <label className="company-form-field" key={key}><span>{key === "date_of_birth" ? "Date of birth" : key === "passport_no" ? "Passport number" : "SSN"} (encrypted)</span>
            <input type={key === "date_of_birth" ? "date" : "password"} value={personal[key]} placeholder={initialRecord?.personal?.[key] ?? ""} autoComplete="off" onChange={(event) => setPersonal((current) => ({ ...current, [key]: event.target.value }))} />
            {errors[key] && <small className="field-error">{errors[key]}</small>}
          </label>)}
        </div></details>
          {fieldGroups.slice(1).map(([group, groupFields]) => <details className="company-form-section" open key={group}><summary>{group}</summary><div className="company-form-grid">{groupFields.map(([key, label, type]) => field(key, label, type))}</div></details>)}
        <details className="company-form-section" open><summary>Related case, status, and actions</summary><div className="company-form-grid">
          <label className="company-form-field"><span>Client</span><select value={text(data.client_id)} onChange={(event) => setValue("client_id", event.target.value || null)}><option value="">Select client…</option>{lookups?.clients.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
          <label className="company-form-field"><span>Requirement</span><select value={text(data.requirement_id)} onChange={(event) => setValue("requirement_id", event.target.value || null)}><option value="">Select requirement…</option>{lookups?.requirements.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
          <label className="company-form-field"><span>Attorney</span><select value={text(data.attorney_id)} onChange={(event) => setValue("attorney_id", event.target.value || null)}><option value="">Select attorney…</option>{lookups?.users.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
          {isConfiguredVisible("stage") && <label className="company-form-field"><span>{fieldLabel(fieldRule(formConfig, "stage"), "Stage")} *</span><select required value={text(data.stage)} onChange={(event) => setValue("stage", event.target.value)}>{["Draft", "Lead", "Intake", "LCA", "Petition", "RFE", "Approved", "Joining", "Joined", "On Hold", "Denied", "Dropped", "Closed"].map((item) => <option key={item}>{item}</option>)}</select></label>}
          <label className="company-form-field"><span>LCA status</span><select value={text(data.lca_status)} onChange={(event) => setValue("lca_status", event.target.value || null)}><option value="">Select…</option>{["Draft", "Filed", "Certified", "Denied"].map((item) => <option key={item}>{item}</option>)}</select></label>
          <label className="company-form-field"><span>Decision</span><select value={text(data.decision)} onChange={(event) => setValue("decision", event.target.value || null)}><option value="">Select…</option>{["Pending", "Approved", "Denied", "RFE"].map((item) => <option key={item}>{item}</option>)}</select></label>
          {(["in_us", "premium", "counsel_confirmed"] as const).filter(isConfiguredVisible).map((key) => (
            <div className="company-form-field" key={key}>
              <ToggleSwitch
                label={fieldLabel(fieldRule(formConfig, key), key === "in_us" ? "Currently in US" : key === "premium" ? "Premium processing" : "Counsel confirmed")}
                checked={data[key] === true}
                onChange={(next) => setValue(key, next)}
              />
            </div>
          ))}
          {field("next_action", "Next action")}{field("next_action_due", "Next action due", "date")}
        </div>
          <label className="company-form-field"><span>RFE notes</span><textarea value={text(data.rfe_notes)} onChange={(event) => setValue("rfe_notes", event.target.value)} /></label>
          <label className="company-form-field"><span>Counsel note</span><textarea value={text(data.counsel_note)} onChange={(event) => setValue("counsel_note", event.target.value)} /></label>
          <label className="company-form-field"><span>Drop reason</span><textarea value={text(data.drop_reason)} onChange={(event) => setValue("drop_reason", event.target.value)} /></label>
        </details>
        <details className="company-form-section" open><summary>Documents</summary>
          {documents.map((row, index) => <div className="company-repeat-card" key={`${row.type}-${index}`}><div className="company-form-grid">
            <label className="company-form-field"><span>Document type</span><select value={row.type} onChange={(event) => setDocuments((current) => current.map((item, i) => i === index ? { ...item, type: event.target.value } : item))}>{["Passport", "Visa stamp", "I-94", "I-797 notice", "Pay stubs", "W-2", "Resume", "Degrees", "Transcripts", "Credential evaluation", "Experience letters", "SSN card", "Address proof"].map((type) => <option key={type}>{type}</option>)}</select></label>
            <label className="company-form-field"><span>Status</span><select value={row.status} onChange={(event) => setDocuments((current) => current.map((item, i) => i === index ? { ...item, status: event.target.value } : item))}>{["Needed", "Requested", "Received", "Verified", "Expired"].map((status) => <option key={status}>{status}</option>)}</select></label>
            <label className="company-form-field"><span>Expiry</span><input type="date" value={row.expiry ?? ""} onChange={(event) => setDocuments((current) => current.map((item, i) => i === index ? { ...item, expiry: event.target.value || null } : item))} /></label>
            <label className="company-form-field"><span>Remarks</span><input value={row.remarks ?? ""} onChange={(event) => setDocuments((current) => current.map((item, i) => i === index ? { ...item, remarks: event.target.value } : item))} /></label>
            <label className="company-form-field"><span>Upload file</span><span className="company-file-control"><Upload size={15} /><span>{row.file?.name ?? "Choose file"}<input type="file" accept=".pdf,.doc,.docx,.jpg,.jpeg,.png" onChange={(event) => { const file = event.target.files?.[0]; if (file) void uploadDocumentForRow(index, file); }} /></span></span></label>
          </div><button type="button" className="text-button" onClick={() => setDocuments((current) => current.filter((_, i) => i !== index))}>Remove document</button></div>)}
          {errors.documents && <small className="field-error">{errors.documents}</small>}
          <button type="button" className="secondary-button company-add-row" onClick={() => setDocuments((current) => [...current, { type: "Passport", file: null, status: "Needed", expiry: null, verified_by: null, remarks: null }])}><Plus size={14} />Add document</button>
        </details>
        <details className="company-form-section"><summary>Costs</summary>
          {costs.map((row, index) => <div className="company-repeat-card" key={`${row.type}-${index}`}><div className="company-form-grid">
            <label className="company-form-field"><span>Cost type</span><select value={row.type} onChange={(event) => setCosts((current) => current.map((item, i) => i === index ? { ...item, type: event.target.value } : item))}>{["Filing", "Legal", "Premium", "Other"].map((type) => <option key={type}>{type}</option>)}</select></label>
            <label className="company-form-field"><span>Amount</span><input type="number" min="0" step="0.01" value={row.amount} onChange={(event) => setCosts((current) => current.map((item, i) => i === index ? { ...item, amount: Number(event.target.value) } : item))} /></label>
            <label className="company-form-field"><span>Paid by</span><input value={row.paid_by ?? ""} onChange={(event) => setCosts((current) => current.map((item, i) => i === index ? { ...item, paid_by: event.target.value || null } : item))} /></label>
            <label className="company-form-field"><span>Paid date</span><input type="date" value={row.paid_date ?? ""} onChange={(event) => setCosts((current) => current.map((item, i) => i === index ? { ...item, paid_date: event.target.value || null } : item))} /></label>
          </div><button type="button" className="text-button" onClick={() => setCosts((current) => current.filter((_, i) => i !== index))}>Remove cost</button></div>)}
          <button type="button" className="secondary-button company-add-row" onClick={() => setCosts((current) => [...current, { type: "Filing", amount: 0, paid_by: null, paid_date: null }])}><Plus size={14} />Add cost</button>
        </details>
        <CustomFieldsSection
          formConfig={formConfig}
          userRole="admin"
          masterData={masterData}
          values={customFields}
          errors={errors}
          onChange={(key, value) => setCustomFields((current) => ({ ...current, [key]: value }))}
        />
        {saveError && <p className="auth-form-error" role="alert">{saveError}</p>}
        <footer className="company-form-actions"><button type="button" className="secondary-button" onClick={onCancel}>Cancel</button><span />
          <button type="submit" value="draft" formNoValidate className="secondary-button" disabled={isSaving}>{isSaving && <LoaderCircle className="spin" size={15} />}Save draft</button>
          <button type="submit" value="save" className="primary-button" disabled={isSaving}>{isSaving && <LoaderCircle className="spin" size={15} />}Save case</button>
        </footer>
      </form>
    </section>
  </div>;
}
