"use client";
import { Icon } from "../../components/icon";

import { FormEvent, useEffect, useState } from "react";
import { BrandMarks } from "../../components/brand";
import { ADMISSIONS_NAV_LINKS, PublicMenu } from "../../components/public-menu";
const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";

export default function ApplyPage() {
  const [ready, setReady] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [form, setForm] = useState({ declaredAge: "18", currentRank: "", currentUnit: "", currentPosition: "", course: "", program: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [trackingCode, setTrackingCode] = useState("");
  const [correction, setCorrection] = useState<{ trackingCode: string; note: string | null } | null>(null);

  useEffect(() => {
    async function load() {
      const me = await fetch(`${API_URL}/auth/me`, { credentials: "include" });
      setSignedIn(me.ok);
      if (!me.ok) return;
      const mine = await fetch(`${API_URL}/applications/mine`, { credentials: "include" });
      if (!mine.ok) throw new Error("Your existing application could not be checked. Reload the page to try again.");
      const returned = (await mine.json()).find((item: { status: string }) => item.status === "FOR_CORRECTION");
      if (!returned) return;
      setCorrection({ trackingCode: returned.trackingCode, note: returned.correctionNote });
      setForm({ declaredAge: String(returned.declaredAge), currentRank: returned.currentRank, currentUnit: returned.currentUnit, currentPosition: returned.currentPosition, course: returned.course, program: returned.program });
    }
    load()
      .catch((cause) => setError(cause instanceof Error ? cause.message : "A connection error occurred."))
      .finally(() => setReady(true));
  }, []);

  function update(field: keyof typeof form, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setTrackingCode("");
    try {
      const response = await fetch(correction ? `${API_URL}/applications/mine/${correction.trackingCode}` : `${API_URL}/applications`, {
        method: correction ? "PATCH" : "POST", credentials: "include",
        headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...form, declaredAge: Number(form.declaredAge) }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message ?? "Application submission failed.");
      setTrackingCode(data.trackingCode);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "A connection error occurred.");
    } finally { setBusy(false); }
  }

  return (
    <main className="site-shell">
      <nav className="topbar"><a className="brand" href="/"><BrandMarks /><span><strong>OFFICER CANDIDATE SCHOOL</strong><small>LEADERSHIP • SERVICE • EXCELLENCE</small></span></a><PublicMenu links={ADMISSIONS_NAV_LINKS} showLoginCta={false} /></nav>
      <section className="form-page">
        <div className="form-page-intro"><div className="eyebrow"><span className="eyebrow-line" /> INITIAL APPLICATION</div><h1>Take the first<br /><em>step forward.</em></h1><p className="hero-description">Submit your initial OCS application. Recruitment staff will review your roleplay profile and application details.</p><p className="privacy-note">The age field refers to your roleplay character, not your real-world age. Do not submit real-world sensitive information.</p></div>
        <section className="login-card form-page-card">
          <div className="card-topline"><span>INITIAL CANDIDATE APPLICATION</span><span className="lock-icon"><Icon name="shield" /></span></div>
          {!ready ? <p className="form-subtitle">Checking your portal session…</p> : !signedIn ? <><p className="form-kicker">SIGN-IN REQUIRED</p><h2>Access your account.</h2><p className="form-subtitle">Verify your email and sign in before submitting an application.</p><a className="submit-button button-link" href="/">Go to sign in <Icon name="arrow" /></a><p className="form-subtitle">New applicant? <a href="/register">Create an account</a></p></> : trackingCode ? <><div className="success-mark"><Icon name="check" /></div><p className="form-kicker">APPLICATION RECEIVED</p><h2>{correction ? "Correction sent." : "Submission successful."}</h2><p className="form-subtitle">Keep this tracking code to check your application status.</p><div className="tracking-code">{trackingCode}</div><a className="submit-button button-link" href={"/track?code=" + trackingCode}>Track application <Icon name="arrow" /></a></> : <>
            <p className="form-kicker">{correction ? "RETURNED FOR CORRECTION" : "CANDIDATE DETAILS"}</p><h2>{correction ? "Correct your application." : "Application information."}</h2><p className="form-subtitle">Complete every field accurately using your in-game roleplay information.</p>{correction?.note && <p className="next-step">Staff note: {correction.note}</p>}
            <form onSubmit={submit}>
              <label htmlFor="declaredAge">ROLEPLAY CHARACTER AGE</label><input id="declaredAge" type="number" min="13" max="100" value={form.declaredAge} onChange={(e) => update("declaredAge", e.target.value)} required />
              <div className="form-two-col"><div><label htmlFor="currentRank">CURRENT ROLEPLAY RANK</label><input id="currentRank" value={form.currentRank} onChange={(e) => update("currentRank", e.target.value)} required maxLength={80} placeholder="Current rank" /></div><div><label htmlFor="currentUnit">UNIT / DIVISION</label><input id="currentUnit" value={form.currentUnit} onChange={(e) => update("currentUnit", e.target.value)} required maxLength={100} placeholder="Assigned unit" /></div></div>
              <label htmlFor="currentPosition">CURRENT POSITION</label><input id="currentPosition" value={form.currentPosition} onChange={(e) => update("currentPosition", e.target.value)} required maxLength={100} placeholder="Your role or appointment" />
              <label htmlFor="course">COURSE</label><input id="course" value={form.course} onChange={(e) => update("course", e.target.value)} required maxLength={120} placeholder="Preferred course" />
              <label htmlFor="program">PROGRAM</label><input id="program" value={form.program} onChange={(e) => update("program", e.target.value)} required maxLength={120} placeholder="OCS program" />
              {error && <p className="form-error" role="alert">{error}</p>}
              <button className="submit-button" type="submit" disabled={busy}>{busy ? "Submitting application…" : correction ? "Resubmit application" : "Submit initial application"} <Icon name="arrow" /></button>
            </form>
          </>}
          <div className="card-foot"><span>ONE ACTIVE APPLICATION AT A TIME</span><span>STATUS IS TRACKED ONLINE</span></div>
        </section>
      </section>
      <footer><span>PMC OCS MANAGEMENT SYSTEM</span><span>UNOFFICIAL ROBLOX ROLEPLAY COMMUNITY PLATFORM</span><span>© {new Date().getFullYear()} OCS</span></footer>
    </main>
  );
}
