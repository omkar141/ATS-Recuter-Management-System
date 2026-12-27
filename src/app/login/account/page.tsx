import { headers } from "next/headers";
import { AuthConfigurationNotice, AuthShell } from "@/components/auth/auth-shell";
import { SignInForm } from "@/components/auth/sign-in-form";
import { authConfigurationReady } from "@/lib/auth-config";

export const instant = false;

export default async function AccountLoginPage() {
  await headers();
  if (!authConfigurationReady()) return <AuthConfigurationNotice />;

  return (
    <AuthShell title="Workspace account" description="Sign in to the database-backed ATS workspace.">
      <SignInForm />
    </AuthShell>
  );
}
