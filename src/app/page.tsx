import { Suspense } from "react";
import { headers } from "next/headers";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import AtsWorkspace from "@/components/ats-workspace";
import { AuthConfigurationNotice } from "@/components/auth/auth-shell";
import { authConfigurationReady } from "@/lib/auth-config";
import { auth } from "@/lib/auth";
import { demoLoginEnabled, getDemoUser } from "@/lib/demo-auth";

export const instant = false;

export default function Home() {
  return <Suspense fallback={null}><HomeContent /></Suspense>;
}

async function HomeContent() {
  await connection();
  const requestHeaders = await headers();
  let session: Awaited<ReturnType<typeof auth.api.getSession>> = null;
  let databaseUnavailable = false;
  if (authConfigurationReady()) {
    try {
      session = await auth.api.getSession({ headers: requestHeaders });
    } catch (error) {
      databaseUnavailable = true;
      console.error("Database session lookup failed on /.", error instanceof Error ? error.message : "UnknownError");
    }
  }

  if (session) {
    return (
      <AtsWorkspace
        user={{
          id: session.user.id,
          name: session.user.name,
          email: session.user.email,
          role: session.user.role ?? "user",
        }}
      />
    );
  }

  if (demoLoginEnabled()) {
    const demoUser = await getDemoUser();
    if (demoUser) return <AtsWorkspace user={demoUser} demoMode />;
  }

  if (databaseUnavailable) {
    if (demoLoginEnabled()) redirect("/login");
    return <AuthConfigurationNotice databaseUnavailable />;
  }

  if (!authConfigurationReady() && !demoLoginEnabled()) return <AuthConfigurationNotice />;
  redirect("/login");
}
