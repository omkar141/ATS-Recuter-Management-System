import path from "node:path";
import { randomUUID } from "node:crypto";
import { headers } from "next/headers";
import { connection } from "next/server";
import { authConfigurationReady } from "@/lib/auth-config";
import { db } from "@/lib/database";
import { htmlToPlainText } from "@/lib/email-templates";
import { getServerSession } from "@/lib/server-session";
import { sendConfiguredEmail, type EmailAttachment } from "@/lib/smtp-settings";
import { getAmplifyServiceClient, isAmplifyDataApiEnabled } from "../../../../backend/lib/amplify-data.js";
import { getUploadedObjectBuffer } from "../../../../backend/lib/storage.js";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_FILES = 10;
const MAX_SINGLE_FILE_BYTES = 10 * 1024 * 1024;
const MAX_TOTAL_ATTACHMENT_BYTES = 20 * 1024 * 1024;

function parseAddressList(raw: string): string[] {
  return [...new Set(raw.split(/[,;]+/).map((s) => s.trim()).filter(Boolean))];
}

function defaultUploadDir() {
  return path.join(process.cwd(), "backend", "uploads");
}

async function resolveUploadedAttachment(uploadId: string, isAdmin: boolean): Promise<EmailAttachment | null> {
  if (!uploadId) return null;
  let storedName = "";
  let originalName = "document";
  let mimeType = "application/octet-stream";

  if (isAmplifyDataApiEnabled()) {
    const client = getAmplifyServiceClient();
    if (!isAdmin) {
      const { data: h1bMatch } = await client
        .from("ats_h1b_documents")
        .select("id")
        .filter("file->>id", "eq", uploadId)
        .limit(1);
      if (Array.isArray(h1bMatch) && h1bMatch.length > 0) return null;
    }
    const { data: row } = await client
      .from("ats_uploads")
      .select("stored_name, original_name, mime_type")
      .eq("id", uploadId)
      .maybeSingle();
    if (!row?.stored_name) return null;
    storedName = String(row.stored_name);
    originalName = String(row.original_name || "document");
    mimeType = String(row.mime_type || "application/octet-stream");
  } else {
    if (!isAdmin) {
      const [h1bRows] = await db.execute("SELECT id FROM ats_h1b_documents WHERE file->>'id' = ? LIMIT 1", [uploadId]);
      if (Array.isArray(h1bRows) && h1bRows.length > 0) return null;
    }
    const [rows] = await db.execute(
      "SELECT stored_name, original_name, mime_type FROM ats_uploads WHERE id = ? LIMIT 1",
      [uploadId],
    );
    const first = (rows as Array<{ stored_name: string; original_name: string; mime_type: string }>)[0];
    if (!first) return null;
    storedName = first.stored_name;
    originalName = first.original_name || "document";
    mimeType = first.mime_type || "application/octet-stream";
  }

  const content = await getUploadedObjectBuffer({ storedName, uploadDirectory: defaultUploadDir() });
  return {
    filename: path.basename(originalName).replaceAll('"', ""),
    content,
    contentType: mimeType,
  };
}

