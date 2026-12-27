import { headers } from "next/headers";
import { AuthConfigurationNotice, AuthShell } from "@/components/auth/auth-shell";
import { DemoSignInForm } from "@/components/auth/demo-sign-in-form";
import { SignInForm } from "@/components/auth/sign-in-form";
import { authConfigurationReady } from "@/lib/auth-config";
import { demoLoginEnabled } from "@/lib/demo-auth";

export const instant = false;

export default async function LoginPage() {
  await headers();
  if (!authConfigurationReady()) {
    if (demoLoginEnabled()) {
      return (
        <AuthShell title="Development demo" description="Use the local test account to preview the workspace.">
          <DemoSignInForm email={process.env.DEMO_LOGIN_EMAIL!.trim().toLowerCase()} />
        </AuthShell>
      );
    }
    return <AuthConfigurationNotice />;
  }

  return (
    <AuthShell title="Welcome back" description="Sign in to your StaffFlow workspace.">
      <SignInForm />
    </AuthShell>
  );
}
