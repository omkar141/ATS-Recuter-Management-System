"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { LoaderCircle, Plus, Upload, X } from "lucide-react";
import { ApiError, downloadDocument, getCompanies, getCompany, getMasterData, parseResume, uploadDocument, type UploadedFile } from "@/lib/ats-api";
import type { CandidateRecord, CandidateRepeatRow, CandidateSkill, CompanyEntityType, MasterDataOption, RecordFile } from "@/lib/ats-data";

type CandidateData = Record<string, unknown>;
type RepeatSection = keyof CandidateRecord["repeats"];
type SaveMode = "draft" | "save" | "another";

const dataKeys = [
  "first_name", "middle_name", "last_name", "email", "alt_email", "phone", "alt_phone", "linkedin_url",
  "address", "city", "state", "zip", "country", "relocation", "preferred_locations", "work_mode_pref",
  "work_auth", "visa_expiry", "visa_sponsor", "current_title", "current_employer", "total_exp", "us_exp",
  "relevant_exp", "primary_skills", "secondary_skills", "summary", "certifications", "engagement_prefs",
  "rate_w2", "rate_c2c", "salary_fte", "current_rate", "availability", "available_on", "notice_days",
  "vendor_id", "vendor_contact_id", "source", "referred_by", "consent_given", "do_not_contact", "owner_id",
  "tags", "notes", "resume_file",
] as const;

const repeatDefaults: Record<RepeatSection, CandidateRepeatRow> = {
  education: { degree: "", major: "", university: "", country: "", year: "" },
  work_history: { employer: "", client: "", title: "", start_date: "", end_date: "", description: "" },
  references: { name: "", company: "", relation: "", email: "", phone: "" },
  documents: { type: "", file: null, expiry: "" },
};

const lookupKeys: Record<string, string> = {
  country: "country",
  state: "us_state",
  relocation: "relocation",
  work_mode_pref: "work_mode",
  work_auth: "visa_type",
  availability: "availability",
  source: "candidate_source",
  engagement_prefs: "engagement_type",
  skills: "skills",
  document_type: "document_type",
};

function stringValue(value: unknown) {
  return typeof value === "string" || typeof value === "number" ? String(value) : "";
}

