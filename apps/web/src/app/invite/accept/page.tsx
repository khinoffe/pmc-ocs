"use client";
import { Icon } from "../../../components/icon";

import { FormEvent, useEffect, useState } from "react";
import { BrandMarks } from "../../../components/brand";
import { AUTH_NAV_LINKS, PublicMenu } from "../../../components/public-menu";
const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";

export default function AcceptInvitationPage() {
  const [token, setToken] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const queryToken = new URLSearchParams(window.location.search).get("token");
    if (queryToken) {
      setToken(queryToken);
      window.history.replaceState({}, "", "/invite/accept");
    }
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch(`${API_URL}/auth/staff-invitations/accept`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, displayName, password }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message ?? "This invitation could not be accepted.");
      setMessage("Your staff account has been created. Return to the portal to sign in.");
      setToken(""); setPassword("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "A connection error occurred.");
    } finally { setBusy(false); }
  }

  return (
    <main className="site-shell invite-shell">
      <nav className="topbar">
        <a className="brand" href="/"><BrandMarks /><span><strong>OFFICER CANDIDATE SCHOOL</strong><small>LEADERSHIP • SERVICE • EXCELLENCE</small></span></a>
        <PublicMenu links={AUTH_NAV_LINKS} showLoginCta={false} />
      </nav>
      <section className="invite-wrap">
        <div className="invite-intro"><div className="eyebrow"><span className="eyebrow-line" /> STAFF ONBOARDING</div><h1>Join the<br /><em>OCS team.</em></h1><p className="hero-description">Accept your one-time staff invitation to activate your account. Invitations expire after 72 hours.</p></div>
        <section className="login-card invite-card">
          <div className="card-topline"><span>INVITATION VALIDATION</span><span className="lock-icon"><Icon name="shield" /></span></div>
          <p className="form-kicker">CREATE STAFF CREDENTIALS</p><h2>Set up your account.</h2><p className="form-subtitle">Use the secure invitation token provided by your OCS administrator.</p>
          <form onSubmit={submit}>
            <label htmlFor="invite-token">INVITATION TOKEN</label><input id="invite-token" value={token} onChange={(event) => setToken(event.target.value)} placeholder="Paste your invitation token" required minLength={32} />
            <label htmlFor="display-name">DISPLAY NAME</label><input id="display-name" value={displayName} onChange={(event) => setDisplayName(event.target.value)} placeholder="Name shown in the OCS portal" required minLength={2} maxLength={80} />
            <label htmlFor="new-password">CREATE PASSWORD</label><input id="new-password" type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="At least 12 characters" required minLength={12} maxLength={128} />
            {error && <p className="form-error" role="alert">{error}</p>}
            {message && <p className="form-success" role="status">{message}</p>}
            <button className="submit-button" type="submit" disabled={busy}>{busy ? "Validating invitation…" : "Accept invitation"} <Icon name="arrow" /></button>
          </form>
          <div className="card-foot"><span>SINGLE-USE INVITATION</span><span>72-HOUR EXPIRY</span></div>
        </section>
      </section>
      <footer><span>PMC OCS MANAGEMENT SYSTEM</span><span>UNOFFICIAL ROBLOX ROLEPLAY COMMUNITY PLATFORM</span><span>© {new Date().getFullYear()} OCS</span></footer>
    </main>
  );
}
