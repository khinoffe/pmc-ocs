"use client";

import { FormEvent, useEffect, useState } from "react";

type Announcement = { slug: string; title: string; excerpt: string; publishedAt: string | null };
type RecruitmentCycle = { slug: string; title: string; description: string | null; closesAt: string | null };

type LoginResponse = {
  expiresIn: number;
  user: { displayName: string; email: string | null; roles: string[] };
};
const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";

export default function HomePage() {
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [account, setAccount] = useState<LoginResponse["user"] | null>(null);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [cycles, setCycles] = useState<RecruitmentCycle[]>([]);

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
        // Keep the sign-in form available if the API is offline.
      }
    }
    void restoreSession();
    fetch(`${API_URL}/public/announcements`).then((r) => r.ok ? r.json() : []).then((data) => setAnnouncements(data)).catch(() => undefined);
    fetch(`${API_URL}/public/recruitment-cycles`).then((r) => r.ok ? r.json() : []).then((data) => setCycles(data)).catch(() => undefined);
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
    await fetch(`${API_URL}/auth/logout`, {
      method: "POST",
      credentials: "include",
    }).catch(() => undefined);
    setAccount(null);
    setIdentifier("");
  }

  return (
    <main className="site-shell">
      <nav className="topbar">
        <a className="brand" href="/" aria-label="Officer Candidate School home">
          <span className="brand-mark">OCS</span>
          <span><strong>OFFICER CANDIDATE SCHOOL</strong><small>LEADERSHIP • SERVICE • EXCELLENCE</small></span>
        </a>
        <div className="nav-actions">{account && <a className="nav-link" href="/notifications">Notifications</a>}<a className="nav-link" href="/settings/roblox">Roblox identity</a><a className="nav-link" href="/register">Applicant registration</a><a className="nav-link" href="/track">Track application</a><a className="nav-link" href="#about">About the Academy <span>↗</span></a></div>
      </nav>
      <section className="hero">
        <div className="hero-copy">
          <div className="eyebrow"><span className="eyebrow-line" /> CANDIDATE DEVELOPMENT PROGRAM</div>
          <h1>Earn the trust.<br /><em>Lead with purpose.</em></h1>
          <p className="hero-description">A structured candidate experience for recruitment, selection, training, and officer development within the PMC roleplay community.</p>
          <div className="hero-meta"><span><i className="status-dot" /> APPLICATION PORTAL</span><span className="meta-divider" /><span>SECURE CANDIDATE ACCESS</span></div>
          <div className="hero-note"><span className="note-rule" /><p>Discipline is a habit. Leadership is a responsibility.</p></div>
        </div>
        <aside className="login-card">
          <div className="card-topline"><span>SECURE ACCESS</span><span className="lock-icon">◆</span></div>
          {account ? (
            <div className="signed-in">
              <div className="success-mark">✓</div>
              <p className="form-kicker">AUTHENTICATION COMPLETE</p>
              <h2>Welcome, {account.displayName}.</h2>
              <p className="form-subtitle">Your role-based portal access is ready. Choose the workspace available to your account.</p>
              <div className="role-list">{account.roles.map((role) => <span key={role}>{role.replaceAll("_", " ")}</span>)}</div>
              <div className="portal-workspaces"><a href="/notifications">Notification center <span>→</span></a>{account.roles.includes("OFFICER_CANDIDATE") ? <><a href="/apply">Submit an application <span>→</span></a><a href="/track">Track my application <span>→</span></a></> : <><a href="/staff/applications">Application review queue <span>→</span></a>{account.roles.some((role) => ["SUPER_ADMIN", "SYSTEM_ADMIN", "OCS_SUPERINTENDENT", "RECRUITMENT_OFFICER"].includes(role)) && <><a href="/staff/announcements">Manage announcements <span>→</span></a><a href="/staff/recruitment">Manage recruitment cycles <span>→</span></a></>}</>}</div>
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
              <div className="card-foot"><span>STAFF ACCESS BY INVITATION</span><span>ENCRYPTED SESSION</span></div><div className="applicant-links"><a href="/forgot-password">Forgot password?</a></div><div className="applicant-links"><a href="/register">Create applicant account</a><a href="/track">Track an application</a></div>
            </>
          )}
        </aside>
      </section>
      <section className="info-strip" id="about">
        <div><span className="strip-number">01</span><span><strong>RECRUITMENT</strong><small>Application & candidate screening</small></span></div>
        <div><span className="strip-number">02</span><span><strong>SELECTION</strong><small>Assessment & board evaluation</small></span></div>
        <div><span className="strip-number">03</span><span><strong>TRAINING</strong><small>Structured phases & performance</small></span></div>
        <div><span className="strip-number">04</span><span><strong>RECORDS</strong><small>Registration & candidate progress</small></span></div>
      </section>
      <section className="public-updates" id="updates">
        <div className="updates-heading"><div><div className="eyebrow"><span className="eyebrow-line" /> LATEST FROM THE ACADEMY</div><h2>Recruitment & announcements.</h2></div><a href="/register">Start your application <span>→</span></a></div>
        {cycles.length > 0 ? <div className="cycle-grid">{cycles.map((cycle) => <article className="cycle-card" key={cycle.slug}><span className="cycle-status">APPLICATIONS OPEN</span><h3>{cycle.title}</h3><p>{cycle.description || "The Officer Candidate School is accepting applications for this recruitment cycle."}</p>{cycle.closesAt && <small>Closes {new Date(cycle.closesAt).toLocaleDateString()}</small>}<a href="/register">Create applicant account →</a></article>)}</div> : <p className="empty-updates">There are no open recruitment cycles at this time. Check back for the next announcement.</p>}
        <div className="announcement-grid">{announcements.map((item) => <article className="announcement-card" key={item.slug}><span className="announcement-date">{item.publishedAt ? new Date(item.publishedAt).toLocaleDateString() : "ACADEMY UPDATE"}</span><h3>{item.title}</h3><p>{item.excerpt}</p></article>)}</div>
      </section>
      <footer><span>PMC OCS MANAGEMENT SYSTEM</span><span>UNOFFICIAL ROBLOX ROLEPLAY COMMUNITY PLATFORM</span><span>© {new Date().getFullYear()} OCS</span></footer>
    </main>
  );
}
