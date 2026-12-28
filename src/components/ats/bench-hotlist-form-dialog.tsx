"use client";

import { useEffect, useState, type FormEvent } from "react";
import { LoaderCircle, X } from "lucide-react";
import { ApiError, getBenchLookups, getHotlistLookups, getMasterData } from "@/lib/ats-api";
import type { BenchRecord, CustomFieldValues, FormConfig, HotlistRecord, MasterDataOption } from "@/lib/ats-data";
import { SearchableMultiSelect, ToggleSwitch } from "@/components/ui/smart-controls";
import { CustomFieldsSection } from "@/components/ats/custom-fields-section";
import { fieldLabel, fieldRule, isFieldHidden } from "@/lib/form-config-utils";

type Data = Record<string, unknown>;
type Props = {
  initialBench?: BenchRecord;
  initialHotlist?: HotlistRecord;
  defaultKind?: "bench" | "hotlist";
  userRole?: string;
  benchFormConfig?: FormConfig;
  hotlistFormConfig?: FormConfig;
  onCancel: () => void;
  onSaveBench: (input: { data: Data; draft: boolean; version?: number; custom_fields?: CustomFieldValues }) => Promise<BenchRecord>;
  onSaveHotlist: (input: { data: Data; draft: boolean; version?: number; custom_fields?: CustomFieldValues }) => Promise<HotlistRecord>;
  onSavedBench: (record: BenchRecord) => void;
  onSavedHotlist: (record: HotlistRecord) => void;
};

const benchDefaults: Data = {
  candidate_id: "", bench_start_date: new Date().toISOString().slice(0, 10), skills: "",
  work_auth: "", location: "", availability: "", marketer_id: "", status: "Available", notes: "",
};
const hotlistDefaults: Data = {
  title: "", description: "", criteria: "", candidate_ids: [], status: "Draft",
  scheduled_at: "", consent_confirmed: false,
};

function text(value: unknown) {
  return typeof value === "string" || typeof value === "number" ? String(value) : "";
}

function valuesFor(record: BenchRecord | HotlistRecord | undefined, defaults: Data) {
  if (!record) return { ...defaults };
  const result: Data = { ...defaults, ...record };
  if (typeof result.bench_start_date === "string") result.bench_start_date = result.bench_start_date.slice(0, 10);
  if (typeof result.scheduled_at === "string") {
    const date = new Date(result.scheduled_at);
    result.scheduled_at = Number.isNaN(date.getTime())
      ? result.scheduled_at.replace(" ", "T").slice(0, 16)
      : new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  }
  return result;
}

