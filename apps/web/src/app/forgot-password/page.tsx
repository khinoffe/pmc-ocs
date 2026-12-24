"use client";
import { Icon } from "../../components/icon";

import { FormEvent, useState } from "react";
import { BrandMarks } from "../../components/brand";
import { AUTH_NAV_LINKS, PublicMenu } from "../../components/public-menu";
const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [resetUrl, setResetUrl] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setMessage(""); setResetUrl("");
    try {
      const response = await fetch(`${API_URL}/auth/password/forgot`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message ?? "Password reset could not be requested.");
      setMessage(data.message);
      if (data.developmentResetUrl) setResetUrl(data.developmentResetUrl);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "A connection error occurred.");
    } finally { setBusy(false); }
  }

  return <main className="site-shell"><nav className="topbar"><a className="brand" href="/"><BrandMarks /><span><strong>OFFICER CANDIDATE SCHOOL</strong><small>LEADERSHIP • SERVICE • EXCELLENCE</small></span></a><PublicMenu links={AUTH_NAV_LINKS} showLoginCta={false} /></nav><section className="verification-panel login-card"><div className="card-topline"><span>ACCOUNT RECOVERY</span><span className="lock-icon"><Icon name="shield" /></span></div><p className="form-kicker">PASSWORD ASSISTANCE</p><h2>Reset your password.</h2><p className="form-subtitle">Enter the email address associated with your portal account. If it exists, we will send a one-time reset link.</p><form onSubmit={submit}><label htmlFor="email">EMAIL ADDRESS</label><input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required maxLength={254} placeholder="you@example.com" /><button className="submit-button" type="submit" disabled={busy}>{busy ? "Requesting reset…" : "Send reset instructions"} <Icon name="arrow" /></button></form>{message && <p className="form-success" role="status">{message}</p>}{error && <p className="form-error" role="alert">{error}</p>}{resetUrl && <p className="dev-link">Development reset link: <a href={resetUrl}>Reset password</a></p>}<div className="card-foot"><span>ONE-TIME RESET LINK</span><span>ONE-HOUR EXPIRY</span></div></section><footer><span>PMC OCS MANAGEMENT SYSTEM</span><span>UNOFFICIAL ROBLOX ROLEPLAY COMMUNITY PLATFORM</span><span>© {new Date().getFullYear()} OCS</span></footer></main>;
}
