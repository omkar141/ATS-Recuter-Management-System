"use client";

import { useState } from "react";
import { LoaderCircle, X } from "lucide-react";
import { ApiError } from "@/lib/ats-api";
import type { PlacementRecord } from "@/lib/ats-data";
import { DeleteRecordAction } from "@/components/ats/delete-record-action";

export function PlacementRecordDrawer({
  record, onClose, onSave, onDelete,
}: {
  record: PlacementRecord;
  onClose: () => void;
  onSave: (status: string, version: number) => Promise<PlacementRecord>;
  onDelete?: () => Promise<void>;
}) {
  const [status, setStatus] = useState(record.status);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [current, setCurrent] = useState(record);

  async function save() {
    setSaving(true);
    setError("");
    try {
      setCurrent(await onSave(status, current.version));
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : cause instanceof Error ? cause.message : "Could not update placement.");
    } finally { setSaving(false); }
  }

  const fields: Array<[string, string]> = [
    ["start_date", "Start date"], ["end_date", "End date"], ["engagement_type", "Engagement"],
    ["pay_rate", "Pay rate"], ["salary", "Salary"], ["bill_rate", "Bill rate"],
    ["work_location", "Location"], ["work_mode", "Work mode"],
    ["placement_fee_pct", "Placement fee (%)"], ["guarantee_days", "Guarantee (days)"],
    ["offer_id", "Offer ID"], ["submission_id", "Submission ID"],
  ];
  const values: Record<string, unknown> = { ...current };

  return <div className="drawer-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) onClose(); }}>
    <aside className="record-drawer" role="dialog" aria-modal="true" aria-label="Placement record">
      <header className="record-drawer-header">
        <div><p className="eyebrow">Placement</p><h2>{current.name}</h2><p>{current.detail}</p></div>
        <button type="button" className="icon-button" onClick={onClose} aria-label="Close record"><X size={19} /></button>
      </header>
      <div className="record-drawer-body">
        {onDelete && <DeleteRecordAction onDelete={onDelete} label="Delete placement" />}
        <label className="company-form-field"><span>Status</span><select value={status} onChange={(event) => setStatus(event.target.value)}><option>Active</option><option>On Hold</option><option>Completed</option><option>Terminated</option></select></label>
        <button type="button" className="primary-button" onClick={() => void save()} disabled={saving || status === current.status}>{saving && <LoaderCircle className="spin" size={15} />}Save status</button>
        {error && <p className="auth-form-error" role="alert">{error}</p>}
        <dl className="record-detail-list">{fields.map(([key, label]) => <div className="record-detail-row" key={key}>
          <dt>{label}</dt><dd>{values[key] == null || values[key] === "" ? "—" : String(values[key])}</dd>
        </div>)}</dl>
        <p className="record-drawer-meta">Owner: {current.owner} · Updated: {current.updated}</p>
      </div>
    </aside>
  </div>;
}
