"use client";
import { Icon } from "../../components/icon";

import { FormEvent, useEffect, useState } from "react";
import { BrandMarks } from "../../components/brand";
import { AUTH_NAV_LINKS, PublicMenu } from "../../components/public-menu";
const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";

export default function ResetPasswordPage() {
  const [token, setToken] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const queryToken = new URLSearchParams(window.location.search).get("token") ?? "";
    setToken(queryToken);
    window.history.replaceState({}, "", "/reset-password");
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch(`${API_URL}/auth/password/reset`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token, newPassword: password }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message ?? "Password reset failed.");
      setMessage(data.message); setToken(""); setPassword("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "A connection error occurred.");
    } finally { setBusy(false); }
  }

  return <main className="site-shell"><nav className="topbar"><a className="brand" href="/"><BrandMarks /><span><strong>OFFICER CANDIDATE SCHOOL</strong><small>LEADERSHIP • SERVICE • EXCELLENCE</small></span></a><PublicMenu links={AUTH_NAV_LINKS} showLoginCta={false} /></nav><section className="verification-panel login-card"><div className="card-topline"><span>SECURE PASSWORD UPDATE</span><span className="lock-icon"><Icon name="shield" /></span></div><p className="form-kicker">ACCOUNT RECOVERY</p><h2>Choose a new password.</h2><p className="form-subtitle">Reset links can only be used once and expire after one hour.</p><form onSubmit={submit}><label htmlFor="password">NEW PASSWORD</label><input id="password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={12} maxLength={128} placeholder="At least 12 characters" /><button className="submit-button" type="submit" disabled={busy || !token}>{busy ? "Updating password…" : "Update password"} <Icon name="arrow" /></button></form>{message && <p className="form-success" role="status">{message}</p>}{error && <p className="form-error" role="alert">{error}</p>}<div className="card-foot"><span>ALL ACTIVE SESSIONS REVOKED</span><span>ARGON2ID PASSWORD HASH</span></div></section><footer><span>PMC OCS MANAGEMENT SYSTEM</span><span>UNOFFICIAL ROBLOX ROLEPLAY COMMUNITY PLATFORM</span><span>© {new Date().getFullYear()} OCS</span></footer></main>;
}
