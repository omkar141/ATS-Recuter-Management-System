import { isAmplifyManagedAuthEnabled } from "@/lib/amplify-backend";

export function hasValidPostgresUrl() {
  const value = process.env.DATABASE_URL;
  if (!value) return false;
  try {
    const parsed = new URL(value);
    return (parsed.protocol === "postgres:" || parsed.protocol === "postgresql:")
      && Boolean(parsed.hostname)
      && Boolean(parsed.pathname.slice(1));
  } catch {
    return false;
  }
}

export function authConfigurationReady() {
  if (isAmplifyManagedAuthEnabled()) return true;

  const { BETTER_AUTH_SECRET, BETTER_AUTH_URL } = process.env;
  if (!hasValidPostgresUrl() || !BETTER_AUTH_SECRET || BETTER_AUTH_SECRET.length < 32 || !BETTER_AUTH_URL) return false;

  try {
    const appUrl = new URL(BETTER_AUTH_URL);
    const isHttp = appUrl.protocol === "http:" || appUrl.protocol === "https:";
    const isOriginOnly = appUrl.pathname === "/" && !appUrl.search && !appUrl.hash && !appUrl.username && !appUrl.password;
    const usesSecureOrigin = process.env.NODE_ENV !== "production" || appUrl.protocol === "https:";

    return isHttp && isOriginOnly && usesSecureOrigin;
  } catch {
    return false;
  }
}

export { emailConfigurationReady } from "@/lib/smtp-settings";
