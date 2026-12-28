"use client";

import { ArrowRight, Pencil, X } from "lucide-react";
import type { FormConfig, InterviewRecord, OfferRecord } from "@/lib/ats-data";
import { CustomFieldsView } from "@/components/ats/custom-fields-section";
import { DeleteRecordAction } from "@/components/ats/delete-record-action";

function show(value: unknown) {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (Array.isArray(value)) {
    if (!value.length) return "—";
    return value.map((item) => {
      if (typeof item !== "object" || item === null) return String(item);
      if ("name" in item && typeof item.name === "string") return item.name;
      if ("item" in item && typeof item.item === "string") {
        return item.status ? `${item.item} (${String(item.status)})` : item.item;
      }
      return String(item);
    }).join(", ");
  }
  return String(value);
}

export function InterviewOfferRecordDrawer({
  record, kind, formConfig, userRole = "user", onClose, onEdit, onStartPlacement, onDelete,
}: {
  record: InterviewRecord | OfferRecord;
  kind: "interview" | "offer";
  formConfig?: FormConfig;
  userRole?: string;
  onClose: () => void;
  onEdit: () => void;
  onStartPlacement?: () => void;
  onDelete?: () => Promise<void>;
}) {
  const isInterview = kind === "interview";
  const fields: Array<[string, string]> = isInterview
    ? [
      ["submission_name", "Submission"], ["round_no", "Round"], ["type", "Type"],
      ["interview_date", "Date"], ["start_time", "Time"], ["time_zone", "Time zone"],
      ["duration_min", "Duration (minutes)"], ["mode", "Mode"], ["meeting_url", "Meeting URL"],
      ["location", "Location"], ["dial_in", "Dial-in"], ["panel", "Panel"],
      ["coordinator_id", "Coordinator"], ["status", "Status"], ["tech_score", "Technical score"],
      ["comm_score", "Communication score"], ["fit_score", "Fit score"], ["result", "Result"],
      ["comments", "Feedback"], ["next_step", "Next step"],
    ]
    : [
      ["submission_name", "Submission"], ["offer_date", "Offer date"], ["engagement_type", "Engagement"],
      ["pay_rate", "Pay rate"], ["salary", "Salary"], ["rate_unit", "Rate unit"], ["bill_rate", "Bill rate"],
      ["start_date", "Start date"], ["end_date", "End date"], ["duration_months", "Duration (months)"],
      ["work_location", "Work location"], ["work_mode", "Work mode"], ["benefits", "Benefits"],
      ["per_diem", "Per diem"], ["joining_bonus", "Joining bonus"], ["conversion_fee", "Conversion fee"],
      ["placement_fee_pct", "Placement fee (%)"], ["guarantee_days", "Guarantee (days)"],
      ["valid_until", "Valid until"], ["status", "Status"], ["decline_reason", "Decline reason"],
      ["offer_file", "Offer document"], ["signed_file", "Signed document"], ["onboarding", "Onboarding"],
    ];
  const recordData: Record<string, unknown> = { ...record };

  return <div className="drawer-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <aside className="record-drawer" role="dialog" aria-modal="true" aria-label={`${isInterview ? "Interview" : "Offer"} record`}>
      <header className="record-drawer-header">
        <div><p className="eyebrow">{isInterview ? "Interview" : "Offer"}</p><h2>{record.name}</h2><p>{record.detail}</p></div>
        <button type="button" className="icon-button" onClick={onClose} aria-label="Close record"><X size={19} /></button>
      </header>
      <div className="record-drawer-body">
        <div className="record-drawer-actions">
          <button type="button" className="secondary-button" onClick={onEdit}><Pencil size={15} /> Edit</button>
          {onDelete && <DeleteRecordAction onDelete={onDelete} label={isInterview ? "Delete interview" : "Delete offer"} />}
          {!isInterview && record.status === "Accepted" && onStartPlacement && <button type="button" className="primary-button" onClick={onStartPlacement}>Start placement <ArrowRight size={15} /></button>}
        </div>
        <dl className="record-detail-list">{fields.map(([key, label]) => {
          const value = recordData[key];
          const display = value && typeof value === "object" && "name" in value ? (value as { name: string }).name : show(value);
          return <div className="record-detail-row" key={key}><dt>{label}</dt><dd>{display}</dd></div>;
        })}</dl>
        <CustomFieldsView formConfig={formConfig} values={record.custom_fields} userRole={userRole} />
        <p className="record-drawer-meta">Owner: {record.owner} · Updated: {record.updated}</p>
      </div>
    </aside>
  </div>;
}
