import { headers } from "next/headers";
import { connection } from "next/server";
import { authConfigurationReady } from "@/lib/auth-config";
import { db } from "@/lib/database";
import { DEFAULT_EMAIL_TEMPLATES, EMAIL_TEMPLATE_MODULES, type EmailTemplate } from "@/lib/email-templates";
import { getServerSession } from "@/lib/server-session";
import { getAmplifyServiceClient, isAmplifyDataApiEnabled } from "../../../../backend/lib/amplify-data.js";

const CONFIG_KEY = "__email_templates__";

function sanitizeTemplates(raw: unknown): EmailTemplate[] | null {
  if (!Array.isArray(raw) || raw.length > 200) return null;
  const cleaned: EmailTemplate[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") return null;
    const t = item as Partial<EmailTemplate>;
    const id = typeof t.id === "string" && t.id.trim() ? t.id.trim().slice(0, 80) : "";
    const mod = typeof t.module === "string" ? t.module.trim() : "";
    const name = typeof t.name === "string" ? t.name.trim().slice(0, 120) : "";
    const subject = typeof t.subject === "string" ? t.subject.trim().slice(0, 240) : "";
    const body = typeof t.body === "string" ? t.body.slice(0, 20000) : "";
    const html = typeof t.html === "string" ? t.html.slice(0, 250000) : undefined;
    const isHtml = Boolean(t.isHtml);
    if (!id || !name || !subject || !EMAIL_TEMPLATE_MODULES.includes(mod as (typeof EMAIL_TEMPLATE_MODULES)[number])) {
      return null;
    }
    cleaned.push({
      id,
      module: mod,
      name,
      subject,
      body,
      ...(html !== undefined ? { html } : {}),
      isHtml,
      updatedAt: typeof t.updatedAt === "string" && t.updatedAt ? t.updatedAt : new Date().toISOString(),
    });
  }
  return cleaned;
}

export async function GET() {
  await connection();
  if (!authConfigurationReady()) {
    return Response.json({ message: "Authentication services are not configured." }, { status: 503 });
  }
  const session = await getServerSession(await headers());
  if (!session) return Response.json({ message: "Sign in to access email templates." }, { status: 401 });

  try {
    if (isAmplifyDataApiEnabled()) {
      const client = getAmplifyServiceClient();
      const { data: stored } = await client
        .from("ats_form_configs")
        .select("config")
        .eq("module", CONFIG_KEY)
        .maybeSingle();
      const config = stored?.config as { templates?: EmailTemplate[] } | undefined;
      return Response.json({ templates: Array.isArray(config?.templates) ? config.templates : DEFAULT_EMAIL_TEMPLATES });
    }

    const [rows] = await db.execute("SELECT config FROM ats_form_configs WHERE module = ? LIMIT 1", [CONFIG_KEY]);
    const list = rows as Array<{ config?: string | { templates?: EmailTemplate[] } }>;
    if (!list.length) return Response.json({ templates: DEFAULT_EMAIL_TEMPLATES });
    const parsed = typeof list[0].config === "string" ? JSON.parse(list[0].config) : list[0].config;
    return Response.json({ templates: Array.isArray(parsed?.templates) ? parsed.templates : DEFAULT_EMAIL_TEMPLATES });
  } catch {
    return Response.json({ templates: DEFAULT_EMAIL_TEMPLATES });
  }
}

export async function PUT(request: Request) {
  await connection();
  if (!authConfigurationReady()) {
    return Response.json({ message: "Authentication services are not configured." }, { status: 503 });
  }
  const session = await getServerSession(await headers());
  if (!session) return Response.json({ message: "Sign in to manage email templates." }, { status: 401 });
  if (session.user.role !== "admin") {
    return Response.json({ message: "Only administrators can manage email templates." }, { status: 403 });
  }

  const body = await request.json().catch(() => null) as { templates?: unknown } | null;
  const templates = sanitizeTemplates(body?.templates);
  if (!templates) {
    return Response.json({ message: "Provide valid email templates with module, name, and subject." }, { status: 400 });
  }

  const configObj = { templates };
  if (isAmplifyDataApiEnabled()) {
    const client = getAmplifyServiceClient();
    const { data: existing } = await client
      .from("ats_form_configs")
      .select("version")
      .eq("module", CONFIG_KEY)
      .maybeSingle();
    const nextVersion = existing ? Number(existing.version ?? 1) + 1 : 1;
    const { error } = await client
      .from("ats_form_configs")
      .upsert(
        { module: CONFIG_KEY, config: configObj, version: nextVersion, updated_by: session.user.id },
        { onConflict: "module" },
      );
    if (error) {
      return Response.json({ message: error.message || "Could not save email templates." }, { status: 500 });
    }
    return Response.json({ templates });
  }

  await db.execute(
    `INSERT INTO ats_form_configs (module, config, version, updated_by)
     VALUES (?, ?::jsonb, 1, ?)
     ON CONFLICT (module) DO UPDATE SET config = EXCLUDED.config, version = ats_form_configs.version + 1, updated_by = EXCLUDED.updated_by`,
    [CONFIG_KEY, JSON.stringify(configObj), session.user.id],
  );
  return Response.json({ templates });
}

