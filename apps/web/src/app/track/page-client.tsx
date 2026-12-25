"use client";
import { Icon } from "../../components/icon";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { BrandMarks } from "../../components/brand";
import { ADMISSIONS_NAV_LINKS, PublicMenu } from "../../components/public-menu";
import { apiGet, formatApiError } from "../../lib/api";

type TrackingResult = { trackingCode: string; status: string; submittedAt: string; updatedAt: string };

export default function TrackPage() {
  const [code, setCode] = useState("");
  const [result, setResult] = useState<TrackingResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const queryCode = new URLSearchParams(window.location.search).get("code");
    if (queryCode) setCode(queryCode);
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setResult(null);
    try {
      const data = await apiGet<TrackingResult>(`/applications/track/${encodeURIComponent(code.trim())}`, { skipAuthRefresh: true });
      setResult(data);
    } catch (cause) {
      setError(formatApiError(cause, "Application not found."));
    } finally { setBusy(false); }
  }

  return (
    <main className="site-shell">
      <nav className="topbar"><Link className="brand" href="/"><BrandMarks /><span><strong>OFFICER CANDIDATE SCHOOL</strong><small>LEADERSHIP • SERVICE • EXCELLENCE</small></span></Link><PublicMenu links={ADMISSIONS_NAV_LINKS} showLoginCta={false} /></nav>
      <section className="verification-panel login-card tracking-panel">
        <div className="card-topline"><span>APPLICATION STATUS PORTAL</span><span className="lock-icon"><Icon name="shield" /></span></div>
        <p className="form-kicker">CANDIDATE SELF-SERVICE</p><h2>Track your application.</h2><p className="form-subtitle">Enter the tracking code issued after you submitted your application.</p>
        <form onSubmit={submit}><label htmlFor="trackingCode">APPLICATION TRACKING CODE</label><input id="trackingCode" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} required placeholder="OCS-2026-XXXXXXXX" /><button className="submit-button" type="submit" disabled={busy}>{busy ? "Checking status…" : "Check application status"} <Icon name="arrow" /></button></form>
        {error && <p className="form-error" role="alert">{error}</p>}
        {result && <div className="tracking-result"><p className="form-kicker">APPLICATION FOUND</p><div className="tracking-code">{result.trackingCode}</div><p className="status-pill">{result.status.replaceAll("_", " ")}</p><p className="form-subtitle">Submitted: {new Date(result.submittedAt).toLocaleString()}</p><p className="form-subtitle">Last updated: {new Date(result.updatedAt).toLocaleString()}</p></div>}
        <div className="card-foot"><span>KEEP YOUR TRACKING CODE PRIVATE</span><span>PUBLIC STATUS ONLY</span></div>
      </section>
      <footer><span>PMC OCS MANAGEMENT SYSTEM</span><span>UNOFFICIAL ROBLOX ROLEPLAY COMMUNITY PLATFORM</span><span>© {new Date().getFullYear()} OCS</span></footer>
    </main>
  );
}
