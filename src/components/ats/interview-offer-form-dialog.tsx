"use client";

import { useEffect, useState, type FormEvent } from "react";
import { LoaderCircle, Plus, Upload, X } from "lucide-react";
import { ApiError, getInterviewLookups, getMasterData, getOfferLookups, uploadDocument } from "@/lib/ats-api";
import type { CustomFieldValues, FormConfig, InterviewRecord, MasterDataOption, OfferRecord, RecordFile } from "@/lib/ats-data";
import { ToggleSwitch } from "@/components/ui/smart-controls";
import { CustomFieldsSection } from "@/components/ats/custom-fields-section";
import { fieldLabel, fieldRule, isFieldHidden, isFieldRequired } from "@/lib/form-config-utils";

type WorkflowData = Record<string, unknown>;
type Props = {
  initialInterview?: InterviewRecord;
  initialOffer?: OfferRecord;
  userRole?: string;
  interviewFormConfig?: FormConfig;
  offerFormConfig?: FormConfig;
  onCancel: () => void;
  onSaveInterview: (input: { data: WorkflowData; draft: boolean; version?: number; custom_fields?: CustomFieldValues }) => Promise<InterviewRecord>;
  onSaveOffer: (input: { data: WorkflowData; onboarding: OfferRecord["onboarding"]; draft: boolean; version?: number; custom_fields?: CustomFieldValues }) => Promise<OfferRecord>;
  onSavedInterview: (record: InterviewRecord) => void;
  onSavedOffer: (record: OfferRecord) => void;
};

const interviewDefaults: WorkflowData = {
  submission_id: "", round_no: 1, type: "Screening", interview_date: "", start_time: "",
  time_zone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC", duration_min: 60,
  mode: "Video", meeting_url: "", location: "", dial_in: "", coordinator_id: "",
  prep_notes: "", send_invite: false, status: "Scheduled", tech_score: null,
  comm_score: null, fit_score: null, comments: "", result: "", next_step: "",
};
const offerDefaults: WorkflowData = {
  submission_id: "", offer_date: new Date().toISOString().slice(0, 10), engagement_type: "W2",
  pay_rate: "", salary: "", rate_unit: "hourly", bill_rate: "", start_date: "", end_date: "",
  duration_months: "", work_location: "", work_mode: "Remote", benefits: "", per_diem: "",
  joining_bonus: "", conversion_fee: "", placement_fee_pct: "", guarantee_days: "",
  offer_file: null, signed_file: null, valid_until: "", status: "Sent", decline_reason: "", notes: "",
};
const interviewFields = [
  ["submission_id", "Submission", "select", true],
  ["round_no", "Round number", "number", true],
  ["type", "Interview type", "select", true],
  ["interview_date", "Date", "date", true],
  ["start_time", "Start time", "time", true],
  ["time_zone", "Time zone (IANA)", "text", true],
  ["duration_min", "Duration (minutes)", "number", true],
  ["mode", "Mode", "select", true],
  ["meeting_url", "Meeting URL", "url"],
  ["location", "Location", "text"],
  ["dial_in", "Dial-in details", "text"],
  ["coordinator_id", "Coordinator", "select"],
  ["status", "Status", "select", true],
  ["tech_score", "Technical score (0-5)", "number"],
  ["comm_score", "Communication score (0-5)", "number"],
  ["fit_score", "Fit score (0-5)", "number"],
  ["result", "Result", "select"],
] as const;
const offerFields = [
  ["submission_id", "Submission", "select", true],
  ["offer_date", "Offer date", "date", true],
  ["engagement_type", "Engagement type", "select", true],
  ["pay_rate", "Pay rate", "number"],
  ["salary", "Salary", "number"],
  ["rate_unit", "Rate unit", "select", true],
  ["bill_rate", "Bill rate", "number", true],
  ["start_date", "Start date", "date"],
  ["end_date", "End date", "date"],
  ["duration_months", "Duration (months)", "number"],
  ["work_location", "Work location", "text"],
  ["work_mode", "Work mode", "select"],
  ["per_diem", "Per diem", "number"],
  ["joining_bonus", "Joining bonus", "number"],
  ["conversion_fee", "Conversion fee", "number"],
  ["placement_fee_pct", "Placement fee (%)", "number"],
  ["guarantee_days", "Guarantee days", "number"],
  ["valid_until", "Valid until", "date"],
  ["status", "Status", "select", true],
] as const;

