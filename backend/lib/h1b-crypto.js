import { createCipheriv, createDecipheriv, randomBytes, hkdfSync } from "node:crypto";

const salt = Buffer.from("staffflow-ats-h1b-encryption-v1");
const info = Buffer.from("ats-h1b-personal-data");

function encryptionKey() {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (typeof secret !== "string" || Buffer.byteLength(secret) < 32) {
    throw new Error("H1B encryption requires BETTER_AUTH_SECRET to contain at least 32 bytes.");
  }
  return Buffer.from(hkdfSync("sha256", Buffer.from(secret), salt, info, 32));
}

export function encryptH1BPersonal(values) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(JSON.stringify(values), "utf8"), cipher.final()]);
  return {
    version: 1,
    iv: iv.toString("base64"),
    tag: cipher.getAuthTag().toString("base64"),
    data: ciphertext.toString("base64"),
  };
}

export function decryptH1BPersonal(payload) {
  if (!payload || payload.version !== 1 || typeof payload.iv !== "string"
    || typeof payload.tag !== "string" || typeof payload.data !== "string") {
    throw new Error("The encrypted H1B personal data has an unsupported format.");
  }
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(payload.iv, "base64"));
  decipher.setAuthTag(Buffer.from(payload.tag, "base64"));
  const plaintext = Buffer.concat([
    decipher.update(Buffer.from(payload.data, "base64")),
    decipher.final(),
  ]).toString("utf8");
  return JSON.parse(plaintext);
}

export function maskH1BPersonal(values) {
  const lastFour = (value) => typeof value === "string" ? value.slice(-4) : "";
  return {
    date_of_birth: values.date_of_birth ? "••••-••-••" : null,
    passport_no: values.passport_no ? `••••${lastFour(values.passport_no)}` : null,
    ssn: values.ssn ? `•••-••-${lastFour(values.ssn)}` : null,
  };
}
