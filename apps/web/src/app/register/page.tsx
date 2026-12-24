"use client";
import { Icon } from "../../components/icon";

import { FormEvent, useState } from "react";
import { BrandMarks } from "../../components/brand";
import { AUTH_NAV_LINKS, PublicMenu } from "../../components/public-menu";
const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";

export default function RegisterPage() {
  const [form, setForm] = useState({ email: "", password: "", displayName: "", robloxUserId: "", robloxUsername: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [verificationUrl, setVerificationUrl] = useState("");

  function update(field: keyof typeof form, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setMessage(""); setVerificationUrl("");
    try {
      const response = await fetch(`${API_URL}/auth/applicant/register`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message ?? "Registration could not be completed.");
      setMessage(data.message ?? "Account created. Check your email to verify your account.");
      if (data.verificationUrl) setVerificationUrl(data.verificationUrl);
      setForm((current) => ({ ...current, password: "" }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "A connection error occurred.");
    } finally { setBusy(false); }
  }

  return (
    <main className="site-shell">
      <nav className="topbar"><a className="brand" href="/"><BrandMarks /><span><strong>OFFICER CANDIDATE SCHOOL</strong><small>LEADERSHIP • SERVICE • EXCELLENCE</small></span></a><PublicMenu links={AUTH_NAV_LINKS} showLoginCta={false} /></nav>
      <section className="form-page">
        <div className="form-page-intro"><div className="eyebrow"><span className="eyebrow-line" /> APPLICANT REGISTRATION</div><h1>Begin your<br /><em>application.</em></h1><p className="hero-description">Create your candidate portal account using your Roblox identity. Your email will be used for account verification and application notifications.</p><p className="privacy-note">This is an unofficial Roblox roleplay community platform. Do not enter real-world legal identity or sensitive personal information.</p></div>
        <section className="login-card form-page-card">
          <div className="card-topline"><span>CREATE APPLICANT ACCOUNT</span><span className="lock-icon"><Icon name="shield" /></span></div>
          <p className="form-kicker">CANDIDATE PROFILE</p><h2>Register your account.</h2><p className="form-subtitle">All fields are required to create your applicant profile.</p>
          <form onSubmit={submit}>
            <label htmlFor="displayName">ROBLOX DISPLAY NAME</label><input id="displayName" value={form.displayName} onChange={(e) => update("displayName", e.target.value)} required minLength={2} maxLength={80} placeholder="Your in-game display name" />
            <div className="form-two-col"><div><label htmlFor="robloxUsername">ROBLOX USERNAME</label><input id="robloxUsername" value={form.robloxUsername} onChange={(e) => update("robloxUsername", e.target.value)} required minLength={3} maxLength={32} placeholder="Roblox username" /></div><div><label htmlFor="robloxUserId">ROBLOX USER ID</label><input id="robloxUserId" value={form.robloxUserId} onChange={(e) => update("robloxUserId", e.target.value)} required maxLength={30} placeholder="Numeric account ID" /></div></div>
            <label htmlFor="email">EMAIL ADDRESS</label><input id="email" type="email" autoComplete="email" value={form.email} onChange={(e) => update("email", e.target.value)} required maxLength={254} placeholder="you@example.com" />
            <label htmlFor="password">CREATE PASSWORD</label><input id="password" type="password" autoComplete="new-password" value={form.password} onChange={(e) => update("password", e.target.value)} required minLength={12} maxLength={128} placeholder="At least 12 characters" />
            {error && <p className="form-error" role="alert">{error}</p>}
            {message && <p className="form-success" role="status">{message}</p>}
            {verificationUrl && <p className="dev-link">Development verification link: <a href={verificationUrl}>Verify applicant email</a></p>}
            <button className="submit-button" type="submit" disabled={busy}>{busy ? "Creating account…" : "Create applicant account"} <Icon name="arrow" /></button>
          </form>
          <div className="card-foot"><span>EMAIL VERIFICATION REQUIRED</span><span>NO PUBLIC STAFF REGISTRATION</span></div>
        </section>
      </section>
      <footer><span>PMC OCS MANAGEMENT SYSTEM</span><span>UNOFFICIAL ROBLOX ROLEPLAY COMMUNITY PLATFORM</span><span>© {new Date().getFullYear()} OCS</span></footer>
    </main>
  );
}
