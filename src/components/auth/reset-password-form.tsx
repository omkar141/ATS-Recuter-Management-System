"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { authClient } from "@/lib/auth-client";

export function ResetPasswordForm({ token }: { token: string | null }) {
  const resetToken = token;
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isComplete, setIsComplete] = useState(false);

  useEffect(() => {
    if (!token) return;
    const url = new URL(window.location.href);
    url.searchParams.delete("token");
    url.searchParams.delete("error");
    window.history.replaceState(window.history.state, "", url);
  }, [token]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    if (!resetToken) {
      setErrorMessage("This password link is invalid or has expired. Request a new one.");
      return;
    }
    if (password !== confirmation) {
      setErrorMessage("The passwords don’t match.");
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await authClient.resetPassword({ newPassword: password, token: resetToken });
      if (result.error) {
        setErrorMessage("This password link is invalid or expired, or the password does not meet the requirements.");
      } else {
        setIsComplete(true);
      }
    } catch {
      setErrorMessage("Password reset is temporarily unavailable. Please try again.");
    }
    setIsSubmitting(false);
  }

  if (isComplete) {
    return <div className="auth-form"><p className="auth-form-success" role="status">Your password has been updated. Sign in with your new password.</p><Link className="auth-submit auth-submit-link" href="/login">Continue to sign in</Link></div>;
  }

  return (
    <form className="auth-form" onSubmit={submit}>
      {!resetToken && <p className="auth-form-error" role="alert">This password link is invalid or expired. Request a new one.</p>}
      <label className="auth-field"><span>New password</span><input autoComplete="new-password" autoFocus required minLength={12} maxLength={128} type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="At least 12 characters" /></label>
      <label className="auth-field"><span>Confirm new password</span><input autoComplete="new-password" required minLength={12} maxLength={128} type="password" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} placeholder="Re-enter your new password" /></label>
      {errorMessage && <p className="auth-form-error" role="alert">{errorMessage}</p>}
      <button className="auth-submit" disabled={isSubmitting || !resetToken} type="submit">{isSubmitting ? "Updating…" : "Set new password"}</button>
      <Link className="auth-back-link" href="/login">Back to sign in</Link>
    </form>
  );
}
