import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";
import nodemailer from "nodemailer";
import { db } from "@/lib/database";
import { isPgMissingTable } from "../../backend/db/pg-adapter.js";
import { getAmplifyServiceClient, isAmplifyDataApiEnabled } from "../../backend/lib/amplify-data.js";

type Ciphertext = { version: 1; iv: string; tag: string; data: string };
type SmtpRow = {
  host: string;
  port: number;
  secure: number | boolean;
  username: string;
  password_encrypted: Ciphertext | string;
  from_email: string;
};
export type SmtpSettingsInput = { host: string; port: number; secure: boolean; username: string; password: string; fromEmail: string };
type SmtpTransportSettings = { host: string; port: number; secure: boolean; username: string; password: string; fromEmail: string };

const CONFIG_ID = "primary";
const SALT = Buffer.from("staffflow-ats-smtp-encryption-v1");

function encryptionKey() {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (typeof secret !== "string" || Buffer.byteLength(secret) < 32) {
    throw new Error("SMTP settings require BETTER_AUTH_SECRET to contain at least 32 bytes.");
  }
  return Buffer.from(hkdfSync("sha256", Buffer.from(secret), SALT, Buffer.from("ats-smtp-password"), 32));
}

function encryptPassword(password: string): Ciphertext {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const data = Buffer.concat([cipher.update(password, "utf8"), cipher.final()]);
  return { version: 1, iv: iv.toString("base64"), tag: cipher.getAuthTag().toString("base64"), data: data.toString("base64") };
}

function decryptPassword(value: Ciphertext | string) {
  const payload = typeof value === "string" ? JSON.parse(value) as Ciphertext : value;
  if (!payload || payload.version !== 1) throw new Error("Stored SMTP credentials have an unsupported format.");
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(payload.iv, "base64"));
  decipher.setAuthTag(Buffer.from(payload.tag, "base64"));
  return Buffer.concat([decipher.update(Buffer.from(payload.data, "base64")), decipher.final()]).toString("utf8");
}

async function storedRow(): Promise<SmtpRow | null> {
  if (isAmplifyDataApiEnabled()) {
    const client = getAmplifyServiceClient();
    const { data, error } = await client
      .from("ats_smtp_config")
      .select("host, port, secure, username, password_encrypted, from_email")
      .eq("config_id", CONFIG_ID)
      .maybeSingle();
    if (error) {
      if (/42P01|does not exist|relation/i.test(error.message ?? "")) return null;
      throw new Error(error.message || "Could not load SMTP settings.");
    }
    return (data as SmtpRow | null) ?? null;
  }
  const [rows] = await db.execute(
    "SELECT host, port, secure, username, password_encrypted, from_email FROM ats_smtp_config WHERE config_id = ? LIMIT 1",
    [CONFIG_ID],
  );
  return (rows as SmtpRow[])[0] ?? null;
}

function environmentSettings(): SmtpTransportSettings | null {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD, EMAIL_FROM } = process.env;
  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASSWORD || !EMAIL_FROM) return null;
  const port = Number(SMTP_PORT || 587);
  if (!Number.isInteger(port) || port < 1 || port > 65535) return null;
  return { host: SMTP_HOST, port, secure: port === 465, username: SMTP_USER, password: SMTP_PASSWORD, fromEmail: EMAIL_FROM };
}

async function effectiveSettings(): Promise<SmtpTransportSettings | null> {
  const row = await storedRow();
  if (row) {
    return {
      host: row.host,
      port: Number(row.port),
      secure: Boolean(row.secure),
      username: row.username,
      password: decryptPassword(row.password_encrypted),
      fromEmail: row.from_email,
    };
  }
  return environmentSettings();
}

export async function readSmtpSettings() {
  const row = await storedRow();
  if (row) return {
    host: row.host, port: Number(row.port), secure: Boolean(row.secure), username: row.username,
    fromEmail: row.from_email, passwordConfigured: true, source: "workspace" as const,
  };
  const env = environmentSettings();
  return env ? {
    host: env.host, port: env.port, secure: env.secure, username: env.username,
    fromEmail: env.fromEmail, passwordConfigured: true, source: "environment" as const,
  } : {
    host: "", port: 587, secure: false, username: "", fromEmail: "", passwordConfigured: false, source: "none" as const,
  };
}

