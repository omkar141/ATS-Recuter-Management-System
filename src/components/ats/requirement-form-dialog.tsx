"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { LoaderCircle, Plus, Upload, X } from "lucide-react";
import { ApiError, downloadDocument, getCompany, getMasterData, getRequirementLookups, uploadDocument } from "@/lib/ats-api";
import type { CustomFieldValues, FormConfig, MasterDataOption, RecordFile, RequirementRecord, RequirementRecruiter } from "@/lib/ats-data";
import type { WorkspaceUser } from "@/components/ats/workspace-sidebar";
import { fieldLabel, fieldRule, isFieldHidden, isFieldReadOnly, isFieldRequired } from "@/lib/form-config-utils";
import { PillMultiSelect, SearchableMultiSelect, SearchableSelect, ToggleSwitch } from "@/components/ui/smart-controls";
import { CustomFieldsSection } from "@/components/ats/custom-fields-section";

const fieldKeys = [
  "client_id", "end_client_id", "vendor_id", "contact_id", "client_ref", "source", "received_on",
  "title", "domain", "jd_html", "jd_file", "must_skills", "nice_skills", "min_exp", "max_exp",
  "education", "certifications", "city", "state", "work_mode", "local_only", "engagement_types",
  "duration_months", "extension_possible", "start_date", "openings", "priority", "deadline_at",
  "max_submissions", "bill_rate_min", "bill_rate_max", "pay_rate_cap", "salary_min", "salary_max",
  "ot_rate", "visa_allowed", "clearance", "interview_rounds", "interview_mode", "bg_check",
  "drug_test", "owner_id", "status",
] as const;

type RequirementData = Record<string, unknown>;

const multiOptions: Record<string, string[]> = {
  engagement_types: ["W2", "C2C", "C2H", "FTE"],
};

const staticOptions: Record<string, string[]> = {
  source: ["Email", "VMS", "Portal", "Call"],
  work_mode: ["Remote", "Hybrid", "Onsite"],
  priority: ["Low", "Medium", "High", "Urgent"],
  interview_mode: ["Phone", "Video", "Onsite", "Panel"],
  status: ["Draft", "Active", "On Hold", "Filled", "Closed", "Lost"],
};

function initialData(record?: RequirementRecord): RequirementData {
  const data: RequirementData = {};
  const recordValues = Object.fromEntries(Object.entries(record ?? {}));
  for (const key of fieldKeys) {
    const value = recordValues[key] ?? "";
    data[key] = ["received_on", "start_date"].includes(key) && typeof value === "string" ? value.slice(0, 10) : value;
  }
  data.jd_file = record?.jd_file ?? null;
  for (const key of ["must_skills", "nice_skills", "certifications", "engagement_types", "visa_allowed"]) {
    data[key] = recordValues[key] ?? [];
  }
  data.local_only = record?.local_only ?? false;
  data.openings = record?.openings ?? 1;
  data.extension_possible = record?.extension_possible ?? null;
  data.bg_check = record?.bg_check ?? null;
  data.drug_test = record?.drug_test ?? null;
  data.owner_id = record?.owner_id ?? "";
  data.status = record?.status ?? "Active";
  data.deadline_at = typeof record?.deadline_at === "string" ? record.deadline_at.slice(0, 16) : "";
  return data;
}

function asText(value: unknown) {
  return typeof value === "string" || typeof value === "number" ? String(value) : "";
}

