"use client";
import Link from "next/link";
import { DASHBOARD_REGISTRY, type AuthUserProfile, type LoginResponse } from "@pmc-ocs/shared";
import { Icon } from "../../components/icon";
import { apiFetch, apiPost, formatApiError } from "../../lib/api";
import { refreshSession } from "../../lib/session";
import { LoadingScreen } from "../../components/loading-screen";

import { FormEvent, useEffect, useState } from "react";
import { BrandMarks } from "../../components/brand";
import { AUTH_NAV_LINKS, PublicMenu } from "../../components/public-menu";
import { DEV_PREVIEW_ROLES, DevPreviewRole, setDevPreviewRole } from "../../lib/dev-preview";

type Account = { displayName: string; email: string | null; roles: string[] };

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
        const response = await apiFetch("/auth/me", { cache: "no-store" });
        if (response.ok) {
          const user = (await response.json()) as AuthUserProfile;
          if (active) setAccount({ displayName: user.displayName, email: user.email, roles: (user.roles ?? []).map((role) => role.key) });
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
      const data = await apiPost<LoginResponse>(
        "/auth/login",
        { identifier, password },
        { fallbackError: "Unable to sign in. Check your credentials." },
      );
      const user = data.user;
      setPassword(""); setStep("Preparing your dashboard...");
      const target =
        user.defaultDashboard && DASHBOARD_REGISTRY[user.defaultDashboard]
          ? DASHBOARD_REGISTRY[user.defaultDashboard].route
          : user.roles.every((role) => ["OFFICER_CANDIDATE", "APPLICANT", "CADET"].includes(role))
            ? "/applicant"
            : "/staff";
      window.location.assign(target);
    } catch (cause) { setError(formatApiError(cause, "A connection error occurred.")); setBusy(false); setStep(""); }
  }
  function enterPreview(role: DevPreviewRole) {
    if (process.env.NODE_ENV !== "development") return;
    const target = setDevPreviewRole(role);
    window.location.assign(target);
  }
  async function logout() {
    await refreshSession(); // an expired access cookie would otherwise leave the session open
    await apiPost("/auth/logout", undefined, { skipAuthRefresh: true }).catch(() => undefined);
    setAccount(null); setIdentifier("");
  }
  return (
    <main className="site-shell auth-page">
      {step && <LoadingScreen message={step} />}
      <nav className="topbar"><Link className="brand" href="/"><BrandMarks /><span><strong>OFFICER CANDIDATE SCHOOL</strong><small>SECURE ACCOUNT ACCESS</small></span></Link><PublicMenu links={AUTH_NAV_LINKS} showLoginCta={false} /></nav>
      <section className="hero">
        <div className="hero-copy"><div className="eyebrow"><span className="eyebrow-line" /> AUTHENTICATED WORKSPACE</div><h1>Welcome<br /><em>back.</em></h1><p className="hero-description">Sign in to access your institutional dashboard. Access is enforced by your system role, official position, office assignment, and individual permissions.</p><div className="hero-meta"><span><i className="status-dot" /> SECURE ACCESS</span><span className="meta-divider" /><span>SEVEN ROLE-BASED DASHBOARDS</span></div><div className="hero-note"><span className="note-rule" /><p>Discipline is a habit. Leadership is a responsibility.</p></div></div>
        <aside className="login-card"><div className="card-topline"><span>SECURE ACCESS</span><span className="lock-icon"><Icon name="shield" /></span></div>
          {!ready ? <p className="form-subtitle">Checking your session…</p> : account ? <div className="signed-in"><div className="success-mark"><Icon name="check" /></div><p className="form-kicker">AUTHENTICATION COMPLETE</p><h2>Welcome, {account.displayName}.</h2><p className="form-subtitle">Your role-based portal access is ready.</p><div className="role-list">{account.roles.map((role) => <span key={role}>{role.replaceAll("_", " ")}</span>)}</div><div className="portal-workspaces">
            <Link href="/notifications">Notification center <Icon name="arrow" /></Link>
            {account.roles.includes("OFFICER_CANDIDATE") && <><Link href="/applicant">Applicant dashboard <Icon name="arrow" /></Link><Link href="/cadet">Cadet dashboard <Icon name="arrow" /></Link><Link href="/graduate">Graduate & alumni dashboard <Icon name="arrow" /></Link></>}
            {account.roles.some((role) => !["OFFICER_CANDIDATE", "APPLICANT", "CADET"].includes(role)) && <><Link href="/staff">Institutional staff hub <Icon name="arrow" /></Link><Link href="/staff/command">School Command dashboard <Icon name="arrow" /></Link></>}
          </div><button className="submit-button" onClick={() => void logout()}>Sign out <Icon name="arrow" /></button></div> : <><p className="form-kicker">CANDIDATE & STAFF PORTAL</p><h2>Sign in to continue.</h2><p className="form-subtitle">Use your registered email or Roblox User ID.</p><form onSubmit={handleLogin}><label htmlFor="identifier">EMAIL OR ROBLOX USER ID</label><input id="identifier" autoComplete="username" value={identifier} onChange={(event) => setIdentifier(event.target.value)} placeholder="Enter your registered email or ID" required /><div className="password-label"><label htmlFor="password">PASSWORD</label><span>Protected sign-in</span></div><div className="password-field"><input id="password" type={reveal ? "text" : "password"} autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Enter your password" required /><button type="button" onClick={() => setReveal(!reveal)} aria-label={reveal ? "Hide password" : "Show password"} aria-pressed={reveal}><Icon name={reveal ? "eyeOff" : "eye"} /></button></div>{error && <p className="form-error" role="alert">{error}</p>}<button className="submit-button" type="submit" disabled={busy}>{busy ? "Authenticating…" : "Sign in to portal"} <Icon name="arrow" /></button></form><div className="card-foot"><span>STAFF ACCESS BY INVITATION</span><span>ENCRYPTED SESSION</span></div><div className="applicant-links"><Link href="/forgot-password">Forgot password?</Link><Link href="/register">Create applicant account</Link></div>{process.env.NODE_ENV === "development" && <div className="dev-preview-box"><p className="form-kicker">LOCAL UI PREVIEW (DEV ONLY)</p><p className="form-subtitle">No API is connected in this preview. Pick an institutional dashboard role to inspect:</p><div className="dev-preview-grid">{DEV_PREVIEW_ROLES.map((entry) => <button key={entry.key} type="button" className="dev-preview-btn" onClick={() => enterPreview(entry.key)}><span>{entry.label}</span><small>{entry.subtitle}</small></button>)}</div></div>}</>}
        </aside>
      </section>
      <footer><span>PMC OCS MANAGEMENT SYSTEM</span><span>UNOFFICIAL ROBLOX ROLEPLAY COMMUNITY PLATFORM</span><span>© {new Date().getFullYear()} OCS</span></footer>
    </main>
  );
}
