"use client";

import { createAuthClient } from "better-auth/react";
import { getAmplifyBackendClient, isAmplifyManagedAuthEnabled } from "@/lib/amplify-backend";

type UnifiedAuthClient = {
  signIn: {
    email: (input: { email: string; password: string; callbackURL?: string }) => Promise<{ data?: unknown; error?: { status?: number; message?: string } | null }>;
  };
  signOut: () => Promise<{ error?: { status?: number; message?: string } | null }>;
  requestPasswordReset: (input: { email: string; redirectTo?: string }) => Promise<{ data?: unknown; error?: { status?: number; message?: string } | null }>;
  resetPassword: (input: { newPassword: string; token: string }) => Promise<{ data?: unknown; error?: { status?: number; message?: string } | null }>;
};

let cachedClient: UnifiedAuthClient | null = null;

function resolveAuthClient(): UnifiedAuthClient {
  if (!cachedClient) {
    if (isAmplifyManagedAuthEnabled()) {
      cachedClient = getAmplifyBackendClient().auth as unknown as UnifiedAuthClient;
    } else {
      cachedClient = createAuthClient() as unknown as UnifiedAuthClient;
    }
  }
  return cachedClient;
}

export const authClient: UnifiedAuthClient = new Proxy({} as UnifiedAuthClient, {
  get(_target, prop) {
    const client = resolveAuthClient();
    const value = Reflect.get(client, prop, client);
    return typeof value === "function" ? value.bind(client) : value;
  },
});