const options: Record<string, string[]> = {
  type: ["Screening", "Mock", "Technical", "Managerial", "HR", "Client"],
  mode: ["Phone", "Video", "Onsite"],
  status: ["Scheduled", "Rescheduled", "Completed", "Cancelled", "No show", "Draft", "Sent", "Accepted", "Declined", "Withdrawn"],
  result: ["Selected", "Rejected", "Hold"],
  engagement_type: ["W2", "C2C", "C2H", "FTE"],
  rate_unit: ["hourly", "yearly"],
  work_mode: ["Remote", "Hybrid", "Onsite"],
};

function stringify(value: unknown) {
  return typeof value === "string" || typeof value === "number" ? String(value) : "";
}

function toValues(record: InterviewRecord | OfferRecord | undefined, defaults: WorkflowData) {
  if (!record) return { ...defaults };
  const values = { ...defaults };
  for (const key of Object.keys(defaults)) {
    const value = record[key as keyof typeof record];
    values[key] = value ?? defaults[key];
  }
  for (const key of ["interview_date", "offer_date", "start_date", "end_date", "valid_until"]) {
    if (typeof values[key] === "string") values[key] = (values[key] as string).slice(0, 10);
  }
  if (typeof values.start_time === "string") values.start_time = values.start_time.slice(0, 5);
  return values;
}

