import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  BriefcaseBusiness,
  CalendarClock,
  ChevronDown,
  ChevronRight,
  Clock3,
  FilePlus2,
  MoreHorizontal,
  UsersRound,
} from "lucide-react";
import type { SectionId } from "@/lib/ats-data";
import { initials } from "@/lib/ats-format";

const attentionItems = [
  { tone: "rose", title: "5 follow-ups overdue", detail: "Review tasks assigned to you", icon: Clock3 },
  { tone: "amber", title: "2 visas expire in 60 days", detail: "Open the compliance checklist", icon: FilePlus2 },
  { tone: "blue", title: "3 roles need a shortlist", detail: "No submissions in the last 24 hours", icon: BriefcaseBusiness },
];

const interviewItems = [
  { time: "10:00 AM", name: "Priya Kapoor", title: "Senior Java Developer", type: "Technical · Northwind Systems", color: "violet" },
  { time: "1:30 PM", name: "Sara Thompson", title: "Data Platform Engineer", type: "Round 2 · Fabrikam", color: "sky" },
  { time: "3:00 PM", name: "Vikram Patel", title: "Solutions Architect", type: "Hiring manager · Contoso", color: "amber" },
];

const funnelItems = [
  { name: "Sourced", count: 128, width: 100, color: "var(--indigo)" },
  { name: "Screened", count: 86, width: 79, color: "#6862e8" },
  { name: "Submitted", count: 54, width: 59, color: "#8984ee" },
  { name: "Interview", count: 26, width: 39, color: "#aaa6f3" },
  { name: "Offer", count: 11, width: 22, color: "#cbc9f8" },
];

