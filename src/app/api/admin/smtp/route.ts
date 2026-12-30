import { headers } from "next/headers";
import { getServerSession } from "@/lib/server-session";
import { authConfigurationReady } from "@/lib/auth-config";
import { readSmtpSettings, saveSmtpSettings, verifySmtpConnection } from "@/lib/smtp-settings";

async function administratorId() {
  if (!authConfigurationReady()) return null;
  const session = await getServerSession(await headers());
  return session?.user.role === "admin" ? session.user.id : null;
}

function unauthorized() {
  return Response.json({ message: "Only administrators can manage SMTP settings." }, { status: 403 });
}

export async function GET() {
  if (!(await administratorId())) return unauthorized();
  try {
    return Response.json(await readSmtpSettings(), { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ message: "SMTP settings are unavailable. Run the database migration and try again." }, { status: 503 });
  }
}

export async function PUT(request: Request) {
  const userId = await administratorId();
  if (!userId) return unauthorized();
  try {
    const body = await request.json();
    await saveSmtpSettings({
      host: body.host,
      port: Number(body.port),
      secure: body.secure,
      username: body.username,
      password: typeof body.password === "string" ? body.password : "",
      fromEmail: body.fromEmail,
    }, userId);
    return Response.json(await readSmtpSettings());
  } catch (error) {
    const message = error instanceof Error && (error.message.startsWith("Enter ") || error.message.startsWith("Choose "))
      ? error.message
      : "SMTP settings could not be saved. Check the database and try again.";
    return Response.json({ message }, { status: 400 });
  }
}

export async function POST() {
  if (!(await administratorId())) return unauthorized();
  try {
    await verifySmtpConnection();
    return Response.json({ message: "SMTP connection verified." });
  } catch {
    return Response.json({ message: "Could not connect to the SMTP server. Check host, port, TLS, and credentials." }, { status: 502 });
  }
}
