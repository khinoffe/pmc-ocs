"use client";
import { Icon } from "../../components/icon";
import { refreshSession } from "../../lib/session";
import { LoadingScreen } from "../../components/loading-screen";

import { FormEvent, useEffect, useState } from "react";
import { BrandMarks } from "../../components/brand";
import { AUTH_NAV_LINKS, PublicMenu } from "../../components/public-menu";
import { DEV_PREVIEW_ROLES, DevPreviewRole, setDevPreviewRole } from "../../lib/dev-preview";

type Account = { displayName: string; email: string | null; roles: string[] };
type LoginResponse = { expiresIn: number; user: Account };
const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";

export default function LoginPage() {
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [account, setAccount] = useState<Account | null>(null);
  const [ready, setReady] = useState(false);
  const [reveal, setReveal] = useState(false);
  const [step, setStep] = useState("");

  useEffect(() => {
    let active = true;
    async function restore() {
      try {
        let response = await fetch(`${API}/auth/me`, { credentials: "include" });
        if (response.status === 401) {
          const refreshed = await fetch(`${API}/auth/refresh`, { method: "POST", credentials: "include" });
          if (refreshed.ok) response = await fetch(`${API}/auth/me`, { credentials: "include" });
        }
        if (response.ok) {
          const user = await response.json();
          if (active) setAccount({ displayName: user.displayName, email: user.email, roles: (user.roles ?? []).map((role: { key: string }) => role.key) });
        }
      } catch { /* Keep sign-in available when the API is offline. */ }
      finally { if (active) setReady(true); }
    }
    void restore();
    return () => { active = false; };
  }, []);

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (busy) return; setBusy(true); setError(""); setStep("Authenticating credentials...");
    try {
      const response = await fetch(`${API}/auth/login`, {
        method: "POST", credentials: "include", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier, password }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message ?? "Unable to sign in. Check your credentials.");
      const user = (data as LoginResponse).user;
      setPassword(""); setStep("Preparing your dashboard...");
      window.location.assign(user.roles.every((role) => ["OFFICER_CANDIDATE", "APPLICANT", "CADET"].includes(role)) ? "/candidate" : "/staff");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "A connection error occurred."); setBusy(false); setStep(""); }
    
  }
  function enterPreview(role: DevPreviewRole) {
    if (process.env.NODE_ENV !== "development") return;
    const target = setDevPreviewRole(role);
    window.location.assign(target);
  }
  async function logout() {
    await refreshSession(); // an expired access cookie would otherwise leave the session open
    await fetch(`${API}/auth/logout`, { method: "POST", credentials: "include" }).catch(() => undefined);
    setAccount(null); setIdentifier("");
  }
  return (
    <main className="site-shell auth-page">
      {step && <LoadingScreen message={step} />}
      <nav className="topbar"><a className="brand" href="/"><BrandMarks /><span><strong>OFFICER CANDIDATE SCHOOL</strong><small>SECURE ACCOUNT ACCESS</small></span></a><PublicMenu links={AUTH_NAV_LINKS} showLoginCta={false} /></nav>
      <section className="hero">
        <div className="hero-copy"><div className="eyebrow"><span className="eyebrow-line" /> AUTHENTICATED WORKSPACE</div><h1>Welcome<br /><em>back.</em></h1><p className="hero-description">Sign in to access your candidate or staff workspace. Account access is controlled by assigned roles and permissions.</p><div className="hero-meta"><span><i className="status-dot" /> SECURE ACCESS</span><span className="meta-divider" /><span>ROLE-BASED WORKSPACES</span></div><div className="hero-note"><span className="note-rule" /><p>Discipline is a habit. Leadership is a responsibility.</p></div></div>
        <aside className="login-card"><div className="card-topline"><span>SECURE ACCESS</span><span className="lock-icon"><Icon name="shield" /></span></div>
          {!ready ? <p className="form-subtitle">Checking your session…</p> : account ? <div className="signed-in"><div className="success-mark"><Icon name="check" /></div><p className="form-kicker">AUTHENTICATION COMPLETE</p><h2>Welcome, {account.displayName}.</h2><p className="form-subtitle">Your role-based portal access is ready.</p><div className="role-list">{account.roles.map((role) => <span key={role}>{role.replaceAll("_", " ")}</span>)}</div><div className="portal-workspaces">
            <a href="/notifications">Notification center <Icon name="arrow" /></a>
            {account.roles.includes("OFFICER_CANDIDATE") && <><a href="/apply">Submit recruitment application <Icon name="arrow" /></a><a href="/track">Track recruitment application <Icon name="arrow" /></a><a href="/candidate/degree-applications">Degree applications <Icon name="arrow" /></a><a href="/candidate/cor">Certificate of Registration <Icon name="arrow" /></a><a href="/candidate/transcript">Academic transcript <Icon name="arrow" /></a><a href="/candidate/graduation">Graduation record <Icon name="arrow" /></a><a href="/candidate/alumni">Alumni profile <Icon name="arrow" /></a></>}
            {account.roles.some((role) => ["SUPER_ADMIN","SYSTEM_ADMIN","OCS_SUPERINTENDENT","REGISTRAR","REGISTRAR_OFFICER"].includes(role)) && <><a href="/staff/degree-applications">Degree admissions review <Icon name="arrow" /></a><a href="/staff/cor">Certificates of Registration <Icon name="arrow" /></a><a href="/staff/degree-transcripts">Academic transcripts <Icon name="arrow" /></a></>}
            {account.roles.some((role) => ["SUPER_ADMIN","SYSTEM_ADMIN","OCS_SUPERINTENDENT","RECRUITMENT_OFFICER"].includes(role)) && <><a href="/staff/applications">Recruitment review queue <Icon name="arrow" /></a><a href="/staff/announcements">Manage announcements <Icon name="arrow" /></a><a href="/staff/recruitment">Manage recruitment cycles <Icon name="arrow" /></a></>}
          </div><button className="submit-button" onClick={() => void logout()}>Sign out <Icon name="arrow" /></button></div> : <><p className="form-kicker">CANDIDATE & STAFF PORTAL</p><h2>Sign in to continue.</h2><p className="form-subtitle">Use your registered email or Roblox User ID.</p><form onSubmit={handleLogin}><label htmlFor="identifier">EMAIL OR ROBLOX USER ID</label><input id="identifier" autoComplete="username" value={identifier} onChange={(event) => setIdentifier(event.target.value)} placeholder="Enter your registered email or ID" required /><div className="password-label"><label htmlFor="password">PASSWORD</label><span>Protected sign-in</span></div><div className="password-field"><input id="password" type={reveal ? "text" : "password"} autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Enter your password" required /><button type="button" onClick={() => setReveal(!reveal)} aria-label={reveal ? "Hide password" : "Show password"} aria-pressed={reveal}><Icon name={reveal ? "eyeOff" : "eye"} /></button></div>{error && <p className="form-error" role="alert">{error}</p>}<button className="submit-button" type="submit" disabled={busy}>{busy ? "Authenticating…" : "Sign in to portal"} <Icon name="arrow" /></button></form><div className="card-foot"><span>STAFF ACCESS BY INVITATION</span><span>ENCRYPTED SESSION</span></div><div className="applicant-links"><a href="/forgot-password">Forgot password?</a><a href="/register">Create applicant account</a></div>{process.env.NODE_ENV === "development" && <div className="dev-preview-box"><p className="form-kicker">LOCAL UI PREVIEW (DEV ONLY)</p><p className="form-subtitle">No API is connected in this preview. Pick a role to inspect the dashboard layouts and navigation:</p><div className="dev-preview-grid">{DEV_PREVIEW_ROLES.map((entry) => <button key={entry.key} type="button" className="dev-preview-btn" onClick={() => enterPreview(entry.key)}>{entry.label}</button>)}</div></div>}</>}
        </aside>
      </section>
      <footer><span>PMC OCS MANAGEMENT SYSTEM</span><span>UNOFFICIAL ROBLOX ROLEPLAY COMMUNITY PLATFORM</span><span>© {new Date().getFullYear()} OCS</span></footer>
    </main>
  );
}
