"use client";

import { useEffect, useState } from "react";
const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";

export default function VerifyEmailPage() {
  const [message, setMessage] = useState("Verifying your email address…");
  const [error, setError] = useState("");

  useEffect(() => {
    const token = new URLSearchParams(window.location.search).get("token");
    window.history.replaceState({}, "", "/verify-email");
    if (!token) { setError("Verification token is missing."); setMessage(""); return; }
    fetch(`${API_URL}/auth/applicant/verify-email`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token }),
    }).then(async (response) => {
      const data = await response.json();
      if (!response.ok) throw new Error(data.message ?? "Email verification failed.");
      setMessage(data.message ?? "Email verified. You can sign in.");
    }).catch((cause) => {
      setError(cause instanceof Error ? cause.message : "A connection error occurred.");
      setMessage("");
    });
  }, []);

  return (
    <main className="site-shell">
      <nav className="topbar"><a className="brand" href="/"><span className="brand-mark">OCS</span><span><strong>OFFICER CANDIDATE SCHOOL</strong><small>LEADERSHIP • SERVICE • EXCELLENCE</small></span></a><a className="nav-link" href="/">Return to portal <span>↗</span></a></nav>
      <section className="verification-panel login-card"><div className="card-topline"><span>EMAIL VERIFICATION</span><span className="lock-icon">◆</span></div><div className="success-mark">{error ? "!" : "✓"}</div><p className="form-kicker">APPLICANT ACCOUNT ACTIVATION</p><h2>{error ? "Verification unsuccessful." : "Confirming your email."}</h2><p className={error ? "form-error" : "form-subtitle"}>{error || message}</p><a className="submit-button button-link" href="/">{error ? "Return to portal" : "Continue to sign in"} <span>→</span></a></section>
      <footer><span>PMC OCS MANAGEMENT SYSTEM</span><span>UNOFFICIAL ROBLOX ROLEPLAY COMMUNITY PLATFORM</span><span>© {new Date().getFullYear()} OCS</span></footer>
    </main>
  );
}