export function Dashboard({ onNavigate, userName }: { onNavigate: (section: SectionId) => void; userName: string }) {
  return (
    <div className="dashboard-content">
      <section className="welcome-row">
        <div>
          <div className="eyebrow"><span className="live-dot" /> MONDAY, DECEMBER 28, 2026</div>
          <h1>Good morning, {userName.split(" ")[0]} <span className="wave">✦</span></h1>
          <p>Here&apos;s what&apos;s happening across your recruiting workspace.</p>
        </div>
        <button className="date-filter"><CalendarClock size={16} /><span>This week</span><ChevronDown size={15} /></button>
      </section>

      <section className="metric-grid" aria-label="Recruiting summary">
        <button className="metric-card" onClick={() => onNavigate("Requirements")}>
          <span className="metric-icon icon-violet"><BriefcaseBusiness size={18} /></span>
          <span className="metric-label">Open requirements</span>
          <span className="metric-value">42</span>
          <span className="metric-foot"><span className="trend-up"><ArrowUpRight size={14} /> 12%</span> vs last month</span>
          <span className="metric-spark spark-violet"><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /></span>
        </button>
        <button className="metric-card" onClick={() => onNavigate("Bench")}>
          <span className="metric-icon icon-sky"><UsersRound size={18} /></span>
          <span className="metric-label">Consultants on bench</span>
          <span className="metric-value">11</span>
          <span className="metric-foot"><span className="trend-down"><ArrowDownRight size={14} /> 2</span> placed this week</span>
          <span className="metric-spark spark-sky"><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /></span>
        </button>
        <button className="metric-card" onClick={() => onNavigate("Submissions")}>
          <span className="metric-icon icon-green"><FilePlus2 size={18} /></span>
          <span className="metric-label">Submissions this week</span>
          <span className="metric-value">67</span>
          <span className="metric-foot"><span className="trend-up"><ArrowUpRight size={14} /> 8.4%</span> vs last week</span>
          <span className="metric-spark spark-green"><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /></span>
        </button>
        <button className="metric-card" onClick={() => onNavigate("Interviews & Offers")}>
          <span className="metric-icon icon-orange"><CalendarClock size={18} /></span>
          <span className="metric-label">Interviews this week</span>
          <span className="metric-value">14</span>
          <span className="metric-foot"><span className="trend-up"><ArrowUpRight size={14} /> 3</span> scheduled today</span>
          <span className="metric-spark spark-orange"><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /></span>
        </button>
      </section>

      <section className="dashboard-panels">
        <div className="panel pipeline-panel">
          <div className="panel-heading">
            <div><h2>Recruiting pipeline</h2><p>Candidate progress across all active roles</p></div>
            <button className="text-button" onClick={() => onNavigate("Submissions")}>View pipeline <ArrowRight size={15} /></button>
          </div>
          <div className="funnel-list">
            {funnelItems.map((item) => (
              <button className="funnel-row" key={item.name} onClick={() => onNavigate("Submissions")}>
                <span className="funnel-name">{item.name}</span>
                <span className="funnel-track"><span style={{ width: `${item.width}%`, background: item.color }} /></span>
                <span className="funnel-count">{item.count}</span>
              </button>
            ))}
          </div>
          <div className="pipeline-footer"><span><span className="legend-dot violet-dot" /> Active candidates</span><span>+18.6% <ArrowUpRight size={13} /></span></div>
        </div>

        <div className="panel attention-panel">
          <div className="panel-heading">
            <div><h2>Needs attention <span className="count-badge">3</span></h2><p>Items that could use a nudge</p></div>
            <button className="icon-button subtle-button" aria-label="More attention options"><MoreHorizontal size={19} /></button>
          </div>
          <div className="attention-list">
            {attentionItems.map((item) => {
              const Icon = item.icon;
              return <button className="attention-item" key={item.title} onClick={() => onNavigate(item.title.includes("visa") ? "H1B" : item.title.includes("roles") ? "Requirements" : "My Work")}>
                <span className={`attention-icon ${item.tone}`}><Icon size={17} /></span>
                <span className="attention-copy"><strong>{item.title}</strong><small>{item.detail}</small></span>
                <ChevronRight className="attention-arrow" size={16} />
              </button>;
            })}
          </div>
          <button className="panel-bottom-link" onClick={() => onNavigate("My Work")}>See all tasks <ArrowRight size={14} /></button>
        </div>
      </section>

      <section className="dashboard-panels lower-panels">
        <div className="panel interviews-panel">
          <div className="panel-heading">
            <div><h2>Today&apos;s interviews <span className="count-badge">3</span></h2><p>Make every conversation count</p></div>
            <button className="text-button" onClick={() => onNavigate("Interviews & Offers")}>Full calendar <ArrowRight size={15} /></button>
          </div>
          <div className="interview-list">
            {interviewItems.map((item) => <button className="interview-item" key={item.name} onClick={() => onNavigate("Interviews & Offers")}>
              <span className="interview-time">{item.time}</span>
              <span className={`interview-avatar avatar-${item.color}`}>{initials(item.name)}</span>
              <span className="interview-copy"><strong>{item.name}</strong><span>{item.title}</span><small>{item.type}</small></span>
              <ChevronRight size={16} className="muted-arrow" />
            </button>)}
          </div>
        </div>
        <div className="panel activity-panel">
          <div className="panel-heading">
            <div><h2>Team activity</h2><p>Recent wins from your team</p></div>
            <button className="text-button" onClick={() => onNavigate("Reports")}>View reports <ArrowRight size={15} /></button>
          </div>
          <div className="activity-list">
            <div className="activity-item"><span className="activity-avatar activity-purple">PK</span><span><strong>Priya Kapoor</strong><small>submitted a candidate to <b>Senior Java Developer</b></small></span><time>12m</time></div>
            <div className="activity-item"><span className="activity-avatar activity-blue">ML</span><span><strong>Marcus Lee</strong><small>scheduled an interview with <b>Contoso</b></small></span><time>46m</time></div>
            <div className="activity-item"><span className="activity-avatar activity-green">JK</span><span><strong>Jordan Kim</strong><small>moved <b>Sara Thompson</b> to interview</small></span><time>2h</time></div>
          </div>
        </div>
      </section>
    </div>
  );
}
