import { createClient } from "@aws-amplifygen3/backend-client-js";

export function isAmplifyManagedAuthEnabled(): boolean {
  return Boolean(
    process.env.AMPLIFY_BACKEND_URL?.trim()
    && process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY?.trim(),
  );
}

export function getAmplifyBackendUrl(): string {
  return (process.env.AMPLIFY_BACKEND_URL ?? "").trim().replace(/\/+$/, "");
}

export function getAmplifyPublishableKey(): string {
  return (process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY ?? "").trim();
}

let cachedBrowserClient: ReturnType<typeof createClient> | null = null;

export function getAmplifyBackendClient() {
  if (!cachedBrowserClient) {
    cachedBrowserClient = createClient(
      getAmplifyBackendUrl(),
      getAmplifyPublishableKey(),
      {
        auth: {
          sessionStore: "cookie",
        },
      },
    );
  }
  return cachedBrowserClient;
}

