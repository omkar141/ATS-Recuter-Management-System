"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { authClient } from "@/lib/auth-client";

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setErrorMessage("");
    setIsSubmitting(true);

    try {
      const result = await authClient.requestPasswordReset({
        email: email.trim().toLowerCase(),
        redirectTo: `${window.location.origin}/reset-password`,
      });

      if (result.error) {
        setErrorMessage("We couldn’t submit the request. Please try again later.");
      } else {
        setMessage("If an account exists for that email, a secure password-reset link will arrive shortly.");
      }
    } catch {
      setErrorMessage("Password reset is temporarily unavailable. Please try again.");
    }

    setIsSubmitting(false);
  }

  return (
    <form className="auth-form" onSubmit={submit}>
      <label className="auth-field"><span>Work email</span><input autoComplete="email" autoFocus required type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@company.com" /></label>
      {message && <p className="auth-form-success" role="status">{message}</p>}
      {errorMessage && <p className="auth-form-error" role="alert">{errorMessage}</p>}
      <button className="auth-submit" disabled={isSubmitting} type="submit">{isSubmitting ? "Sending…" : "Send reset link"}</button>
      <Link className="auth-back-link" href="/login">Back to sign in</Link>
    </form>
  );
}
