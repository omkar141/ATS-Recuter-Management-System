"use client";

import { useMemo, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Download,
  Filter,
  Mail,
  Plus,
  Search,
} from "lucide-react";
import type { RecordRow, SectionConfig } from "@/lib/ats-data";
import { initials } from "@/lib/ats-format";
import { exportRecordsToExcel } from "@/lib/excel-export";
import { StatusPill } from "@/components/ats/status-pill";
import { SendMailDialog } from "@/components/ats/send-mail-dialog";

const PAGE_SIZE_OPTIONS = [10, 50, 100, 500, 1000] as const;

type ModulePageProps = {
  section: SectionConfig;
  rows: RecordRow[];
  search: string;
  onCreate: () => void;
  onOpen: (row: RecordRow) => void;
  isLoading: boolean;
  error: string;
  onClearSearch: () => void;
  onNotify?: (message: string, type?: "success" | "error") => void;
};

export function ModulePage({ section, rows, search, onCreate, onOpen, isLoading, error, onClearSearch, onNotify }: ModulePageProps) {
  const [statusFilter, setStatusFilter] = useState("All statuses");
  const [pageSize, setPageSize] = useState<number>(10);
  const [page, setPage] = useState<number>(1);
  const [exporting, setExporting] = useState(false);
  const [mailTarget, setMailTarget] = useState<{ open: boolean; record: RecordRow | null }>({ open: false, record: null });

  const statuses = useMemo(
    () => [...new Set(rows.map((row) => row.status.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b)),
    [rows],
  );
  const filteredRows = useMemo(() => rows.filter((row) => {
    const matchesSearch = `${row.id} ${row.name} ${row.detail} ${row.email ?? ""} ${row.status} ${row.owner}`.toLowerCase().includes(search.toLowerCase());
    const matchesStatus = statusFilter === "All statuses" || row.status.trim() === statusFilter;
    return matchesSearch && matchesStatus;
  }), [rows, search, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const startIndex = (safePage - 1) * pageSize;
  const pagedRows = filteredRows.slice(startIndex, startIndex + pageSize);
  const showFrom = filteredRows.length === 0 ? 0 : startIndex + 1;
  const showTo = Math.min(startIndex + pageSize, filteredRows.length);

  const canCreate = Boolean(section.action);

  async function handleExport() {
    if (filteredRows.length === 0) return;
    setExporting(true);
    try {
      await exportRecordsToExcel(section.id, section.columns, filteredRows);
      onNotify?.(`Exported ${filteredRows.length} ${section.id} records to Excel.`);
    } catch {
      onNotify?.("Could not export Excel file. Please try again.", "error");
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="module-content">
      <div className="module-heading">
        <div><h1>{section.id}</h1><p>{section.description}</p></div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <button
            type="button"
            className="secondary-button"
            onClick={() => setMailTarget({ open: true, record: null })}
          >
            <Mail size={15} />Send mail
          </button>
          <button
            type="button"
            className="secondary-button"
            disabled={exporting || filteredRows.length === 0}
            onClick={() => void handleExport()}
          >
            <Download size={15} />{exporting ? "Exporting…" : "Export Excel"}
          </button>
          {canCreate && <button className="primary-button" onClick={onCreate}><Plus size={17} />{section.action}</button>}
        </div>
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
            <label className="filter-select"><Filter size={15} /><select value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setPage(1); }} aria-label="Filter by status"><option>All statuses</option>{statuses.map((status) => <option key={status}>{status}</option>)}</select><ChevronDown size={14} /></label>
          </div>
        </div>
        {error ? <div className="empty-state" role="alert"><strong>Could not load records</strong><p>{error}</p></div> : isLoading ? <div className="empty-state" role="status"><strong>Loading records…</strong></div> : pagedRows.length > 0 ? <div className="table-scroll">
          <table className="records-table">
            <thead><tr>{section.columns.map((column) => <th key={column}>{column}</th>)}<th aria-label="Actions" /></tr></thead>
            <tbody>{pagedRows.map((row) => <tr key={row.id} onClick={() => onOpen(row)} tabIndex={0} onKeyDown={(event) => { if (event.key === "Enter") onOpen(row); }}>
              <td><span className="record-name">{row.name}</span><span className="record-id">{row.id}</span></td>
              <td className="detail-cell">{row.detail}</td>
              <td><StatusPill status={row.status} /></td>
              <td><span className="owner-cell"><span className="owner-avatar">{initials(row.owner)}</span>{row.owner}</span></td>
              <td>
                <div style={{ display: "flex", alignItems: "center", gap: 4, justifyContent: "flex-end" }}>
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={`Email ${row.name}`}
                    title="Send email"
                    onClick={(event) => { event.stopPropagation(); setMailTarget({ open: true, record: row }); }}
                  >
                    <Mail size={16} />
                  </button>
                  <button className="icon-button row-more" aria-label={`Open ${row.name}`} onClick={(event) => { event.stopPropagation(); onOpen(row); }}><ChevronRight size={18} /></button>
                </div>
              </td>
            </tr>)}</tbody>
          </table>
        </div> : <div className="empty-state"><span className="empty-icon"><Search size={20} /></span><strong>{rows.length ? "No matching records" : "No records yet"}</strong><p>{rows.length ? "Try adjusting your search or status filter." : canCreate ? "Create your first record to get started." : "Assigned tasks and follow-ups will appear here."}</p>{rows.length ? <button className="text-button" onClick={() => { setStatusFilter("All statuses"); setPage(1); onClearSearch(); }}>Clear filters</button> : canCreate ? <button className="primary-button" onClick={onCreate}><Plus size={16} />{section.action}</button> : null}</div>}
        <div className="table-footer" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
          <span>Showing <strong>{showFrom}–{showTo}</strong> of <strong>{filteredRows.length}</strong> records</span>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12.5, color: "var(--muted)" }}>
              Per page
              <select
                aria-label="Records per page"
                value={pageSize}
                onChange={(event) => { setPageSize(Number(event.target.value)); setPage(1); }}
                style={{ padding: "4px 8px", borderRadius: 6, border: "1px solid var(--border)", background: "var(--surface)", color: "var(--text)" }}
              >
                {PAGE_SIZE_OPTIONS.map((size) => <option key={size} value={size}>{size}</option>)}
              </select>
            </label>
            <div style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              <button
                type="button"
                className="secondary-button"
                style={{ padding: "4px 8px" }}
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                aria-label="Previous page"
              >
                <ChevronLeft size={14} />
              </button>
              <span style={{ fontSize: 12.5, color: "var(--muted)" }}>Page <strong>{safePage}</strong> of <strong>{totalPages}</strong></span>
              <button
                type="button"
                className="secondary-button"
                style={{ padding: "4px 8px" }}
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                aria-label="Next page"
              >
                <ChevronRight size={14} />
              </button>
            </div>
          </div>
        </div>
      </div>
      {mailTarget.open && (
        <SendMailDialog
          moduleName={section.id}
          record={mailTarget.record}
          onClose={() => setMailTarget({ open: false, record: null })}
          onSent={(msg) => { setMailTarget({ open: false, record: null }); onNotify?.(msg); }}
        />
      )}
    </div>
  );
}
