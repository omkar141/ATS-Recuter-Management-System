import { ArrowRight, X } from "lucide-react";
import type { RecordRow } from "@/lib/ats-data";
import { StatusPill } from "@/components/ats/status-pill";

export function RecordDrawer({ row, onClose }: { row: RecordRow; onClose: () => void }) {
  return <div className="drawer-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <aside className="record-drawer" aria-label={`Record details: ${row.name}`}>
      <div className="drawer-header"><span>Record details</span><button className="icon-button" aria-label="Close details" onClick={onClose}><X size={19} /></button></div>
      <div className="drawer-main"><span className="drawer-id">{row.id}</span><h2>{row.name}</h2><StatusPill status={row.status} /><p className="drawer-description">{row.detail}</p></div>
      <div className="drawer-section"><h3>Record information</h3>{row.email && <div className="detail-row"><span>Email</span><strong>{row.email}</strong></div>}<div className="detail-row"><span>Owner</span><strong>{row.owner}</strong></div><div className="detail-row"><span>Last updated</span><strong>{row.updated}</strong></div><div className="detail-row"><span>Record ID</span><strong>{row.id}</strong></div></div>
      <div className="drawer-section"><h3>Recent activity</h3><div className="timeline-entry"><span className="timeline-dot" /><span><strong>Record updated</strong><small>{row.updated} · by {row.owner}</small></span></div><div className="timeline-entry"><span className="timeline-dot muted" /><span><strong>Record created</strong><small>Activity history will appear here</small></span></div></div>
      <div className="drawer-actions"><button className="secondary-button" onClick={onClose}>Close</button><button className="primary-button" onClick={onClose}>Open full record <ArrowRight size={15} /></button></div>
    </aside>
  </div>;
}
