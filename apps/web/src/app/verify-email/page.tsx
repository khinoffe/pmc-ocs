"use client";
import { Icon } from "../../components/icon";

import { FormEvent, useEffect, useState } from "react";
import { BrandMarks } from "../../components/brand";
import { AUTH_NAV_LINKS, PublicMenu } from "../../components/public-menu";
const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";

export default function VerifyEmailPage() {
  const [message, setMessage] = useState("Verifying your email address…");
  const [error, setError] = useState("");
  const [email, setEmail] = useState("");
  const [resendBusy, setResendBusy] = useState(false);
  const [resendMessage, setResendMessage] = useState("");

  useEffect(() => {
    const token = new URLSearchParams(window.location.search).get("token");
    window.history.replaceState({}, "", "/verify-email");
    if (!token) { setError("Verification token is missing or expired."); setMessage(""); return; }
    fetch(`${API_URL}/auth/applicant/verify-email`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token }),
    }).then(async (response) => {
      const data = await response.json();
      if (!response.ok) throw new Error(data.message ?? "Email verification failed.");
      setMessage(data.message ?? "Email verified. You can sign in.");
    }).catch((cause) => {
      setError(cause instanceof Error ? cause.message : "A connection error occurred.");
      setMessage("");
    });
  }, []);

  async function resend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setResendBusy(true); setResendMessage(""); setError("");
    try {
      const response = await fetch(`${API_URL}/auth/applicant/resend-verification`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message ?? "Unable to request a new verification link.");
      setResendMessage(data.message ?? "If the account is eligible, a new verification email will be sent.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "A connection error occurred.");
    } finally { setResendBusy(false); }
  }

  return (
    <main className="site-shell">
      <nav className="topbar"><a className="brand" href="/"><BrandMarks /><span><strong>OFFICER CANDIDATE SCHOOL</strong><small>LEADERSHIP • SERVICE • EXCELLENCE</small></span></a><PublicMenu links={AUTH_NAV_LINKS} showLoginCta={false} /></nav>
      <section className="verification-panel login-card"><div className="card-topline"><span>EMAIL VERIFICATION</span><span className="lock-icon"><Icon name="shield" /></span></div><div className="success-mark">{error ? "!" : <Icon name="check" />}</div><p className="form-kicker">APPLICANT ACCOUNT ACTIVATION</p><h2>{error ? "Verification unsuccessful." : "Confirming your email."}</h2><p className={error ? "form-error" : "form-subtitle"}>{error || message}</p>
        {error && <form className="verification-resend-form" onSubmit={resend}><p className="form-subtitle">If your link expired, request a fresh verification email.</p><label htmlFor="resend-email">REGISTERED EMAIL ADDRESS</label><input id="resend-email" type="email" required maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" /><button className="submit-button" type="submit" disabled={resendBusy}>{resendBusy ? "Sending request…" : "Resend verification email"} <Icon name="arrow" /></button>{resendMessage && <p className="form-success" role="status">{resendMessage}</p>}</form>}
        <a className="submit-button button-link" href="/">{error ? "Return to portal" : "Continue to sign in"} <Icon name="arrow" /></a></section>
      <footer><span>PMC OCS MANAGEMENT SYSTEM</span><span>UNOFFICIAL ROBLOX ROLEPLAY COMMUNITY PLATFORM</span><span>© {new Date().getFullYear()} OCS</span></footer>
    </main>
  );
}
