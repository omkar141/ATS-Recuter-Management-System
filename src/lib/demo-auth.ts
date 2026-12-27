import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

export const demoSessionCookieName = "staffflow_demo_session";

export function demoLoginEnabled() {
  return Boolean(
    process.env.NODE_ENV === "development" &&
    process.env.DEMO_LOGIN_ENABLED === "true" &&
    process.env.DEMO_LOGIN_EMAIL &&
    process.env.DEMO_LOGIN_PASSWORD &&
    process.env.DEMO_SESSION_SECRET &&
    process.env.DEMO_SESSION_SECRET.length >= 32,
  );
}

function constantTimeMatch(actual: string, expected: string) {
  const actualBytes = Buffer.from(actual);
  const expectedBytes = Buffer.from(expected);
  return actualBytes.length === expectedBytes.length && timingSafeEqual(actualBytes, expectedBytes);
}

export function demoCredentialsMatch(email: unknown, password: unknown) {
  if (!demoLoginEnabled() || typeof email !== "string" || typeof password !== "string") return false;
  const emailMatches = constantTimeMatch(email.trim().toLowerCase(), process.env.DEMO_LOGIN_EMAIL!.trim().toLowerCase());
  const passwordMatches = constantTimeMatch(password, process.env.DEMO_LOGIN_PASSWORD!);
  return emailMatches && passwordMatches;
}

export function createDemoSessionToken() {
  return createHmac("sha256", process.env.DEMO_SESSION_SECRET!)
    .update("staffflow-development-demo-session")
    .digest("hex");
}

export async function getDemoUser() {
  if (!demoLoginEnabled()) return null;
  const token = (await cookies()).get(demoSessionCookieName)?.value;
  if (!token || !constantTimeMatch(token, createDemoSessionToken())) return null;

  return {
    name: "Demo Recruiter",
    email: process.env.DEMO_LOGIN_EMAIL!.trim().toLowerCase(),
    role: "user" as const,
  };
}
