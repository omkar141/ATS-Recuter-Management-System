"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { LoaderCircle, Plus, Upload, X } from "lucide-react";
import {
  ApiError,
  downloadDocument,
  getCompanies,
  getMasterData,
  uploadDocument,
  type UploadedFile,
} from "@/lib/ats-api";
import type {
  CompanyEntityType,
  CompanyRecord,
  CompanyRepeatRow,
  CustomFieldValues,
  FormConfig,
  MasterDataOption,
  RecordFile,
} from "@/lib/ats-data";
import { fieldLabel, fieldRule, isFieldHidden, isFieldReadOnly, isFieldRequired } from "@/lib/form-config-utils";
import { PillMultiSelect, SearchableMultiSelect, SearchableSelect, ToggleSwitch } from "@/components/ui/smart-controls";
import { CustomFieldsSection } from "@/components/ats/custom-fields-section";

type CompanyData = Record<string, unknown>;
type RepeatSection = keyof CompanyRecord["repeats"];
type SaveMode = "draft" | "save" | "another";

const formKeys = [
  "name", "dba", "type", "industry", "website", "tax_id", "parent_id", "owner_id",
  "address", "city", "state", "zip", "country", "payment_terms", "billing_email",
  "vms_name", "vms_fee_pct", "allowed_types", "visa_restrictions", "bg_check",
  "drug_test", "interview_process", "submission_format", "submission_limit",
  "conversion_terms", "vendor_type", "w9_file", "coi_file", "coi_expiry", "tier",
  "skills", "hotlist_opt_in", "status",
] as const;

const repeatDefaults: Record<RepeatSection, CompanyRepeatRow> = {
  locations: { address: "", city: "", state: "", zip: "", country: "" },
  contacts: { name: "", title: "", role: "", email: "", phone: "", extension: "", linkedin_url: "", primary_contact: false },
  contracts: { type: "", signed_date: "", expiry: "", file: null },
};

const listKeys: Record<string, string> = {
  type: "company_type",
  vendor_type: "vendor_type",
  payment_terms: "payment_terms",
  country: "country",
  state: "us_state",
  allowed_types: "engagement_type",
  visa_restrictions: "visa_type",
  status: "company_status",
  tier: "tier",
  skills: "skills",
  contract_type: "contract_type",
};

function textValue(value: unknown) {
  return typeof value === "string" || typeof value === "number" ? String(value) : "";
}

