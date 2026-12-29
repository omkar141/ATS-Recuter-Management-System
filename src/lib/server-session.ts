import { cookies } from "next/headers";
import { createServerAdmin, createServerAuth } from "@aws-amplifygen3/auth-js/server";
import {
  getAmplifyBackendUrl,
  getAmplifyPublishableKey,
  isAmplifyManagedAuthEnabled,
} from "@/lib/amplify-backend";
import { getAuth } from "@/lib/auth";

export type NormalizedSession = {
  user: {
    id: string;
    name: string;
    email: string;
    role: string;
  };
};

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
    return {
      user: {
        id: user.id,
        name: user.name ?? user.email ?? "User",
        email: user.email ?? "",
        role: (user as { role?: string }).role ?? "user",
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