function asList(value: unknown) {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

function Field({ label, required, error, children }: { label: string; required?: boolean; error?: string; children: ReactNode }) {
  return <label className="company-form-field">
    <span>{label}{required && <> <b>*</b></>}</span>
    {children}
    {error && <small className="field-error" role="alert">{error}</small>}
  </label>;
}

export function RequirementFormDialog({
  initialRecord,
  user,
  formConfig,
  onCancel,
  onSave,
  onSaved,
}: {
  initialRecord?: RequirementRecord;
  user: WorkspaceUser;
  formConfig?: FormConfig;
  onCancel: () => void;
  onSave: (input: { data: RequirementData; recruiters: RequirementRecruiter[]; draft: boolean; version?: number; custom_fields?: CustomFieldValues }) => Promise<RequirementRecord>;
  onSaved: (record: RequirementRecord) => void;
}) {
  const [data, setData] = useState<RequirementData>(() => initialData(initialRecord));
  const [customFields, setCustomFields] = useState<CustomFieldValues>(() => ({ ...(initialRecord?.custom_fields ?? {}) }));
  const [recruiters, setRecruiters] = useState<RequirementRecruiter[]>(() => initialRecord?.recruiters ?? []);
  const [companies, setCompanies] = useState<Array<{ id: string; name: string; dba: string | null; entity_type: "client" | "vendor" }>>([]);
  const [users, setUsers] = useState<Array<{ id: string; name: string; email: string }>>([]);
  const [contacts, setContacts] = useState<Array<{ id?: string; name?: string; email?: string }>>([]);
  const [masterData, setMasterData] = useState<Record<string, MasterDataOption[]>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saveError, setSaveError] = useState("");
  const [success, setSuccess] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const refs = useRef<Record<string, HTMLElement | null>>({});

  useEffect(() => {
    let active = true;
    Promise.all([getRequirementLookups(), getMasterData()])
      .then(([lookups, options]) => {
        if (!active) return;
        setCompanies(lookups.companies);
        setUsers(lookups.users);
        setMasterData(options);
        setData((current) => ({ ...current, owner_id: current.owner_id || user.id || "" }));
      })
      .catch((cause: unknown) => {
        if (active) setSaveError(cause instanceof Error ? cause.message : "Could not load requirement lookups.");
      });
    return () => { active = false; };
  }, [user.id]);

  useEffect(() => {
    const clientId = asText(data.client_id);
    if (!clientId) return;
    let active = true;
    getCompany(clientId)
      .then((company) => { if (active) setContacts(company.repeats.contacts); })
      .catch((cause: unknown) => {
        if (active) setSaveError(cause instanceof Error ? `Could not load client contacts: ${cause.message}` : "Could not load client contacts.");
      });
    return () => { active = false; };
  }, [data.client_id]);

  function setValue(key: string, value: unknown) {
    setData((current) => ({ ...current, [key]: value }));
    if (key === "client_id") {
      setContacts([]);
      setData((current) => ({ ...current, contact_id: null }));
    }
    setErrors((current) => {
      if (!current[key]) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  }

  function field(key: string, label: string, options: { required?: boolean; type?: string; maxLength?: number; listKey?: string } = {}) {
    const rule = fieldRule(formConfig, key);
    if (isFieldHidden(rule, user.role, Boolean(formConfig))) return null;
    const readOnly = isFieldReadOnly(rule, user.role);
    const req = isFieldRequired(rule, options.required ?? false);
    const list = options.listKey ? (masterData[options.listKey] ?? []).map((opt) => ({ value: opt.value, label: opt.label })) : [];
    const isSelect = Boolean(staticOptions[key]);

    if (options.listKey && !isSelect) {
      return <Field key={key} label={fieldLabel(rule, label)} required={req} error={errors[key]}>
        <div ref={(element) => { refs.current[key] = element; }}>
          <SearchableSelect
            options={list}
            value={asText(data[key])}
            placeholder={rule?.placeholder || `Select ${fieldLabel(rule, label).toLowerCase()}…`}
            disabled={readOnly}
            allowCustom
            invalid={Boolean(errors[key])}
            onChange={(next) => setValue(key, next)}
          />
        </div>
      </Field>;
    }

    const control = isSelect
      ? <select
        ref={(element) => { refs.current[key] = element; }}
        value={asText(data[key])}
        required={req}
        disabled={readOnly}
        onChange={(event) => setValue(key, event.target.value)}
        aria-invalid={Boolean(errors[key])}
      >
        <option value="">Select…</option>
        {staticOptions[key].map((value) => <option key={value} value={value}>{value}</option>)}
      </select>
      : <input
        ref={(element) => { refs.current[key] = element; }}
        type={options.type === "search" ? "text" : (options.type ?? "text")}
        minLength={rule?.minLength ?? undefined}
        maxLength={rule?.maxLength ?? options.maxLength}
        placeholder={rule?.placeholder || undefined}
        value={asText(data[key])}
        required={req}
        disabled={readOnly}
        min={options.type === "number" ? 0 : undefined}
        step={options.type === "number" ? "any" : undefined}
        onChange={(event) => setValue(key, options.type === "number" ? (event.target.value ? Number(event.target.value) : null) : event.target.value)}
        aria-invalid={Boolean(errors[key])}
      />;
    return <Field key={key} label={fieldLabel(rule, label)} required={req} error={errors[key]}>
      {control}
      {rule && !rule.allowSpecialChars && ["text", "textarea"].includes(rule.type) && <small className="field-rule-badge">No special chars</small>}
      {rule?.helpText && <small className="company-help">{rule.helpText}</small>}
    </Field>;
  }

  function relationField(key: "client_id" | "end_client_id" | "vendor_id", label: string, required = false) {
    const type = key === "vendor_id" ? "vendor" : "client";
    return <Field key={key} label={label} required={required} error={errors[key]}>
      <select ref={(element) => { refs.current[key] = element; }} value={asText(data[key])} required={required} onChange={(event) => setValue(key, event.target.value || null)} aria-invalid={Boolean(errors[key])}>
        <option value="">Select {type}…</option>
        {companies.filter((company) => company.entity_type === type).map((company) => <option key={company.id} value={company.id}>{company.name}{company.dba ? ` (${company.dba})` : ""}</option>)}
      </select>
    </Field>;
  }

  function contactField() {
    return <Field label="Client contact" error={errors.contact_id}>
      <select ref={(element) => { refs.current.contact_id = element; }} value={asText(data.contact_id)} onChange={(event) => setValue("contact_id", event.target.value || null)} aria-invalid={Boolean(errors.contact_id)}>
        <option value="">Select contact…</option>
        {contacts.map((contact, index) => <option key={contact.id ?? index} value={contact.id}>{contact.name}{contact.email ? ` · ${contact.email}` : ""}</option>)}
      </select>
    </Field>;
  }

  function multiChoice(key: string, label: string, required = false, masterKey?: string) {
    const rule = fieldRule(formConfig, key);
    if (isFieldHidden(rule, user.role, Boolean(formConfig))) return null;
    const readOnly = isFieldReadOnly(rule, user.role);
    const req = isFieldRequired(rule, required);
    const selected = asList(data[key]);
    const opts = (multiOptions[key]
      ? multiOptions[key].map((value) => ({ value, label: value }))
      : masterKey
        ? (masterData[masterKey] ?? []).map((option) => ({ value: option.value, label: option.label }))
        : []);
    return <div className="company-choice-field" ref={(element) => { refs.current[key] = element; }}>
      <span className="choice-field-label">{fieldLabel(rule, label)}{req && <> <b>*</b></>}</span>
      {key === "engagement_types" ? (
        <PillMultiSelect options={opts} value={selected} disabled={readOnly} onChange={(next) => setValue(key, next)} />
      ) : (
        <SearchableMultiSelect
          options={opts}
          value={selected}
          disabled={readOnly}
          placeholder={`Select ${fieldLabel(rule, label).toLowerCase()}…`}
          invalid={Boolean(errors[key])}
          onChange={(next) => setValue(key, next)}
        />
      )}
      {errors[key] && <small className="field-error" role="alert">{errors[key]}</small>}
    </div>;
  }

  function booleanField(key: string, label: string, required = false) {
    const rule = fieldRule(formConfig, key);
    if (isFieldHidden(rule, user.role, Boolean(formConfig))) return null;
    return <div className="company-form-field" key={key} ref={(element) => { refs.current[key] = element; }}>
      <ToggleSwitch
        label={`${fieldLabel(rule, label)}${isFieldRequired(rule, required) ? " *" : ""}`}
        checked={data[key] === true}
        disabled={isFieldReadOnly(rule, user.role)}
        onChange={(next) => setValue(key, next)}
      />
      {errors[key] && <small className="field-error" role="alert">{errors[key]}</small>}
    </div>;
  }

  async function uploadJobDescription(file: File | undefined) {
    if (!file) return;
    setSaveError("");
    setUploadProgress(0);
    try {
      const uploaded = await uploadDocument(file, setUploadProgress);
      setValue("jd_file", uploaded);
    } catch (cause) {
      setSaveError(cause instanceof Error ? cause.message : "Could not upload the job description.");
    } finally {
      setUploadProgress(null);
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const mode = submitter instanceof HTMLButtonElement ? submitter.value : "save";
    const draft = mode === "draft";
    setIsSaving(true);
    setErrors({});
    setSaveError("");
    setSuccess("");
    try {
      const saved = await onSave({ data, recruiters, draft, custom_fields: customFields, ...(initialRecord ? { version: initialRecord.version } : {}) });
      if (mode === "another" && !initialRecord) {
        setData(initialData());
        setCustomFields({});
        setRecruiters([]);
        setSuccess("Requirement saved. Add another requirement.");
      } else {
        onSaved(saved);
      }
    } catch (cause) {
      if (cause instanceof ApiError) {
        setSaveError(cause.message);
        if (cause.fieldErrors) {
          setErrors(cause.fieldErrors);
          const first = Object.keys(cause.fieldErrors)[0].split(".")[0];
          window.requestAnimationFrame(() => refs.current[first]?.scrollIntoView({ behavior: "smooth", block: "center" }));
        }
      } else {
        setSaveError(cause instanceof Error ? cause.message : "Could not save this requirement.");
      }
    } finally {
      setIsSaving(false);
    }
  }

  function changeRecruiter(index: number, key: keyof RequirementRecruiter, value: string | number) {
    setRecruiters((current) => current.map((row, rowIndex) => rowIndex === index ? { ...row, [key]: value } : row));
    const errorKey = `recruiters.${index}.${key}`;
    setErrors((current) => {
      if (!current[errorKey]) return current;
      const next = { ...current };
      delete next[errorKey];
      return next;
    });
  }

  return <div className="modal-backdrop company-form-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !isSaving) onCancel(); }}>
    <section className="company-form-dialog" role="dialog" aria-modal="true" aria-labelledby="requirement-form-heading">
      <header className="company-form-header">
        <div><h2 id="requirement-form-heading">{initialRecord ? "Edit requirement" : "Add requirement"}</h2><p>Capture the client opening, terms, screening, and assigned team.</p></div>
        <button type="button" className="icon-button" onClick={onCancel} disabled={isSaving} aria-label="Close form"><X size={19} /></button>
      </header>
      <form className="company-form-body" onSubmit={save}>
        <details className="company-form-section" open><summary>Client <span>Account and source</span></summary><div className="company-form-grid">
          {relationField("client_id", "Client", true)}{relationField("end_client_id", "End client")}{relationField("vendor_id", "Vendor")}{contactField()}
          {field("client_ref", "Client job ID", { maxLength: 100 })}{field("source", "Source", { type: "search" })}{field("received_on", "Received on", { type: "date" })}
        </div></details>
        <details className="company-form-section" open><summary>Job <span>Description and qualifications</span></summary><div className="company-form-grid">
          {field("title", "Job title", { required: true, maxLength: 200 })}{field("domain", "Domain", { maxLength: 150 })}
          {field("min_exp", "Minimum experience (years)", { type: "number" })}{field("max_exp", "Maximum experience (years)", { type: "number" })}
          {field("education", "Education", { maxLength: 200 })}
        </div>
          <Field label="Certifications"><input value={asList(data.certifications).join(", ")} onChange={(event) => setValue("certifications", event.target.value.split(",").map((value) => value.trim()).filter(Boolean))} placeholder="Separate values with commas" /></Field>
          <Field label="Job description"><textarea ref={(element) => { refs.current.jd_html = element; }} value={asText(data.jd_html)} onChange={(event) => setValue("jd_html", event.target.value)} aria-invalid={Boolean(errors.jd_html)} /></Field>
          <div className="company-form-grid">{multiChoice("must_skills", "Must-have skills", false, "skills")}{multiChoice("nice_skills", "Nice-to-have skills", false, "skills")}</div>
          <Field label="Job description file" error={errors.jd_file}>
            {typeof data.jd_file === "object" && data.jd_file !== null && "id" in data.jd_file
              ? <div className="company-attached-file"><span>{(data.jd_file as RecordFile).name}</span><button type="button" className="text-button" onClick={() => void downloadDocument((data.jd_file as RecordFile).id).then((blob) => { const url = URL.createObjectURL(blob); window.open(url, "_blank", "noopener,noreferrer"); window.setTimeout(() => URL.revokeObjectURL(url), 60_000); }).catch((cause: unknown) => setSaveError(cause instanceof Error ? cause.message : "Could not preview the file."))}>Preview</button><button type="button" className="text-button" onClick={() => setValue("jd_file", null)}>Remove</button></div>
              : null}
            <span className="company-file-control"><Upload size={15} /><span>Upload PDF, DOC, DOCX, JPG, or PNG<input type="file" accept=".pdf,.doc,.docx,.jpg,.jpeg,.png" onChange={(event) => void uploadJobDescription(event.target.files?.[0])} /></span></span>
            {uploadProgress !== null && <progress className="company-upload-progress" value={uploadProgress} max={100}>{uploadProgress}%</progress>}
          </Field>
        </details>
        <details className="company-form-section" open><summary>Location and terms <span>Work setup, schedule, and openings</span></summary><div className="company-form-grid">
          {field("city", "City", { maxLength: 100 })}{field("state", "State", { listKey: "us_state" })}
          {field("work_mode", "Work mode", { required: true })}{booleanField("local_only", "Local candidates only")}
          {multiChoice("engagement_types", "Engagement types", true)}
          {field("duration_months", "Duration (months)", { type: "number" })}{booleanField("extension_possible", "Extension possible")}
          {field("start_date", "Start date", { type: "date" })}{field("openings", "Openings", { required: true, type: "number" })}
          {field("priority", "Priority")}{field("deadline_at", "Deadline", { type: "datetime-local" })}{field("max_submissions", "Maximum submissions", { type: "number" })}
        </div></details>
        <details className="company-form-section" open><summary>Rates and screening <span>Budget, compliance, and interview process</span></summary><div className="company-form-grid">
          {field("bill_rate_min", "Minimum bill rate (USD)", { type: "number" })}{field("bill_rate_max", "Maximum bill rate (USD)", { type: "number" })}
          {field("pay_rate_cap", "Pay rate cap (USD)", { type: "number" })}{field("salary_min", "Minimum salary (USD)", { type: "number" })}
          {field("salary_max", "Maximum salary (USD)", { type: "number" })}{field("ot_rate", "Overtime rate (USD)", { type: "number" })}
          {field("clearance", "Clearance", { maxLength: 100 })}{field("interview_rounds", "Interview rounds", { type: "number" })}
          {field("interview_mode", "Interview mode")}{multiChoice("visa_allowed", "Visa allowed", false, "visa_type")}
          {booleanField("bg_check", "Background check required")}{booleanField("drug_test", "Drug test required")}
        </div></details>
        <details className="company-form-section" open><summary>Assignment and status <span>Ownership and recruiter credit</span></summary><div className="company-form-grid">
          <Field label="Owner" required error={errors.owner_id}><select ref={(element) => { refs.current.owner_id = element; }} value={asText(data.owner_id)} required onChange={(event) => setValue("owner_id", event.target.value)}><option value="">Select owner…</option>{users.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.email}</option>)}</select></Field>
          {field("status", "Status", { required: true })}
        </div>
          <div className="company-repeat-list">
            {recruiters.map((row, index) => <div className="company-repeat-card" key={`${row.user_id}-${index}`}>
              <div className="company-repeat-heading"><strong>Recruiter {index + 1}</strong><button type="button" className="icon-button" aria-label={`Remove recruiter ${index + 1}`} onClick={() => setRecruiters((current) => current.filter((_, rowIndex) => rowIndex !== index))}><X size={16} /></button></div>
              <div className="company-form-grid">
                <Field label="Recruiter" required error={errors[`recruiters.${index}.user_id`]}><select ref={(element) => { refs.current[`recruiters.${index}.user_id`] = element; }} value={row.user_id} required onChange={(event) => changeRecruiter(index, "user_id", event.target.value)}><option value="">Select recruiter…</option>{users.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.email}</option>)}</select></Field>
                <Field label="Role" required error={errors[`recruiters.${index}.role`]}><input ref={(element) => { refs.current[`recruiters.${index}.role`] = element; }} value={row.role} required maxLength={80} onChange={(event) => changeRecruiter(index, "role", event.target.value)} /></Field>
                <Field label="Credit (%)" required error={errors[`recruiters.${index}.credit_pct`]}><input ref={(element) => { refs.current[`recruiters.${index}.credit_pct`] = element; }} type="number" min={0} max={100} step="0.01" value={row.credit_pct} required onChange={(event) => changeRecruiter(index, "credit_pct", event.target.value ? Number(event.target.value) : 0)} /></Field>
              </div>
            </div>)}
            <div className="company-repeat-heading"><span>Recruiter credit total</span><strong>{recruiters.reduce((sum, item) => sum + item.credit_pct, 0).toFixed(2)}%</strong></div>
            {errors.recruiters && <small className="field-error" role="alert">{errors.recruiters}</small>}
            <button type="button" className="secondary-button company-add-row" onClick={() => setRecruiters((current) => [...current, { user_id: "", role: "", credit_pct: 0 }])}><Plus size={14} />Add recruiter</button>
          </div>
        </details>
        <CustomFieldsSection
          formConfig={formConfig}
          userRole={user.role}
          masterData={masterData}
          values={customFields}
          errors={errors}
          onChange={(key, value) => setCustomFields((current) => ({ ...current, [key]: value }))}
        />
        {success && <p className="company-form-success" role="status">{success}</p>}
        {saveError && <p className="auth-form-error" role="alert">{saveError}</p>}
        <footer className="company-form-actions">
          <button type="button" className="secondary-button" onClick={onCancel} disabled={isSaving}>Cancel</button><span />
          <button type="submit" value="draft" formNoValidate className="secondary-button" disabled={isSaving}>{isSaving && <LoaderCircle className="spin" size={15} />}Save draft</button>
          {!initialRecord && <button type="submit" value="another" className="secondary-button" disabled={isSaving}>Save and add another</button>}
          <button type="submit" value="save" className="primary-button" disabled={isSaving}>{isSaving && <LoaderCircle className="spin" size={15} />}Save</button>
        </footer>
      </form>
    </section>
  </div>;
}
