"use client";

import { useMemo, useState } from "react";
import {
  Check,
  Clock3,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Filter,
  MoreHorizontal,
  Plus,
  Search,
  SlidersHorizontal,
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
};

export function ModulePage({ section, rows, search, onCreate, onOpen, isLoading, error }: ModulePageProps) {
  const [statusFilter, setStatusFilter] = useState("All statuses");
  const filteredRows = useMemo(() => rows.filter((row) => {
    const matchesSearch = `${row.id} ${row.name} ${row.detail} ${row.email ?? ""} ${row.status} ${row.owner}`.toLowerCase().includes(search.toLowerCase());
    const matchesStatus = statusFilter === "All statuses" || row.status.toLowerCase().includes(statusFilter.toLowerCase());
    return matchesSearch && matchesStatus;
  }), [rows, search, statusFilter]);

  return (
    <div className="module-content">
      <div className="module-heading">
        <div><div className="breadcrumb">Workspace <ChevronRight size={13} /> {section.id}</div><h1>{section.id}</h1><p>{section.description}</p></div>
        <button className="primary-button" onClick={onCreate}><Plus size={17} />{section.action}</button>
      </div>
      <div className="module-summary">
        <div><span className="summary-icon summary-indigo"><section.icon size={18} /></span><span><strong>{rows.length}</strong><small>{section.id === "Requirements" ? "Open records" : "Total records"}</small></span></div>
        <div><span className="summary-icon summary-green"><Check size={18} /></span><span><strong>{rows.filter((row) => /active|available|sent|filled|done/i.test(row.status)).length}</strong><small>Active</small></span></div>
        <div><span className="summary-icon summary-amber"><Clock3 size={18} /></span><span><strong>{rows.filter((row) => /pending|overdue|today|hold|review/i.test(row.status)).length}</strong><small>Needs attention</small></span></div>
      </div>
      <div className="panel records-panel">
        <div className="records-toolbar">
          <div className="records-title"><h2>All {section.id.toLowerCase()}</h2><span>{filteredRows.length} records</span></div>
          <div className="records-tools">
            <label className="filter-select"><Filter size={15} /><select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} aria-label="Filter by status"><option>All statuses</option><option>Active</option><option>Pending</option><option>Available</option><option>Overdue</option></select><ChevronDown size={14} /></label>
            <button className="filter-select chooser-button"><SlidersHorizontal size={15} /><span>Columns</span></button>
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
              <td><button className="icon-button row-more" aria-label={`More actions for ${row.name}`} onClick={(event) => { event.stopPropagation(); onOpen(row); }}><MoreHorizontal size={18} /></button></td>
            </tr>)}</tbody>
          </table>
        </div> : <div className="empty-state"><span className="empty-icon"><Search size={20} /></span><strong>No matching records</strong><p>Try a different search or clear the selected status.</p><button className="text-button" onClick={() => setStatusFilter("All statuses")}>Clear filters</button></div>}
        <div className="table-footer"><span>Showing <strong>{filteredRows.length}</strong> of <strong>{rows.length}</strong> records</span><div><button className="pager-button" disabled><ChevronLeft size={16} />Previous</button><button className="pager-button" disabled>Next<ChevronRight size={16} /></button></div></div>
      </div>
    </div>
  );
}
