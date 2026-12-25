"use client";
import Link from "next/link";
import { Icon } from "../../components/icon";

import { FormEvent, useEffect, useState } from "react";
import { BrandMarks } from "../../components/brand";
import { AUTH_NAV_LINKS, PublicMenu } from "../../components/public-menu";
import { apiPost, formatApiError } from "../../lib/api";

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
    apiPost<{ message?: string }>(
      "/auth/applicant/verify-email",
      { token },
      { skipAuthRefresh: true, fallbackError: "Email verification failed." },
    ).then((data) => {
      setMessage(data.message ?? "Email verified. You can sign in.");
    }).catch((cause) => {
      setError(formatApiError(cause, "A connection error occurred."));
      setMessage("");
    });
  }, []);

  async function resend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setResendBusy(true); setResendMessage(""); setError("");
    try {
      const data = await apiPost<{ message?: string }>(
        "/auth/applicant/resend-verification",
        { email },
        { skipAuthRefresh: true, fallbackError: "Unable to request a new verification link." },
      );
      setResendMessage(data.message ?? "If the account is eligible, a new verification email will be sent.");
    } catch (cause) {
      setError(formatApiError(cause, "A connection error occurred."));
    } finally { setResendBusy(false); }
  }

  return (
    <main className="site-shell">
      <nav className="topbar"><Link className="brand" href="/"><BrandMarks /><span><strong>OFFICER CANDIDATE SCHOOL</strong><small>LEADERSHIP • SERVICE • EXCELLENCE</small></span></Link><PublicMenu links={AUTH_NAV_LINKS} showLoginCta={false} /></nav>
      <section className="verification-panel login-card"><div className="card-topline"><span>EMAIL VERIFICATION</span><span className="lock-icon"><Icon name="shield" /></span></div><div className="success-mark">{error ? "!" : <Icon name="check" />}</div><p className="form-kicker">APPLICANT ACCOUNT ACTIVATION</p><h2>{error ? "Verification unsuccessful." : "Confirming your email."}</h2><p className={error ? "form-error" : "form-subtitle"}>{error || message}</p>
        {error && <form className="verification-resend-form" onSubmit={resend}><p className="form-subtitle">If your link expired, request a fresh verification email.</p><label htmlFor="resend-email">REGISTERED EMAIL ADDRESS</label><input id="resend-email" type="email" required maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" /><button className="submit-button" type="submit" disabled={resendBusy}>{resendBusy ? "Sending request…" : "Resend verification email"} <Icon name="arrow" /></button>{resendMessage && <p className="form-success" role="status">{resendMessage}</p>}</form>}
        <Link className="submit-button button-link" href="/">{error ? "Return to portal" : "Continue to sign in"} <Icon name="arrow" /></Link></section>
      <footer><span>PMC OCS MANAGEMENT SYSTEM</span><span>UNOFFICIAL ROBLOX ROLEPLAY COMMUNITY PLATFORM</span><span>© {new Date().getFullYear()} OCS</span></footer>
    </main>
  );
}
