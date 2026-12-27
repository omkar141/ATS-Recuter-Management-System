import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { AuthShell, AuthConfigurationNotice } from "@/components/auth/auth-shell";
import { InviteUserForm } from "@/components/admin/invite-user-form";
import { authConfigurationReady } from "@/lib/auth-config";
import { auth } from "@/lib/auth";

export const instant = false;

export default async function AdminUsersPage() {
  const requestHeaders = await headers();
  if (!authConfigurationReady()) return <AuthConfigurationNotice />;

  const session = await auth.api.getSession({ headers: requestHeaders });
  if (!session) redirect("/login");
  if (session.user.role !== "admin") redirect("/");

  const { users, total } = await auth.api.listUsers({
    query: { limit: 100, offset: 0 },
    headers: requestHeaders,
  });

  return (
    <AuthShell wide title="Manage workspace users" description="Create accounts and manage access for your recruiting team.">
      <section className="admin-users">
        <div className="admin-users-heading"><h2>Invite a teammate</h2><p>They’ll receive a unique, expiring link to set their own password.</p></div>
        <InviteUserForm />
        <div className="admin-users-heading"><h2>Workspace accounts <span>{total}</span></h2><p>Showing up to 100 accounts.</p></div>
        <div className="admin-user-list">
          {users.map((user) => <div className="admin-user-row" key={user.id}>
            <span className="user-avatar">{user.name.split(" ").map((part) => part[0]).slice(0, 2).join("").toUpperCase()}</span>
            <span><strong>{user.name}</strong><small>{user.email}</small></span>
            <span className="admin-user-role">{user.role === "admin" ? "Admin" : "User"}</span>
          </div>)}
          {users.length === 0 && <p className="admin-empty">No workspace accounts were found.</p>}
        </div>
      </section>
    </AuthShell>
  );
}
