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
  Mail,
  Send,
  Settings2,
  ShieldCheck,
  SlidersHorizontal,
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
  | "Form Builder"
  | "Roles & Users"
  | "Email Templates"
  | "Admin";

export type FormFieldType =
  | "text"
  | "textarea"
  | "number"
  | "date"
  | "select"
  | "multiselect"
  | "toggle"
  | "email"
  | "url"
  | "phone"
  | "password"
  | "file";

export type FormFieldConfig = {
  key: string;
  label: string;
  section: string;
  type: FormFieldType;
  builtIn: boolean;
  order: number;
  visible: boolean;
  required: boolean;
  allowSpecialChars: boolean;
  minLength: number | null;
  maxLength: number | null;
  pattern: string;
  patternMessage: string;
  placeholder: string;
  helpText: string;
  readOnlyRoles: string[];
  hiddenRoles: string[];
  optionsSource: string | null;
  options: string[];
};

export type FormConfig = {
  module: string;
  version: number;
  fields: FormFieldConfig[];
  removedFields?: string[];
};

export type CustomFieldValues = Record<string, unknown>;

export type RecordRow = {
  id: string;
  name: string;
  detail: string;
  email?: string;
  status: string;
  owner: string;
  updated: string;
  entity_type?: CompanyEntityType;
  custom_fields?: CustomFieldValues;
};

export type RecordActivity = {
  id: string;
  action: "created" | "updated";
  actor: string;
  changes: Record<string, { from: string | null; to: string | null }>;
  createdAt: string;
};

export type CompanyEntityType = "client" | "vendor";

export type RecordFile = {
  id: string;
  name: string;
  mimeType: string;
  size: number;
};

export type CompanyRepeatRow = {
  id?: string;
  address?: string;
  city?: string;
  state?: string;
  zip?: string;
  country?: string;
  name?: string;
  title?: string;
  role?: string;
  email?: string;
  phone?: string;
  extension?: string;
  linkedin_url?: string;
  primary_contact?: boolean;
  type?: string;
  signed_date?: string;
  expiry?: string;
  file?: RecordFile | null;
};

export type CompanyRecord = RecordRow & {
  created_by: string;
  created_at: string;
  updated_by: string;
  entity_type: CompanyEntityType;
  dba: string | null;
  type: string | null;
  industry: string | null;
  website: string | null;
  tax_id: string | null;
  tax_id_configured: boolean;
  parent_id: string | null;
  owner_id: string;
  address: string | null;
  city: string | null;
  state: string | null;
  zip: string | null;
  country: string | null;
  payment_terms: string | null;
  billing_email: string | null;
  vms_name: string | null;
  vms_fee_pct: number | null;
  allowed_types: string[] | null;
  visa_restrictions: string[] | null;
  bg_check: boolean | null;
  drug_test: boolean | null;
  interview_process: string | null;
  submission_format: string | null;
  submission_limit: number | null;
  conversion_terms: string | null;
  vendor_type: string | null;
  w9_file: RecordFile | null;
  coi_file: RecordFile | null;
  coi_expiry: string | null;
  tier: number | null;
  skills: string[] | null;
  hotlist_opt_in: boolean | null;
  version: number;
  is_draft: boolean;
  repeats: {
    locations: CompanyRepeatRow[];
    contacts: CompanyRepeatRow[];
    contracts: CompanyRepeatRow[];
  };
};

export type MasterDataOption = {
  id: string;
  value: string;
  label: string;
  is_active?: boolean;
};

export type CandidateSkill = { name: string; years: number };

export type CandidateRepeatRow = {
  id?: string;
  degree?: string;
  major?: string;
  university?: string;
  country?: string;
  year?: number | string;
  employer?: string;
  client?: string;
  title?: string;
  start_date?: string;
  end_date?: string;
  description?: string;
  name?: string;
  company?: string;
  relation?: string;
  email?: string;
  phone?: string;
  type?: string;
  file?: RecordFile | null;
  expiry?: string;
};