function listValue(value: unknown) {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

function Field({ label, required, error, children }: { label: string; required?: boolean; error?: string; children: ReactNode }) {
  return <label className="company-form-field"><span>{label}{required && <> <b>*</b></>}</span>{children}{error && <small className="field-error" role="alert">{error}</small>}</label>;
}

function initialData(record?: CandidateRecord): CandidateData {
  const data: CandidateData = {};
  for (const key of dataKeys) data[key] = record?.[key] ?? "";
  data.resume_file = record?.resume_file ?? null;
  data.primary_skills = record?.primary_skills ?? [];
  data.secondary_skills = record?.secondary_skills ?? [];
  data.preferred_locations = record?.preferred_locations ?? [];
  data.certifications = record?.certifications ?? [];
  data.engagement_prefs = record?.engagement_prefs ?? [];
  data.tags = record?.tags ?? [];
  data.consent_given = record?.consent_given ?? false;
  data.do_not_contact = record?.do_not_contact ?? false;
  data.total_exp = record?.total_exp ?? "";
  data.us_exp = record?.us_exp ?? "";
  data.relevant_exp = record?.relevant_exp ?? "";
  data.rate_w2 = record?.rate_w2 ?? "";
  data.rate_c2c = record?.rate_c2c ?? "";
  data.salary_fte = record?.salary_fte ?? "";
  data.current_rate = record?.current_rate ?? "";
  data.notice_days = record?.notice_days ?? "";
  data.visa_expiry = record?.visa_expiry ?? "";
  data.available_on = record?.available_on ?? "";
  return data;
}

export function CandidateFormDialog({
  initialRecord,
  userName,
  onCancel,
  onSave,
  onSaved,
}: {
  initialRecord?: CandidateRecord;
  userName: string;
  onCancel: () => void;
  onSave: (input: { data: CandidateData; repeats: CandidateRecord["repeats"]; draft: boolean; version?: number }) => Promise<CandidateRecord>;
  onSaved: (record: CandidateRecord) => void;
}) {
  const [data, setData] = useState<CandidateData>(() => initialData(initialRecord));
  const [repeats, setRepeats] = useState<CandidateRecord["repeats"]>(() => ({
    education: initialRecord?.repeats.education ?? [],
    work_history: initialRecord?.repeats.work_history ?? [],
    references: initialRecord?.repeats.references ?? [],
    documents: initialRecord?.repeats.documents ?? [],
  }));
  const [masterData, setMasterData] = useState<Record<string, MasterDataOption[]>>({});
  const [companies, setCompanies] = useState<Array<{ id: string; name: string; dba: string | null; entity_type: CompanyEntityType }>>([]);
  const [vendorContacts, setVendorContacts] = useState<{ vendorId: string; contacts: Array<{ id?: string; name?: string; email?: string }> }>({ vendorId: "", contacts: [] });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saveError, setSaveError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [success, setSuccess] = useState("");
  const [resumeParseMessage, setResumeParseMessage] = useState("");
  const [progress, setProgress] = useState<Record<string, number>>({});
  const refs = useRef<Record<string, HTMLElement | null>>({});

  useEffect(() => {
    let current = true;
    Promise.all([getMasterData(), getCompanies()])
      .then(([options, companiesList]) => {
        if (!current) return;
        setMasterData(options);
        setCompanies(companiesList.filter((company) => company.entity_type === "vendor"));
      })
      .catch((cause: unknown) => { if (current) setSaveError(cause instanceof Error ? cause.message : "Could not load form lookups."); });
    return () => { current = false; };
  }, []);

  const selectedVendorId = typeof data.vendor_id === "string" ? data.vendor_id : "";
  useEffect(() => {
    if (!selectedVendorId) return;
    let current = true;
    getCompany(selectedVendorId)
      .then((company) => { if (current) setVendorContacts({ vendorId: selectedVendorId, contacts: company.repeats.contacts }); })
      .catch((cause: unknown) => { if (current) setSaveError(cause instanceof Error ? `Could not load vendor contacts: ${cause.message}` : "Could not load vendor contacts."); });
    return () => { current = false; };
  }, [selectedVendorId]);

  function setValue(key: string, value: unknown) {
    setData((current) => ({ ...current, [key]: value }));
    setErrors((current) => {
      if (!current[key]) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  }

  function setRepeat(section: RepeatSection, index: number, key: string, value: unknown) {
    setRepeats((current) => ({
      ...current,
      [section]: current[section].map((row, rowIndex) => rowIndex === index ? { ...row, [key]: value } : row),
    }));
    const errorKey = `repeats.${section}.${index}.${key}`;
    setErrors((current) => {
      if (!current[errorKey]) return current;
      const next = { ...current };
      delete next[errorKey];
      return next;
    });
  }

  async function upload(file: File | undefined, field: string, done: (uploaded: UploadedFile) => void) {
    if (!file) return;
    setSaveError("");
    setProgress((current) => ({ ...current, [field]: 0 }));
    try {
      const uploaded = await uploadDocument(file, (value) => setProgress((current) => ({ ...current, [field]: value })));
      done(uploaded);
      if (field === "resume_file") {
        setResumeParseMessage("Extracting contact details from the resume…");
        try {
          const { suggestions } = await parseResume(uploaded.id);
          setData((current) => {
            const next = { ...current };
            for (const [key, value] of Object.entries(suggestions)) {
              const existing = next[key];
              if (typeof value === "string" && (!existing || (typeof existing === "string" && !existing.trim()))) {
                next[key] = value;
              }
            }
            return next;
          });
          setResumeParseMessage("Resume details were prefilled where fields were blank. Review them before saving.");
        } catch (cause) {
          setResumeParseMessage(cause instanceof Error ? cause.message : "Could not extract resume details. Complete the fields manually.");
        }
      }
    } catch (cause) {
      setSaveError(cause instanceof Error ? cause.message : "File upload failed.");
    } finally {
      setProgress((current) => {
        const next = { ...current };
        delete next[field];
        return next;
      });
    }
  }

  async function preview(file: RecordFile) {
    const popup = window.open("", "_blank");
    try {
      const objectUrl = URL.createObjectURL(await downloadDocument(file.id));
      if (popup) popup.location.href = objectUrl;
      else {
        const link = document.createElement("a");
        link.href = objectUrl;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.click();
      }
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
    } catch (cause) {
      popup?.close();
      setSaveError(cause instanceof Error ? cause.message : "Could not preview the file.");
    }
  }

  function field(fieldKey: string, label: string, options: { type?: string; required?: boolean; maxLength?: number } = {}) {
    const optionsList = masterData[lookupKeys[fieldKey]] ?? [];
    const isLookup = Boolean(lookupKeys[fieldKey]);
    const listId = `candidate-options-${fieldKey}`;
    return <Field key={fieldKey} label={label} required={options.required} error={errors[fieldKey]}>
      <input
        ref={(element) => { refs.current[fieldKey] = element; }}
        type={options.type ?? "text"}
        maxLength={options.maxLength}
        list={isLookup ? listId : undefined}
        value={stringValue(data[fieldKey])}
        required={options.required}
        onChange={(event) => setValue(fieldKey, options.type === "number" ? (event.target.value ? Number(event.target.value) : null) : options.type === "date" && !event.target.value ? null : event.target.value)}
        aria-invalid={Boolean(errors[fieldKey])}
      />
      {isLookup && <datalist id={listId}>{optionsList.map((option) => <option key={option.id} value={option.value}>{option.label}</option>)}</datalist>}
    </Field>;
  }

  function multiChoice(key: string, label: string, listKey = key) {
    const options = masterData[lookupKeys[listKey]] ?? [];
    const selected = listValue(data[key]);
    const missing = selected.filter((value) => !options.some((option) => option.value === value));
    return <fieldset className="company-choice-field" key={key} ref={(element) => { refs.current[key] = element; }}>
      <legend>{label}{key === "engagement_prefs" ? <> <b>*</b></> : null}</legend>
      {errors[key] && <small className="field-error" role="alert">{errors[key]}</small>}
      <div className="company-choice-list">
        {[...options, ...missing.map((value) => ({ id: `inactive-${key}-${value}`, value, label: `${value} (inactive)` }))].map((option) => <label key={option.id}>
          <input type="checkbox" checked={selected.includes(option.value)} onChange={(event) => setValue(key, event.target.checked ? [...selected, option.value] : selected.filter((value) => value !== option.value))} />
          <span>{option.label}</span>
        </label>)}
      </div>
    </fieldset>;
  }

  function skillList(key: "primary_skills" | "secondary_skills", label: string, required = false) {
    const selected = Array.isArray(data[key]) ? data[key] as CandidateSkill[] : [];
    const options = masterData[lookupKeys.skills] ?? [];
    const toggleSkill = (name: string, checked: boolean) => setValue(key, checked
      ? [...selected, { name, years: 0 }]
      : selected.filter((item) => item.name !== name));
    return <fieldset className="company-choice-field" key={key} ref={(element) => { refs.current[key] = element; }}>
      <legend>{label}{required && <> <b>*</b></>}</legend>
      {errors[key] && <small className="field-error" role="alert">{errors[key]}</small>}
      <div className="candidate-skills-list">{options.map((option) => {
        const skill = selected.find((item) => item.name === option.value);
        return <label key={option.id}>
          <input type="checkbox" checked={Boolean(skill)} onChange={(event) => toggleSkill(option.value, event.target.checked)} />
          <span>{option.label}</span>
          {skill && <input aria-label={`${option.label} years`} min={0} max={50} type="number" value={skill.years} onChange={(event) => setValue(key, selected.map((item) => item.name === option.value ? { ...item, years: Number(event.target.value) } : item))} />}
        </label>;
      })}</div>
      {!options.length && <small className="company-help">Configure skill options in Admin master data.</small>}
    </fieldset>;
  }

  function listText(key: string, label: string) {
    return <Field label={label} error={errors[key]}><input value={listValue(data[key]).join(", ")} onChange={(event) => setValue(key, event.target.value.split(",").map((value) => value.trim()).filter(Boolean))} placeholder="Separate values with commas" /></Field>;
  }

  function fileInput(key: string, label: string, file: RecordFile | null, errorKey = key, update = (value: RecordFile | null) => setValue(key, value)) {
    const pct = progress[key];
    return <Field key={key} label={label} required={key === "resume_file"} error={errors[errorKey]}>
      {file && <div className="company-attached-file"><span>{file.name}</span><button type="button" className="text-button" onClick={() => void preview(file)}>Preview</button><button type="button" className="text-button" onClick={() => update(null)}>Remove</button></div>}
      <span
        className="company-file-control"
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault();
          void upload(event.dataTransfer.files[0], key, update);
        }}
      ><Upload size={15} /><span>{key === "resume_file" ? "Drop resume here or upload" : "Choose file"} (PDF, DOC, DOCX, JPG, PNG)<input ref={(element) => { refs.current[errorKey] = element; }} type="file" accept=".pdf,.doc,.docx,.jpg,.jpeg,.png" onChange={(event) => void upload(event.target.files?.[0], key, update)} /></span></span>
      {pct !== undefined && <progress className="company-upload-progress" value={pct} max={100}>{pct}%</progress>}
    </Field>;
  }

  const repeatFields: Record<RepeatSection, Array<[string, string, string?]>> = {
    education: [["degree", "Degree"], ["major", "Major"], ["university", "University"], ["country", "Country"], ["year", "Year", "number"]],
    work_history: [["employer", "Employer"], ["client", "Client"], ["title", "Title"], ["start_date", "Start", "date"], ["end_date", "End", "date"], ["description", "Description"]],
    references: [["name", "Name"], ["company", "Company"], ["relation", "Relation"], ["email", "Email", "email"], ["phone", "Phone", "tel"]],
    documents: [["type", "Document type"], ["expiry", "Expiry", "date"]],
  };
  const repeatLabels: Record<RepeatSection, string> = { education: "Education", work_history: "Work history", references: "References", documents: "Documents" };

  function repeatSection(section: RepeatSection) {
    return <details className="company-form-section" open key={section} ref={(element) => { refs.current[`repeats.${section}`] = element; }}>
      <summary>{repeatLabels[section]} <span>{repeats[section].length} saved</span></summary>
      <div className="company-repeat-list">
        {repeats[section].map((row, index) => <div className="company-repeat-card" key={row.id ?? `${section}-${index}`}>
          <div className="company-repeat-heading"><strong>{repeatLabels[section]} {index + 1}</strong><button type="button" className="icon-button" aria-label={`Remove ${repeatLabels[section]} ${index + 1}`} onClick={() => setRepeats((current) => ({ ...current, [section]: current[section].filter((_, rowIndex) => rowIndex !== index) }))}><X size={16} /></button></div>
          <div className="company-form-grid">{repeatFields[section].map(([key, label, type]) => {
            const errorKey = `repeats.${section}.${index}.${key}`;
            return <Field key={key} label={label} required={section === "documents" && key === "type"} error={errors[errorKey]}>
              <input ref={(element) => { refs.current[errorKey] = element; }} type={type ?? "text"} required={section === "documents" && key === "type"} value={stringValue(row[key as keyof CandidateRepeatRow])} onChange={(event) => setRepeat(section, index, key, type === "date" && !event.target.value ? null : type === "number" && event.target.value ? Number(event.target.value) : event.target.value)} />
            </Field>;
          })}</div>
          {section === "documents" && fileInput(`document-file-${index}`, "Document file", row.file ?? null, `repeats.documents.${index}.file`, (file) => setRepeat(section, index, "file", file))}
        </div>)}
        <button type="button" className="secondary-button company-add-row" onClick={() => setRepeats((current) => ({ ...current, [section]: [...current[section], { ...repeatDefaults[section] }] }))}><Plus size={14} />Add {repeatLabels[section].slice(0, -1)}</button>
      </div>
    </details>;
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const mode: SaveMode = submitter instanceof HTMLButtonElement && submitter.value === "draft" ? "draft" : submitter instanceof HTMLButtonElement && submitter.value === "another" ? "another" : "save";
    setIsSaving(true);
    setErrors({});
    setSaveError("");
    setSuccess("");
    try {
      const payload = { ...data, owner_id: initialRecord?.owner_id || undefined };
      const saved = await onSave({ data: payload, repeats, draft: mode === "draft", ...(initialRecord ? { version: initialRecord.version } : {}) });
      if (mode === "another" && !initialRecord) {
        setData(initialData());
        setRepeats({ education: [], work_history: [], references: [], documents: [] });
        setSuccess("Candidate saved. Add another candidate.");
      } else onSaved(saved);
    } catch (cause) {
      if (cause instanceof ApiError) {
        setSaveError(cause.message);
        if (cause.fieldErrors) {
          setErrors(cause.fieldErrors);
          const first = Object.keys(cause.fieldErrors)[0];
          window.requestAnimationFrame(() => refs.current[first]?.scrollIntoView({ behavior: "smooth", block: "center" }));
        }
      } else setSaveError(cause instanceof Error ? cause.message : "Could not save the candidate.");
    } finally {
      setIsSaving(false);
    }
  }

  return <div className="modal-backdrop company-form-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !isSaving) onCancel(); }}>
    <section className="company-form-dialog" role="dialog" aria-modal="true" aria-labelledby="candidate-form-heading">
      <header className="company-form-header"><div><h2 id="candidate-form-heading">{initialRecord ? "Edit candidate" : "Add candidate"}</h2><p>Upload a resume to prefill contact details, then review and complete the profile.</p></div><button type="button" className="icon-button" onClick={onCancel} disabled={isSaving} aria-label="Close form"><X size={19} /></button></header>
      <form className="company-form-body" onSubmit={submit}>
        <details className="company-form-section" open><summary>Resume <span>PDF, DOC, DOCX, JPG or PNG</span></summary><div className="company-form-grid">{fileInput("resume_file", "Resume", data.resume_file as RecordFile | null)}{field("current_title", "Current job title", { required: true, maxLength: 200 })}</div>{resumeParseMessage && <p className="company-help" role="status">{resumeParseMessage}</p>}</details>
        <details className="company-form-section" open><summary>Personal and contact <span>Name and contact details</span></summary><div className="company-form-grid">
          {field("first_name", "First name", { required: true, maxLength: 100 })}{field("middle_name", "Middle name", { maxLength: 100 })}{field("last_name", "Last name", { required: true, maxLength: 100 })}{field("email", "Email", { required: true, type: "email", maxLength: 254 })}{field("alt_email", "Alternate email", { type: "email", maxLength: 254 })}{field("phone", "Phone", { required: true, type: "tel", maxLength: 32 })}{field("alt_phone", "Alternate phone", { type: "tel", maxLength: 32 })}{field("linkedin_url", "LinkedIn URL", { type: "url", maxLength: 2048 })}
        </div></details>
        <details className="company-form-section" open><summary>Location <span>Address and preferences</span></summary><div className="company-form-grid">
          {field("address", "Address", { maxLength: 255 })}{field("city", "City", { maxLength: 100 })}{field("state", "State")}{field("zip", "ZIP", { maxLength: 20 })}{field("country", "Country", { required: true })}{field("relocation", "Relocation", { required: true })}{listText("preferred_locations", "Preferred locations")}{field("work_mode_pref", "Work mode")}
        </div></details>
        <details className="company-form-section" open><summary>Work authorization <span>Status and expiration</span></summary><div className="company-form-grid">
          {field("work_auth", "Work authorization", { required: true })}{field("visa_expiry", "Valid until", { type: "date" })}{field("visa_sponsor", "Current employer or sponsor", { maxLength: 255 })}
        </div></details>
        <details className="company-form-section" open><summary>Professional <span>Experience, skills, and summary</span></summary><div className="company-form-grid">
          {field("current_title", "Job title", { required: true, maxLength: 200 })}{field("current_employer", "Current employer", { maxLength: 200 })}{field("total_exp", "Total experience (years)", { required: true, type: "number" })}{field("us_exp", "US experience (years)", { type: "number" })}{field("relevant_exp", "Relevant experience (years)", { type: "number" })}
        </div>{skillList("primary_skills", "Primary skills", true)}{skillList("secondary_skills", "Secondary skills")}
          <div className="company-form-grid">{field("summary", "Summary")}{listText("certifications", "Certifications")}</div>
        </details>
        <details className="company-form-section" open><summary>Rates and availability <span>Engagement, rate, and start date</span></summary>
          {multiChoice("engagement_prefs", "Engagement types")}
          <div className="company-form-grid">{field("rate_w2", "W2 rate (USD)", { type: "number" })}{field("rate_c2c", "C2C rate (USD)", { type: "number" })}{field("salary_fte", "FTE salary (USD)", { type: "number" })}{field("current_rate", "Current rate (USD)", { type: "number" })}{field("availability", "Availability", { required: true })}{field("available_on", "Available on", { type: "date" })}{field("notice_days", "Notice (days)", { type: "number" })}</div>
          {listValue(data.engagement_prefs).includes("C2C") && <div className="company-form-grid"><Field label="C2C vendor" required error={errors.vendor_id}><select ref={(element) => { refs.current.vendor_id = element; }} value={stringValue(data.vendor_id)} onChange={(event) => { setValue("vendor_id", event.target.value); setValue("vendor_contact_id", ""); }}><option value="">Select vendor…</option>{companies.map((company) => <option key={company.id} value={company.id}>{company.name}</option>)}</select></Field><Field label="Vendor contact" required error={errors.vendor_contact_id}><select ref={(element) => { refs.current.vendor_contact_id = element; }} value={stringValue(data.vendor_contact_id)} onChange={(event) => setValue("vendor_contact_id", event.target.value)}><option value="">Select contact…</option>{(vendorContacts.vendorId === data.vendor_id ? vendorContacts.contacts : []).map((contact, index) => <option key={contact.id ?? index} value={contact.id}>{contact.name}{contact.email ? ` · ${contact.email}` : ""}</option>)}</select></Field></div>}
        </details>
        <details className="company-form-section" open><summary>Source and consent <span>Source, consent, and contact preferences</span></summary><div className="company-form-grid">
          {field("source", "Source", { required: true })}{field("referred_by", "Referred by", { maxLength: 255 })}<Field label="Consent given" required error={errors.consent_given}><select ref={(element) => { refs.current.consent_given = element; }} value={data.consent_given === true ? "true" : data.consent_given === false ? "false" : ""} onChange={(event) => setValue("consent_given", event.target.value === "" ? null : event.target.value === "true")}><option value="">Select…</option><option value="true">Yes</option><option value="false">No</option></select></Field><Field label="Do not contact"><select value={data.do_not_contact ? "true" : "false"} onChange={(event) => setValue("do_not_contact", event.target.value === "true")}><option value="false">No</option><option value="true">Yes</option></select></Field><Field label="Owner"><input value={initialRecord?.owner || userName || "Current user"} readOnly /></Field>{listText("tags", "Tags")}{field("notes", "Notes")}</div></details>
        {repeatSection("education")}{repeatSection("work_history")}{repeatSection("references")}{repeatSection("documents")}
        {success && <p className="company-form-success" role="status">{success}</p>}{saveError && <p className="auth-form-error" role="alert">{saveError}</p>}
        <footer className="company-form-actions"><button type="button" className="secondary-button" onClick={onCancel} disabled={isSaving}>Cancel</button><span /><button type="submit" value="draft" formNoValidate className="secondary-button" disabled={isSaving}>{isSaving && <LoaderCircle className="spin" size={15} />}Save draft</button>{!initialRecord && <button type="submit" value="another" className="secondary-button" disabled={isSaving}>Save and add another</button>}<button type="submit" value="save" className="primary-button" disabled={isSaving}>{isSaving && <LoaderCircle className="spin" size={15} />}Save</button></footer>
      </form>
    </section>
  </div>;
}