export function InterviewOfferFormDialog({
  initialInterview, initialOffer, userRole = "user", interviewFormConfig, offerFormConfig, onCancel, onSaveInterview, onSaveOffer, onSavedInterview, onSavedOffer,
}: Props) {
  const [kind, setKind] = useState<"interview" | "offer">(initialInterview ? "interview" : "offer");
  const existing = initialInterview ?? initialOffer;
  const [data, setData] = useState<WorkflowData>(() => toValues(existing, initialInterview ? interviewDefaults : offerDefaults));
  const [customFields, setCustomFields] = useState<CustomFieldValues>(() => ({ ...(existing?.custom_fields ?? {}) }));
  const [masterData, setMasterData] = useState<Record<string, MasterDataOption[]>>({});
  const [panelMembers, setPanelMembers] = useState<Array<{ name: string; email?: string | null; title?: string | null }>>(
    () => (initialInterview?.panel ?? []).map((member) => ({ name: member.name, email: member.email ?? "", title: member.title ?? "" })),
  );
  const [onboardingItems, setOnboardingItems] = useState<OfferRecord["onboarding"]>(
    () => (initialOffer?.onboarding ?? []).map((item) => ({ ...item, status: item.status ?? "Pending" })),
  );
  const [lookups, setLookups] = useState<{ submissions: Array<{ id: string; name: string }>; users: Array<{ id: string; name: string }> }>({ submissions: [], users: [] });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saveError, setSaveError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    let active = true;
    const load = kind === "interview" ? getInterviewLookups() : getOfferLookups().then((result) => ({ ...result, users: [] }));
    Promise.all([load, getMasterData()])
      .then(([result, options]) => { if (active) { setLookups(result); setMasterData(options); } })
      .catch((cause: unknown) => { if (active) setSaveError(cause instanceof Error ? cause.message : "Could not load workflow lookups."); });
    return () => { active = false; };
  }, [kind]);

  function setValue(key: string, value: unknown) {
    setData((current) => ({ ...current, [key]: value }));
    setErrors((current) => {
      if (!current[key]) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  }

  async function uploadFile(key: "offer_file" | "signed_file", file?: File) {
    if (!file) return;
    setUploading(true);
    setSaveError("");
    try { setValue(key, await uploadDocument(file)); }
    catch (cause) { setSaveError(cause instanceof Error ? cause.message : "Could not upload the file."); }
    finally { setUploading(false); }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const draft = submitter instanceof HTMLButtonElement && submitter.value === "draft";
    setIsSaving(true);
    setErrors({});
    setSaveError("");
    try {
      if (kind === "interview") {
        const panel = panelMembers
          .filter((member) => member.name.trim())
          .map((member) => ({ name: member.name.trim(), email: member.email?.trim() || null, title: member.title?.trim() || null }));
        const saved = await onSaveInterview({ data: { ...data, panel }, draft, custom_fields: customFields, ...(initialInterview ? { version: initialInterview.version } : {}) });
        onSavedInterview(saved);
      } else {
        const onboarding = onboardingItems
          .filter((item) => item.item.trim())
          .map((item) => ({ ...item, item: item.item.trim(), status: item.status ?? "Pending" }));
        const saved = await onSaveOffer({ data, onboarding, draft, custom_fields: customFields, ...(initialOffer ? { version: initialOffer.version } : {}) });
        onSavedOffer(saved);
      }
    } catch (cause) {
      if (cause instanceof ApiError) { setSaveError(cause.message); setErrors(cause.fieldErrors ?? {}); }
      else setSaveError(cause instanceof Error ? cause.message : "Could not save this workflow record.");
    } finally { setIsSaving(false); }
  }

  const fields = kind === "interview" ? interviewFields : offerFields;
  const formConfig = kind === "interview" ? interviewFormConfig : offerFormConfig;
  const renderField = (field: (typeof fields)[number]) => {
    const [key, label, type, required] = field;
    const rule = fieldRule(formConfig, key);
    if (isFieldHidden(rule, userRole, Boolean(formConfig))) return null;
    const configuredLabel = fieldLabel(rule, label);
    const configuredRequired = isFieldRequired(rule, required ?? false);
    const fieldOptions = key === "status"
      ? kind === "interview"
        ? ["Scheduled", "Rescheduled", "Completed", "Cancelled", "No show"]
        : ["Draft", "Sent", "Accepted", "Declined", "Withdrawn"]
      : options[key] ?? [];
    const selectOptions = key === "submission_id"
      ? lookups.submissions.map((item) => ({ value: item.id, label: item.name }))
      : key === "coordinator_id"
        ? lookups.users.map((item) => ({ value: item.id, label: item.name }))
        : fieldOptions.map((value) => ({ value, label: value }));
    return <label className="company-form-field" key={key}>
      <span>{configuredLabel}{configuredRequired && <> <b>*</b></>}</span>
      {type === "select" ? <select required={configuredRequired} value={stringify(data[key])} onChange={(event) => setValue(key, event.target.value || null)}>
        <option value="">Select…</option>{selectOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select> : <input required={configuredRequired} type={type} value={stringify(data[key])} onChange={(event) => {
        const value = event.target.value;
        setValue(key, type === "number" ? value ? Number(value) : null : value);
      }} />}
      {errors[key] && <small className="field-error" role="alert">{errors[key]}</small>}
    </label>;
  };
  const configuredTextArea = (key: string, label: string) => {
    const rule = fieldRule(formConfig, key);
    if (isFieldHidden(rule, userRole, Boolean(formConfig))) return null;
    return <label className="company-form-field" key={key}><span>{fieldLabel(rule, label)}{isFieldRequired(rule) && <> <b>*</b></>}</span><textarea required={isFieldRequired(rule)} value={stringify(data[key])} onChange={(event) => setValue(key, event.target.value)} />{errors[key] && <small className="field-error" role="alert">{errors[key]}</small>}</label>;
  };
  const fileLabel = (key: "offer_file" | "signed_file", label: string) => {
    const file = data[key] as RecordFile | null;
    return <label className="company-form-field" key={key}><span>{label}</span>
      {file?.name && <span>{file.name}</span>}
      <span className="company-file-control"><Upload size={15} /><span>Upload file<input type="file" onChange={(event) => void uploadFile(key, event.target.files?.[0])} /></span></span>
      {errors[key] && <small className="field-error">{errors[key]}</small>}
    </label>;
  };

  return <div className="modal-backdrop company-form-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !isSaving) onCancel(); }}>
    <section className="company-form-dialog" role="dialog" aria-modal="true" aria-labelledby="workflow-form-heading">
      <header className="company-form-header">
        <div><h2 id="workflow-form-heading">{existing ? `Edit ${kind}` : `Add ${kind}`}</h2><p>Manage interviews and offers linked to saved submissions.</p></div>
        <button type="button" className="icon-button" onClick={onCancel} disabled={isSaving} aria-label="Close form"><X size={19} /></button>
      </header>
      <form className="company-form-body" onSubmit={submit}>
        {!existing && <label className="company-form-field"><span>Workflow record type</span><select value={kind} onChange={(event) => {
          const nextKind = event.target.value as "interview" | "offer";
          setKind(nextKind);
          setData(nextKind === "interview" ? { ...interviewDefaults } : { ...offerDefaults });
          setErrors({});
        }}><option value="interview">Interview</option><option value="offer">Offer</option></select></label>}
        <div className="company-form-grid">{fields.map(renderField)}</div>
        {kind === "interview" ? <>
          <details className="company-form-section" open>
            <summary>Interview panel <span>{panelMembers.length} member{panelMembers.length === 1 ? "" : "s"}</span></summary>
            <div className="company-repeat-list">
              {panelMembers.map((member, index) => (
                <div className="company-repeat-card" key={`panel-${index}`}>
                  <div className="company-repeat-heading">
                    <strong>Panel member {index + 1}</strong>
                    <button type="button" className="icon-button" aria-label={`Remove panel member ${index + 1}`} onClick={() => setPanelMembers((current) => current.filter((_, i) => i !== index))}>
                      <X size={15} />
                    </button>
                  </div>
                  <div className="company-form-grid">
                    <label className="company-form-field"><span>Name <b>*</b></span><input value={member.name} onChange={(e) => setPanelMembers((c) => c.map((m, i) => i === index ? { ...m, name: e.target.value } : m))} /></label>
                    <label className="company-form-field"><span>Title</span><input value={member.title ?? ""} onChange={(e) => setPanelMembers((c) => c.map((m, i) => i === index ? { ...m, title: e.target.value } : m))} /></label>
                    <label className="company-form-field"><span>Email</span><input type="email" value={member.email ?? ""} onChange={(e) => setPanelMembers((c) => c.map((m, i) => i === index ? { ...m, email: e.target.value } : m))} /></label>
                  </div>
                </div>
              ))}
              <button type="button" className="secondary-button company-add-row" onClick={() => setPanelMembers((c) => [...c, { name: "", email: "", title: "" }])}>
                <Plus size={14} /> Add panel member
              </button>
            </div>
          </details>
          {configuredTextArea("prep_notes", "Preparation notes")}
          {errors.panel && <small className="field-error">{errors.panel}</small>}
          {errors.interview_date && <small className="field-error">{errors.interview_date}</small>}
          {errors.time_zone && <small className="field-error">{errors.time_zone}</small>}
          {errors.meeting_url && <small className="field-error">{errors.meeting_url}</small>}
          {errors.dial_in && <small className="field-error">{errors.dial_in}</small>}
          {errors.location && <small className="field-error">{errors.location}</small>}
          {["comments", "next_step"].map((key) => configuredTextArea(key, key === "comments" ? "Feedback comments" : "Next step"))}
          {(!formConfig || !isFieldHidden(fieldRule(formConfig, "send_invite"), userRole, true)) && <div className="company-form-field">
            <ToggleSwitch label={fieldLabel(fieldRule(formConfig, "send_invite"), "Calendar invite request recorded")} checked={data.send_invite === true} onChange={(next) => setValue("send_invite", next)} />
          </div>}
        </> : <>
          {fileLabel("offer_file", "Offer document")}
          {fileLabel("signed_file", "Signed document")}
          <details className="company-form-section" open>
            <summary>Onboarding checklist <span>{onboardingItems.length} item{onboardingItems.length === 1 ? "" : "s"}</span></summary>
            <div className="company-repeat-list">
              {onboardingItems.map((entry, index) => (
                <div className="company-repeat-card" key={entry.id ?? `onboard-${index}`}>
                  <div className="company-repeat-heading">
                    <strong>Item {index + 1}</strong>
                    <button type="button" className="icon-button" aria-label={`Remove onboarding item ${index + 1}`} onClick={() => setOnboardingItems((current) => current.filter((_, i) => i !== index))}>
                      <X size={15} />
                    </button>
                  </div>
                  <div className="company-form-grid">
                    <label className="company-form-field"><span>Item <b>*</b></span><input value={entry.item} onChange={(e) => setOnboardingItems((c) => c.map((m, i) => i === index ? { ...m, item: e.target.value } : m))} /></label>
                    <label className="company-form-field"><span>Status</span><select value={entry.status ?? "Pending"} onChange={(e) => setOnboardingItems((c) => c.map((m, i) => i === index ? { ...m, status: e.target.value } : m))}>{["Pending", "In Progress", "Completed", "Not Applicable"].map((s) => <option key={s}>{s}</option>)}</select></label>
                    <label className="company-form-field"><span>Owner (email or ID)</span><input value={entry.owner ?? ""} onChange={(e) => setOnboardingItems((c) => c.map((m, i) => i === index ? { ...m, owner: e.target.value } : m))} /></label>
                    <label className="company-form-field"><span>Due date</span><input type="date" value={entry.due_date ?? ""} onChange={(e) => setOnboardingItems((c) => c.map((m, i) => i === index ? { ...m, due_date: e.target.value || null } : m))} /></label>
                  </div>
                </div>
              ))}
              <button type="button" className="secondary-button company-add-row" onClick={() => setOnboardingItems((c) => [...c, { item: "", owner: "", due_date: null, status: "Pending" }])}>
                <Plus size={14} /> Add checklist item
              </button>
            </div>
          </details>
          {configuredTextArea("benefits", "Benefits")}
          {configuredTextArea("notes", "Offer notes")}
          {errors.start_date && <small className="field-error">{errors.start_date}</small>}
          {errors.end_date && <small className="field-error">{errors.end_date}</small>}
          {errors.pay_rate && <small className="field-error">{errors.pay_rate}</small>}
          {errors.onboarding && <small className="field-error">{errors.onboarding}</small>}
          {configuredTextArea("decline_reason", "Decline reason")}
        </>}
        <CustomFieldsSection
          formConfig={kind === "interview" ? interviewFormConfig : offerFormConfig}
          userRole={userRole}
          masterData={masterData}
          values={customFields}
          errors={errors}
          onChange={(key, value) => setCustomFields((current) => ({ ...current, [key]: value }))}
        />
        {saveError && <p className="auth-form-error" role="alert">{saveError}</p>}
        <footer className="company-form-actions"><button type="button" className="secondary-button" onClick={onCancel} disabled={isSaving}>Cancel</button><span />
          <button type="submit" value="draft" formNoValidate className="secondary-button" disabled={isSaving || uploading}>{isSaving && <LoaderCircle className="spin" size={15} />}Save draft</button>
          <button type="submit" value="save" className="primary-button" disabled={isSaving || uploading}>{isSaving && <LoaderCircle className="spin" size={15} />}Save {kind}</button>
        </footer>
      </form>
    </section>
  </div>;
}
