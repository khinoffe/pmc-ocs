"use client";

import { useCallback, useEffect, useState } from "react";

const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";
type Program = { id: string; code: string; name: string };
type Phase = { id: string; code: string; name: string };
type Subject = { id: string; code: string; title: string; units: number };
type Assessment = { id: string; title: string; maxScore: number; dueAt: string | null; _count?: { grades: number } };
type Candidate = { id: string; displayName: string; robloxUsername: string | null };
type Grade = { id: string; score: number; percentage: number; remarks: string | null; candidate: Candidate; assessment: { title: string; maxScore: number; subject: { title: string; code: string } } };

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API}${path}`, {
    ...init, credentials: "include",
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message ?? "Request failed.");
  return data as T;
}

export default function GradingPage() {
  const [programs, setPrograms] = useState<Program[]>([]);
  const [phases, setPhases] = useState<Phase[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [grades, setGrades] = useState<Grade[]>([]);
  const [programId, setProgramId] = useState("");
  const [phaseId, setPhaseId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [assessmentId, setAssessmentId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [assessmentForm, setAssessmentForm] = useState({ title: "", description: "", maxScore: "100", dueAt: "" });
  const [gradeForm, setGradeForm] = useState({ candidateId: "", score: "", remarks: "" });

  const loadPrograms = useCallback(async () => {
    const rows = await api<Program[]>("/academics/programs");
    setPrograms(rows);
    if (!programId && rows[0]) setProgramId(rows[0].id);
  }, [programId]);

  const loadAssessments = useCallback(async () => {
    if (!subjectId) { setAssessments([]); setAssessmentId(""); return; }
    const rows = await api<Assessment[]>(`/academics/subjects/${subjectId}/assessments`);
    setAssessments(rows);
    setAssessmentId(current => rows.some(row => row.id === current) ? current : rows[0]?.id ?? "");
  }, [subjectId]);

  const loadGrades = useCallback(async () => {
    if (!gradeForm.candidateId) { setGrades([]); return; }
    const result = await api<{ grades: Grade[] }>(`/academics/candidates/${gradeForm.candidateId}/grades`);
    setGrades(result.grades);
  }, [gradeForm.candidateId]);

  useEffect(() => { void loadPrograms().catch(e => setError(e instanceof Error ? e.message : "Unable to load programs.")); }, [loadPrograms]);
  useEffect(() => {
    api<Candidate[]>("/academics/candidates")
      .then(rows => { const first = rows[0]; setCandidates(rows); if (first) setGradeForm(current => ({ ...current, candidateId: current.candidateId || first.id })); })
      .catch(e => setError(e instanceof Error ? e.message : "Unable to load candidates."));
  }, []);
  useEffect(() => {
    if (!programId) { setPhases([]); setPhaseId(""); return; }
    let active = true;
    api<Phase[]>(`/academics/programs/${programId}/phases`).then(rows => {
      if (!active) return;
      setPhases(rows); setPhaseId(rows[0]?.id ?? "");
    }).catch(e => { if (active) setError(e instanceof Error ? e.message : "Unable to load phases."); });
    return () => { active = false; };
  }, [programId]);
  useEffect(() => {
    if (!phaseId) { setSubjects([]); setSubjectId(""); return; }
    let active = true;
    api<Subject[]>(`/academics/phases/${phaseId}/subjects`).then(rows => {
      if (!active) return;
      setSubjects(rows); setSubjectId(rows[0]?.id ?? "");
    }).catch(e => { if (active) setError(e instanceof Error ? e.message : "Unable to load subjects."); });
    return () => { active = false; };
  }, [phaseId]);
  useEffect(() => { void loadAssessments().catch(e => setError(e instanceof Error ? e.message : "Unable to load assessments.")); }, [loadAssessments]);
  useEffect(() => { void loadGrades().catch(e => setError(e instanceof Error ? e.message : "Unable to load grades.")); }, [loadGrades]);

  async function createAssessment(event: React.FormEvent) {
    event.preventDefault(); if (!subjectId) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await api(`/academics/subjects/${subjectId}/assessments`, { method: "POST", body: JSON.stringify({
        ...assessmentForm, maxScore: Number(assessmentForm.maxScore), dueAt: assessmentForm.dueAt || undefined,
      }) });
      setAssessmentForm({ title: "", description: "", maxScore: "100", dueAt: "" });
      await loadAssessments(); setNotice("Assessment created.");
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to create assessment."); }
    finally { setBusy(false); }
  }

  async function recordGrade(event: React.FormEvent) {
    event.preventDefault(); if (!assessmentId || !gradeForm.candidateId) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await api(`/academics/assessments/${assessmentId}/grades`, { method: "POST", body: JSON.stringify({
        candidateId: gradeForm.candidateId, score: Number(gradeForm.score), remarks: gradeForm.remarks,
      }) });
      setGradeForm(current => ({ ...current, score: "", remarks: "" }));
      await loadAssessments(); await loadGrades(); setNotice("Grade saved successfully.");
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to record grade."); }
    finally { setBusy(false); }
  }

  return <main className="site-shell staff-page">
    <nav className="topbar"><a className="brand" href="/"><span className="brand-mark">OCS</span><span><strong>OFFICER CANDIDATE SCHOOL</strong><small>GRADING & EVALUATION</small></span></a><div className="staff-nav"><a href="/staff/academics">Academics</a><a href="/staff/cadets">Cadets</a><a href="/">Public portal ↗</a></div></nav>
    <section className="staff-heading"><div><div className="eyebrow"><span className="eyebrow-line" /> ACADEMIC PERFORMANCE</div><h1>Grading &<br/><em>evaluation.</em></h1><p className="hero-description">Create assessments, record candidate scores, and review academic performance.</p></div><div className="queue-count"><span>ACTIVE CANDIDATES</span><strong>{candidates.length.toString().padStart(2, "0")}</strong><small>Eligible candidate accounts</small></div></section>
    {error && <p className="form-error" role="alert">{error}</p>}{notice && <p className="form-success" role="status">{notice}</p>}
    <section className="personnel-panel">
      <div className="personnel-panel-head"><div><span className="form-kicker">SUBJECT SELECTION</span><h2>Assessment workspace</h2></div></div>
      <div className="personnel-create">
        <label>PROGRAM<select value={programId} onChange={e => setProgramId(e.target.value)}><option value="">Select program</option>{programs.map(p => <option key={p.id} value={p.id}>{p.code} — {p.name}</option>)}</select></label>
        <label>PHASE<select value={phaseId} onChange={e => setPhaseId(e.target.value)}><option value="">Select phase</option>{phases.map(p => <option key={p.id} value={p.id}>{p.code} — {p.name}</option>)}</select></label>
        <label>SUBJECT<select value={subjectId} onChange={e => setSubjectId(e.target.value)}><option value="">Select subject</option>{subjects.map(s => <option key={s.id} value={s.id}>{s.code} — {s.title}</option>)}</select></label>
        <label>ASSESSMENT<select value={assessmentId} onChange={e => setAssessmentId(e.target.value)}><option value="">Select assessment</option>{assessments.map(a => <option key={a.id} value={a.id}>{a.title} (/{a.maxScore})</option>)}</select></label>
      </div>
      <div className="personnel-table-wrap"><table className="personnel-table"><thead><tr><th>ASSESSMENT</th><th>MAX SCORE</th><th>RECORDED GRADES</th></tr></thead><tbody>{assessments.map(a => <tr key={a.id}><td><strong>{a.title}</strong><small>{a.dueAt ? new Date(a.dueAt).toLocaleDateString() : "No due date"}</small></td><td>{a.maxScore}</td><td>{a._count?.grades ?? 0}</td></tr>)}</tbody></table></div>
    </section>
    <section className="personnel-create">
      <div><span className="form-kicker">ASSESSMENT SETUP</span><h2>Create assessment</h2><p className="form-subtitle">Assessments are attached to the selected subject.</p></div>
      <form onSubmit={e => void createAssessment(e)}>
        <label>ASSESSMENT TITLE<input required minLength={2} maxLength={160} value={assessmentForm.title} onChange={e => setAssessmentForm({ ...assessmentForm, title: e.target.value })} placeholder="Written examination"/></label>
        <label>DESCRIPTION<input value={assessmentForm.description} onChange={e => setAssessmentForm({ ...assessmentForm, description: e.target.value })} placeholder="Optional description"/></label>
        <label>MAXIMUM SCORE<input required type="number" min="1" max="1000" value={assessmentForm.maxScore} onChange={e => setAssessmentForm({ ...assessmentForm, maxScore: e.target.value })}/></label>
        <label>DUE DATE<input type="datetime-local" value={assessmentForm.dueAt} onChange={e => setAssessmentForm({ ...assessmentForm, dueAt: e.target.value })}/></label>
        <button className="submit-button" disabled={busy || !subjectId}>{busy ? "Saving…" : "Create assessment"} <span>→</span></button>
      </form>
      <form onSubmit={e => void recordGrade(e)}>
        <label>ASSESSMENT<select required value={assessmentId} onChange={e => setAssessmentId(e.target.value)}><option value="">Select assessment</option>{assessments.map(a => <option key={a.id} value={a.id}>{a.title} (/{a.maxScore})</option>)}</select></label>
        <label>OFFICER CANDIDATE<select required value={gradeForm.candidateId} onChange={e => setGradeForm({ ...gradeForm, candidateId: e.target.value })}><option value="">Select candidate</option>{candidates.map(c => <option key={c.id} value={c.id}>{c.displayName}{c.robloxUsername ? ` (@${c.robloxUsername})` : ""}</option>)}</select></label>
        <label>SCORE<input required type="number" min="0" max={assessments.find(a => a.id === assessmentId)?.maxScore ?? 1000} value={gradeForm.score} onChange={e => setGradeForm({ ...gradeForm, score: e.target.value })}/></label>
        <label>REMARKS<input value={gradeForm.remarks} onChange={e => setGradeForm({ ...gradeForm, remarks: e.target.value })} placeholder="Optional remarks"/></label>
        <button className="submit-button" disabled={busy || !assessmentId || !gradeForm.candidateId || gradeForm.score === ""}>{busy ? "Saving…" : "Record grade"} <span>→</span></button>
      </form>
    </section>
    <section className="personnel-panel">
      <div className="personnel-panel-head"><div><span className="form-kicker">CANDIDATE RECORD</span><h2>Grade history</h2></div><select aria-label="Select candidate grade history" value={gradeForm.candidateId} onChange={e => setGradeForm({ ...gradeForm, candidateId: e.target.value })}><option value="">Select candidate</option>{candidates.map(c => <option key={c.id} value={c.id}>{c.displayName}</option>)}</select></div>
      <div className="personnel-table-wrap"><table className="personnel-table"><thead><tr><th>SUBJECT / ASSESSMENT</th><th>SCORE</th><th>PERCENTAGE</th><th>REMARKS</th></tr></thead><tbody>{grades.map(g => <tr key={g.id}><td><strong>{g.assessment.subject.title}</strong><small>{g.assessment.title}</small></td><td>{g.score}/{g.assessment.maxScore}</td><td>{g.percentage.toFixed(2)}%</td><td>{g.remarks || "—"}</td></tr>)}{grades.length === 0 && <tr><td colSpan={4}>No grades recorded for this candidate.</td></tr>}</tbody></table></div>
    </section>
  </main>;
}
