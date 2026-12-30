import type { RecordRow } from "@/lib/ats-data";

export const EMAIL_TEMPLATE_MODULES = [
  "My Work",
  "Requirements",
  "Candidates",
  "Submissions",
  "Interviews & Offers",
  "Clients & Vendors",
  "Bench",
  "Hotlists",
  "H1B",
  "Placements",
] as const;

export type EmailTemplate = {
  id: string;
  module: string;
  name: string;
  subject: string;
  body: string;
  updatedAt: string;
};

export const MERGE_TAGS = [
  { tag: "{{name}}", label: "Record name" },
  { tag: "{{id}}", label: "Record ID" },
  { tag: "{{email}}", label: "Email" },
  { tag: "{{status}}", label: "Status" },
  { tag: "{{detail}}", label: "Details" },
  { tag: "{{owner}}", label: "Owner" },
  { tag: "{{module}}", label: "Module" },
];

export const DEFAULT_EMAIL_TEMPLATES: EmailTemplate[] = [
  {
    id: "tpl-cand-intro",
    module: "Candidates",
    name: "Candidate Introduction",
    subject: "Opportunity Update — {{name}}",
    body: "Hi {{name}},\n\nI wanted to reach out regarding an exciting opportunity matching your background ({{detail}}).\n\nPlease reply with your latest resume and availability to connect.\n\nBest regards,\n{{owner}}",
    updatedAt: "2026-12-30T00:00:00.000Z",
  },
  {
    id: "tpl-req-share",
    module: "Requirements",
    name: "Share Requirement",
    subject: "Open Requirement: {{name}}",
    body: "Hello,\n\nWe are actively hiring for the following role:\n\nRole: {{name}}\nDetails: {{detail}}\nStatus: {{status}}\n\nPlease share qualified profiles at your earliest convenience.\n\nBest regards,\n{{owner}}",
    updatedAt: "2026-12-30T00:00:00.000Z",
  },
  {
    id: "tpl-sub-update",
    module: "Submissions",
    name: "Submission Status Update",
    subject: "Submission Update — {{name}} ({{status}})",
    body: "Hello,\n\nHere is the latest update on submission {{id}}:\n\nCandidate / Role: {{name}}\nStatus: {{status}}\nDetails: {{detail}}\n\nPlease let us know if you need any additional information.\n\nBest regards,\n{{owner}}",
    updatedAt: "2026-12-30T00:00:00.000Z",
  },
  {
    id: "tpl-int-invite",
    module: "Interviews & Offers",
    name: "Interview / Offer Follow-up",
    subject: "Update: {{name}}",
    body: "Hi,\n\nWe have an update regarding {{name}} ({{status}}):\n\n{{detail}}\n\nPlease confirm your availability or let us know if you have any questions.\n\nBest regards,\n{{owner}}",
    updatedAt: "2026-12-30T00:00:00.000Z",
  },
  {
    id: "tpl-bench-hotlist",
    module: "Hotlists",
    name: "Hotlist Campaign",
    subject: "Available Consultants — {{name}}",
    body: "Hello,\n\nSharing our latest consultant hotlist:\n\nCampaign: {{name}}\nSummary: {{detail}}\n\nReply with any matching requirements and we will send resumes right away.\n\nBest regards,\n{{owner}}",
    updatedAt: "2026-12-30T00:00:00.000Z",
  },
  {
    id: "tpl-client-followup",
    module: "Clients & Vendors",
    name: "Account Follow-up",
    subject: "Checking In — {{name}}",
    body: "Hi {{name}} team,\n\nJust checking in regarding our active staffing partnership ({{detail}}).\n\nPlease let us know if you have any upcoming requirements.\n\nBest regards,\n{{owner}}",
    updatedAt: "2026-12-30T00:00:00.000Z",
  },
];

export function mergeTemplateText(template: string, record: RecordRow | null, moduleName: string): string {
  const values: Record<string, string> = {
    "{{name}}": record?.name ?? "",
    "{{id}}": record?.id ?? "",
    "{{email}}": record?.email ?? "",
    "{{status}}": record?.status ?? "",
    "{{detail}}": record?.detail ?? "",
    "{{owner}}": record?.owner ?? "",
    "{{module}}": moduleName,
  };
  let output = template;
  for (const [token, val] of Object.entries(values)) {
    output = output.replaceAll(token, val);
  }
  return output;
}