function stringList(value: unknown) {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

function Field({
  label,
  required = false,
  error,
  children,
}: {
  label: string;
  required?: boolean;
  error?: string;
  children: ReactNode;
}) {
  return <label className="company-form-field">
    <span>{label}{required && <> <b>*</b></>}</span>
    {children}
    {error && <small className="field-error" role="alert">{error}</small>}
  </label>;
}

function makeInitialData(record?: CompanyRecord): CompanyData {
  const data: CompanyData = {};
  for (const key of formKeys) data[key] = record?.[key] ?? "";
  data.tax_id = "";
  data.w9_file = record?.w9_file ?? null;
  data.coi_file = record?.coi_file ?? null;
  data.allowed_types = record?.allowed_types ?? [];
  data.visa_restrictions = record?.visa_restrictions ?? [];
  data.skills = record?.skills ?? [];
  for (const key of ["vms_fee_pct", "submission_limit", "tier"] as const) {
    const value: unknown = record?.[key];
    data[key] = value === null || value === undefined || value === "" ? "" : Number(value);
  }
  data.coi_expiry = record?.coi_expiry ?? "";
  const booleanValue = (value: unknown) => value === true || value === 1 || value === "1";
  data.hotlist_opt_in = booleanValue(record?.hotlist_opt_in);
  data.bg_check = booleanValue(record?.bg_check);
  data.drug_test = booleanValue(record?.drug_test);
  return data;
}

export function CompanyFormDialog({
  initialRecord,
  userName,
  userRole = "user",
  formConfig,
  onCancel,
  onSave,
  onSaved,
}: {
  initialRecord?: CompanyRecord;
  userName: string;
  userRole?: string;
  formConfig?: FormConfig;
  onCancel: () => void;
  onSave: (input: {
    entity_type: CompanyEntityType;
    data: CompanyData;
    repeats: CompanyRecord["repeats"];
    draft: boolean;
    version?: number;
    custom_fields?: CustomFieldValues;
  }) => Promise<CompanyRecord>;
  onSaved: (record: CompanyRecord) => void;
}) {
  const [entityType, setEntityType] = useState<CompanyEntityType>(initialRecord?.entity_type ?? "client");
  const [data, setData] = useState<CompanyData>(() => makeInitialData(initialRecord));
  const [customFields, setCustomFields] = useState<CustomFieldValues>(() => ({ ...(initialRecord?.custom_fields ?? {}) }));
  const [repeats, setRepeats] = useState<CompanyRecord["repeats"]>(() => ({
    locations: initialRecord?.repeats.locations ?? [],
    contacts: initialRecord?.repeats.contacts ?? [],
    contracts: initialRecord?.repeats.contracts ?? [],
  }));
  const [masterData, setMasterData] = useState<Record<string, MasterDataOption[]>>({});
  const [companies, setCompanies] = useState<Array<{ id: string; name: string; dba: string | null; entity_type: CompanyEntityType }>>([]);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saveError, setSaveError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [success, setSuccess] = useState("");
  const [uploadProgress, setUploadProgress] = useState<Record<string, number>>({});
  const fieldRefs = useRef<Record<string, HTMLElement | null>>({});

  useEffect(() => {
    let current = true;
    Promise.all([getMasterData(), getCompanies()])
      .then(([options, companyOptions]) => {
        if (current) {
          setMasterData(options);
          setCompanies(companyOptions);
        }
      })
      .catch((error: unknown) => {
        if (current) setSaveError(error instanceof Error ? `Could not load dropdown lists: ${error.message}` : "Could not load dropdown lists.");
      });
    return () => { current = false; };
  }, []);

  function setValue(key: string, value: unknown) {
    setData((current) => ({ ...current, [key]: value }));
    setFieldErrors((current) => {
      if (!current[key]) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  }

  function setRepeatValue(section: RepeatSection, index: number, key: string, value: unknown) {
    setRepeats((current) => ({
      ...current,
      [section]: current[section].map((row, rowIndex) => rowIndex === index ? { ...row, [key]: value } : row),
    }));
    const errorKey = `repeats.${section}.${index}.${key}`;
    setFieldErrors((current) => {
      if (!current[errorKey]) return current;
      const next = { ...current };
      delete next[errorKey];
      return next;
    });
  }

  async function attachFile(file: File | undefined, fieldKey: string, update: (uploaded: UploadedFile) => void) {
    if (!file) return;
    setSaveError("");
    setUploadProgress((current) => ({ ...current, [fieldKey]: 0 }));
    try {
      const uploaded = await uploadDocument(file, (progress) => setUploadProgress((current) => ({ ...current, [fieldKey]: progress })));
      update(uploaded);
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "Could not upload this file.");
    } finally {
      setUploadProgress((current) => {
        const next = { ...current };
        delete next[fieldKey];
        return next;
      });
    }
  }

  async function previewFile(file: RecordFile) {
    const popup = window.open("", "_blank");
    try {
      const blob = await downloadDocument(file.id);
      const objectUrl = URL.createObjectURL(blob);
      if (popup) popup.location.href = objectUrl;
      else {
        const link = document.createElement("a");
        link.href = objectUrl;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.click();
      }
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
    } catch (error) {
      popup?.close();
      setSaveError(error instanceof Error ? error.message : "Could not open this file.");
    }
  }

  function renderSelectInput(field: string, label: string, required = false) {
    const rule = fieldRule(formConfig, field);
    if (isFieldHidden(rule, userRole, Boolean(formConfig))) return null;
    const readOnly = isFieldReadOnly(rule, userRole);
    const req = isFieldRequired(rule, required);
    const list = (masterData[listKeys[field]] ?? []).map((option) => ({ value: option.value, label: option.label }));
    return <Field key={field} label={fieldLabel(rule, label)} required={req} error={fieldErrors[field]}>
      <div ref={(element) => { fieldRefs.current[field] = element; }}>
        <SearchableSelect
          options={list}
          value={textValue(data[field])}
          placeholder={rule?.placeholder || `Select ${fieldLabel(rule, label).toLowerCase()}…`}
          disabled={readOnly}
          allowCustom
          invalid={Boolean(fieldErrors[field])}
          onChange={(next) => setValue(field, next)}
        />
      </div>
    </Field>;
  }

  function renderText(field: string, label: string, options: {
    required?: boolean;
    type?: string;
    maxLength?: number;
    inputMode?: "decimal" | "numeric" | "text" | "email" | "url" | "tel" | "search";
    placeholder?: string;
  } = {}) {
    const rule = fieldRule(formConfig, field);
    if (isFieldHidden(rule, userRole, Boolean(formConfig))) return null;
    const readOnly = isFieldReadOnly(rule, userRole);
    const req = isFieldRequired(rule, options.required ?? false);
    return <Field key={field} label={fieldLabel(rule, label)} required={req} error={fieldErrors[field]}>
      <input
        ref={(element) => { fieldRefs.current[field] = element; }}
        type={options.type ?? "text"}
        inputMode={options.inputMode}
        minLength={rule?.minLength ?? undefined}
        maxLength={rule?.maxLength ?? options.maxLength}
        placeholder={options.placeholder || rule?.placeholder || undefined}
        value={textValue(data[field])}
        required={req}
        disabled={readOnly}
        onChange={(event) => setValue(
          field,
          options.type === "number"
            ? event.target.value ? Number(event.target.value) : null
            : options.type === "date" && !event.target.value
              ? null
              : event.target.value,
        )}
        aria-invalid={Boolean(fieldErrors[field])}
      />
      {rule && !rule.allowSpecialChars && ["text", "textarea"].includes(rule.type) && <small className="field-rule-badge">No special chars</small>}
      {rule?.helpText && <small className="company-help">{rule.helpText}</small>}
    </Field>;
  }

  function renderParentAccount() {
    const rule = fieldRule(formConfig, "parent_id");
    if (isFieldHidden(rule, userRole, Boolean(formConfig))) return null;
    const opts = companies
      .filter((company) => company.id !== initialRecord?.id)
      .map((company) => ({ value: company.id, label: company.name, meta: company.entity_type }));
    return <Field label={fieldLabel(rule, "Parent account")}>
      <div ref={(element) => { fieldRefs.current.parent_id = element; }}>
        <SearchableSelect
          options={opts}
          value={textValue(data.parent_id)}
          placeholder="Search company name…"
          disabled={isFieldReadOnly(rule, userRole)}
          onChange={(next) => setValue("parent_id", next)}
        />
      </div>
    </Field>;
  }

  function renderMultiChoice(field: string, label: string, required = false) {
    const rule = fieldRule(formConfig, field);
    if (isFieldHidden(rule, userRole, Boolean(formConfig))) return null;
    const readOnly = isFieldReadOnly(rule, userRole);
    const req = isFieldRequired(rule, required);
    const selected = stringList(data[field]);
    const activeOptions = masterData[listKeys[field]] ?? [];
    const knownValues = new Set(activeOptions.map((option) => option.value));
    const list = [
      ...activeOptions.map((opt) => ({ value: opt.value, label: opt.label })),
      ...selected.filter((value) => !knownValues.has(value)).map((value) => ({ value, label: `${value} (inactive)` })),
    ];
    return <div className="company-choice-field" key={field} ref={(element) => { fieldRefs.current[field] = element; }}>
      <span className="choice-field-label">{fieldLabel(rule, label)}{req && <> <b>*</b></>}</span>
      {field === "allowed_types" ? (
        <PillMultiSelect
          options={list}
          value={selected}
          disabled={readOnly}
          emptyText="No values configured. Ask an administrator to add options."
          onChange={(next) => setValue(field, next)}
        />
      ) : (
        <SearchableMultiSelect
          options={list}
          value={selected}
          disabled={readOnly}
          placeholder={`Select ${fieldLabel(rule, label).toLowerCase()}…`}
          invalid={Boolean(fieldErrors[field])}
          onChange={(next) => setValue(field, next)}
        />
      )}
      {fieldErrors[field] && <small className="field-error" role="alert">{fieldErrors[field]}</small>}
    </div>;
  }

  function renderBoolean(field: string, label: string) {
    const rule = fieldRule(formConfig, field);
    if (isFieldHidden(rule, userRole, Boolean(formConfig))) return null;
    return <div className="company-form-field" key={field}>
      <ToggleSwitch
        label={fieldLabel(rule, label)}
        checked={data[field] === true}
        disabled={isFieldReadOnly(rule, userRole)}
        onChange={(next) => setValue(field, next)}
      />
      {fieldErrors[field] && <small className="field-error" role="alert">{fieldErrors[field]}</small>}
    </div>;
  }

  function renderFile(field: "w9_file" | "coi_file", label: string) {
    const file = data[field] as RecordFile | null;
    const progress = uploadProgress[field];
    return <Field key={field} label={label} error={fieldErrors[field]}>
      {file && <div className="company-attached-file"><span>{file.name}</span><button type="button" className="text-button" onClick={() => void previewFile(file)}>Preview</button><button type="button" className="text-button" onClick={() => setValue(field, null)}>Remove</button></div>}
      <span className="company-file-control"><Upload size={15} /><span>Choose PDF, DOC, DOCX, JPG, or PNG</span><input ref={(element) => { fieldRefs.current[field] = element; }} type="file" accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,image/jpeg,image/png" onChange={(event) => void attachFile(event.target.files?.[0], field, (uploaded) => setValue(field, uploaded))} /></span>
      {progress !== undefined && <progress className="company-upload-progress" value={progress} max={100}>{progress}%</progress>}
    </Field>;
  }

  function addRepeat(section: RepeatSection) {
    setRepeats((current) => ({ ...current, [section]: [...current[section], { ...repeatDefaults[section] }] }));
  }

  function renderRepeatField(section: RepeatSection, index: number, field: string, label: string, type = "text") {
    const errorKey = `repeats.${section}.${index}.${field}`;
    const row = repeats[section][index];
    if (field === "file" && section === "contracts") {
      const file = row.file ?? null;
      const uploadKey = errorKey;
      const progress = uploadProgress[uploadKey];
      return <Field key={field} label={label} required={!file} error={fieldErrors[errorKey]}>
        {file && <div className="company-attached-file"><span>{file.name}</span><button type="button" className="text-button" onClick={() => void previewFile(file)}>Preview</button><button type="button" className="text-button" onClick={() => setRepeatValue(section, index, field, null)}>Remove</button></div>}
        <span className="company-file-control"><Upload size={15} /><span>Upload contract file</span><input ref={(element) => { fieldRefs.current[errorKey] = element; }} type="file" required={!file} accept=".pdf,.doc,.docx,.jpg,.jpeg,.png" onChange={(event) => void attachFile(event.target.files?.[0], uploadKey, (uploaded) => setRepeatValue(section, index, field, uploaded))} /></span>
        {progress !== undefined && <progress className="company-upload-progress" value={progress} max={100}>{progress}%</progress>}
      </Field>;
    }
    if (field === "primary_contact") {
      return <div className="company-form-field" key={field}><ToggleSwitch label={label} checked={Boolean(row.primary_contact)} onChange={(next) => setRepeatValue(section, index, field, next)} />{fieldErrors[errorKey] && <small className="field-error" role="alert">{fieldErrors[errorKey]}</small>}</div>;
    }
    return <Field key={field} label={label} required={(section === "contacts" && ["name", "email"].includes(field)) || (section === "contracts" && field === "type")} error={fieldErrors[errorKey]}>
      <input
        ref={(element) => { fieldRefs.current[errorKey] = element; }}
        type={type}
        value={textValue(row[field as keyof CompanyRepeatRow])}
        required={(section === "contacts" && ["name", "email"].includes(field)) || (section === "contracts" && field === "type")}
        onChange={(event) => setRepeatValue(section, index, field, type === "date" && !event.target.value ? null : event.target.value)}
        aria-invalid={Boolean(fieldErrors[errorKey])}
      />
    </Field>;
  }

  function renderRepeatSection(section: RepeatSection, title: string, fields: Array<[string, string, string?]>) {
    return <details className="company-form-section" key={section} open ref={(element) => { fieldRefs.current[`repeats.${section}`] = element; }}>
      <summary>{title}<span>{repeats[section].length} saved</span></summary>
      <div className="company-repeat-list">
        {repeats[section].map((row, index) => <div className="company-repeat-card" key={row.id ?? `${section}-${index}`}>
          <div className="company-repeat-heading"><strong>{title.slice(0, -1)} {index + 1}</strong><button type="button" className="icon-button" aria-label={`Remove ${title.slice(0, -1)} ${index + 1}`} onClick={() => setRepeats((current) => ({ ...current, [section]: current[section].filter((_, rowIndex) => rowIndex !== index) }))}><X size={16} /></button></div>
          <div className="company-form-grid">{fields.map(([field, label, type]) => renderRepeatField(section, index, field, label, type))}</div>
        </div>)}
        <button type="button" className="secondary-button company-add-row" onClick={() => addRepeat(section)}><Plus size={14} />Add {title.slice(0, -1)}</button>
      </div>
    </details>;
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const mode: SaveMode = submitter instanceof HTMLButtonElement && submitter.value === "draft"
      ? "draft"
      : submitter instanceof HTMLButtonElement && submitter.value === "another"
        ? "another"
        : "save";
    setIsSaving(true);
    setFieldErrors({});
    setSaveError("");
    setSuccess("");
    try {
      const submittedData: CompanyData = { ...data, owner_id: initialRecord?.owner_id || undefined };
      for (const key of ["vms_fee_pct", "submission_limit", "tier", "coi_expiry", "website", "billing_email", "parent_id"] as const) {
        if (submittedData[key] === "") submittedData[key] = null;
      }
      if (initialRecord?.tax_id_configured && !textValue(data.tax_id)) submittedData.tax_id = initialRecord.tax_id;
      const saved = await onSave({
        entity_type: entityType,
        data: submittedData,
        repeats,
        draft: mode === "draft",
        custom_fields: customFields,
        ...(initialRecord ? { version: initialRecord.version } : {}),
      });
      if (mode === "another" && !initialRecord) {
        setData(makeInitialData());
        setCustomFields({});
        setRepeats({ locations: [], contacts: [], contracts: [] });
        setEntityType("client");
        setSuccess("Saved. You can add another company or vendor.");
      } else {
        onSaved(saved);
      }
    } catch (error) {
      if (error instanceof ApiError) {
        setSaveError(error.message);
        if (error.fieldErrors) {
          setFieldErrors(error.fieldErrors);
          const firstErrorKey = Object.keys(error.fieldErrors)[0];
          window.requestAnimationFrame(() => fieldRefs.current[firstErrorKey]?.scrollIntoView({ behavior: "smooth", block: "center" }));
        }
      } else {
        setSaveError(error instanceof Error ? error.message : "Could not save this company.");
      }
    } finally {
      setIsSaving(false);
    }
  }

  const isClient = entityType === "client";
  const normalizeAccountName = (value: string) => value.trim().toLocaleLowerCase();
  const accountNames = companies
    .filter((company) => company.id !== initialRecord?.id)
    .flatMap((company) => [company.name, company.dba])
    .filter((name): name is string => Boolean(name?.trim()))
    .map(normalizeAccountName);
  const hasDuplicateName = normalizeAccountName(textValue(data.name)).length > 0
    && accountNames.includes(normalizeAccountName(textValue(data.name)));
  const hasDuplicateDba = normalizeAccountName(textValue(data.dba)).length > 0
    && accountNames.includes(normalizeAccountName(textValue(data.dba)));

  return <div className="modal-backdrop company-form-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !isSaving) onCancel(); }}>
    <section className="company-form-dialog" role="dialog" aria-modal="true" aria-labelledby="company-form-heading">
      <header className="company-form-header">
        <div><h2 id="company-form-heading">{initialRecord ? "Edit" : "Add"} {entityType === "client" ? "Client" : "Vendor"}</h2><p>Complete the account profile and related records.</p></div>
        <button type="button" className="icon-button" onClick={onCancel} disabled={isSaving} aria-label="Close form"><X size={19} /></button>
      </header>
      <form className="company-form-body" onSubmit={submit}>
        {!initialRecord && <Field label="Record type" required><select ref={(element) => { fieldRefs.current.entity_type = element; }} value={entityType} onChange={(event) => setEntityType(event.target.value as CompanyEntityType)}><option value="client">Client</option><option value="vendor">Vendor</option></select></Field>}
        <details className="company-form-section" open>
          <summary>Company <span>Profile and ownership</span></summary>
          <div className="company-form-grid">
            {renderText("name", "Legal name", { required: true, maxLength: 200 })}
            {renderText("dba", "Trade name / DBA", { maxLength: 200 })}
            {hasDuplicateName && <p className="company-warning">An account with this legal name already exists. Confirm it is not a duplicate.</p>}
            {hasDuplicateDba && <p className="company-warning">A company with this trade name already exists. Confirm it is not a duplicate.</p>}
            {renderSelectInput("type", isClient ? "Company type" : "Company type", true)}
            {isClient ? renderText("industry", "Industry", { maxLength: 150 }) : renderSelectInput("vendor_type", "Vendor type", true)}
            {renderText("website", "Website", { type: "url", maxLength: 2048 })}
            {renderSelectInput("status", "Status")}
            {renderParentAccount()}
            <Field label="Owner"><input value={initialRecord?.owner || userName || "Current user"} readOnly /></Field>
            {renderText("tax_id", "EIN / tax ID", { type: "password", required: !isClient && !initialRecord?.tax_id_configured, maxLength: 255, placeholder: initialRecord?.tax_id_configured ? `Configured ${initialRecord.tax_id}` : "Enter tax ID" })}
            {renderText("tier", "Tier", { type: "number", inputMode: "numeric" })}
          </div>
        </details>
        <details className="company-form-section" open>
          <summary>Location <span>Primary address and locations</span></summary>
          <div className="company-form-grid">
            {renderText("address", "Address", { maxLength: 255 })}
            {renderText("city", "City", { maxLength: 100 })}
            {renderSelectInput("state", "State")}
            {renderText("zip", "ZIP code", { maxLength: 20 })}
            {renderSelectInput("country", "Country", true)}
          </div>
          {renderRepeatSection("locations", "Locations", [["address", "Address"], ["city", "City"], ["state", "State"], ["zip", "ZIP"], ["country", "Country"]])}
        </details>
        <details className="company-form-section" open>
          <summary>Contacts <span>People associated with this account</span></summary>
          {renderRepeatSection("contacts", "Contacts", [["name", "Name"], ["title", "Title"], ["role", "Role"], ["email", "Email", "email"], ["phone", "Phone", "tel"], ["extension", "Extension"], ["linkedin_url", "LinkedIn URL", "url"], ["primary_contact", "Primary contact"]])}
        </details>
        <details className="company-form-section" open>
          <summary>Commercial <span>Payment, engagement, and submission rules</span></summary>
          <div className="company-form-grid">
            {renderSelectInput("payment_terms", "Payment terms", isClient)}
            {renderText("billing_email", "Billing email", { type: "email", maxLength: 254 })}
            {renderText("vms_name", "VMS name", { maxLength: 150 })}
            {renderText("vms_fee_pct", "VMS fee (%)", { type: "number", inputMode: "decimal" })}
            {renderText("submission_limit", "Submission limit", { type: "number", inputMode: "numeric" })}
            {renderText("conversion_terms", "Conversion terms")}
            {renderText("submission_format", "Submission format")}
            {renderText("interview_process", "Interview process")}
            {renderBoolean("bg_check", "Background check required")}
            {renderBoolean("drug_test", "Drug test required")}
            {renderBoolean("hotlist_opt_in", "Opt in to hotlists")}
          </div>
          {renderMultiChoice("allowed_types", "Allowed engagement types", isClient)}
          {renderMultiChoice("visa_restrictions", "Visa restrictions")}
          {renderMultiChoice("skills", "Skills")}
        </details>
        {!isClient && <details className="company-form-section" open>
          <summary>Vendor compliance <span>Tax and insurance documents</span></summary>
          <div className="company-form-grid">{renderFile("w9_file", "W-9 document")}{renderFile("coi_file", "Certificate of insurance")}{renderText("coi_expiry", "COI expiry", { type: "date" })}</div>
        </details>}
        <details className="company-form-section" open>
          <summary>Contracts <span>Agreements and expiry dates</span></summary>
          {renderRepeatSection("contracts", "Contracts", [["type", "Contract type"], ["signed_date", "Signed date", "date"], ["expiry", "Expiry date", "date"], ["file", "Contract document"]])}
        </details>
        <CustomFieldsSection
          formConfig={formConfig}
          userRole={userRole}
          masterData={masterData}
          values={customFields}
          errors={fieldErrors}
          onChange={(key, value) => setCustomFields((current) => ({ ...current, [key]: value }))}
        />
        {success && <p className="company-form-success" role="status">{success}</p>}
        {saveError && <p className="auth-form-error" role="alert">{saveError}</p>}
        <footer className="company-form-actions">
          <button type="button" className="secondary-button" onClick={onCancel} disabled={isSaving}>Cancel</button>
          <span />
          <button type="submit" name="saveMode" value="draft" formNoValidate className="secondary-button" disabled={isSaving}>{isSaving ? <LoaderCircle className="spin" size={15} /> : null}Save draft</button>
          {!initialRecord && <button type="submit" name="saveMode" value="another" className="secondary-button" disabled={isSaving}>Save and add another</button>}
          <button type="submit" name="saveMode" value="save" className="primary-button" disabled={isSaving}>{isSaving && <LoaderCircle className="spin" size={15} />}{initialRecord ? "Save" : "Save"}</button>
        </footer>
      </form>
    </section>
  </div>;
}
