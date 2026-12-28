"use client";

import { Pencil, X } from "lucide-react";
import type { BenchRecord, FormConfig, HotlistRecord } from "@/lib/ats-data";
import { CustomFieldsView } from "@/components/ats/custom-fields-section";
import { DeleteRecordAction } from "@/components/ats/delete-record-action";

export function BenchHotlistRecordDrawer({
  record, kind, formConfig, userRole = "user", onClose, onEdit, onDelete,
}: {
  record: BenchRecord | HotlistRecord;
  kind: "bench" | "hotlist";
  formConfig?: FormConfig;
  userRole?: string;
  onClose: () => void;
  onEdit: () => void;
  onDelete?: () => Promise<void>;
}) {
  const isBench = kind === "bench";
  const fields: Array<[string, string]> = isBench
    ? [["candidate_name", "Candidate"], ["bench_start_date", "Bench start date"], ["skills", "Skills"], ["work_auth", "Work authorization"], ["location", "Location"], ["availability", "Availability"], ["marketer_id", "Marketing owner"], ["status", "Status"], ["notes", "Notes"]]
    : [["title", "Campaign"], ["description", "Description"], ["criteria", "Criteria"], ["candidate_ids", "Candidate IDs"], ["scheduled_at", "Scheduled for"], ["consent_confirmed", "Consent confirmed"], ["status", "Status"]];
  const values: Record<string, unknown> = { ...record };

  return <div className="drawer-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <aside className="record-drawer" role="dialog" aria-modal="true" aria-label={`${isBench ? "Bench" : "Hotlist"} record`}>
      <header className="record-drawer-header">
        <div><p className="eyebrow">{isBench ? "Bench profile" : "Hotlist campaign"}</p><h2>{record.name}</h2><p>{record.detail}</p></div>
        <button type="button" className="icon-button" onClick={onClose} aria-label="Close record"><X size={19} /></button>
      </header>
      <div className="record-drawer-body">
        <button type="button" className="secondary-button" onClick={onEdit}><Pencil size={15} /> Edit</button>
        {onDelete && <DeleteRecordAction onDelete={onDelete} label={isBench ? "Delete bench profile" : "Delete hotlist"} />}
        {!isBench && <p className="record-drawer-meta">Campaign data is saved locally; no email is sent from this workspace.</p>}
        <dl className="record-detail-list">{fields.map(([key, label]) => {
          const value = values[key];
          const display = typeof value === "boolean" ? value ? "Yes" : "No"
            : Array.isArray(value) ? value.join(", ")
              : value == null || value === "" ? "—" : String(value);
          return <div className="record-detail-row" key={key}><dt>{label}</dt><dd>{display}</dd></div>;
        })}</dl>
        <CustomFieldsView formConfig={formConfig} values={record.custom_fields} userRole={userRole} />
        <p className="record-drawer-meta">Owner: {record.owner} · Updated: {record.updated}</p>
      </div>
    </aside>
  </div>;
}
