"use client";

import { useEffect, useState, type FormEvent } from "react";
import { LoaderCircle, Upload, X } from "lucide-react";
import { ApiError, getMasterData, getSubmissionLookups, uploadDocument } from "@/lib/ats-api";
import type { CustomFieldValues, FormConfig, MasterDataOption, RecordFile, SubmissionRecord } from "@/lib/ats-data";
import { fieldLabel, fieldRule, isFieldHidden, isFieldReadOnly, isFieldRequired } from "@/lib/form-config-utils";
import { ToggleSwitch } from "@/components/ui/smart-controls";
import { CustomFieldsSection } from "@/components/ats/custom-fields-section";

type SubmissionData = Record<string, unknown>;

const initialValues: SubmissionData = {
  candidate_id: "", requirement_id: "", work_auth: "", location: "", relocation: "",
  total_exp: "", availability: "", engagement_type: "", bill_rate: "", pay_rate: "",
  burden: "", vendor_fee: "", resume_file: null, skill_matrix: [], cover_note: "",
  attachments: [], rtr_status: "Pending", rtr_at: "", rtr_file: null, consent_given: null,
  tech_rating: "", comm_rating: "", screening_notes: "", client_contact_id: "",
  submit_mode: "", submitted_at: "", stage: "Draft", approved_by: "", reason_code: "",
  next_follow_up: "",
};

function formValues(record?: SubmissionRecord): SubmissionData {
  if (!record) return { ...initialValues };
  const values = { ...initialValues };
  for (const key of Object.keys(initialValues)) {
    const value = record[key as keyof SubmissionRecord];
    values[key] = typeof value === "string" && ["rtr_at", "submitted_at", "next_follow_up"].includes(key)
      ? value.slice(0, 16)
      : value ?? initialValues[key];
  }
  return values;
}

function text(value: unknown) {
  return typeof value === "string" || typeof value === "number" ? String(value) : "";
}