export type CandidateRecord = RecordRow & {
  created_at: string;
  created_by: string;
  updated_by: string;
  first_name: string;
  middle_name: string | null;
  last_name: string;
  alt_email: string | null;
  phone: string;
  alt_phone: string | null;
  linkedin_url: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  zip: string | null;
  country: string;
  relocation: string;
  preferred_locations: string[] | null;
  work_mode_pref: string | null;
  work_auth: string;
  visa_expiry: string | null;
  visa_sponsor: string | null;
  current_title: string;
  current_employer: string | null;
  total_exp: number;
  us_exp: number | null;
  relevant_exp: number | null;
  primary_skills: CandidateSkill[];
  secondary_skills: CandidateSkill[] | null;
  summary: string | null;
  certifications: string[] | null;
  engagement_prefs: string[];
  rate_w2: number | null;
  rate_c2c: number | null;
  salary_fte: number | null;
  current_rate: number | null;
  availability: string;
  available_on: string | null;
  notice_days: number | null;
  vendor_id: string | null;
  vendor_contact_id: string | null;
  source: string;
  referred_by: string | null;
  consent_given: boolean | null;
  do_not_contact: boolean;
  consent_date: string | null;
  owner_id: string;
  tags: string[] | null;
  notes: string | null;
  resume_file: RecordFile | null;
  version: number;
  is_draft: boolean;
  repeats: {
    education: CandidateRepeatRow[];
    work_history: CandidateRepeatRow[];
    references: CandidateRepeatRow[];
    documents: CandidateRepeatRow[];
  };
};

export type RequirementRecruiter = {
  id?: string;
  user_id: string;
  role: string;
  credit_pct: number;
  position?: number;
};

export type RequirementRecord = RecordRow & {
  created_by: string;
  created_at: string;
  updated_by: string;
  client_id: string | null;
  client_name: string | null;
  end_client_id: string | null;
  end_client_name: string | null;
  vendor_id: string | null;
  vendor_name: string | null;
  contact_id: string | null;
  client_ref: string | null;
  source: string | null;
  received_on: string | null;
  title: string | null;
  domain: string | null;
  jd_html: string | null;
  jd_file: RecordFile | null;
  must_skills: string[] | null;
  nice_skills: string[] | null;
  min_exp: number | null;
  max_exp: number | null;
  education: string | null;
  certifications: string[] | null;
  city: string | null;
  state: string | null;
  work_mode: string | null;
  local_only: boolean;
  engagement_types: string[] | null;
  duration_months: number | null;
  extension_possible: boolean | null;
  start_date: string | null;
  openings: number;
  priority: string;
  deadline_at: string | null;
  max_submissions: number | null;
  bill_rate_min: number | null;
  bill_rate_max: number | null;
  pay_rate_cap: number | null;
  salary_min: number | null;
  salary_max: number | null;
  ot_rate: number | null;
  visa_allowed: string[] | null;
  clearance: string | null;
  interview_rounds: number | null;
  interview_mode: string | null;
  bg_check: boolean | null;
  drug_test: boolean | null;
  owner_id: string;
  version: number;
  is_draft: boolean;
  recruiters: RequirementRecruiter[];
};

export type SubmissionRecord = RecordRow & {
  candidate_id: string | null;
  requirement_id: string | null;
  work_auth: string | null;
  location: string | null;
  relocation: string | null;
  total_exp: number | null;
  availability: string | null;
  interview_slots: unknown[] | null;
  engagement_type: string | null;
  bill_rate: number | null;
  pay_rate: number | null;
  burden: number | null;
  vendor_fee: number | null;
  margin: number | null;
  resume_file: RecordFile | null;
  skill_matrix: unknown[] | null;
  cover_note: string | null;
  attachments: RecordFile[] | null;
  rtr_status: string;
  rtr_at: string | null;
  rtr_file: RecordFile | null;
  consent_given: boolean | null;
  tech_rating: number | null;
  comm_rating: number | null;
  screening_notes: string | null;
  client_contact_id: string | null;
  submit_mode: string | null;
  submitted_at: string | null;
  stage: string;
  approved_by: string | null;
  reason_code: string | null;
  next_follow_up: string | null;
  version: number;
  is_draft: boolean;
};

export type H1BDocument = {
  id?: string;
  type: string;
  file: RecordFile | null;
  status: string;
  expiry: string | null;
  verified_by: string | null;
  remarks: string | null;
  position?: number;
};

export type H1BCost = {
  id?: string;
  type: string;
  amount: number;
  paid_by: string | null;
  paid_date: string | null;
  position?: number;
};

export type H1BRecord = RecordRow & {
  candidate_id: string | null;
  owner_id: string;
  legal_name: string | null;
  personal: { date_of_birth: string | null; passport_no: string | null; ssn: string | null };
  stage: string;
  next_action: string | null;
  next_action_due: string | null;
  version: number;
  is_draft: boolean;
  documents: H1BDocument[];
  costs: H1BCost[];
  [key: string]: unknown;
};