export async function saveSmtpSettings(input: SmtpSettingsInput, actorId: string) {
  const host = input.host.trim();
  const username = input.username.trim();
  const fromEmail = input.fromEmail.trim();
  if (!host || host.length > 255 || /\s/.test(host)) throw new Error("Enter a valid SMTP host.");
  if (!Number.isInteger(input.port) || input.port < 1 || input.port > 65535) throw new Error("Enter a port from 1 to 65535.");
  if (typeof input.secure !== "boolean") throw new Error("Choose whether SMTP uses a secure TLS connection.");
  if (!username || username.length > 255) throw new Error("Enter the SMTP username.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fromEmail) || fromEmail.length > 254) throw new Error("Enter a valid From email address.");

  const previous = await storedRow();
  const password = input.password.trim() || (previous ? decryptPassword(previous.password_encrypted) : environmentSettings()?.password || "");
  if (!password) throw new Error("Enter the SMTP password or app password.");
  const encryptedObj = encryptPassword(password);
  if (isAmplifyDataApiEnabled()) {
    const client = getAmplifyServiceClient();
    const { error } = await client
      .from("ats_smtp_config")
      .upsert(
        {
          config_id: CONFIG_ID,
          host,
          port: input.port,
          secure: input.secure,
          username,
          password_encrypted: encryptedObj,
          from_email: fromEmail,
          updated_by: actorId,
        },
        { onConflict: "config_id" },
      );
    if (error) throw new Error(error.message || "Could not save SMTP settings.");
    return;
  }
  const encrypted = JSON.stringify(encryptedObj);
  await db.execute(
    `INSERT INTO ats_smtp_config (config_id, host, port, secure, username, password_encrypted, from_email, updated_by)
     VALUES (?, ?, ?, ?, ?, ?::jsonb, ?, ?)
     ON CONFLICT (config_id) DO UPDATE SET
       host = EXCLUDED.host,
       port = EXCLUDED.port,
       secure = EXCLUDED.secure,
       username = EXCLUDED.username,
       password_encrypted = EXCLUDED.password_encrypted,
       from_email = EXCLUDED.from_email,
       updated_by = EXCLUDED.updated_by`,
    [CONFIG_ID, host, input.port, input.secure, username, encrypted, fromEmail, actorId],
  );
}

export async function emailConfigurationReady() {
  try {
    return Boolean(await effectiveSettings());
  } catch (error) {
    if (isPgMissingTable(error)) return Boolean(environmentSettings());
    return false;
  }
}

export async function verifySmtpConnection() {
  const config = await effectiveSettings();
  if (!config) throw new Error("Configure the SMTP server before testing the connection.");
  const transporter = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    auth: { user: config.username, pass: config.password },
  });
  try {
    await transporter.verify();
  } finally {
    transporter.close();
  }
}

export type EmailAttachment = {
  filename: string;
  content: Buffer;
  contentType?: string;
};

export async function sendConfiguredEmail({
  to,
  cc,
  subject,
  text,
  html,
  attachments,
}: {
  to: string;
  cc?: string;
  subject: string;
  text: string;
  html?: string;
  attachments?: EmailAttachment[];
}) {
  const config = await effectiveSettings();
  if (!config) throw new Error("SMTP is not configured.");
  const transporter = nodemailer.createTransport({
    host: config.host, port: config.port, secure: config.secure,
    auth: { user: config.username, pass: config.password },
  });
  try {
    await transporter.sendMail({
      from: config.fromEmail,
      to,
      ...(cc ? { cc } : {}),
      subject,
      text,
      ...(html ? { html } : {}),
      ...(attachments && attachments.length > 0 ? { attachments } : {}),
    });
  } finally {
    transporter.close();
  }
}
