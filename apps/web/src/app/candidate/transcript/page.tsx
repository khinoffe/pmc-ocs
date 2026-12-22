"use client";
import { Icon } from "../../../components/icon";
import { PortalNav } from "../../../components/portal-nav";

import { useCallback, useEffect, useState } from "react";
import { BrandMarks } from "../../../components/brand";

const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";
type Enrollment = { id: string; enrollmentNumber: string; status: string; degreeLevel: string; startedAt: string; completedAt: string | null; program: { code: string; name: string } };
type Assessment = { id: string; title: string; maxScore: number; score: number | null; percentage: number | null; remarks: string | null; updatedAt: string | null };
type Subject = { id: string; code: string; title: string; units: number; assessments: Assessment[]; gradedAssessments: number; totalAssessments: number; percentage: number | null };
type Phase = { id: string; code: string; name: string; sequence: number; subjects: Subject[] };
type Transcript = {
  student: { displayName: string; robloxUsername: string | null };
  enrollment: Enrollment;
  program: { code: string; name: string };
  phases: Phase[];
  summary: { phaseCount: number; subjectCount: number; gradedSubjectCount: number; assessmentCount: number; gradedAssessmentCount: number; percentage: number | null; gradingNote: string };
};

export default function CandidateTranscriptPage() {
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [selected, setSelected] = useState("");
  const [transcript, setTranscript] = useState<Transcript | null>(null);
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const me = await fetch(`${API}/auth/me`, { credentials: "include" });
    if (!me.ok) throw new Error("Sign in to view your academic transcript.");
    const response = await fetch(`${API}/degree/enrollments/mine`, { credentials: "include" });
    const data = await response.json();
    if (!response.ok) throw new Error(data.message ?? "Unable to load your enrollments.");
    const rows = Array.isArray(data) ? data : [];
    setEnrollments(rows);
    if (rows.length) setSelected((current) => current && rows.some((row: Enrollment) => row.id === current) ? current : rows[0].id);
  }, []);

  useEffect(() => {
    let active = true;
    load().catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : "Unable to load transcript."); }).finally(() => { if (active) setReady(true); });
    return () => { active = false; };
  }, [load]);

  useEffect(() => {
    if (!selected) { setTranscript(null); return; }
    let active = true;
    setBusy(true); setError("");
    fetch(`${API}/degree/enrollments/${encodeURIComponent(selected)}/transcript`, { credentials: "include" })
      .then(async (response) => { const data = await response.json(); if (!response.ok) throw new Error(data.message ?? "Unable to load transcript."); return data as Transcript; })
      .then((data) => { if (active) setTranscript(data); })
      .catch((cause) => { if (active) { setTranscript(null); setError(cause instanceof Error ? cause.message : "Unable to load transcript."); } })
      .finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, [selected]);

  return (
    <main className="site-shell staff-page">
      <nav className="topbar"><a className="brand" href="/"><BrandMarks /><span><strong>OFFICER CANDIDATE SCHOOL</strong><small>ACADEMIC RECORDS</small></span></a><PortalNav area="candidate" /></nav>
      <section className="hero"><div className="hero-copy"><div className="eyebrow"><span className="eyebrow-line" /> CANDIDATE RECORDS</div><h1>Academic<br /><em>transcript.</em></h1><p className="hero-description">Review assessment results and academic progress by enrollment and training phase.</p></div><aside className="login-card"><div className="card-topline"><span>SELECT ENROLLMENT</span><span className="lock-icon"><Icon name="shield" /></span></div><label htmlFor="enrollment">ACADEMIC ENROLLMENT</label><select id="enrollment" className="form-select" value={selected} onChange={(event) => setSelected(event.target.value)} disabled={!enrollments.length}><option value="">Select an enrollment</option>{enrollments.map((item) => <option key={item.id} value={item.id}>{item.enrollmentNumber} · {item.program.code} · {item.status}</option>)}</select><p className="form-subtitle">Only enrollments belonging to your authenticated account are available here.</p></aside></section>
      {error && <p className="form-error" role="alert">{error}</p>}
      {!ready || busy ? <p className="form-subtitle">Loading academic record…</p> : enrollments.length === 0 ? <section className="login-card queue-empty"><h2>No academic enrollment found.</h2><p className="form-subtitle">An approved degree application is required before an academic transcript can be displayed.</p><a className="submit-button button-link" href="/candidate/degree-applications">View degree applications <Icon name="arrow" /></a></section> : transcript && <section className="public-updates">
        <div className="updates-heading"><div><div className="eyebrow"><span className="eyebrow-line" /> OFFICIAL ACADEMIC RECORD VIEW</div><h2>{transcript.student.displayName}</h2><p>@{transcript.student.robloxUsername || "Roblox username unavailable"} · {transcript.program.code} — {transcript.program.name}</p></div><span className="status-pill">{transcript.enrollment.status.replaceAll("_", " ")}</span></div>
        <div className="candidate-facts"><div><small>ENROLLMENT NUMBER</small><strong>{transcript.enrollment.enrollmentNumber}</strong></div><div><small>DEGREE LEVEL</small><strong>{transcript.enrollment.degreeLevel}</strong></div><div><small>PHASES</small><strong>{transcript.summary.phaseCount}</strong></div><div><small>ASSESSMENTS GRADED</small><strong>{transcript.summary.gradedAssessmentCount}/{transcript.summary.assessmentCount}</strong></div></div>
        <div className="candidate-facts"><div><small>SUBJECTS</small><strong>{transcript.summary.subjectCount}</strong></div><div><small>GRADED SUBJECTS</small><strong>{transcript.summary.gradedSubjectCount}</strong></div><div><small>DESCRIPTIVE TOTAL</small><strong>{transcript.summary.percentage === null ? "Not available" : `${transcript.summary.percentage.toFixed(2)}%`}</strong></div></div>
        {transcript.phases.map((phase) => <article className="application-review-card" key={phase.id}><div className="application-card-head"><div><span className="application-code">PHASE {phase.sequence} · {phase.code}</span><h2>{phase.name}</h2></div></div>{phase.subjects.length === 0 ? <p className="form-subtitle">No active subjects are configured for this phase.</p> : phase.subjects.map((subject) => <div className="review-history" key={subject.id}><h3>{subject.code} · {subject.title} <small>({subject.units} units)</small></h3><p>{subject.gradedAssessments}/{subject.totalAssessments} assessments graded · {subject.percentage === null ? "No graded score" : `${subject.percentage.toFixed(2)}% descriptive total`}</p><div className="review-history-entry">{subject.assessments.map((assessment) => <div key={assessment.id} className="candidate-facts"><div><small>ASSESSMENT</small><strong>{assessment.title}</strong></div><div><small>SCORE</small><strong>{assessment.score === null ? "Pending" : `${assessment.score} / ${assessment.maxScore}`}</strong></div><div><small>PERCENTAGE</small><strong>{assessment.percentage === null ? "—" : `${assessment.percentage.toFixed(2)}%`}</strong></div><div><small>REMARKS</small><strong>{assessment.remarks || "—"}</strong></div></div>)}</div></div>)}</article>)}
        <p className="form-subtitle">{transcript.summary.gradingNote}</p>
        <button className="submit-button" onClick={() => window.print()}>Print / Save transcript as PDF <Icon name="out" /></button>
      </section>}
      <footer><span>PMC OCS MANAGEMENT SYSTEM</span><span>UNOFFICIAL ROBLOX ROLEPLAY COMMUNITY PLATFORM</span><span>© {new Date().getFullYear()} OCS</span></footer>
    </main>
  );
}
