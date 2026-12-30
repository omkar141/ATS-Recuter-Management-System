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
  html?: string;
  isHtml?: boolean;
  updatedAt: string;
};

export type HtmlStarter = {
  id: string;
  name: string;
  description: string;
  subject: string;
  html: string;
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

export const SAMPLE_PREVIEW_RECORD: RecordRow = {
  id: "ATS-1042",
  name: "Alex Morgan — Senior Cloud Architect",
  email: "alex.morgan@example.com",
  status: "Active",
  detail: "AWS, Kubernetes, Terraform · Remote (US) · 10+ years experience",
  owner: "Recruiting Team",
  updated: "Today",
};

export const HTML_EMAIL_STARTERS: HtmlStarter[] = [
  {
    id: "modern-corporate",
    name: "Modern Corporate",
    description: "Clean navy & blue executive header with summary card and CTA button.",
    subject: "Update regarding {{name}}",
    html: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>{{name}}</title>
</head>
<body style="margin:0;padding:0;background-color:#f4f6f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1e293b;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f4f6f9;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellspacing="0" cellpadding="0" style="max-width:600px;width:100%;background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #e2e8f0;box-shadow:0 4px 16px rgba(15,23,42,0.06);">
          <tr>
            <td style="background:linear-gradient(135deg,#0f172a 0%,#1d4ed8 100%);padding:28px 32px;color:#ffffff;">
              <p style="margin:0 0 6px;font-size:12px;letter-spacing:0.08em;text-transform:uppercase;opacity:0.85;">{{module}} Update</p>
              <h1 style="margin:0;font-size:22px;font-weight:700;line-height:1.3;">{{name}}</h1>
            </td>
          </tr>
          <tr>
            <td style="padding:28px 32px;">
              <p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#334155;">Hello,</p>
              <p style="margin:0 0 20px;font-size:15px;line-height:1.6;color:#334155;">Here is the latest update from our recruiting desk. Please find any relevant documents attached to this email.</p>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;margin-bottom:24px;">
                <tr>
                  <td style="padding:16px 20px;">
                    <p style="margin:0 0 8px;font-size:13px;color:#64748b;"><strong>Reference ID:</strong> {{id}}</p>
                    <p style="margin:0 0 8px;font-size:13px;color:#64748b;"><strong>Status:</strong> <span style="display:inline-block;padding:2px 8px;background:#dbeafe;color:#1e40af;border-radius:999px;font-weight:600;font-size:12px;">{{status}}</span></p>
                    <p style="margin:0 0 8px;font-size:13px;color:#64748b;"><strong>Details:</strong> {{detail}}</p>
                    <p style="margin:0;font-size:13px;color:#64748b;"><strong>Point of Contact:</strong> {{owner}}</p>
                  </td>
                </tr>
              </table>
              <p style="margin:0 0 24px;font-size:15px;line-height:1.6;color:#334155;">Please reply directly to this message with your feedback, availability, or any questions.</p>
              <p style="margin:0;font-size:14px;color:#475569;">Best regards,<br /><strong style="color:#0f172a;">{{owner}}</strong></p>
            </td>
          </tr>
          <tr>
            <td style="background:#f8fafc;border-top:1px solid #e2e8f0;padding:16px 32px;font-size:12px;color:#64748b;text-align:center;">
              Sent securely via StaffFlow ATS · {{module}}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`,
  },
  {
    id: "candidate-outreach",
    name: "Candidate Outreach",
    description: "Warm, personal outreach layout ideal for candidates and resume requests.",
    subject: "Exciting Opportunity — {{name}}",
    html: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>{{name}}</title>
</head>
<body style="margin:0;padding:0;background-color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1e293b;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f8fafc;padding:28px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="580" cellspacing="0" cellpadding="0" style="max-width:580px;width:100%;background:#ffffff;border-radius:10px;border-left:5px solid #2563eb;border-top:1px solid #e2e8f0;border-right:1px solid #e2e8f0;border-bottom:1px solid #e2e8f0;">
          <tr>
            <td style="padding:28px 30px;">
              <h2 style="margin:0 0 12px;font-size:20px;color:#0f172a;">Hi {{name}},</h2>
              <p style="margin:0 0 16px;font-size:15px;line-height:1.65;color:#334155;">I came across your profile and wanted to connect regarding an opportunity that aligns strongly with your experience.</p>
              <div style="background:#eff6ff;border-radius:8px;padding:16px 18px;margin:18px 0;">
                <p style="margin:0 0 6px;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:#1d4ed8;">Snapshot</p>
                <p style="margin:0;font-size:14px;line-height:1.55;color:#1e3a8a;">{{detail}}</p>
              </div>
              <p style="margin:0 0 18px;font-size:15px;line-height:1.65;color:#334155;">If you are open to exploring this further, please reply with your updated resume and a convenient time for a quick call.</p>
              <p style="margin:24px 0 0;font-size:14px;line-height:1.5;color:#475569;">Warm regards,<br /><strong style="color:#0f172a;">{{owner}}</strong></p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`,
  },
  {
    id: "requirement-brief",
    name: "Requirement Brief",
    description: "Structured table layout for sharing open jobs with vendors or clients.",
    subject: "Open Requirement: {{name}} ({{id}})",
    html: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>{{name}}</title>
</head>
<body style="margin:0;padding:0;background-color:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:28px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellspacing="0" cellpadding="0" style="max-width:600px;width:100%;background:#ffffff;border-radius:10px;overflow:hidden;border:1px solid #cbd5e1;">
          <tr>
            <td style="background:#0f172a;padding:22px 28px;color:#ffffff;">
              <h1 style="margin:0;font-size:19px;">New Requirement · {{name}}</h1>
              <p style="margin:6px 0 0;font-size:13px;color:#cbd5e1;">Ref: {{id}} &nbsp;|&nbsp; Status: {{status}}</p>
            </td>
          </tr>
          <tr>
            <td style="padding:24px 28px;">
              <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#334155;">We are actively reviewing qualified candidates for the requirement below:</p>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="8" style="border-collapse:collapse;font-size:13px;margin-bottom:20px;">
                <tr style="border-bottom:1px solid #e2e8f0;">
                  <td style="width:34%;color:#64748b;font-weight:600;">Role / Title</td>
                  <td style="color:#0f172a;">{{name}}</td>
                </tr>
                <tr style="border-bottom:1px solid #e2e8f0;">
                  <td style="color:#64748b;font-weight:600;">Status</td>
                  <td style="color:#0f172a;">{{status}}</td>
                </tr>
                <tr style="border-bottom:1px solid #e2e8f0;">
                  <td style="color:#64748b;font-weight:600;">Key Details</td>
                  <td style="color:#0f172a;">{{detail}}</td>
                </tr>
                <tr>
                  <td style="color:#64748b;font-weight:600;">Account Owner</td>
                  <td style="color:#0f172a;">{{owner}}</td>
                </tr>
              </table>
              <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#334155;">Please reply with matching resumes, hourly rate/compensation expectations, and availability.</p>
              <p style="margin:0;font-size:14px;color:#475569;">Thank you,<br /><strong style="color:#0f172a;">{{owner}}</strong></p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`,
  },
  {
    id: "hotlist-campaign",
    name: "Hotlist Spotlight",
    description: "High-visibility teal banner for bench & hotlist marketing emails.",
    subject: "Available Consultant Hotlist — {{name}}",
    html: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>{{name}}</title>
</head>
<body style="margin:0;padding:0;background-color:#f0fdfa;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#134e4a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:28px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellspacing="0" cellpadding="0" style="max-width:600px;width:100%;background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #99f6e4;">
          <tr>
            <td style="background:linear-gradient(135deg,#0f766e 0%,#0891b2 100%);padding:26px 30px;color:#ffffff;">
              <p style="margin:0 0 4px;font-size:11px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;opacity:0.9;">Immediate Availability</p>
              <h1 style="margin:0;font-size:22px;">{{name}}</h1>
            </td>
          </tr>
          <tr>
            <td style="padding:26px 30px;">
              <p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#334155;">Hello,</p>
              <p style="margin:0 0 18px;font-size:15px;line-height:1.6;color:#334155;">We are pleased to share our available talent ready for immediate interviews and project onboarding.</p>
              <div style="border:1px solid #ccfbf1;background:#f0fdfa;border-radius:8px;padding:16px 20px;margin-bottom:20px;">
                <p style="margin:0 0 6px;font-size:13px;color:#0f766e;font-weight:700;">Summary &amp; Skills</p>
                <p style="margin:0;font-size:14px;line-height:1.6;color:#1e293b;">{{detail}}</p>
              </div>
              <p style="margin:0 0 18px;font-size:14px;color:#334155;">Reply with any matching job descriptions and we will share full resumes and rate details promptly.</p>
              <p style="margin:0;font-size:14px;color:#475569;">Best regards,<br /><strong style="color:#0f172a;">{{owner}}</strong></p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`,
  },
  {
    id: "interview-offer",
    name: "Interview / Offer Notice",
    description: "Clean green-accented layout for interview invites and offer updates.",
    subject: "Interview / Offer Update — {{name}}",
    html: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>{{name}}</title>
</head>
<body style="margin:0;padding:0;background-color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1e293b;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:28px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="580" cellspacing="0" cellpadding="0" style="max-width:580px;width:100%;background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #d1fae5;">
          <tr>
            <td style="background:#059669;padding:24px 30px;color:#ffffff;">
              <p style="margin:0 0 4px;font-size:11px;text-transform:uppercase;letter-spacing:0.08em;opacity:0.9;">Status: {{status}}</p>
              <h1 style="margin:0;font-size:21px;">{{name}}</h1>
            </td>
          </tr>
          <tr>
            <td style="padding:26px 30px;">
              <p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#334155;">We have an important update regarding <strong>{{name}}</strong>.</p>
              <div style="background:#ecfdf5;border-left:4px solid #059669;padding:14px 18px;border-radius:6px;margin-bottom:20px;">
                <p style="margin:0;font-size:14px;line-height:1.6;color:#065f46;">{{detail}}</p>
              </div>
              <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#334155;">Please review any attached documents and confirm receipt or share your availability by replying to this email.</p>
              <p style="margin:0;font-size:14px;color:#475569;">Best regards,<br /><strong style="color:#0f172a;">{{owner}}</strong></p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`,
  },
];

export const DEFAULT_EMAIL_TEMPLATES: EmailTemplate[] = [
  {
    id: "tpl-cand-intro",
    module: "Candidates",
    name: "Candidate Introduction",
    subject: "Opportunity Update — {{name}}",
    body: "Hi {{name}},\n\nI wanted to reach out regarding an exciting opportunity matching your background ({{detail}}).\n\nPlease reply with your latest resume and availability to connect.\n\nBest regards,\n{{owner}}",
    html: HTML_EMAIL_STARTERS[1].html,
    isHtml: false,
    updatedAt: "2026-12-30T00:00:00.000Z",
  },
  {
    id: "tpl-req-share",
    module: "Requirements",
    name: "Share Requirement",
    subject: "Open Requirement: {{name}}",
    body: "Hello,\n\nWe are actively hiring for the following role:\n\nRole: {{name}}\nDetails: {{detail}}\nStatus: {{status}}\n\nPlease share qualified profiles at your earliest convenience.\n\nBest regards,\n{{owner}}",
    html: HTML_EMAIL_STARTERS[2].html,
    isHtml: false,
    updatedAt: "2026-12-30T00:00:00.000Z",
  },
  {
    id: "tpl-sub-update",
    module: "Submissions",
    name: "Submission Status Update",
    subject: "Submission Update — {{name}} ({{status}})",
    body: "Hello,\n\nHere is the latest update on submission {{id}}:\n\nCandidate / Role: {{name}}\nStatus: {{status}}\nDetails: {{detail}}\n\nPlease let us know if you need any additional information.\n\nBest regards,\n{{owner}}",
    html: HTML_EMAIL_STARTERS[0].html,
    isHtml: false,
    updatedAt: "2026-12-30T00:00:00.000Z",
  },
  {
    id: "tpl-int-invite",
    module: "Interviews & Offers",
    name: "Interview / Offer Follow-up",
    subject: "Update: {{name}}",
    body: "Hi,\n\nWe have an update regarding {{name}} ({{status}}):\n\n{{detail}}\n\nPlease confirm your availability or let us know if you have any questions.\n\nBest regards,\n{{owner}}",
    html: HTML_EMAIL_STARTERS[4].html,
    isHtml: false,
    updatedAt: "2026-12-30T00:00:00.000Z",
  },
  {
    id: "tpl-bench-hotlist",
    module: "Hotlists",
    name: "Hotlist Campaign",
    subject: "Available Consultants — {{name}}",
    body: "Hello,\n\nSharing our latest consultant hotlist:\n\nCampaign: {{name}}\nSummary: {{detail}}\n\nReply with any matching requirements and we will send resumes right away.\n\nBest regards,\n{{owner}}",
    html: HTML_EMAIL_STARTERS[3].html,
    isHtml: false,
    updatedAt: "2026-12-30T00:00:00.000Z",
  },
  {
    id: "tpl-client-followup",
    module: "Clients & Vendors",
    name: "Account Follow-up",
    subject: "Checking In — {{name}}",
    body: "Hi {{name}} team,\n\nJust checking in regarding our active staffing partnership ({{detail}}).\n\nPlease let us know if you have any upcoming requirements.\n\nBest regards,\n{{owner}}",
    html: HTML_EMAIL_STARTERS[0].html,
    isHtml: false,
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

export function htmlToPlainText(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|tr|h[1-6]|li)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
