import { headers } from "next/headers";
import { AuthShell } from "@/components/auth/auth-shell";
import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";
import { authConfigurationReady, emailConfigurationReady } from "@/lib/auth-config";

export const instant = false;

export default async function ForgotPasswordPage() {
  await headers();
  if (!authConfigurationReady() || !(await emailConfigurationReady())) {
    return <AuthShell title="Reset password" description="Email-based recovery is not available yet.">
      <p className="auth-form-error" role="alert">Ask your administrator to configure the database, application URL, auth secret, and outgoing email service.</p>
    </AuthShell>;
  }

  return (
    <AuthShell title="Forgot your password?" description="Enter your work email and we’ll send a secure reset link.">
      <ForgotPasswordForm />
    </AuthShell>
  );
}