export async function POST(request: Request) {
  await connection();
  if (!authConfigurationReady()) {
    return Response.json({ message: "Authentication services are not configured." }, { status: 503 });
  }
  const session = await getServerSession(await headers());
  if (!session) return Response.json({ message: "Sign in to send emails." }, { status: 401 });

  const contentType = request.headers.get("content-type") ?? "";
  let rawTo = "";
  let rawCc = "";
  let subject = "";
  let text = "";
  let html = "";
  let recordId = "";
  let existingUploadIds: string[] = [];
  const attachments: EmailAttachment[] = [];
  let totalBytes = 0;

  if (contentType.includes("multipart/form-data")) {
    const form = await request.formData();
    rawTo = String(form.get("to") ?? "");
    rawCc = String(form.get("cc") ?? "");
    subject = String(form.get("subject") ?? "").trim();
    text = String(form.get("text") ?? "").trim();
    html = String(form.get("html") ?? "").trim();
    recordId = String(form.get("recordId") ?? "").trim();

    const idsRaw = String(form.get("existingUploadIds") ?? "[]");
    try {
      const parsed = JSON.parse(idsRaw);
      if (Array.isArray(parsed)) {
        existingUploadIds = parsed.filter((id): id is string => typeof id === "string" && id.trim().length > 0).slice(0, MAX_FILES);
      }
    } catch {
      existingUploadIds = [];
    }

    const files = form.getAll("attachments").filter((item): item is File => item instanceof File && item.size > 0);
    if (files.length + existingUploadIds.length > MAX_FILES) {
      return Response.json({ message: `You can attach up to ${MAX_FILES} files per email.` }, { status: 400 });
    }
    for (const file of files) {
      if (file.size > MAX_SINGLE_FILE_BYTES) {
        return Response.json({ message: `"${file.name}" exceeds the 10 MB per-file limit.` }, { status: 400 });
      }
      totalBytes += file.size;
      if (totalBytes > MAX_TOTAL_ATTACHMENT_BYTES) {
        return Response.json({ message: "Total attachment size cannot exceed 20 MB." }, { status: 400 });
      }
      const bytes = Buffer.from(await file.arrayBuffer());
      attachments.push({
        filename: path.basename(file.name || "attachment").replaceAll('"', ""),
        content: bytes,
        contentType: file.type || "application/octet-stream",
      });
    }
  } else {
    const body = await request.json().catch(() => null) as {
      to?: unknown;
      cc?: unknown;
      subject?: unknown;
      text?: unknown;
      html?: unknown;
      existingUploadIds?: unknown;
    } | null;
    rawTo = typeof body?.to === "string" ? body.to : "";
    rawCc = typeof body?.cc === "string" ? body.cc : "";
    subject = typeof body?.subject === "string" ? body.subject.trim() : "";
    text = typeof body?.text === "string" ? body.text.trim() : "";
    html = typeof body?.html === "string" ? body.html.trim() : "";
    if (Array.isArray(body?.existingUploadIds)) {
      existingUploadIds = body.existingUploadIds.filter((id): id is string => typeof id === "string" && id.trim().length > 0).slice(0, MAX_FILES);
    }
  }

  const recipients = parseAddressList(rawTo);
  const ccList = parseAddressList(rawCc);

  if (recipients.length === 0 || recipients.length > 50 || recipients.some((addr) => addr.length > 254 || !EMAIL_PATTERN.test(addr))) {
    return Response.json({ message: "Enter one or more valid recipient email addresses (separated by commas)." }, { status: 400 });
  }
  if (ccList.length > 25 || ccList.some((addr) => addr.length > 254 || !EMAIL_PATTERN.test(addr))) {
    return Response.json({ message: "Enter valid CC email addresses separated by commas." }, { status: 400 });
  }
  if (!subject || subject.length > 240) {
    return Response.json({ message: "Enter an email subject (1–240 characters)." }, { status: 400 });
  }
  if (!text && !html) {
    return Response.json({ message: "Enter an email message body." }, { status: 400 });
  }
  if (text.length > 30000 || html.length > 300000) {
    return Response.json({ message: "Email content exceeds the maximum allowed size." }, { status: 400 });
  }

  const isAdmin = session.user.role === "admin";
  for (const uploadId of existingUploadIds) {
    try {
      const resolved = await resolveUploadedAttachment(uploadId, isAdmin);
      if (resolved) {
        totalBytes += resolved.content.byteLength;
        if (totalBytes > MAX_TOTAL_ATTACHMENT_BYTES) {
          return Response.json({ message: "Total attachment size cannot exceed 20 MB." }, { status: 400 });
        }
        attachments.push(resolved);
      }
    } catch {
      // Skip unreadable stored file rather than breaking the whole mail send.
    }
  }

  const fallbackText = text || htmlToPlainText(html);

  try {
    await sendConfiguredEmail({
      to: recipients.join(", "),
      cc: ccList.length > 0 ? ccList.join(", ") : undefined,
      subject,
      text: fallbackText,
      html: html || undefined,
      attachments,
    });

    // Best-effort audit log entry in the record's activity timeline.
    if (recordId) {
      const summary = `Email sent to ${recipients.join(", ")}${ccList.length ? ` (CC: ${ccList.join(", ")})` : ""}: "${subject}"${attachments.length ? ` [${attachments.length} attachment${attachments.length > 1 ? "s" : ""}]` : ""}`;
      try {
        if (isAmplifyDataApiEnabled()) {
          const client = getAmplifyServiceClient();
          await client.from("ats_record_activity").insert({
            id: randomUUID(),
            record_id: recordId,
            actor_id: session.user.id,
            actor_name: session.user.name || session.user.email || "User",
            action: "email_sent",
            details: { summary, to: recipients, cc: ccList, subject, attachmentsCount: attachments.length },
          });
        } else {
          await db.execute(
            "INSERT INTO ats_record_activity (id, record_id, actor_id, actor_name, action, details) VALUES (?, ?, ?, ?, ?, ?::jsonb)",
            [
              randomUUID(),
              recordId,
              session.user.id,
              session.user.name || session.user.email || "User",
              "email_sent",
              JSON.stringify({ summary, to: recipients, cc: ccList, subject, attachmentsCount: attachments.length }),
            ],
          );
        }
      } catch {
        // Do not fail the email send response if activity logging fails.
      }
    }

    return Response.json({ ok: true, recipients, attachmentsCount: attachments.length });
  } catch (error) {
    const msg = error instanceof Error ? error.message : "Could not send email.";
    const safeMsg = /SMTP is not configured/i.test(msg)
      ? "SMTP is not configured yet. Configure SMTP in Settings → SMTP Settings (or SMTP_* environment variables) before sending emails."
      : "Could not send email. Check your SMTP settings and try again.";
    return Response.json({ message: safeMsg }, { status: 502 });
  }
}
