"use client";
import { Icon } from "../../../components/icon";
import { PortalNav } from "../../../components/portal-nav";

import { useEffect, useState } from "react";
import { BrandMarks } from "../../../components/brand";

const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";
type Enrollment = { id: string; enrollmentNumber: string; degreeLevel: string; status: string; startedAt: string; completedAt: string | null; student: { id: string; displayName: string; robloxUsername: string | null }; program: { id: string; code: string; name: string } };
type Assessment = { id: string; title: string; maxScore: number; score: number | null; percentage: number | null; remarks: string | null };
type Subject = { id: string; code: string; title: string; units: number; assessments: Assessment[]; percentage: number | null };
type Phase = { id: string; code: string; name: string; sequence: number; subjects: Subject[] };
type Transcript = { student: { displayName: string; robloxUsername: string | null }; enrollment: { enrollmentNumber: string; status: string; degreeLevel: string }; program: { code: string; name: string }; phases: Phase[]; summary: { phaseCount: number; subjectCount: number; gradedAssessmentCount: number; assessmentCount: number; percentage: number | null; gradingNote: string } };

export default function StaffDegreeTranscriptsPage() {
  const [items, setItems] = useState<Enrollment[]>([]);
  const [selected, setSelected] = useState("");
  const [transcript, setTranscript] = useState<Transcript | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const me = await fetch(`${API}/auth/me`, { credentials: "include" });
        if (!me.ok) throw new Error("Sign in with a registrar account.");
        const response = await fetch(`${API}/degree/registrar/enrollments`, { credentials: "include" });
        const data = await response.json();
        if (!response.ok) throw new Error(data.message ?? "You do not have permission to view academic records.");
        if (active) { setItems(Array.isArray(data) ? data : []); if (data.length) setSelected(data[0].id); }
      } catch (cause) { if (active) setError(cause instanceof Error ? cause.message : "Unable to load enrollment records."); }
      finally { if (active) setReady(true); }
    }
    void load();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!selected) { setTranscript(null); return; }
    let active = true;
    setBusy(true); setError("");
    fetch(`${API}/degree/registrar/enrollments/${encodeURIComponent(selected)}/transcript`, { credentials: "include" })
      .then(async (response) => { const data = await response.json(); if (!response.ok) throw new Error(data.message ?? "Unable to load transcript."); return data as Transcript; })
      .then((data) => { if (active) setTranscript(data); })
      .catch((cause) => { if (active) { setTranscript(null); setError(cause instanceof Error ? cause.message : "Unable to load transcript."); } })
      .finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, [selected]);

  return (
    <main className="site-shell staff-page">
      <nav className="topbar"><a className="brand" href="/"><BrandMarks /><span><strong>OFFICER CANDIDATE SCHOOL</strong><small>REGISTRAR • ACADEMIC RECORDS</small></span></a><PortalNav area="staff" /></nav>
      <section className="hero"><div className="hero-copy"><div className="eyebrow"><span className="eyebrow-line" /> REGISTRAR WORKSPACE</div><h1>Academic<br /><em>transcripts.</em></h1><p className="hero-description">Review candidate academic records by enrollment. Access is restricted to staff with the grades.read permission.</p></div><aside className="login-card"><div className="card-topline"><span>SELECT ENROLLMENT</span><span className="lock-icon"><Icon name="shield" /></span></div><label htmlFor="enrollment">CADET / ENROLLMENT</label><select id="enrollment" className="form-select" value={selected} onChange={(event) => setSelected(event.target.value)} disabled={!items.length}><option value="">Select an enrollment</option>{items.map((item) => <option key={item.id} value={item.id}>{item.student.displayName} · {item.enrollmentNumber} · {item.program.code}</option>)}</select><p className="form-subtitle">Showing at most 200 enrollments, newest first.</p></aside></section>
      {error && <p className="form-error" role="alert">{error}</p>}
      {!ready || busy ? <p className="form-subtitle">Loading academic records…</p> : items.length === 0 ? <section className="login-card queue-empty"><h2>No enrollments found.</h2><p className="form-subtitle">Approved degree applications create enrollment records.</p></section> : transcript && <section className="public-updates">
        <div className="updates-heading"><div><div className="eyebrow"><span className="eyebrow-line" /> REGISTRAR TRANSCRIPT VIEW</div><h2>{transcript.student.displayName}</h2><p>@{transcript.student.robloxUsername || "Roblox username unavailable"} · {transcript.program.code} — {transcript.program.name}</p></div><span className="status-pill">{transcript.enrollment.status.replaceAll("_", " ")}</span></div>
        <div className="candidate-facts"><div><small>ENROLLMENT NUMBER</small><strong>{transcript.enrollment.enrollmentNumber}</strong></div><div><small>DEGREE LEVEL</small><strong>{transcript.enrollment.degreeLevel}</strong></div><div><small>PHASES</small><strong>{transcript.summary.phaseCount}</strong></div><div><small>ASSESMENTS GRADED</small><strong>{transcript.summary.gradedAssessmentCount}/{transcript.summary.assessmentCount}</strong></div></div>
        <div className="candidate-facts"><div><small>SUBJECTS</small><strong>{transcript.summary.subjectCount}</strong></div><div><small>DESCRIPTIVE TOTAL</small><strong>{transcript.summary.percentage === null ? "Not available" : `${transcript.summary.percentage.toFixed(2)}%`}</strong></div></div>
        {transcript.phases.map((phase) => <article className="application-review-card" key={phase.id}><div className="application-card-head"><div><span className="application-code">PHASE {phase.sequence} · {phase.code}</span><h2>{phase.name}</h2></div></div>{phase.subjects.map((subject) => <div className="review-history" key={subject.id}><h3>{subject.code} · {subject.title} <small>({subject.units} units)</small></h3><p>{subject.percentage === null ? "No graded score" : `${subject.percentage.toFixed(2)}% descriptive total`}</p>{subject.assessments.map((assessment) => <div className="candidate-facts" key={assessment.id}><div><small>ASSESSMENT</small><strong>{assessment.title}</strong></div><div><small>SCORE</small><strong>{assessment.score === null ? "Pending" : `${assessment.score} / ${assessment.maxScore}`}</strong></div><div><small>REMARKS</small><strong>{assessment.remarks || "—"}</strong></div></div>)}</div>)}</article>)}
        <p className="form-subtitle">{transcript.summary.gradingNote}</p><button className="submit-button" onClick={() => window.print()}>Print / Save transcript as PDF <Icon name="out" /></button>
      </section>}
      <footer><span>PMC OCS MANAGEMENT SYSTEM</span><span>UNOFFICIAL ROBLOX ROLEPLAY COMMUNITY PLATFORM</span><span>© {new Date().getFullYear()} OCS</span></footer>
    </main>
  );
}
