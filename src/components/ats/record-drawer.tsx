"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowRight, Pencil, X } from "lucide-react";
import type { RecordActivity, RecordRow } from "@/lib/ats-data";
import type { RecordChanges } from "@/lib/ats-api";
import { getRecordActivity } from "@/lib/ats-api";
import { StatusPill } from "@/components/ats/status-pill";
import { DeleteRecordAction } from "@/components/ats/delete-record-action";

const fieldLabels: Record<string, string> = {
  name: "Name",
  detail: "Details",
  email: "Email",
  status: "Status",
};

type RecordDrawerProps = {
  row: RecordRow;
  demoMode: boolean;
  initialActivity: RecordActivity[];
  onSave: (changes: RecordChanges) => Promise<RecordRow>;
  onClose: () => void;
};

export function RecordDrawer({ row, demoMode, initialActivity, onSave, onDelete, onClose }: RecordDrawerProps & { onDelete?: () => Promise<void> }) {
  const [isEditing, setIsEditing] = useState(false);
  const [name, setName] = useState(row.name);
  const [detail, setDetail] = useState(row.detail);
  const [email, setEmail] = useState(row.email ?? "");
  const [status, setStatus] = useState(row.status);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [activity, setActivity] = useState(initialActivity);
  const [isLoadingActivity, setIsLoadingActivity] = useState(!demoMode);
  const [activityError, setActivityError] = useState("");
  const activityRequestId = useRef(0);

  useEffect(() => {
    if (demoMode) return;

    let isCurrent = true;
    const requestId = ++activityRequestId.current;
    getRecordActivity(row.id)
      .then((events) => {
        if (isCurrent && requestId === activityRequestId.current) setActivity(events);
      })
      .catch((error: unknown) => {
        if (isCurrent && requestId === activityRequestId.current) {
          setActivityError(error instanceof Error ? error.message : "Could not load activity.");
        }
      })
      .finally(() => {
        if (isCurrent && requestId === activityRequestId.current) setIsLoadingActivity(false);
      });

    return () => {
      isCurrent = false;
    };
  }, [demoMode, row.id]);

  function cancelEdit() {
    setName(row.name);
    setDetail(row.detail);
    setEmail(row.email ?? "");
    setStatus(row.status);
    setSaveError("");
    setIsEditing(false);
  }

  async function submitEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsSaving(true);
    setSaveError("");
    try {
      const saved = await onSave({
        name: name.trim(),
        detail: detail.trim(),
        email: email.trim(),
        status: status.trim(),
      });
      setName(saved.name);
      setDetail(saved.detail);
      setEmail(saved.email ?? "");
      setStatus(saved.status);
      setIsEditing(false);
      if (!demoMode) {
        const requestId = ++activityRequestId.current;
        try {
          const events = await getRecordActivity(row.id);
          if (requestId === activityRequestId.current) {
            setActivity(events);
            setActivityError("");
          }
        } catch (error) {
          if (requestId === activityRequestId.current) {
            setActivityError(error instanceof Error ? error.message : "Could not load activity.");
          }
        }
      }
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "Could not update this record.");
    } finally {
      setIsSaving(false);
    }
  }

  function formatDate(value: string) {
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? value
      : new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(date);
  }

  const activityEntries = demoMode ? initialActivity : activity;

  return <div className="drawer-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <aside className="record-drawer" aria-label={`Record details: ${row.name}`}>
      <div className="drawer-header"><span>Record details</span><button className="icon-button" aria-label="Close details" onClick={onClose}><X size={19} /></button></div>
      <div className="drawer-scroll">
        {isEditing
          ? <form id="record-edit-form" className="drawer-edit-form" onSubmit={submitEdit}>
            <h2>Edit record</h2>
            <label className="form-field"><span>Name <b>*</b></span><input required maxLength={200} value={name} onChange={(event) => setName(event.target.value)} /></label>
            <label className="form-field"><span>Details</span><textarea maxLength={5000} value={detail} onChange={(event) => setDetail(event.target.value)} /></label>
            <label className="form-field"><span>Email address</span><input type="email" maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} /></label>
            <label className="form-field"><span>Status <b>*</b></span><input required maxLength={100} value={status} onChange={(event) => setStatus(event.target.value)} /></label>
            {saveError && <p className="auth-form-error" role="alert">{saveError}</p>}
          </form>
          : <>
            <div className="drawer-main"><span className="drawer-id">{row.id}</span><h2>{row.name}</h2><StatusPill status={row.status} /><p className="drawer-description">{row.detail}</p></div>
            <div className="drawer-section"><h3>Record information</h3>{row.email && <div className="detail-row"><span>Email</span><strong>{row.email}</strong></div>}<div className="detail-row"><span>Owner</span><strong>{row.owner}</strong></div><div className="detail-row"><span>Last updated</span><strong>{row.updated}</strong></div><div className="detail-row"><span>Record ID</span><strong>{row.id}</strong></div></div>
          </>}
        <div className="drawer-section">
          <h3>Activity history</h3>
          {activityError && <p className="auth-form-error" role="alert">{activityError}</p>}
          {isLoadingActivity
            ? <p className="activity-empty" role="status">Loading activity…</p>
            : activityEntries.length > 0
              ? activityEntries.map((event) => <div className="timeline-entry" key={event.id}>
                <span className="timeline-dot" />
                <span>
                  <strong>{event.action === "created" ? "Record created" : "Record updated"}</strong>
                  <small>{formatDate(event.createdAt)} · by {event.actor}</small>
                  {Object.entries(event.changes).map(([key, change]) => <small className="timeline-change" key={key}>
                    <b>{fieldLabels[key] ?? key}:</b> {change.from ?? "—"} <ArrowRight size={11} /> {change.to ?? "—"}
                  </small>)}
                </span>
              </div>)
              : !activityError && <p className="activity-empty">No activity has been recorded for this record yet.</p>}
        </div>
      </div>
      <div className="drawer-actions">
        {isEditing
          ? <><button className="secondary-button" type="button" onClick={cancelEdit} disabled={isSaving}>Cancel</button><button className="primary-button" type="submit" form="record-edit-form" disabled={isSaving}>{isSaving ? "Saving…" : "Save changes"}</button></>
          : <>{onDelete && <DeleteRecordAction onDelete={onDelete} />}<button className="secondary-button" onClick={onClose}>Close</button><button className="primary-button" onClick={() => setIsEditing(true)}><Pencil size={15} />Edit record</button></>}
      </div>
    </aside>
  </div>;
}
