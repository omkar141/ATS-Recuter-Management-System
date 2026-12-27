export function authConfigurationReady() {
  const { DATABASE_URL, BETTER_AUTH_SECRET, BETTER_AUTH_URL } = process.env;
  if (!DATABASE_URL || !BETTER_AUTH_SECRET || BETTER_AUTH_SECRET.length < 32 || !BETTER_AUTH_URL) return false;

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

export function emailConfigurationReady() {
  return Boolean(
    process.env.SMTP_HOST &&
    process.env.SMTP_USER &&
    process.env.SMTP_PASSWORD &&
    process.env.EMAIL_FROM,
  );
}
