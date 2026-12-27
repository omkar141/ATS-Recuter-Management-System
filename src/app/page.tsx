import { headers } from "next/headers";
import { redirect } from "next/navigation";
import AtsWorkspace from "@/components/ats-workspace";
import { AuthConfigurationNotice } from "@/components/auth/auth-shell";
import { authConfigurationReady } from "@/lib/auth-config";
import { auth } from "@/lib/auth";
import { demoLoginEnabled, getDemoUser } from "@/lib/demo-auth";

export const instant = false;

export default async function Home() {
  const requestHeaders = await headers();
  if (authConfigurationReady()) {
    const session = await auth.api.getSession({ headers: requestHeaders });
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
  }

  if (demoLoginEnabled()) {
    const demoUser = await getDemoUser();
    if (demoUser) return <AtsWorkspace user={demoUser} demoMode />;
  }

  if (!authConfigurationReady() && !demoLoginEnabled()) return <AuthConfigurationNotice />;
  redirect("/login");
}
