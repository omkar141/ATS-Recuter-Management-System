import { cookies } from "next/headers";
import { createServerAdmin, createServerAuth } from "@aws-amplifygen3/auth-js/server";
import {
  getAmplifyBackendUrl,
  getAmplifyPublishableKey,
  isAmplifyManagedAuthEnabled,
} from "@/lib/amplify-backend";
import { getAuth } from "@/lib/auth";
import { db } from "@/lib/database";
import { getAmplifyServiceClient } from "../../backend/lib/amplify-data.js";

export type NormalizedSession = {
  user: {
    id: string;
    name: string;
    email: string;
    role: string;
  };
};

async function resolveRole(userId: string, fallbackRole: string): Promise<string> {
  if (fallbackRole === "admin") return "admin";

  // 1. Check authoritative role in Amplify Gen 3 managed Better Auth (SigV4 admin API).
  if (isAmplifyManagedAuthEnabled()) {
    try {
      const managedAdmin = getManagedAuthAdmin();
      if (managedAdmin) {
        const result = await managedAdmin.getUser({ id: userId });
        if (result.data?.user?.role === "admin") return "admin";
      }
    } catch {
      // Fall through to DB role lookup if IAM credentials or admin endpoint are unavailable.
    }
  }

  // 2. Check custom ATS role assignment in public.ats_user_access_roles.
  if (isAmplifyManagedAuthEnabled()) {
    try {
      const client = getAmplifyServiceClient();
      if (client) {
        const { data: row } = await client
          .from("ats_user_access_roles")
          .select("role_key")
          .eq("user_id", userId)
          .maybeSingle();
        if (row?.role_key === "admin" || row?.role_key === "superadmin") return "admin";
      }
    } catch {
      // Keep fallback role if Data API is temporarily unavailable.
    }
  } else if (process.env.DATABASE_URL) {
    try {
      const [rows] = await db.execute(
        "SELECT role_key FROM ats_user_access_roles WHERE user_id = ? LIMIT 1",
        [userId],
      );
      const roleKey = (rows as Array<{ role_key?: string }>)[0]?.role_key;
      if (roleKey === "admin" || roleKey === "superadmin") return "admin";
    } catch {
      // Keep fallback role if DB/table is temporarily unavailable.
    }
  }

  return fallbackRole;
}

export async function getServerSession(requestHeaders: Headers): Promise<NormalizedSession | null> {
  if (isAmplifyManagedAuthEnabled()) {
    const cookieStore = await cookies();
    const serverAuth = createServerAuth({
      baseUrl: `${getAmplifyBackendUrl()}/auth`,
      publishableKey: getAmplifyPublishableKey(),
      cookies: cookieStore,
      headers: requestHeaders,
    });
    const { data, error } = await serverAuth.getUser();
    if (error) {
      throw new Error(error.message || "Failed to read Amplify managed auth session.");
    }
    const user = data?.user;
    if (!user?.id) return null;
    const rawRole = (user as { role?: string }).role ?? "user";
    const role = await resolveRole(user.id, rawRole);
    return {
      user: {
        id: user.id,
        name: user.name ?? user.email ?? "User",
        email: user.email ?? "",
        role,
      },
    };
  }

  const session = await getAuth().api.getSession({ headers: requestHeaders });
  if (!session?.user) return null;
  return {
    user: {
      id: session.user.id,
      name: session.user.name,
      email: session.user.email,
      role: session.user.role ?? "user",
    },
  };
}

export function getManagedAuthAdmin() {
  if (!isAmplifyManagedAuthEnabled()) return null;
  return createServerAdmin({
    baseUrl: `${getAmplifyBackendUrl()}/auth`,
  });
}

