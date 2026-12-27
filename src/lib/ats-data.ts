import type { LucideIcon } from "lucide-react";
import {
  BriefcaseBusiness,
  Building2,
  CalendarDays,
  ChartNoAxesCombined,
  ContactRound,
  FileStack,
  FolderKanban,
  LayoutDashboard,
  ListTodo,
  Send,
  Settings2,
  UsersRound,
  UserRoundCheck,
} from "lucide-react";

export type SectionId =
  | "Dashboard"
  | "My Work"
  | "Requirements"
  | "Candidates"
  | "Submissions"
  | "Interviews & Offers"
  | "Clients & Vendors"
  | "Bench"
  | "Hotlists"
  | "H1B"
  | "Placements"
  | "Reports"
  | "Admin";

export type RecordRow = {
  id: string;
  name: string;
  detail: string;
  email?: string;
  status: string;
  owner: string;
  updated: string;
};

export type SectionConfig = {
  id: SectionId;
  group: string;
  icon: LucideIcon;
  description: string;
  action: string;
  columns: [string, string, string, string];
  rows: RecordRow[];
};

export const sections: SectionConfig[] = [
  {
    id: "Dashboard",
    group: "Workspace",
    icon: LayoutDashboard,
    description: "Your recruiting activity and priorities at a glance.",
    action: "Create",
    columns: ["Record", "Details", "Status", "Owner"],
    rows: [],
  },
  {
    id: "My Work",
    group: "Workspace",
    icon: ListTodo,
    description: "Tasks, follow-ups, and interviews that need your attention.",
    action: "Add task",
    columns: ["Task", "Related to", "Due", "Owner"],
    rows: [
      { id: "TSK-1042", name: "Send Java candidate shortlist", detail: "REQ-000124 · Northwind Systems", status: "Due today", owner: "You", updated: "Today, 9:15 AM" },
      { id: "TSK-1038", name: "Follow up on interview feedback", detail: "Sara Thompson · Contoso", status: "Overdue", owner: "You", updated: "Yesterday" },
      { id: "TSK-1031", name: "Confirm right to represent", detail: "Anil Sharma · REQ-000123", status: "In progress", owner: "You", updated: "Yesterday" },
      { id: "TSK-1026", name: "Review consultant availability", detail: "Bench marketing · 3 profiles", status: "Upcoming", owner: "You", updated: "Dec 29" },
    ],
  },
  {
    id: "Requirements",
    group: "Talent & delivery",
    icon: BriefcaseBusiness,
    description: "Track client openings, ownership, and candidate matches.",
    action: "New requirement",
    columns: ["Requirement", "Client & location", "Status", "Owner"],
    rows: [
      { id: "REQ-000124", name: "Senior Java Developer", detail: "Northwind Systems · Dallas, TX · Hybrid · 2 openings", status: "Active", owner: "Priya Kapoor", updated: "2 hours ago" },
      { id: "REQ-000123", name: "AWS DevOps Engineer", detail: "Contoso · Remote · 1 opening", status: "Active", owner: "Marcus Lee", updated: "Yesterday" },
      { id: "REQ-000122", name: "Data Platform Engineer", detail: "Fabrikam · Austin, TX · On-site · 1 opening", status: "On hold", owner: "Jordan Kim", updated: "Dec 24" },
      { id: "REQ-000121", name: "Product Designer", detail: "Northwind Systems · Remote · 1 opening", status: "Filled", owner: "Priya Kapoor", updated: "Dec 22" },
    ],
  },
  {
    id: "Candidates",
    group: "Talent & delivery",
    icon: UsersRound,
    description: "Find, review, and manage your candidate relationships.",
    action: "Add candidate",
    columns: ["Candidate", "Skills & location", "Availability", "Owner"],
    rows: [
      { id: "CAN-00842", name: "Priya Kapoor", detail: "Java · Spring Boot · AWS · Dallas, TX", status: "Available now", owner: "Marcus Lee", updated: "Today" },
      { id: "CAN-00841", name: "Rahul Mehta", detail: "Java · Kafka · PostgreSQL · Plano, TX", status: "2 weeks", owner: "You", updated: "Yesterday" },
      { id: "CAN-00840", name: "Sara Thompson", detail: "Data Engineering · Python · Spark · Austin, TX", status: "Interviewing", owner: "Jordan Kim", updated: "Dec 26" },
      { id: "CAN-00839", name: "Anil Sharma", detail: ".NET · Azure · Kubernetes · Remote", status: "Available now", owner: "You", updated: "Dec 24" },
    ],
  },
  {
    id: "Submissions",
    group: "Talent & delivery",
    icon: Send,
    description: "Follow candidate submissions from screening through start.",
    action: "New submission",
    columns: ["Candidate", "Requirement & client", "Stage", "Owner"],
    rows: [
      { id: "SUB-00318", name: "Priya Kapoor", detail: "Senior Java Developer · Northwind Systems", status: "Internal review", owner: "You", updated: "Today" },
      { id: "SUB-00317", name: "Sara Thompson", detail: "Data Platform Engineer · Fabrikam", status: "Interview", owner: "Jordan Kim", updated: "Today" },
      { id: "SUB-00316", name: "Rahul Mehta", detail: "Senior Java Developer · Northwind Systems", status: "Client review", owner: "Marcus Lee", updated: "Yesterday" },
      { id: "SUB-00315", name: "Anil Sharma", detail: "AWS DevOps Engineer · Contoso", status: "RTR received", owner: "You", updated: "Dec 26" },
    ],
  },
  {
    id: "Interviews & Offers",
    group: "Talent & delivery",
    icon: CalendarDays,
    description: "Coordinate interview schedules, feedback, and offers.",
    action: "Schedule interview",
    columns: ["Candidate", "Role & client", "Next step", "Owner"],
    rows: [
      { id: "INT-00182", name: "Sara Thompson", detail: "Data Platform Engineer · Fabrikam", status: "Today · 1:30 PM CT", owner: "Jordan Kim", updated: "Round 2" },
      { id: "INT-00181", name: "Priya Kapoor", detail: "Senior Java Developer · Northwind Systems", status: "Tomorrow · 10:00 AM CT", owner: "You", updated: "Technical" },
      { id: "OFF-00042", name: "Vikram Patel", detail: "Solutions Architect · Contoso", status: "Offer pending", owner: "Marcus Lee", updated: "Dec 26" },
    ],
  },
  {
    id: "Clients & Vendors",
    group: "Talent & delivery",
    icon: Building2,
    description: "Keep client accounts, contacts, and vendor relationships connected.",
    action: "Add client",
    columns: ["Account", "Relationship", "Open roles", "Owner"],
    rows: [
      { id: "CLI-00081", name: "Northwind Systems", detail: "Direct client · Technology", status: "Active · 4 contacts", owner: "You", updated: "Today" },
      { id: "CLI-00080", name: "Contoso", detail: "Prime vendor · Technology", status: "Active · 2 contacts", owner: "Marcus Lee", updated: "Yesterday" },
      { id: "CLI-00079", name: "Fabrikam", detail: "Direct client · Data services", status: "Active · 3 contacts", owner: "Jordan Kim", updated: "Dec 23" },
    ],
  },
  {
    id: "Bench",
    group: "Talent & delivery",
    icon: ContactRound,
    description: "Manage consultant availability, ageing, and marketing plans.",
    action: "Add consultant",
    columns: ["Consultant", "Skills & authorization", "Bench time", "Marketer"],
    rows: [
      { id: "CON-00261", name: "Priya Kapoor", detail: "Java · Spring · AWS · H-1B", status: "9 days", owner: "Marcus Lee", updated: "Available" },
      { id: "CON-00260", name: "John Davis", detail: "DevOps · Kubernetes · Green Card", status: "22 days", owner: "You", updated: "Interviewing" },
      { id: "CON-00258", name: "Meena Rao", detail: "QA Automation · OPT", status: "64 days", owner: "Jordan Kim", updated: "Available" },
    ],
  },
  {
    id: "Hotlists",
    group: "Talent & delivery",
    icon: FileStack,
    description: "Build consent-based consultant campaigns and track engagement.",
    action: "Build hotlist",
    columns: ["Campaign", "Audience", "Sent", "Owner"],
    rows: [
      { id: "HOT-00028", name: "Java & Cloud talent — Texas", detail: "12 consultants · 38 contacts", status: "Sent · 9:10 AM", owner: "Marcus Lee", updated: "Today" },
      { id: "HOT-00027", name: "Data engineering — US", detail: "8 consultants · 24 contacts", status: "Scheduled · Dec 29", owner: "You", updated: "Dec 26" },
      { id: "HOT-00026", name: "Available DevOps consultants", detail: "6 consultants · 19 contacts", status: "Draft", owner: "Jordan Kim", updated: "Dec 23" },
    ],
  },
  {
    id: "H1B",
    group: "Talent & delivery",
    icon: FolderKanban,
    description: "Track transfer cases, document checklists, and upcoming deadlines.",
    action: "New H1B case",
    columns: ["Case", "Stage & owner", "Next deadline", "Status"],
    rows: [
      { id: "H1B-00042", name: "Suresh Varma", detail: "Document collection · Attorney: Wexler & Co.", status: "Jan 8, 2027", owner: "H1B team", updated: "In progress" },
      { id: "H1B-00041", name: "Neha Reddy", detail: "Petition filed · Premium processing", status: "Jan 12, 2027", owner: "You", updated: "Pending" },
      { id: "H1B-00040", name: "Arjun Rao", detail: "Initial screening · I-94 review", status: "Jan 15, 2027", owner: "H1B team", updated: "Screening" },
    ],
  },
  {
    id: "Placements",
    group: "Operations",
    icon: UserRoundCheck,
    description: "Review active assignments, upcoming ends, and placement changes.",
    action: "Add placement",
    columns: ["Consultant", "Client & engagement", "End date", "Owner"],
    rows: [
      { id: "PLC-00128", name: "Maya Chen", detail: "Contoso · C2C · $92/hr", status: "Mar 31, 2027", owner: "Marcus Lee", updated: "Active" },
      { id: "PLC-00127", name: "Derek Wilson", detail: "Northwind Systems · W2 · $78/hr", status: "Feb 28, 2027", owner: "You", updated: "Active" },
      { id: "PLC-00126", name: "Fatima Ali", detail: "Fabrikam · W2 · $84/hr", status: "Jan 31, 2027", owner: "Jordan Kim", updated: "Extension review" },
    ],
  },
  {
    id: "Reports",
    group: "Operations",
    icon: ChartNoAxesCombined,
    description: "Explore pipeline activity, delivery performance, and team goals.",
    action: "Create report",
    columns: ["Report", "Period", "Updated", "Owner"],
    rows: [
      { id: "RPT-00012", name: "Recruiting activity", detail: "Submissions · Interviews · Starts", status: "This month", owner: "You", updated: "Today" },
      { id: "RPT-00011", name: "Bench ageing", detail: "Consultant availability by age bucket", status: "This quarter", owner: "Marcus Lee", updated: "Dec 26" },
      { id: "RPT-00010", name: "Requirement fill ratio", detail: "Openings filled by client and team", status: "This quarter", owner: "Jordan Kim", updated: "Dec 24" },
    ],
  },
  {
    id: "Admin",
    group: "Operations",
    icon: Settings2,
    description: "Manage workspace settings, people, roles, and audit history.",
    action: "Invite user",
    columns: ["Setting", "Description", "Status", "Last updated"],
    rows: [
      { id: "ADM-001", name: "Users & access", detail: "Invites, teams, roles, and permission grants", status: "12 active users", owner: "Super Admin", updated: "Today" },
      { id: "ADM-002", name: "Master data", detail: "Skills, sources, visa types, and stages", status: "6 lists", owner: "Super Admin", updated: "Dec 26" },
      { id: "ADM-003", name: "Audit log", detail: "Access and business activity history", status: "Available", owner: "Super Admin", updated: "Today" },
    ],
  },
];

export const defaultRows = Object.fromEntries(
  sections.map(({ id, rows }) => [id, rows]),
) as Record<SectionId, RecordRow[]>;