export function SubmissionFormDialog({
  initialRecord,
  userRole = "user",
  formConfig,
  onCancel,
  onSave,
  onSaved,
}: {
  initialRecord?: SubmissionRecord;
  userRole?: string;
  formConfig?: FormConfig;
  onCancel: () => void;
  onSave: (input: { data: SubmissionData; draft: boolean; version?: number; custom_fields?: CustomFieldValues }) => Promise<SubmissionRecord>;
  onSaved: (record: SubmissionRecord) => void;
}) {
  const [data, setData] = useState<SubmissionData>(() => formValues(initialRecord));
  const [customFields, setCustomFields] = useState<CustomFieldValues>(() => ({ ...(initialRecord?.custom_fields ?? {}) }));
  const [masterData, setMasterData] = useState<Record<string, MasterDataOption[]>>({});
  const [lookups, setLookups] = useState<Awaited<ReturnType<typeof getSubmissionLookups>> | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saveError, setSaveError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([getSubmissionLookups(), getMasterData()])
      .then(([result, options]) => { if (active) { setLookups(result); setMasterData(options); } })
      .catch((cause: unknown) => { if (active) setSaveError(cause instanceof Error ? cause.message : "Could not load submission lookups."); });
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

  async function uploadResume(file?: File) {
    if (!file) return;
    setUploading(true);
    setSaveError("");
    try {
      setValue("resume_file", await uploadDocument(file));
    } catch (cause) {
      setSaveError(cause instanceof Error ? cause.message : "Could not upload the resume.");
    } finally {
      setUploading(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const draft = submitter instanceof HTMLButtonElement && submitter.value === "draft";
    setIsSaving(true);
    setErrors({});
    setSaveError("");
    try {
      const saved = await onSave({ data, draft, custom_fields: customFields, ...(initialRecord ? { version: initialRecord.version } : {}) });
      onSaved(saved);
    } catch (cause) {
      if (cause instanceof ApiError) {
        setSaveError(cause.message);
        setErrors(cause.fieldErrors ?? {});
      } else setSaveError(cause instanceof Error ? cause.message : "Could not save this submission.");
    } finally {
      setIsSaving(false);
    }
  }

  const clientId = lookups?.requirements.find((item) => item.id === data.requirement_id)?.client_id;
  const contactOptions = lookups?.contacts.filter((item) => item.company_id === clientId) ?? [];
  const resumeFile = data.resume_file !== null && typeof data.resume_file === "object" && "name" in data.resume_file
    ? data.resume_file as RecordFile
    : null;
  const textField = (key: string, label: string, type = "text") => {
    const rule = fieldRule(formConfig, key);
    if (isFieldHidden(rule, userRole, Boolean(formConfig))) return null;
    return <label className="company-form-field" key={key}>
      <span>{fieldLabel(rule, label)}{isFieldRequired(rule, false) && <> <b>*</b></>}</span>
      <input type={type} disabled={isFieldReadOnly(rule, userRole)} value={text(data[key])} placeholder={rule?.placeholder || undefined} onChange={(event) => setValue(key, type === "number" ? event.target.value ? Number(event.target.value) : null : event.target.value)} />
      {errors[key] && <small className="field-error" role="alert">{errors[key]}</small>}
    </label>;
  };
  const selectField = (key: string, label: string, options: string[], required = false) => {
    const rule = fieldRule(formConfig, key);
    if (isFieldHidden(rule, userRole, Boolean(formConfig))) return null;
    const req = isFieldRequired(rule, required);
    return <label className="company-form-field" key={key}>
      <span>{fieldLabel(rule, label)}{req && <> <b>*</b></>}</span>
      <select required={req} disabled={isFieldReadOnly(rule, userRole)} value={text(data[key])} onChange={(event) => setValue(key, event.target.value)}>
        <option value="">Select…</option>{options.map((option) => <option key={option}>{option}</option>)}
      </select>
      {errors[key] && <small className="field-error" role="alert">{errors[key]}</small>}
    </label>;
  };

  return <div className="modal-backdrop company-form-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !isSaving) onCancel(); }}>
    <section className="company-form-dialog" role="dialog" aria-modal="true" aria-labelledby="submission-form-heading">
      <header className="company-form-header">
        <div><h2 id="submission-form-heading">{initialRecord ? "Edit submission" : "Add submission"}</h2><p>Link a candidate to an active requirement and record the submission package and consent.</p></div>
        <button type="button" className="icon-button" onClick={onCancel} disabled={isSaving} aria-label="Close form"><X size={19} /></button>
      </header>
      <form className="company-form-body" onSubmit={submit}>
        <details className="company-form-section" open><summary>Link and candidate snapshot</summary><div className="company-form-grid">
          <label className="company-form-field"><span>Candidate <b>*</b></span><select required value={text(data.candidate_id)} onChange={(event) => {
            const candidate = lookups?.candidates.find((item) => item.id === event.target.value);
            setData((current) => ({ ...current, candidate_id: event.target.value, work_auth: candidate?.work_auth ?? "", location: [candidate?.city, candidate?.state].filter(Boolean).join(", "), relocation: candidate?.relocation ?? "", total_exp: candidate?.total_exp ?? "", availability: candidate?.availability ?? "", resume_file: candidate?.resume_file ?? null }));
          }}><option value="">Select candidate…</option>{lookups?.candidates.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select>{errors.candidate_id && <small className="field-error">{errors.candidate_id}</small>}</label>
          <label className="company-form-field"><span>Requirement <b>*</b></span><select required value={text(data.requirement_id)} onChange={(event) => setValue("requirement_id", event.target.value)}><option value="">Select requirement…</option>{lookups?.requirements.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select>{errors.requirement_id && <small className="field-error">{errors.requirement_id}</small>}</label>
          {textField("work_auth", "Work authorization")}{textField("location", "Location")}{textField("relocation", "Relocation preference")}
          {textField("total_exp", "Total experience (years)", "number")}{textField("availability", "Availability")}
        </div></details>
        <details className="company-form-section" open><summary>Rates and package</summary><div className="company-form-grid">
          {selectField("engagement_type", "Engagement type", ["W2", "C2C", "C2H", "FTE"], true)}
          {textField("bill_rate", "Bill rate", "number")}{textField("pay_rate", "Pay rate", "number")}
          {textField("burden", "Burden", "number")}{textField("vendor_fee", "Vendor fee", "number")}
          <label className="company-form-field"><span>Margin (bill rate minus pay rate)</span><input readOnly value={data.bill_rate != null && data.pay_rate != null ? (Number(data.bill_rate) - Number(data.pay_rate)).toFixed(2) : ""} /></label>
          <label className="company-form-field"><span>Resume <b>*</b></span>
            {resumeFile && <span>{resumeFile.name}</span>}
            <span className="company-file-control"><Upload size={15} /><span>Upload resume PDF, DOC, or DOCX<input type="file" accept=".pdf,.doc,.docx" onChange={(event) => void uploadResume(event.target.files?.[0])} /></span></span>
            {errors.resume_file && <small className="field-error">{errors.resume_file}</small>}
          </label>
        </div>
          <label className="company-form-field"><span>Cover note</span><textarea value={text(data.cover_note)} maxLength={20000} onChange={(event) => setValue("cover_note", event.target.value)} /></label>
        </details>
        <details className="company-form-section" open><summary>Consent, screening, and sending</summary><div className="company-form-grid">
          {selectField("rtr_status", "Right to represent", ["Pending", "Sent", "Signed"])}
          {textField("rtr_at", "RTR date", "datetime-local")}
          {selectField("submit_mode", "Submission method", ["Email", "VMS", "Portal"])}
          <label className="company-form-field"><span>Client contact <b>*</b></span><select required value={text(data.client_contact_id)} onChange={(event) => setValue("client_contact_id", event.target.value)}><option value="">Select contact…</option>{contactOptions.map((item) => <option key={item.id} value={item.id}>{item.name}{item.email ? ` · ${item.email}` : ""}</option>)}</select>{errors.client_contact_id && <small className="field-error">{errors.client_contact_id}</small>}</label>
          <div className="company-form-field">
            <ToggleSwitch label={fieldLabel(fieldRule(formConfig, "consent_given"), "Consent given")} checked={data.consent_given === true} onChange={(next) => setValue("consent_given", next)} />
          </div>
          {textField("tech_rating", "Technical rating (0–5)", "number")}{textField("comm_rating", "Communication rating (0–5)", "number")}
          {selectField("stage", "Workflow stage", ["Draft", "Pending Approval", "Approved", "Submitted", "Interviewing", "Rejected", "Withdrawn", "Placed"], true)}
          {textField("next_follow_up", "Next follow-up", "datetime-local")}
        </div>
          <label className="company-form-field"><span>Screening notes</span><textarea value={text(data.screening_notes)} maxLength={20000} onChange={(event) => setValue("screening_notes", event.target.value)} /></label>
        </details>
        <CustomFieldsSection
          formConfig={formConfig}
          userRole={userRole}
          masterData={masterData}
          values={customFields}
          errors={errors}
          onChange={(key, value) => setCustomFields((current) => ({ ...current, [key]: value }))}
        />
        {saveError && <p className="auth-form-error" role="alert">{saveError}</p>}
        <footer className="company-form-actions"><button type="button" className="secondary-button" onClick={onCancel} disabled={isSaving}>Cancel</button><span />
          <button type="submit" value="draft" formNoValidate className="secondary-button" disabled={isSaving || uploading}>{isSaving && <LoaderCircle className="spin" size={15} />}Save draft</button>
          <button type="submit" value="save" className="primary-button" disabled={isSaving || uploading}>{isSaving && <LoaderCircle className="spin" size={15} />}Save submission</button>
        </footer>
      </form>
    </section>
  </div>;
}
