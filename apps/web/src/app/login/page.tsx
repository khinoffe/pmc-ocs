"use client";

import { FormEvent, useEffect, useState } from "react";

type LoginResponse = {
  expiresIn: number;
  user: { displayName: string; email: string | null; roles: string[] };
};
const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";

export default function LoginPage() {
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [account, setAccount] = useState<LoginResponse["user"] | null>(null);

  useEffect(() => {
    let active = true;
    async function restoreSession() {
      try {
        let response = await fetch(`${API_URL}/auth/me`, { credentials: "include" });
        if (response.status === 401) {
          const refreshed = await fetch(`${API_URL}/auth/refresh`, { method: "POST", credentials: "include" });
          if (!refreshed.ok) return;
          response = await fetch(`${API_URL}/auth/me`, { credentials: "include" });
        }
        if (response.ok) {
          const user = await response.json();
          if (active) setAccount({
            displayName: user.displayName,
            email: user.email,
            roles: user.roles.map((role: { key: string }) => role.key),
          });
        }
      } catch {
        // Keep the sign-in page usable if the API is temporarily unavailable.
      }
    }
    void restoreSession();
    return () => { active = false; };
  }, []);

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`${API_URL}/auth/login`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier, password }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message ?? "Unable to sign in. Check your credentials.");
      const result = data as LoginResponse;
      setAccount(result.user);
      setPassword("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "A connection error occurred.");
    } finally {
      setBusy(false);
    }
  }

  async function handleLogout() {
    await fetch(`${API_URL}/auth/logout`, { method: "POST", credentials: "include" }).catch(() => undefined);
    setAccount(null);
    setIdentifier("");
    setPassword("");
  }

  return (
    <main className="site-shell auth-shell">
      <nav className="topbar">
        <a className="brand" href="/" aria-label="Officer Candidate School home"><span className="brand-mark">OCS</span><span><strong>OFFICER CANDIDATE SCHOOL</strong><small>LEADERSHIP • SERVICE • EXCELLENCE</small></span></a>
        <div className="nav-actions"><a className="nav-link" href="/">Return to homepage</a><a className="nav-link" href="/register">Applicant registration</a></div>
      </nav>
      <section className="auth-page">
        <div className="auth-intro">
          <div className="eyebrow"><span className="eyebrow-line" /> AUTHORIZED PORTAL ACCESS</div>
          <h1>One portal.<br /><em>Your next mission.</em></h1>
          <p className="hero-description">Sign in to access your candidate or staff workspace. Portal access is restricted to registered accounts and authorized personnel.</p>
          <div className="hero-note"><span className="note-rule" /><p>Discipline is a habit. Leadership is a responsibility.</p></div>
        </div>
        <aside className="login-card auth-card">
          <div className="card-topline"><span>SECURE ACCESS</span><span className="lock-icon">◆</span></div>
          {account ? (
            <div className="signed-in">
              <div className="success-mark">✓</div>
              <p className="form-kicker">AUTHENTICATION COMPLETE</p>
              <h2>Welcome, {account.displayName}.</h2>
              <p className="form-subtitle">Your account is signed in. Select an available workspace below.</p>
              <div className="role-list">{account.roles.map((role) => <span key={role}>{role.replaceAll("_", " ")}</span>)}</div>
              <div className="portal-workspaces">
                <a href="/notifications">Notification center <span>→</span></a>
                {account.roles.includes("OFFICER_CANDIDATE") ? <><a href="/candidate/exams">Candidate examination portal <span>→</span></a><a href="/track">Track my application <span>→</span></a></> : <><a href="/staff/applications">Application review queue <span>→</span></a><a href="/staff/announcements">Manage announcements <span>→</span></a></>}
              </div>
              <button className="submit-button" onClick={handleLogout}>Sign out <span>→</span></button>
            </div>
          ) : (
            <>
              <p className="form-kicker">CANDIDATE & STAFF PORTAL</p>
              <h2>Welcome back.</h2>
              <p className="form-subtitle">Sign in to continue to your OCS workspace.</p>
              <form onSubmit={handleLogin}>
                <label htmlFor="identifier">EMAIL OR ROBLOX USER ID</label>
                <input id="identifier" autoComplete="username" value={identifier} onChange={(event) => setIdentifier(event.target.value)} placeholder="Enter your registered email or ID" required />
                <div className="password-label"><label htmlFor="password">PASSWORD</label><span>Protected sign-in</span></div>
                <input id="password" type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Enter your password" required />
                {error && <p className="form-error" role="alert">{error}</p>}
                <button className="submit-button" type="submit" disabled={busy}>{busy ? "Authenticating…" : "Sign in to portal"} <span>→</span></button>
              </form>
              <div className="card-foot"><span>STAFF ACCESS BY INVITATION</span><span>ENCRYPTED SESSION</span></div>
              <div className="applicant-links"><a href="/forgot-password">Forgot password?</a><a href="/register">Create applicant account</a></div>
            </>
          )}
        </aside>
      </section>
      <footer><span>PMC OCS MANAGEMENT SYSTEM</span><span>UNOFFICIAL ROBLOX ROLEPLAY COMMUNITY PLATFORM</span><span>© {new Date().getFullYear()} OCS</span></footer>
    </main>
  );
}