export function BenchHotlistFormDialog({
  initialBench, initialHotlist, defaultKind = "bench", userRole = "user", benchFormConfig, hotlistFormConfig, onCancel, onSaveBench, onSaveHotlist, onSavedBench, onSavedHotlist,
}: Props) {
  const initialKind = initialBench ? "bench" : initialHotlist ? "hotlist" : defaultKind;
  const [kind, setKind] = useState<"bench" | "hotlist">(initialKind);
  const existing = initialBench ?? initialHotlist;
  const [data, setData] = useState<Data>(() => valuesFor(existing, initialKind === "bench" ? benchDefaults : hotlistDefaults));
  const [customFields, setCustomFields] = useState<CustomFieldValues>(() => ({ ...(existing?.custom_fields ?? {}) }));
  const [masterData, setMasterData] = useState<Record<string, MasterDataOption[]>>({});
  const [lookups, setLookups] = useState<{ candidates: Array<{ id: string; name: string; work_auth?: string | null; city?: string | null; state?: string | null; availability?: string | null; skills?: string | null; consent_given?: boolean | null; do_not_contact?: boolean }>; users: Array<{ id: string; name: string }> }>({ candidates: [], users: [] });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saveError, setSaveError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    const load = kind === "bench" ? getBenchLookups() : getHotlistLookups().then((result) => ({ ...result, users: [] }));
    Promise.all([load, getMasterData()])
      .then(([result, options]) => { if (active) { setLookups(result); setMasterData(options); } })
      .catch((cause: unknown) => { if (active) setSaveError(cause instanceof Error ? cause.message : "Could not load candidate lookups."); });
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

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const draft = submitter instanceof HTMLButtonElement && submitter.value === "draft";
    setSaving(true);
    setSaveError("");
    setErrors({});
    try {
      if (kind === "bench") {
        const saved = await onSaveBench({ data, draft, custom_fields: customFields, ...(initialBench ? { version: initialBench.version } : {}) });
        onSavedBench(saved);
      } else {
        const scheduledAt = typeof data.scheduled_at === "string" && data.scheduled_at
          ? new Date(data.scheduled_at).toISOString()
          : null;
        const saved = await onSaveHotlist({
          data: { ...data, scheduled_at: scheduledAt },
          draft,
          custom_fields: customFields,
          ...(initialHotlist ? { version: initialHotlist.version } : {}),
        });
        onSavedHotlist(saved);
      }
    } catch (cause) {
      if (cause instanceof ApiError) { setSaveError(cause.message); setErrors(cause.fieldErrors ?? {}); }
      else setSaveError(cause instanceof Error ? cause.message : "Could not save this record.");
    } finally { setSaving(false); }
  }

  const candidateIds = Array.isArray(data.candidate_ids) ? data.candidate_ids.filter((id): id is string => typeof id === "string") : [];
  const formConfig = kind === "bench" ? benchFormConfig : hotlistFormConfig;
  const isConfiguredVisible = (key: string) => !isFieldHidden(fieldRule(formConfig, key), userRole, Boolean(formConfig));
  const configuredLabel = (key: string, fallback: string) => fieldLabel(fieldRule(formConfig, key), fallback);

  return <div className="modal-backdrop company-form-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) onCancel(); }}>
    <section className="company-form-dialog" role="dialog" aria-modal="true" aria-labelledby="bench-hotlist-heading">
      <header className="company-form-header">
        <div><h2 id="bench-hotlist-heading">{existing ? `Edit ${kind}` : `Create ${kind}`}</h2><p>{kind === "bench" ? "Track a consultant's availability, skills, and marketing owner." : "Create a consent-confirmed consultant campaign; this saves campaign data but does not send email."}</p></div>
        <button type="button" className="icon-button" onClick={onCancel} disabled={saving} aria-label="Close form"><X size={19} /></button>
      </header>
      <form className="company-form-body" onSubmit={submit}>
        {!existing && <label className="company-form-field"><span>Record type</span><select value={kind} onChange={(event) => {
          const nextKind = event.target.value as "bench" | "hotlist";
          setKind(nextKind);
          setData(nextKind === "bench" ? { ...benchDefaults } : { ...hotlistDefaults });
          setErrors({});
        }}><option value="bench">Bench profile</option><option value="hotlist">Hotlist campaign</option></select></label>}
        {kind === "bench" ? <>
          <div className="company-form-grid">
            {isConfiguredVisible("candidate_id") && <label className="company-form-field"><span>{configuredLabel("candidate_id", "Candidate")} <b>*</b></span><select required={!initialBench?.is_draft} value={text(data.candidate_id)} onChange={(event) => {
              const candidate = lookups.candidates.find((row) => row.id === event.target.value);
              setData((current) => ({
                ...current,
                candidate_id: event.target.value,
                work_auth: candidate?.work_auth ?? "",
                location: [candidate?.city, candidate?.state].filter(Boolean).join(", "),
                availability: candidate?.availability ?? "",
                skills: candidate?.skills ?? "",
              }));
            }}><option value="">Select candidate…</option>{lookups.candidates.map((candidate) => <option key={candidate.id} value={candidate.id}>{candidate.name}</option>)}</select>{errors.candidate_id && <small className="field-error">{errors.candidate_id}</small>}</label>}
            {isConfiguredVisible("bench_start_date") && <label className="company-form-field"><span>{configuredLabel("bench_start_date", "Bench start date")} <b>*</b></span><input type="date" required={!initialBench?.is_draft} value={text(data.bench_start_date)} onChange={(event) => setValue("bench_start_date", event.target.value)} />{errors.bench_start_date && <small className="field-error">{errors.bench_start_date}</small>}</label>}
            {isConfiguredVisible("work_auth") && <label className="company-form-field"><span>{configuredLabel("work_auth", "Work authorization")}</span><input value={text(data.work_auth)} onChange={(event) => setValue("work_auth", event.target.value)} /></label>}
            {isConfiguredVisible("location") && <label className="company-form-field"><span>{configuredLabel("location", "Location")}</span><input value={text(data.location)} onChange={(event) => setValue("location", event.target.value)} /></label>}
            {isConfiguredVisible("availability") && <label className="company-form-field"><span>{configuredLabel("availability", "Availability")}</span><input value={text(data.availability)} onChange={(event) => setValue("availability", event.target.value)} /></label>}
            {isConfiguredVisible("marketer_id") && <label className="company-form-field"><span>{configuredLabel("marketer_id", "Marketing owner")}</span><select value={text(data.marketer_id)} onChange={(event) => setValue("marketer_id", event.target.value)}><option value="">Unassigned</option>{lookups.users.map((user) => <option key={user.id} value={user.id}>{user.name}</option>)}</select></label>}
            {isConfiguredVisible("status") && <label className="company-form-field"><span>{configuredLabel("status", "Status")}</span><select value={text(data.status)} onChange={(event) => setValue("status", event.target.value)}>{["Available", "Marketing", "Interviewing", "Placed", "Inactive"].map((status) => <option key={status}>{status}</option>)}</select>{errors.status && <small className="field-error">{errors.status}</small>}</label>}
          </div>
          {isConfiguredVisible("skills") && <label className="company-form-field"><span>{configuredLabel("skills", "Skills")}</span><textarea value={text(data.skills)} onChange={(event) => setValue("skills", event.target.value)} /></label>}
          {isConfiguredVisible("notes") && <label className="company-form-field"><span>{configuredLabel("notes", "Marketing notes")}</span><textarea value={text(data.notes)} onChange={(event) => setValue("notes", event.target.value)} /></label>}
        </> : <>
          <div className="company-form-grid">
            {isConfiguredVisible("title") && <label className="company-form-field"><span>{configuredLabel("title", "Campaign title")} <b>*</b></span><input required value={text(data.title)} onChange={(event) => setValue("title", event.target.value)} />{errors.title && <small className="field-error">{errors.title}</small>}</label>}
            {isConfiguredVisible("status") && <label className="company-form-field"><span>{configuredLabel("status", "Status")}</span><select value={text(data.status)} onChange={(event) => setValue("status", event.target.value)}>{["Draft", "Scheduled", "Completed", "Cancelled"].map((status) => <option key={status}>{status}</option>)}</select>{errors.status && <small className="field-error">{errors.status}</small>}</label>}
            {isConfiguredVisible("scheduled_at") && <label className="company-form-field"><span>{configuredLabel("scheduled_at", "Scheduled date and time")}</span><input type="datetime-local" value={text(data.scheduled_at)} onChange={(event) => setValue("scheduled_at", event.target.value)} />{errors.scheduled_at && <small className="field-error">{errors.scheduled_at}</small>}</label>}
            {isConfiguredVisible("consent_confirmed") && <div className="company-form-field">
              <ToggleSwitch
                label={configuredLabel("consent_confirmed", "Consent confirmed for selected candidates")}
                checked={data.consent_confirmed === true}
                onChange={(next) => setValue("consent_confirmed", next)}
              />
              {errors.consent_confirmed && <small className="field-error">{errors.consent_confirmed}</small>}
            </div>}
          </div>
          {isConfiguredVisible("candidate_ids") && <div className="company-form-field">
            <span className="choice-field-label">{configuredLabel("candidate_ids", "Audience")} <b>*</b></span>
            <SearchableMultiSelect
              options={lookups.candidates.map((candidate) => {
                const optedIn = candidate.consent_given === true && candidate.do_not_contact !== true;
                return {
                  value: candidate.id,
                  label: candidate.name,
                  meta: `${candidate.skills || "No skills listed"}${optedIn ? " · Opted in" : " · Not opted in"}`,
                  disabled: !optedIn && !candidateIds.includes(candidate.id),
                };
              })}
              value={candidateIds}
              placeholder="Search and select opted-in candidates…"
              invalid={Boolean(errors.candidate_ids)}
              onChange={(next) => setValue("candidate_ids", next)}
            />
            {errors.candidate_ids && <small className="field-error">{errors.candidate_ids}</small>}
          </div>}
          {isConfiguredVisible("criteria") && <label className="company-form-field"><span>{configuredLabel("criteria", "Campaign criteria")}</span><textarea value={text(data.criteria)} onChange={(event) => setValue("criteria", event.target.value)} /></label>}
          {isConfiguredVisible("description") && <label className="company-form-field"><span>{configuredLabel("description", "Description")}</span><textarea value={text(data.description)} onChange={(event) => setValue("description", event.target.value)} /></label>}
        </>}
        <CustomFieldsSection
          formConfig={kind === "bench" ? benchFormConfig : hotlistFormConfig}
          userRole={userRole}
          masterData={masterData}
          values={customFields}
          errors={errors}
          onChange={(key, value) => setCustomFields((current) => ({ ...current, [key]: value }))}
        />
        {saveError && <p className="auth-form-error" role="alert">{saveError}</p>}
        <footer className="company-form-actions"><button type="button" className="secondary-button" onClick={onCancel} disabled={saving}>Cancel</button><span />
          <button type="submit" value="draft" formNoValidate className="secondary-button" disabled={saving}>{saving && <LoaderCircle className="spin" size={15} />}Save draft</button>
          <button type="submit" value="save" className="primary-button" disabled={saving}>{saving && <LoaderCircle className="spin" size={15} />}Save {kind}</button>
        </footer>
      </form>
    </section>
  </div>;
}
