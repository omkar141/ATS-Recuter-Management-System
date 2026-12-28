"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { authClient } from "@/lib/auth-client";

export function SignInForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    setIsSubmitting(true);

    try {
      const result = await authClient.signIn.email({
        email: email.trim().toLowerCase(),
        password,
        callbackURL: "/",
      });

      if (result.error) {
        setErrorMessage(
          result.error.status === 403
            ? "Sign-in was blocked by the server origin policy. Try opening the app via http://localhost:3000."
            : "Email or password is incorrect, or this account is inactive.",
        );
        setIsSubmitting(false);
        return;
      }

      router.replace("/");
    } catch {
      setErrorMessage("Sign-in is temporarily unavailable. Please try again.");
      setIsSubmitting(false);
    }
  }

  return (
    <form className="auth-form" onSubmit={submit}>
      <label className="auth-field"><span>Work email</span><input autoComplete="email" autoFocus required type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@company.com" /></label>
      <label className="auth-field"><span>Password</span><input autoComplete="current-password" required type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Enter your password" /></label>
      <div className="auth-form-options"><span>Use your administrator-issued account</span><Link href="/forgot-password">Forgot password?</Link></div>
      {errorMessage && <p className="auth-form-error" role="alert">{errorMessage}</p>}
      <button className="auth-submit" disabled={isSubmitting} type="submit">{isSubmitting ? "Signing in…" : "Sign in"}</button>
    </form>
  );
}
