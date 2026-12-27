"use client";

import { useActionState } from "react";
import { inviteUserAction, type InviteUserState } from "@/app/admin/users/actions";

const initialState: InviteUserState = { status: "idle", message: "" };

export function InviteUserForm() {
  const [state, action, isPending] = useActionState(inviteUserAction, initialState);

  return (
    <form className="invite-user-form" action={action}>
      <label className="auth-field"><span>Full name</span><input autoComplete="name" required minLength={2} maxLength={100} name="name" placeholder="Alex Morgan" /></label>
      <label className="auth-field"><span>Work email</span><input autoComplete="email" required type="email" maxLength={254} name="email" placeholder="alex@company.com" /></label>
      {state.message && <p className={state.status === "success" ? "auth-form-success" : "auth-form-error"} role={state.status === "success" ? "status" : "alert"}>{state.message}</p>}
      <button className="auth-submit" disabled={isPending} type="submit">{isPending ? "Creating account…" : "Create account and send setup link"}</button>
    </form>
  );
}
