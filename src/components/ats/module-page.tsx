"use client";

import { useMemo, useState } from "react";
import {
  Check,
  Clock3,
  ChevronDown,
  ChevronRight,
  Filter,
  Plus,
  Search,
} from "lucide-react";
import type { RecordRow, SectionConfig } from "@/lib/ats-data";
import { initials } from "@/lib/ats-format";
import { StatusPill } from "@/components/ats/status-pill";

type ModulePageProps = {
  section: SectionConfig;
  rows: RecordRow[];
  search: string;
  onCreate: () => void;
  onOpen: (row: RecordRow) => void;
  isLoading: boolean;
  error: string;
  onClearSearch: () => void;
};

export function ModulePage({ section, rows, search, onCreate, onOpen, isLoading, error, onClearSearch }: ModulePageProps) {
  const [statusFilter, setStatusFilter] = useState("All statuses");
  const statuses = useMemo(
    () => [...new Set(rows.map((row) => row.status.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b)),
    [rows],
  );
  const filteredRows = useMemo(() => rows.filter((row) => {
    const matchesSearch = `${row.id} ${row.name} ${row.detail} ${row.email ?? ""} ${row.status} ${row.owner}`.toLowerCase().includes(search.toLowerCase());
    const matchesStatus = statusFilter === "All statuses" || row.status.trim() === statusFilter;
    return matchesSearch && matchesStatus;
  }), [rows, search, statusFilter]);

  const canCreate = Boolean(section.action);

  return (
    <div className="module-content">
      <div className="module-heading">
        <div><h1>{section.id}</h1><p>{section.description}</p></div>
        {canCreate && <button className="primary-button" onClick={onCreate}><Plus size={17} />{section.action}</button>}
      </div>
      <div className="module-summary">
        <div><span className="summary-icon summary-indigo"><section.icon size={18} /></span><span><strong>{rows.length}</strong><small>Total records</small></span></div>
        <div><span className="summary-icon summary-green"><Check size={18} /></span><span><strong>{rows.filter((row) => /active|available|sent|filled|done/i.test(row.status)).length}</strong><small>Active</small></span></div>
        <div><span className="summary-icon summary-amber"><Clock3 size={18} /></span><span><strong>{rows.filter((row) => /pending|overdue|today|hold|review/i.test(row.status)).length}</strong><small>Needs attention</small></span></div>
      </div>
      <div className="panel records-panel">
        <div className="records-toolbar">
          <div className="records-title"><h2>All {section.id.toLowerCase()}</h2><span>{filteredRows.length} records</span></div>
          <div className="records-tools">
            <label className="filter-select"><Filter size={15} /><select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} aria-label="Filter by status"><option>All statuses</option>{statuses.map((status) => <option key={status}>{status}</option>)}</select><ChevronDown size={14} /></label>
          </div>
        </div>
        {error ? <div className="empty-state" role="alert"><strong>Could not load records</strong><p>{error}</p></div> : isLoading ? <div className="empty-state" role="status"><strong>Loading records…</strong></div> : filteredRows.length > 0 ? <div className="table-scroll">
          <table className="records-table">
            <thead><tr>{section.columns.map((column) => <th key={column}>{column}</th>)}<th aria-label="Actions" /></tr></thead>
            <tbody>{filteredRows.map((row) => <tr key={row.id} onClick={() => onOpen(row)} tabIndex={0} onKeyDown={(event) => { if (event.key === "Enter") onOpen(row); }}>
              <td><span className="record-name">{row.name}</span><span className="record-id">{row.id}</span></td>
              <td className="detail-cell">{row.detail}</td>
              <td><StatusPill status={row.status} /></td>
              <td><span className="owner-cell"><span className="owner-avatar">{initials(row.owner)}</span>{row.owner}</span></td>
              <td><button className="icon-button row-more" aria-label={`Open ${row.name}`} onClick={(event) => { event.stopPropagation(); onOpen(row); }}><ChevronRight size={18} /></button></td>
            </tr>)}</tbody>
          </table>
        </div> : <div className="empty-state"><span className="empty-icon"><Search size={20} /></span><strong>{rows.length ? "No matching records" : "No records yet"}</strong><p>{rows.length ? "Try adjusting your search or status filter." : canCreate ? "Create your first record to get started." : "Assigned tasks and follow-ups will appear here."}</p>{rows.length ? <button className="text-button" onClick={() => { setStatusFilter("All statuses"); onClearSearch(); }}>Clear filters</button> : canCreate ? <button className="primary-button" onClick={onCreate}><Plus size={16} />{section.action}</button> : null}</div>}
        <div className="table-footer"><span>Showing <strong>{filteredRows.length}</strong> of <strong>{rows.length}</strong> records</span></div>
      </div>
    </div>
  );
}
