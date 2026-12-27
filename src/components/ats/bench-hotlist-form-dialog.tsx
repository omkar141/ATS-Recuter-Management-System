"use client";

import { useEffect, useState, type FormEvent } from "react";
import { LoaderCircle, X } from "lucide-react";
import { ApiError, getBenchLookups, getHotlistLookups } from "@/lib/ats-api";
import type { BenchRecord, HotlistRecord } from "@/lib/ats-data";

type Data = Record<string, unknown>;
type Props = {
  initialBench?: BenchRecord;
  initialHotlist?: HotlistRecord;
  onCancel: () => void;
  onSaveBench: (input: { data: Data; draft: boolean; version?: number }) => Promise<BenchRecord>;
  onSaveHotlist: (input: { data: Data; draft: boolean; version?: number }) => Promise<HotlistRecord>;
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
  const result = { ...defaults, ...record };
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
  initialBench, initialHotlist, onCancel, onSaveBench, onSaveHotlist, onSavedBench, onSavedHotlist,
}: Props) {
  const [kind, setKind] = useState<"bench" | "hotlist">(initialBench ? "bench" : "hotlist");
  const existing = initialBench ?? initialHotlist;
  const [data, setData] = useState<Data>(() => valuesFor(existing, initialBench ? benchDefaults : hotlistDefaults));
  const [lookups, setLookups] = useState<{ candidates: Array<{ id: string; name: string; work_auth?: string | null; city?: string | null; state?: string | null; availability?: string | null; skills?: string | null; consent_given?: boolean | null; do_not_contact?: boolean }>; users: Array<{ id: string; name: string }> }>({ candidates: [], users: [] });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saveError, setSaveError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    const load = kind === "bench" ? getBenchLookups() : getHotlistLookups().then((result) => ({ ...result, users: [] }));
    load.then((result) => { if (active) setLookups(result); })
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
        const saved = await onSaveBench({ data, draft, ...(initialBench ? { version: initialBench.version } : {}) });
        onSavedBench(saved);
      } else {
        const scheduledAt = typeof data.scheduled_at === "string" && data.scheduled_at
          ? new Date(data.scheduled_at).toISOString()
          : null;
        const saved = await onSaveHotlist({
          data: { ...data, scheduled_at: scheduledAt },
          draft,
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
            <label className="company-form-field"><span>Candidate <b>*</b></span><select required={!initialBench?.is_draft} value={text(data.candidate_id)} onChange={(event) => {
              const candidate = lookups.candidates.find((row) => row.id === event.target.value);
              setData((current) => ({
                ...current,
                candidate_id: event.target.value,
                work_auth: candidate?.work_auth ?? "",
                location: [candidate?.city, candidate?.state].filter(Boolean).join(", "),
                availability: candidate?.availability ?? "",
                skills: candidate?.skills ?? "",
              }));
            }}><option value="">Select candidate…</option>{lookups.candidates.map((candidate) => <option key={candidate.id} value={candidate.id}>{candidate.name}</option>)}</select>{errors.candidate_id && <small className="field-error">{errors.candidate_id}</small>}</label>
            <label className="company-form-field"><span>Bench start date <b>*</b></span><input type="date" required={!initialBench?.is_draft} value={text(data.bench_start_date)} onChange={(event) => setValue("bench_start_date", event.target.value)} />{errors.bench_start_date && <small className="field-error">{errors.bench_start_date}</small>}</label>
            <label className="company-form-field"><span>Work authorization</span><input value={text(data.work_auth)} onChange={(event) => setValue("work_auth", event.target.value)} /></label>
            <label className="company-form-field"><span>Location</span><input value={text(data.location)} onChange={(event) => setValue("location", event.target.value)} /></label>
            <label className="company-form-field"><span>Availability</span><input value={text(data.availability)} onChange={(event) => setValue("availability", event.target.value)} /></label>
            <label className="company-form-field"><span>Marketing owner</span><select value={text(data.marketer_id)} onChange={(event) => setValue("marketer_id", event.target.value)}><option value="">Unassigned</option>{lookups.users.map((user) => <option key={user.id} value={user.id}>{user.name}</option>)}</select></label>
            <label className="company-form-field"><span>Status</span><select value={text(data.status)} onChange={(event) => setValue("status", event.target.value)}>{["Available", "Marketing", "Interviewing", "Placed", "Inactive"].map((status) => <option key={status}>{status}</option>)}</select>{errors.status && <small className="field-error">{errors.status}</small>}</label>
          </div>
          <label className="company-form-field"><span>Skills</span><textarea value={text(data.skills)} onChange={(event) => setValue("skills", event.target.value)} /></label>
          <label className="company-form-field"><span>Marketing notes</span><textarea value={text(data.notes)} onChange={(event) => setValue("notes", event.target.value)} /></label>
        </> : <>
          <div className="company-form-grid">
            <label className="company-form-field"><span>Campaign title <b>*</b></span><input required value={text(data.title)} onChange={(event) => setValue("title", event.target.value)} />{errors.title && <small className="field-error">{errors.title}</small>}</label>
            <label className="company-form-field"><span>Status</span><select value={text(data.status)} onChange={(event) => setValue("status", event.target.value)}>{["Draft", "Scheduled", "Completed", "Cancelled"].map((status) => <option key={status}>{status}</option>)}</select>{errors.status && <small className="field-error">{errors.status}</small>}</label>
            <label className="company-form-field"><span>Scheduled date and time</span><input type="datetime-local" value={text(data.scheduled_at)} onChange={(event) => setValue("scheduled_at", event.target.value)} />{errors.scheduled_at && <small className="field-error">{errors.scheduled_at}</small>}</label>
            <label className="company-form-field"><span><input type="checkbox" checked={data.consent_confirmed === true} onChange={(event) => setValue("consent_confirmed", event.target.checked)} /> Consent confirmed for selected candidates</span>{errors.consent_confirmed && <small className="field-error">{errors.consent_confirmed}</small>}</label>
          </div>
          <label className="company-form-field"><span>Audience <b>*</b></span><select multiple size={8} value={candidateIds} onChange={(event) => setValue("candidate_ids", Array.from(event.target.selectedOptions, (option) => option.value))}>{lookups.candidates.map((candidate) => {
            const optedIn = candidate.consent_given === true && candidate.do_not_contact !== true;
            return <option key={candidate.id} value={candidate.id} disabled={!optedIn && !candidateIds.includes(candidate.id)}>{candidate.name} · {candidate.skills ?? "No skills listed"}{optedIn ? "" : " · Not opted in"}</option>;
          })}</select>{errors.candidate_ids && <small className="field-error">{errors.candidate_ids}</small>}</label>
          <label className="company-form-field"><span>Campaign criteria</span><textarea value={text(data.criteria)} onChange={(event) => setValue("criteria", event.target.value)} /></label>
          <label className="company-form-field"><span>Description</span><textarea value={text(data.description)} onChange={(event) => setValue("description", event.target.value)} /></label>
        </>}
        {saveError && <p className="auth-form-error" role="alert">{saveError}</p>}
        <footer className="company-form-actions"><button type="button" className="secondary-button" onClick={onCancel} disabled={saving}>Cancel</button><span />
          <button type="submit" value="draft" formNoValidate className="secondary-button" disabled={saving}>{saving && <LoaderCircle className="spin" size={15} />}Save draft</button>
          <button type="submit" value="save" className="primary-button" disabled={saving}>{saving && <LoaderCircle className="spin" size={15} />}Save {kind}</button>
        </footer>
      </form>
    </section>
  </div>;
}
