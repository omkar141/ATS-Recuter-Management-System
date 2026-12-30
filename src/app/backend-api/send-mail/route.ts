import { headers } from "next/headers";
import { connection } from "next/server";
import { authConfigurationReady } from "@/lib/auth-config";
import { getServerSession } from "@/lib/server-session";
import { sendConfiguredEmail } from "@/lib/smtp-settings";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(request: Request) {
  await connection();
  if (!authConfigurationReady()) {
    return Response.json({ message: "Authentication services are not configured." }, { status: 503 });
  }
  const session = await getServerSession(await headers());
  if (!session) return Response.json({ message: "Sign in to send emails." }, { status: 401 });

  const body = await request.json().catch(() => null) as { to?: unknown; subject?: unknown; text?: unknown } | null;
  const rawTo = typeof body?.to === "string" ? body.to : "";
  const recipients = [...new Set(rawTo.split(/[,;]+/).map((s) => s.trim()).filter(Boolean))];
  const subject = typeof body?.subject === "string" ? body.subject.trim() : "";
  const text = typeof body?.text === "string" ? body.text.trim() : "";

  if (recipients.length === 0 || recipients.length > 50 || recipients.some((addr) => addr.length > 254 || !EMAIL_PATTERN.test(addr))) {
    return Response.json({ message: "Enter one or more valid recipient email addresses (separated by commas)." }, { status: 400 });
  }
  if (!subject || subject.length > 240) {
    return Response.json({ message: "Enter an email subject (1–240 characters)." }, { status: 400 });
  }
  if (!text || text.length > 20000) {
    return Response.json({ message: "Enter an email message body." }, { status: 400 });
  }

  try {
    await sendConfiguredEmail({ to: recipients.join(", "), subject, text });
    return Response.json({ ok: true, recipients });
  } catch (error) {
    const msg = error instanceof Error ? error.message : "Could not send email.";
    const safeMsg = /SMTP is not configured/i.test(msg)
      ? "SMTP is not configured yet. Configure SMTP in Settings → SMTP Settings (or SMTP_* environment variables) before sending emails."
      : "Could not send email. Check your SMTP settings and try again.";
    return Response.json({ message: safeMsg }, { status: 502 });
  }
}

