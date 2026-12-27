"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

export function DemoSignInForm({ email }: { email: string }) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    setIsSubmitting(true);

    try {
      const response = await fetch("/api/demo-auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      if (!response.ok) {
        const result = await response.json().catch(() => null) as { message?: string } | null;
        setErrorMessage(result?.message ?? "Demo sign-in is unavailable.");
        setIsSubmitting(false);
        return;
      }

      router.replace("/");
      router.refresh();
    } catch {
      setErrorMessage("Demo sign-in is unavailable. Try again.");
      setIsSubmitting(false);
    }
  }

  return (
    <form className="auth-form" onSubmit={submit}>
      <p className="auth-form-success" role="status">Development preview only. Changes are temporary and are not saved to MySQL.</p>
      <label className="auth-field"><span>Demo email</span><input autoComplete="username" readOnly type="email" value={email} /></label>
      <label className="auth-field"><span>Demo password</span><input autoComplete="current-password" autoFocus required type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Enter the demo password" /></label>
      {errorMessage && <p className="auth-form-error" role="alert">{errorMessage}</p>}
      <button className="auth-submit" disabled={isSubmitting} type="submit">{isSubmitting ? "Signing in…" : "Open demo workspace"}</button>
      <p className="auth-form-options"><span>Need the database-backed forms?</span><Link href="/login/account">Sign in with workspace account</Link></p>
    </form>
  );
}
