import { AuthShell } from "@/components/auth/auth-shell";
import { ResetPasswordForm } from "@/components/auth/reset-password-form";

export const instant = false;

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[]; error?: string | string[] }>;
}) {
  const params = await searchParams;
  const token = typeof params.token === "string" && !params.error ? params.token : null;

  return (
    <AuthShell title="Set a new password" description="Choose a new password for your StaffFlow account.">
      <ResetPasswordForm token={token} />
    </AuthShell>
  );
}
