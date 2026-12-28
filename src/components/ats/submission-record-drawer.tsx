"use client";

import { Pencil, X } from "lucide-react";
import type { FormConfig, SubmissionRecord } from "@/lib/ats-data";
import { StatusPill } from "@/components/ats/status-pill";
import { CustomFieldsView } from "@/components/ats/custom-fields-section";
import { DeleteRecordAction } from "@/components/ats/delete-record-action";

export function SubmissionRecordDrawer({
  record,
  formConfig,
  userRole = "user",
  onClose,
  onEdit,
  onDelete,
}: {
  record: SubmissionRecord;
  formConfig?: FormConfig;
  userRole?: string;
  onClose: () => void;
  onEdit: () => void;
  onDelete?: () => Promise<void>;
}) {
  const rows: Array<[string, unknown]> = [
    ["Candidate", record.name?.split(" — ")[0] ?? record.candidate_id],
    ["Requirement", record.name?.split(" — ")[1] ?? record.requirement_id],
    ["Stage", record.stage],
    ["Engagement", record.engagement_type],
    ["Bill rate", record.bill_rate],
    ["Pay rate", record.pay_rate],
    ["Margin", record.margin],
    ["Right to represent", record.rtr_status],
    ["Submission method", record.submit_mode],
    ["Technical rating", record.tech_rating],
    ["Communication rating", record.comm_rating],
    ["Follow-up", record.next_follow_up],
    ["Owner", record.owner],
    ["Last updated", record.updated],
  ];

  return <div className="drawer-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <aside className="record-drawer" aria-label="Submission details">
      <div className="drawer-header"><span>Submission details</span><button className="icon-button" aria-label="Close details" onClick={onClose}><X size={19} /></button></div>
      <div className="drawer-scroll">
        <div className="drawer-main"><span className="drawer-id">{record.id}</span><h2>{record.name}</h2><StatusPill status={record.stage} /><p className="drawer-description">{record.detail}</p></div>
        <div className="drawer-section"><h3>Submission information</h3>
          {rows.map(([label, value]) => value !== null && value !== undefined && value !== "" && <div className="detail-row" key={label}><span>{label}</span><strong>{String(value)}</strong></div>)}
          {record.cover_note && <div className="detail-row"><span>Cover note</span><strong>{record.cover_note}</strong></div>}
          {record.screening_notes && <div className="detail-row"><span>Screening notes</span><strong>{record.screening_notes}</strong></div>}
          {record.resume_file && <div className="detail-row"><span>Resume</span><strong>{record.resume_file.name}</strong></div>}
        </div>
        <CustomFieldsView formConfig={formConfig} values={record.custom_fields} userRole={userRole} />
      </div>
      <div className="drawer-actions">{onDelete && <DeleteRecordAction onDelete={onDelete} label="Delete submission" />}<button className="secondary-button" onClick={onClose}>Close</button><button className="primary-button" onClick={onEdit}><Pencil size={15} />Edit submission</button></div>
    </aside>
  </div>;
}
