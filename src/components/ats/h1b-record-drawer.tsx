"use client";

import { useState } from "react";
import { Eye, Pencil, X } from "lucide-react";
import { revealH1B } from "@/lib/ats-api";
import type { FormConfig, H1BRecord } from "@/lib/ats-data";
import { StatusPill } from "@/components/ats/status-pill";
import { CustomFieldsView } from "@/components/ats/custom-fields-section";
import { DeleteRecordAction } from "@/components/ats/delete-record-action";

const privateLabels = {
  date_of_birth: "Date of birth",
  passport_no: "Passport number",
  ssn: "SSN",
} as const;

export function H1BRecordDrawer({
  record,
  formConfig,
  onClose,
  onEdit,
  onDelete,
}: {
  record: H1BRecord;
  formConfig?: FormConfig;
  onClose: () => void;
  onEdit: () => void;
  onDelete?: () => Promise<void>;
}) {
  const [reason, setReason] = useState("");
  const [revealed, setRevealed] = useState<Partial<Record<keyof typeof privateLabels, string | null>>>({});
  const [error, setError] = useState("");
  const [isRevealing, setIsRevealing] = useState(false);

  async function reveal(field: keyof typeof privateLabels) {
    setIsRevealing(true);
    setError("");
    try {
      const result = await revealH1B(record.id, [field], reason);
      setRevealed((current) => ({ ...current, [field]: result.personal[field] }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not reveal this personal field.");
    } finally {
      setIsRevealing(false);
    }
  }

  const detailRows: Array<[string, unknown]> = [
    ["Owner", record.owner],
    ["Source", record.source],
    ["Candidate", record.candidate_id],
    ["Current employer", record.current_employer],
    ["Visa type", record.visa_type],
    ["Current receipt", record.receipt_no_current],
    ["I-94 expiry", record.i94_expiry],
    ["Max-out date", record.max_out_date],
    ["Next action", record.next_action],
    ["Next action due", record.next_action_due],
    ["Last updated", record.updated],
  ];

  return <div className="drawer-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <aside className="record-drawer" aria-label="H1B case details">
      <div className="drawer-header"><span>Restricted H1B case</span><button className="icon-button" aria-label="Close details" onClick={onClose}><X size={19} /></button></div>
      <div className="drawer-scroll">
        <div className="drawer-main"><span className="drawer-id">{record.id}</span><h2>{record.legal_name || record.name}</h2><StatusPill status={record.stage} /><p className="drawer-description">Immigration case details are restricted to administrators and are not used for candidate matching.</p></div>
        <div className="drawer-section"><h3>Personal identifiers</h3>
          {Object.entries(privateLabels).map(([field, label]) => <div className="detail-row" key={field}><span>{label}</span><strong>{revealed[field as keyof typeof privateLabels] ?? record.personal[field as keyof typeof privateLabels] ?? "Not provided"}</strong>
            <button type="button" className="text-button" disabled={isRevealing || !reason.trim()} onClick={() => void reveal(field as keyof typeof privateLabels)} aria-label={`Reveal ${label}`}><Eye size={14} />Reveal</button>
          </div>)}
          <label className="company-form-field"><span>Reason required for audited reveal</span><input maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Enter a business reason" /></label>
          {error && <p className="auth-form-error" role="alert">{error}</p>}
        </div>
        <div className="drawer-section"><h3>Case information</h3>{detailRows.map(([label, value]) => value !== null && value !== undefined && value !== "" && <div className="detail-row" key={label}><span>{label}</span><strong>{String(value)}</strong></div>)}</div>
        <div className="drawer-section"><h3>Document checklist</h3>{record.documents.map((item) => <div className="detail-row" key={item.id ?? item.type}><span>{item.type}</span><strong>{item.status}{item.expiry ? ` · expires ${item.expiry}` : ""}</strong></div>)}</div>
        <div className="drawer-section"><h3>Costs</h3>{record.costs.map((item) => <div className="detail-row" key={item.id ?? item.type}><span>{item.type}</span><strong>{item.amount.toFixed(2)}{item.paid_by ? ` · ${item.paid_by}` : ""}</strong></div>)}</div>
        <CustomFieldsView formConfig={formConfig} values={record.custom_fields} userRole="admin" />
      </div>
      <div className="drawer-actions">{onDelete && <DeleteRecordAction onDelete={onDelete} label="Delete case" />}<button className="secondary-button" onClick={onClose}>Close</button><button className="primary-button" onClick={onEdit}><Pencil size={15} />Edit case</button></div>
    </aside>
  </div>;
}
