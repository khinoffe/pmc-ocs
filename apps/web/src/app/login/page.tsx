"use client";

import { FormEvent, useEffect, useState } from "react";
import { BrandMarks } from "../../components/brand";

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
    event.preventDefault(); setBusy(true); setError("");
    try {
      const response = await fetch(`${API}/auth/login`, {
        method: "POST", credentials: "include", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier, password }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message ?? "Unable to sign in. Check your credentials.");
      setAccount((data as LoginResponse).user); setPassword("");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "A connection error occurred."); }
    finally { setBusy(false); }
  }
  async function logout() {
    await fetch(`${API}/auth/logout`, { method: "POST", credentials: "include" }).catch(() => undefined);
    setAccount(null); setIdentifier("");
  }
  return (
    <main className="site-shell">
      <nav className="topbar"><a className="brand" href="/"><BrandMarks /><span><strong>OFFICER CANDIDATE SCHOOL</strong><small>SECURE ACCOUNT ACCESS</small></span></a><div className="nav-actions"><a className="nav-link" href="/">Public homepage</a><a className="nav-link" href="/register">Applicant registration</a><a className="nav-link" href="/track">Track application</a></div></nav>
      <section className="hero">
        <div className="hero-copy"><div className="eyebrow"><span className="eyebrow-line" /> AUTHENTICATED WORKSPACE</div><h1>Welcome<br /><em>back.</em></h1><p className="hero-description">Sign in to access your candidate or staff workspace. Account access is controlled by assigned roles and permissions.</p><div className="hero-meta"><span><i className="status-dot" /> SECURE ACCESS</span><span className="meta-divider" /><span>ROLE-BASED WORKSPACES</span></div><div className="hero-note"><span className="note-rule" /><p>Discipline is a habit. Leadership is a responsibility.</p></div></div>
        <aside className="login-card"><div className="card-topline"><span>SECURE ACCESS</span><span className="lock-icon">◆</span></div>
          {!ready ? <p className="form-subtitle">Checking your session…</p> : account ? <div className="signed-in"><div className="success-mark">✓</div><p className="form-kicker">AUTHENTICATION COMPLETE</p><h2>Welcome, {account.displayName}.</h2><p className="form-subtitle">Your role-based portal access is ready.</p><div className="role-list">{account.roles.map((role) => <span key={role}>{role.replaceAll("_", " ")}</span>)}</div><div className="portal-workspaces">
            <a href="/notifications">Notification center <span>→</span></a>
            {account.roles.includes("OFFICER_CANDIDATE") && <><a href="/apply">Submit recruitment application <span>→</span></a><a href="/track">Track recruitment application <span>→</span></a><a href="/candidate/degree-applications">Degree applications <span>→</span></a><a href="/candidate/cor">Certificate of Registration <span>→</span></a><a href="/candidate/transcript">Academic transcript <span>→</span></a><a href="/candidate/graduation">Graduation record <span>→</span></a><a href="/candidate/alumni">Alumni profile <span>→</span></a></>}
            {account.roles.some((role) => ["SUPER_ADMIN","SYSTEM_ADMIN","OCS_SUPERINTENDENT","REGISTRAR","REGISTRAR_OFFICER"].includes(role)) && <><a href="/staff/degree-applications">Degree admissions review <span>→</span></a><a href="/staff/cor">Certificates of Registration <span>→</span></a><a href="/staff/degree-transcripts">Academic transcripts <span>→</span></a></>}
            {account.roles.some((role) => ["SUPER_ADMIN","SYSTEM_ADMIN","OCS_SUPERINTENDENT","RECRUITMENT_OFFICER"].includes(role)) && <><a href="/staff/applications">Recruitment review queue <span>→</span></a><a href="/staff/announcements">Manage announcements <span>→</span></a><a href="/staff/recruitment">Manage recruitment cycles <span>→</span></a></>}
          </div><button className="submit-button" onClick={() => void logout()}>Sign out <span>→</span></button></div> : <><p className="form-kicker">CANDIDATE & STAFF PORTAL</p><h2>Sign in to continue.</h2><p className="form-subtitle">Use your registered email or Roblox User ID.</p><form onSubmit={handleLogin}><label htmlFor="identifier">EMAIL OR ROBLOX USER ID</label><input id="identifier" autoComplete="username" value={identifier} onChange={(event) => setIdentifier(event.target.value)} placeholder="Enter your registered email or ID" required /><div className="password-label"><label htmlFor="password">PASSWORD</label><span>Protected sign-in</span></div><input id="password" type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Enter your password" required />{error && <p className="form-error" role="alert">{error}</p>}<button className="submit-button" type="submit" disabled={busy}>{busy ? "Authenticating…" : "Sign in to portal"} <span>→</span></button></form><div className="card-foot"><span>STAFF ACCESS BY INVITATION</span><span>ENCRYPTED SESSION</span></div><div className="applicant-links"><a href="/forgot-password">Forgot password?</a><a href="/register">Create applicant account</a></div></>}
        </aside>
      </section>
      <footer><span>PMC OCS MANAGEMENT SYSTEM</span><span>UNOFFICIAL ROBLOX ROLEPLAY COMMUNITY PLATFORM</span><span>© {new Date().getFullYear()} OCS</span></footer>
    </main>
  );
}
