"use client";

import { useMemo, useState } from "react";
import {
  ArrowRight,
  BriefcaseBusiness,
  CalendarDays,
  ChartNoAxesCombined,
  FileStack,
  Send,
  UsersRound,
  UserRoundCheck,
} from "lucide-react";
import type { SectionId } from "@/lib/ats-data";
import {
  flattenAnalyticsRecords,
  formatUpdatedDate,
  isInterviewRecord,
  isWithinReportPeriod,
  parseUpdatedDate,
  REPORT_PERIODS,
  type AnalyticsData,
  type ReportPeriod,
} from "@/lib/ats-analytics";

const shortcuts: Array<{ label: string; section: SectionId; icon: typeof BriefcaseBusiness }> = [
  { label: "Requirements", section: "Requirements", icon: BriefcaseBusiness },
  { label: "Candidates", section: "Candidates", icon: UsersRound },
  { label: "Submissions", section: "Submissions", icon: Send },
  { label: "Placements", section: "Placements", icon: UserRoundCheck },
];

export function Dashboard({
  onNavigate,
  userName,
  data,
  isLoading,
  error,
}: {
  onNavigate: (section: SectionId) => void;
  userName: string;
  data: AnalyticsData;
  isLoading: boolean;
  error: string;
}) {
  const [period, setPeriod] = useState<ReportPeriod>("30d");
  const records = useMemo(
    () => flattenAnalyticsRecords(data).filter((record) => isWithinReportPeriod(record.updated, period)),
    [data, period],
  );
  const requirements = records.filter((record) => record.module === "Requirements");
  const candidates = records.filter((record) => record.module === "Candidates");
  const submissions = records.filter((record) => record.module === "Submissions");
  const placements = records.filter((record) => record.module === "Placements");
  const activeRequirements = requirements.filter((record) => /active|open/i.test(record.status) && !/draft/i.test(record.status));

  const stageCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const submission of submissions) {
      const stage = submission.status.trim() || "Unspecified";
      counts.set(stage, (counts.get(stage) ?? 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
  }, [submissions]);
  const maxStageCount = Math.max(1, ...stageCounts.map(([, count]) => count));

  const ownerPerformance = useMemo(() => {
    const owners = new Map<string, { submissions: number; interviews: number; placements: number }>();
    for (const record of records) {
      const owner = record.owner || "Unassigned";
      const performance = owners.get(owner) ?? { submissions: 0, interviews: 0, placements: 0 };
      if (record.module === "Submissions") performance.submissions += 1;
      if (isInterviewRecord(record)) performance.interviews += 1;
      if (record.module === "Placements") performance.placements += 1;
      owners.set(owner, performance);
    }
    return [...owners.entries()]
      .map(([owner, performance]) => ({ owner, ...performance }))
      .filter((owner) => owner.submissions + owner.interviews + owner.placements > 0)
      .sort((a, b) => b.placements - a.placements || b.submissions - a.submissions || a.owner.localeCompare(b.owner))
      .slice(0, 5);
  }, [records]);

  const recentRecords = useMemo(() => [...records].sort((a, b) => {
    const aTime = parseUpdatedDate(a.updated)?.getTime() ?? 0;
    const bTime = parseUpdatedDate(b.updated)?.getTime() ?? 0;
    return bTime - aTime;
  }).slice(0, 6), [records]);
  const now = new Date();
  const greeting = now.getUTCHours() < 12 ? "Good morning" : now.getUTCHours() < 18 ? "Good afternoon" : "Good evening";
  const todayLabel = new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" }).format(now);

  const metrics = [
    { label: "Open requirements", value: activeRequirements.length, note: `${requirements.length} total in period`, icon: BriefcaseBusiness, tone: "violet", section: "Requirements" as const },
    { label: "Candidates", value: candidates.length, note: "updated in selected period", icon: UsersRound, tone: "sky", section: "Candidates" as const },
    { label: "Submissions", value: submissions.length, note: `${stageCounts.length} active stage${stageCounts.length === 1 ? "" : "s"}`, icon: Send, tone: "green", section: "Submissions" as const },
    { label: "Placements", value: placements.length, note: "updated in selected period", icon: UserRoundCheck, tone: "orange", section: "Placements" as const },
  ];

  return (
    <div className="dashboard-content analytics-page">
      <section className="analytics-heading">
        <div>
          <span className="analytics-overline"><span className="live-dot" /> RECRUITING OVERVIEW · {todayLabel.toUpperCase()}</span>
          <h1>{greeting}, {userName.split(" ")[0]}</h1>
          <p>Live activity and delivery performance across your workspace.</p>
        </div>
        <label className="analytics-period">
          <CalendarDays size={16} />
          <span className="visually-hidden">Dashboard reporting period</span>
          <select value={period} onChange={(event) => setPeriod(event.target.value as ReportPeriod)}>
            {REPORT_PERIODS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </label>
      </section>

      {error && <div className="analytics-error" role="alert"><strong>Dashboard data is unavailable.</strong> {error}</div>}

      <section className="analytics-metrics" aria-label="Recruiting performance">
        {metrics.map((metric) => {
          const Icon = metric.icon;
          return (
            <button className="analytics-metric" key={metric.label} onClick={() => onNavigate(metric.section)}>
              <span className={`analytics-metric-icon tone-${metric.tone}`}><Icon size={18} /></span>
              <span className="analytics-metric-copy"><span>{metric.label}</span><strong>{isLoading ? "—" : metric.value}</strong><small>{isLoading ? "Loading live data…" : metric.note}</small></span>
              <ArrowRight className="analytics-metric-arrow" size={16} />
            </button>
          );
        })}
      </section>

      <section className="analytics-shortcuts" aria-label="Quick navigation">
        {shortcuts.map(({ label, section, icon: Icon }) => (
          <button key={section} onClick={() => onNavigate(section)}><Icon size={16} /><span>{label}</span><ArrowRight size={14} /></button>
        ))}
        <button onClick={() => onNavigate("Reports")}><ChartNoAxesCombined size={16} /><span>Performance reports</span><ArrowRight size={14} /></button>
      </section>

      <section className="analytics-dashboard-grid">
        <div className="analytics-panel">
          <div className="analytics-panel-heading">
            <div><h2>Submission stages</h2><p>Current records updated in the selected period</p></div>
            <button className="text-button" onClick={() => onNavigate("Submissions")}>View submissions <ArrowRight size={14} /></button>
          </div>
          {isLoading ? <div className="analytics-empty">Loading submission performance…</div> : stageCounts.length ? (
            <div className="analytics-bars">
              {stageCounts.map(([stage, count]) => (
                <div className="analytics-bar-row" key={stage}>
                  <span title={stage}>{stage}</span>
                  <span className="analytics-bar-track"><span style={{ width: `${Math.max(4, (count / maxStageCount) * 100)}%` }} /></span>
                  <strong>{count}</strong>
                </div>
              ))}
            </div>
          ) : <div className="analytics-empty"><Send size={20} /><strong>No submissions in this period</strong><span>Change the date range or create a submission to see pipeline performance.</span></div>}
        </div>

        <div className="analytics-panel">
          <div className="analytics-panel-heading">
            <div><h2>Team delivery</h2><p>Submissions, interviews, and placements by record owner</p></div>
            <UsersRound size={17} className="analytics-muted-icon" />
          </div>
          {isLoading ? <div className="analytics-empty">Loading team performance…</div> : ownerPerformance.length ? (
            <div className="analytics-owner-list">
              <div className="analytics-owner-head"><span>Owner</span><span>Submissions</span><span>Interviews</span><span>Placements</span></div>
              {ownerPerformance.map((owner) => (
                <div className="analytics-owner-row" key={owner.owner}>
                  <strong title={owner.owner}>{owner.owner}</strong><span>{owner.submissions}</span><span>{owner.interviews}</span><span>{owner.placements}</span>
                </div>
              ))}
            </div>
          ) : <div className="analytics-empty"><UsersRound size={20} /><strong>No team activity yet</strong><span>Performance will appear here as records are created and updated.</span></div>}
        </div>
      </section>

      <section className="analytics-panel analytics-recent-panel">
        <div className="analytics-panel-heading">
          <div><h2>Recently updated</h2><p>Latest records in the selected reporting period</p></div>
          <button className="text-button" onClick={() => onNavigate("Reports")}>Open report grid <ArrowRight size={14} /></button>
        </div>
        {isLoading ? <div className="analytics-empty">Loading recent records…</div> : recentRecords.length ? (
          <div className="analytics-recent-list">
            {recentRecords.map((record) => (
              <button key={`${record.module}-${record.id}`} onClick={() => onNavigate(record.module)}>
                <span className="analytics-recent-type"><FileStack size={15} /></span>
                <span className="analytics-recent-copy"><strong>{record.name}</strong><small>{record.module} · {record.detail || "No details"}</small></span>
                <span className="analytics-recent-status">{record.status}</span>
                <time>{formatUpdatedDate(record.updated)}</time>
              </button>
            ))}
          </div>
        ) : <div className="analytics-empty"><strong>No recent records</strong><span>Workspace records will appear here as they are added.</span></div>}
      </section>
    </div>
  );
}
