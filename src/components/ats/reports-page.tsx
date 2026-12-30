"use client";

import { useMemo, useState } from "react";
import {
  ArrowDownToLine,
  ArrowRight,
  BriefcaseBusiness,
  ChartNoAxesCombined,
  FileSpreadsheet,
  FilterX,
  Search,
  Send,
  UserRoundCheck,
  UsersRound,
} from "lucide-react";
import { exportRecordsToExcel } from "@/lib/excel-export";
import {
  ANALYTICS_MODULES,
  flattenAnalyticsRecords,
  formatUpdatedDate,
  isInterviewRecord,
  isOfferRecord,
  isWithinReportPeriod,
  parseUpdatedDate,
  REPORT_PERIODS,
  type AnalyticsData,
  type AnalyticsModule,
  type ReportPeriod,
} from "@/lib/ats-analytics";
import type { RecordRow, SectionId } from "@/lib/ats-data";

const PAGE_SIZE_OPTIONS = [10, 50, 100, 500, 1000] as const;

function downloadCsv(rows: ReturnType<typeof flattenAnalyticsRecords>) {
  const fields = ["Module", "Record", "Details", "Status", "Owner", "Last updated"];
  const values = rows.map((row) => [row.module, row.name, row.detail, row.status, row.owner, formatUpdatedDate(row.updated)]);
  const csvValue = (value: string) => `"${value.replaceAll('"', '""')}"`;
  const csv = [fields, ...values].map((line) => line.map(csvValue).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "staffflow-performance-report.csv";
  link.click();
  URL.revokeObjectURL(url);
}

export function ReportsPage({
  data,
  isLoading,
  error,
  onNavigate,
  onOpenRecord,
}: {
  data: AnalyticsData;
  isLoading: boolean;
  error: string;
  onNavigate: (section: SectionId) => void;
  onOpenRecord: (section: SectionId, row: RecordRow) => void;
}) {
  const [period, setPeriod] = useState<ReportPeriod>("30d");
  const [moduleFilter, setModuleFilter] = useState<"all" | AnalyticsModule>("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [ownerFilter, setOwnerFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState<number>(10);

  const periodRows = useMemo(
    () => flattenAnalyticsRecords(data).filter((record) => isWithinReportPeriod(record.updated, period)),
    [data, period],
  );
  const statuses = useMemo(() => [...new Set(periodRows.map((row) => row.status).filter(Boolean))].sort(), [periodRows]);
  const owners = useMemo(() => [...new Set(periodRows.map((row) => row.owner).filter(Boolean))].sort(), [periodRows]);
  const filteredRows = useMemo(() => {
    const query = search.trim().toLowerCase();
    return periodRows.filter((row) => {
      if (moduleFilter !== "all" && row.module !== moduleFilter) return false;
      if (statusFilter !== "all" && row.status !== statusFilter) return false;
      if (ownerFilter !== "all" && row.owner !== ownerFilter) return false;
      if (!query) return true;
      return `${row.id} ${row.module} ${row.name} ${row.detail} ${row.status} ${row.owner}`.toLowerCase().includes(query);
    }).sort((a, b) => {
      const aTime = parseUpdatedDate(a.updated)?.getTime() ?? 0;
      const bTime = parseUpdatedDate(b.updated)?.getTime() ?? 0;
      return bTime - aTime;
    });
  }, [periodRows, moduleFilter, statusFilter, ownerFilter, search]);

  const submissions = periodRows.filter((row) => row.module === "Submissions");
  const interviews = periodRows.filter(isInterviewRecord);
  const offers = periodRows.filter(isOfferRecord);
  const placements = periodRows.filter((row) => row.module === "Placements");
  const requirements = periodRows.filter((row) => row.module === "Requirements");
  const openRequirements = requirements.filter((row) => /active|open/i.test(row.status) && !/draft/i.test(row.status)).length;
  const activityRatio = (count: number) => submissions.length ? `${Math.round((count / submissions.length) * 100)}%` : "—";

  const moduleCounts = ANALYTICS_MODULES.map((module) => ({
    module,
    count: periodRows.filter((row) => row.module === module).length,
  })).filter((item) => item.count > 0).sort((a, b) => b.count - a.count);
  const maxModuleCount = Math.max(1, ...moduleCounts.map((item) => item.count));

  const performanceByOwner = useMemo(() => {
    const result = new Map<string, { submissions: number; interviews: number; offers: number; placements: number }>();
    for (const row of periodRows) {
      const owner = row.owner || "Unassigned";
      const counts = result.get(owner) ?? { submissions: 0, interviews: 0, offers: 0, placements: 0 };
      if (row.module === "Submissions") counts.submissions += 1;
      if (isInterviewRecord(row)) counts.interviews += 1;
      if (isOfferRecord(row)) counts.offers += 1;
      if (row.module === "Placements") counts.placements += 1;
      result.set(owner, counts);
    }
    return [...result.entries()]
      .map(([owner, counts]) => ({ owner, ...counts }))
      .filter((owner) => owner.submissions + owner.interviews + owner.offers + owner.placements > 0)
      .sort((a, b) => b.placements - a.placements || b.submissions - a.submissions || a.owner.localeCompare(b.owner));
  }, [periodRows]);

  const pageCount = Math.ceil(filteredRows.length / pageSize);
  const visibleRows = filteredRows.slice(page * pageSize, (page + 1) * pageSize);

  function resetFilters() {
    setPeriod("30d");
    setModuleFilter("all");
    setStatusFilter("all");
    setOwnerFilter("all");
    setSearch("");
    setPage(0);
  }

  return (
    <div className="module-content report-content">
      <div className="report-heading">
        <div>
          <div className="breadcrumb">Workspace <ArrowRight size={13} /> Reports</div>
          <h1>Reports &amp; performance</h1>
          <p>Review live recruiting activity, delivery results, and team performance.</p>
        </div>
        <div className="report-heading-actions">
          <label className="analytics-period">
            <span className="visually-hidden">Reporting period</span>
            <select value={period} onChange={(event) => { setPeriod(event.target.value as ReportPeriod); setPage(0); }}>
              {REPORT_PERIODS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </label>
          <button
            className="secondary-button"
            disabled={isLoading || filteredRows.length === 0}
            onClick={() => void exportRecordsToExcel("Reports", ["Module / Record", "Details", "Status", "Owner"], filteredRows)}
          >
            <FileSpreadsheet size={16} /> Export Excel
          </button>
          <button className="primary-button" disabled={isLoading || filteredRows.length === 0} onClick={() => downloadCsv(filteredRows)}>
            <ArrowDownToLine size={16} /> Export CSV
          </button>
        </div>
      </div>

      {error && <div className="analytics-error" role="alert"><strong>Report data is unavailable.</strong> {error}</div>}

      <section className="report-metrics" aria-label="Performance summary">
        <article className="report-metric"><span className="analytics-metric-icon tone-violet"><ChartNoAxesCombined size={17} /></span><small>Records in period</small><strong>{isLoading ? "—" : periodRows.length}</strong><span>Across loaded ATS modules</span></article>
        <article className="report-metric"><span className="analytics-metric-icon tone-sky"><BriefcaseBusiness size={17} /></span><small>Open requirements</small><strong>{isLoading ? "—" : openRequirements}</strong><span>Active or open status</span></article>
        <article className="report-metric"><span className="analytics-metric-icon tone-green"><Send size={17} /></span><small>Submissions</small><strong>{isLoading ? "—" : submissions.length}</strong><span>Updated in selected period</span></article>
        <article className="report-metric"><span className="analytics-metric-icon tone-orange"><UsersRound size={17} /></span><small>Interviews</small><strong>{isLoading ? "—" : interviews.length}</strong><span>{activityRatio(interviews.length)} of submission activity</span></article>
        <article className="report-metric"><span className="analytics-metric-icon tone-green"><UserRoundCheck size={17} /></span><small>Placements</small><strong>{isLoading ? "—" : placements.length}</strong><span>{offers.length} offers in the same period</span></article>
      </section>

      <section className="report-performance-grid">
        <div className="analytics-panel">
          <div className="analytics-panel-heading"><div><h2>Activity by module</h2><p>Records last updated in the selected period</p></div></div>
          {isLoading ? <div className="analytics-empty">Loading performance data…</div> : moduleCounts.length ? (
            <div className="analytics-bars">
              {moduleCounts.map(({ module, count }) => (
                <button className="analytics-bar-row report-module-bar" key={module} onClick={() => { setModuleFilter(module); setPage(0); }}>
                  <span title={module}>{module}</span><span className="analytics-bar-track"><span style={{ width: `${Math.max(4, (count / maxModuleCount) * 100)}%` }} /></span><strong>{count}</strong>
                </button>
              ))}
            </div>
          ) : <div className="analytics-empty"><ChartNoAxesCombined size={20} /><strong>No activity in this period</strong><span>Adjust the reporting period to view more results.</span></div>}
        </div>

        <div className="analytics-panel">
          <div className="analytics-panel-heading"><div><h2>Performance by owner</h2><p>Updated records attributed to each owner</p></div></div>
          {isLoading ? <div className="analytics-empty">Loading team performance…</div> : performanceByOwner.length ? (
            <div className="analytics-owner-list">
              <div className="analytics-owner-head report-owner-head"><span>Owner</span><span>Submissions</span><span>Interviews</span><span>Offers</span><span>Placements</span></div>
              {performanceByOwner.slice(0, 6).map((owner) => (
                <div className="analytics-owner-row report-owner-row" key={owner.owner}>
                  <strong title={owner.owner}>{owner.owner}</strong><span>{owner.submissions}</span><span>{owner.interviews}</span><span>{owner.offers}</span><span>{owner.placements}</span>
                </div>
              ))}
            </div>
          ) : <div className="analytics-empty">Owner-level performance appears when records are available.</div>}
        </div>
      </section>

      <section className="analytics-panel report-grid-panel">
        <div className="report-grid-heading">
          <div><h2>Performance data grid</h2><p>Search, filter, inspect, and export the records included in this report.</p></div>
          <span className="report-result-count" aria-live="polite">{filteredRows.length} matching records</span>
        </div>
        <div className="report-filters">
          <label className="report-search"><Search size={16} /><span className="visually-hidden">Search records</span><input value={search} onChange={(event) => { setSearch(event.target.value); setPage(0); }} placeholder="Search name, details, status, or owner" /></label>
          <label><span className="visually-hidden">Filter by module</span><select value={moduleFilter} onChange={(event) => { setModuleFilter(event.target.value as "all" | AnalyticsModule); setPage(0); }}><option value="all">All modules</option>{ANALYTICS_MODULES.map((module) => <option key={module} value={module}>{module}</option>)}</select></label>
          <label><span className="visually-hidden">Filter by status</span><select value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setPage(0); }}><option value="all">All statuses</option>{statuses.map((status) => <option key={status} value={status}>{status}</option>)}</select></label>
          <label><span className="visually-hidden">Filter by owner</span><select value={ownerFilter} onChange={(event) => { setOwnerFilter(event.target.value); setPage(0); }}><option value="all">All owners</option>{owners.map((owner) => <option key={owner} value={owner}>{owner}</option>)}</select></label>
          <button className="report-clear-button" onClick={resetFilters}><FilterX size={15} /> Clear filters</button>
        </div>

        {error ? <div className="analytics-empty" role="alert">{error}</div> : isLoading ? <div className="analytics-empty">Loading report records…</div> : visibleRows.length ? (
          <div className="table-scroll report-table-scroll">
            <table className="report-table">
              <thead><tr><th>Module</th><th>Record</th><th>Details</th><th>Status</th><th>Owner</th><th>Last updated</th><th /></tr></thead>
              <tbody>{visibleRows.map((row) => (
                <tr key={`${row.module}-${row.id}`}>
                  <td><button className="report-module-link" onClick={() => onNavigate(row.module)}>{row.module}</button></td>
                  <td><strong className="report-record-name">{row.name}</strong><small>{row.id}</small></td>
                  <td className="report-detail-cell">{row.detail || "—"}</td>
                  <td><span className="report-status">{row.status || "Unspecified"}</span></td>
                  <td>{row.owner || "Unassigned"}</td>
                  <td>{formatUpdatedDate(row.updated)}</td>
                  <td><button className="report-open-button" onClick={() => onOpenRecord(row.module, row)}>Open <ArrowRight size={13} /></button></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        ) : <div className="analytics-empty"><Search size={20} /><strong>No matching records</strong><span>Change your filters or choose a wider reporting period.</span></div>}

        <div className="report-grid-footer">
          <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
            <span>Showing <strong>{visibleRows.length ? page * pageSize + 1 : 0}–{Math.min((page + 1) * pageSize, filteredRows.length)}</strong> of <strong>{filteredRows.length}</strong></span>
            <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 13 }}>
              <span>Rows per page</span>
              <select
                aria-label="Rows per page"
                value={pageSize}
                onChange={(event) => { setPageSize(Number(event.target.value)); setPage(0); }}
              >
                {PAGE_SIZE_OPTIONS.map((size) => <option key={size} value={size}>{size}</option>)}
              </select>
            </label>
          </div>
          <div><button className="pager-button" disabled={page === 0} onClick={() => setPage((current) => Math.max(0, current - 1))}>Previous</button><span>{pageCount ? `Page ${page + 1} of ${pageCount}` : "No pages"}</span><button className="pager-button" disabled={page + 1 >= pageCount} onClick={() => setPage((current) => Math.min(pageCount - 1, current + 1))}>Next</button></div>
        </div>
      </section>
    </div>
  );
}