export type InterviewRecord = RecordRow & {
  submission_id: string | null;
  round_no: number | null;
  type: string | null;
  interview_date: string | null;
  start_time: string | null;
  time_zone: string | null;
  duration_min: number | null;
  mode: string | null;
  meeting_url: string | null;
  location: string | null;
  dial_in: string | null;
  panel: Array<{ id?: string; name: string; email?: string | null; title?: string | null }>;
  coordinator_id: string | null;
  prep_notes: string | null;
  send_invite: boolean;
  status: string;
  tech_score: number | null;
  comm_score: number | null;
  fit_score: number | null;
  comments: string | null;
  result: string | null;
  next_step: string | null;
  version: number;
  is_draft: boolean;
};

export type OfferRecord = RecordRow & {
  submission_id: string | null;
  offer_date: string | null;
  engagement_type: string | null;
  pay_rate: number | null;
  salary: number | null;
  rate_unit: string | null;
  bill_rate: number | null;
  start_date: string | null;
  end_date: string | null;
  duration_months: number | null;
  work_location: string | null;
  work_mode: string | null;
  benefits: string | null;
  per_diem: number | null;
  joining_bonus: number | null;
  conversion_fee: number | null;
  placement_fee_pct: number | null;
  guarantee_days: number | null;
  offer_file: RecordFile | null;
  signed_file: RecordFile | null;
  valid_until: string | null;
  status: string;
  decline_reason: string | null;
  notes: string | null;
  onboarding: Array<{ id?: string; item: string; owner?: string | null; due_date?: string | null; status?: string; file?: RecordFile | null }>;
  version: number;
  is_draft: boolean;
};

export type PlacementRecord = RecordRow & {
  offer_id: string;
  submission_id: string;
  candidate_id: string;
  requirement_id: string | null;
  client_id: string | null;
  start_date: string;
  end_date: string | null;
  engagement_type: string;
  pay_rate: number | null;
  salary: number | null;
  bill_rate: number;
  work_location: string | null;
  work_mode: string | null;
  placement_fee_pct: number | null;
  guarantee_days: number | null;
  version: number;
};

export type BenchRecord = RecordRow & {
  candidate_id: string | null;
  candidate_name: string;
  bench_start_date: string;
  skills: string | null;
  work_auth: string | null;
  location: string | null;
  availability: string | null;
  marketer_id: string | null;
  bench_status: string;
  notes: string | null;
  version: number;
  is_draft?: boolean;
};

export type HotlistRecord = RecordRow & {
  title: string;
  description: string | null;
  criteria: string | null;
  candidate_ids: string[];
  scheduled_at: string | null;
  consent_confirmed: boolean;
  version: number;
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
    action: "",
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
    id: "Form Builder",
    group: "Operations",
    icon: SlidersHorizontal,
    description: "Customize forms, add or remove fields, and manage dropdown lists per module.",
    action: "",
    columns: ["Module", "Fields", "Version", "Updated"],
    rows: [],
  },
  {
    id: "Roles & Users",
    group: "Operations",
    icon: ShieldCheck,
    description: "Create workspace users, define custom roles, and manage module permissions.",
    action: "",
    columns: ["User", "Role", "Email", "Status"],
    rows: [],
  },
  {
    id: "Email Templates",
    group: "Operations",
    icon: Mail,
    description: "Design reusable email templates for each module with merge tags.",
    action: "",
    columns: ["Template", "Subject", "Module", "Updated"],
    rows: [],
  },
  {
    id: "Admin",
    group: "Operations",
    icon: Settings2,
    description: "Configure outgoing email (SMTP) and workspace services.",
    action: "",
    columns: ["Setting", "Description", "Status", "Last updated"],
    rows: [
      { id: "ADM-001", name: "Users & access", detail: "Invites, teams, roles, and permission grants", status: "Active", owner: "Super Admin", updated: "Today" },
      { id: "ADM-002", name: "Master data", detail: "Skills, sources, visa types, and stages", status: "Active", owner: "Super Admin", updated: "Dec 26" },
      { id: "ADM-003", name: "Audit log", detail: "Access and business activity history", status: "Available", owner: "Super Admin", updated: "Today" },
    ],
  },
];

export const defaultRows = Object.fromEntries(
  sections.map(({ id, rows }) => [id, rows]),
) as Record<SectionId, RecordRow[]>;
