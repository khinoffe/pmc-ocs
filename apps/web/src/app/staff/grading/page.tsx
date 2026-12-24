"use client";
import { FormEvent, useEffect, useState } from "react";

const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";
type Program = { id: string; code: string; name: string };
type Phase = { id: string; name: string; sequence: number };
type Subject = { id: string; code: string; title: string };
type Assessment = { id: string; title: string; maxScore: number };
type Row = { candidateId: string; displayName: string; robloxUsername: string | null; enrollmentNumber: string; score: number | null; remarks: string | null };

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API}${path}`, { ...init, credentials: "include", headers: { "Content-Type": "application/json", ...init?.headers } });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message ?? "Request failed.");
  return data as T;
}

// Loads a list whenever its parent choice changes, and drops answers that arrive late.
function useList<T>(path: string | null, version: number, onError: (message: string) => void) {
  const [state, setState] = useState<{ path: string | null; rows: T[] }>({ path: null, rows: [] });
  useEffect(() => {
    if (!path) return;
    let active = true;
    api<T[]>(path).then((rows) => { if (active) setState({ path, rows }); })
      .catch((cause) => { if (active) onError(cause instanceof Error ? cause.message : "Unable to load records."); });
    return () => { active = false; };
  }, [path, version, onError]);
  return { rows: state.path === path ? state.rows : [], loading: Boolean(path) && state.path !== path };
}

export default function GradingPage() {
  const [programId, setProgramId] = useState("");
  const [phaseId, setPhaseId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [assessmentId, setAssessmentId] = useState("");
  const [form, setForm] = useState({ title: "", maxScore: "100" });
  const [drafts, setDrafts] = useState<Record<string, { score: string; remarks: string }>>({});
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const programs = useList<Program>("/academics/programs", 0, setError);
  const phases = useList<Phase>(programId ? `/academics/programs/${programId}/phases` : null, 0, setError);
  const subjects = useList<Subject>(phaseId ? `/academics/phases/${phaseId}/subjects` : null, 0, setError);
  const assessments = useList<Assessment>(subjectId ? `/academics/subjects/${subjectId}/assessments` : null, version, setError);
  const roster = useList<Row>(assessmentId ? `/academics/assessments/${assessmentId}/roster` : null, version, setError);
  const assessment = assessments.rows.find((item) => item.id === assessmentId);

  function reset(level: "program" | "phase" | "subject" | "assessment") {
    if (level === "program") setPhaseId("");
    if (level === "program" || level === "phase") setSubjectId("");
    if (level !== "assessment") setAssessmentId("");
    setDrafts({}); setError(""); setNotice("");
  }

  async function run(action: () => Promise<void>) {
    setBusy(true); setError(""); setNotice("");
    try { await action(); setVersion((current) => current + 1); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Action failed."); }
    finally { setBusy(false); }
  }

  function create(event: FormEvent) {
    event.preventDefault();
    void run(async () => {
      const created = await api<Assessment>(`/academics/subjects/${subjectId}/assessments`, { method: "POST", body: JSON.stringify({ title: form.title, maxScore: Number(form.maxScore) }) });
      setForm({ title: "", maxScore: "100" }); setAssessmentId(created.id); setNotice("Assessment created.");
    });
  }

  function save(row: Row) {
    const draft = drafts[row.candidateId];
    if (!draft || draft.score === "") return;
    void run(async () => {
      await api(`/academics/assessments/${assessmentId}/grades`, { method: "POST", body: JSON.stringify({ candidateId: row.candidateId, score: Number(draft.score), remarks: draft.remarks }) });
      setDrafts((current) => { const next = { ...current }; delete next[row.candidateId]; return next; });
      setNotice(`Grade saved for ${row.displayName}. The candidate can see it on their transcript.`);
    });
  }

  const edit = (row: Row, change: Partial<{ score: string; remarks: string }>) => setDrafts((current) => ({
    ...current,
    [row.candidateId]: { score: row.score?.toString() ?? "", remarks: row.remarks ?? "", ...current[row.candidateId], ...change },
  }));

  return (
    <main className="site-shell staff-page">
      <section className="staff-heading"><div><div className="eyebrow"><span className="eyebrow-line" /> TRAINING AND ACADEMIC AFFAIRS</div><h1>Assessment<br /><em>grading.</em></h1><p className="hero-description">Choose a subject, open an assessment, and record scores for enrolled candidates.</p></div></section>
      {error && <p className="form-error" role="alert">{error}</p>}
      {notice && <p className="form-success" role="status">{notice}</p>}
      <section className="queue-filters">
        <div><label htmlFor="program">PROGRAM</label><select id="program" value={programId} onChange={(e) => { setProgramId(e.target.value); reset("program"); }}><option value="">{programs.loading ? "Loading…" : "Select a program"}</option>{programs.rows.map((item) => <option key={item.id} value={item.id}>{item.code} · {item.name}</option>)}</select></div>
        <div><label htmlFor="phase">PHASE</label><select id="phase" value={phaseId} disabled={!programId} onChange={(e) => { setPhaseId(e.target.value); reset("phase"); }}><option value="">{phases.loading ? "Loading…" : "Select a phase"}</option>{phases.rows.map((item) => <option key={item.id} value={item.id}>{item.sequence}. {item.name}</option>)}</select></div>
        <div><label htmlFor="subject">SUBJECT</label><select id="subject" value={subjectId} disabled={!phaseId} onChange={(e) => { setSubjectId(e.target.value); reset("subject"); }}><option value="">{subjects.loading ? "Loading…" : "Select a subject"}</option>{subjects.rows.map((item) => <option key={item.id} value={item.id}>{item.code} · {item.title}</option>)}</select></div>
        <div><label htmlFor="assessment">ASSESSMENT</label><select id="assessment" value={assessmentId} disabled={!subjectId} onChange={(e) => { setAssessmentId(e.target.value); reset("assessment"); }}><option value="">{assessments.loading ? "Loading…" : "Select an assessment"}</option>{assessments.rows.map((item) => <option key={item.id} value={item.id}>{item.title} (out of {item.maxScore})</option>)}</select></div>
      </section>
      {subjectId && <section className="personnel-panel"><div className="personnel-panel-head"><div><span className="form-kicker">NEW ASSESSMENT</span><h2>Add to this subject</h2></div></div>
        <form className="queue-filters" onSubmit={create}>
          <div><label htmlFor="title">TITLE</label><input id="title" required minLength={2} maxLength={160} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></div>
          <div><label htmlFor="max">MAXIMUM SCORE</label><input id="max" type="number" required min={1} max={1000} value={form.maxScore} onChange={(e) => setForm({ ...form, maxScore: e.target.value })} /></div>
          <button className="submit-button" disabled={busy}>Create assessment</button>
        </form></section>}
      {!assessment ? <p className="form-subtitle">Select a program, phase, subject and assessment to see who can be graded.</p>
        : roster.loading ? <p className="form-subtitle">Loading candidates…</p>
        : roster.rows.length === 0 ? <p className="form-subtitle">No candidate has an active enrollment in this program yet.</p>
        : <section className="personnel-panel"><div className="personnel-panel-head"><div><span className="form-kicker">ENROLLED CANDIDATES</span><h2>{assessment.title}</h2></div></div>
          <div className="personnel-table-wrap"><table className="personnel-table"><thead><tr><th>CANDIDATE</th><th>SCORE / {assessment.maxScore}</th><th>REMARKS</th><th>ACTION</th></tr></thead><tbody>
            {roster.rows.map((row) => <tr key={row.candidateId}>
              <td><strong>{row.displayName}</strong><small>{row.enrollmentNumber}</small></td>
              <td><input aria-label={`Score for ${row.displayName}`} type="number" min={0} max={assessment.maxScore} value={drafts[row.candidateId]?.score ?? row.score ?? ""} onChange={(e) => edit(row, { score: e.target.value })} /></td>
              <td><input aria-label={`Remarks for ${row.displayName}`} maxLength={2000} value={drafts[row.candidateId]?.remarks ?? row.remarks ?? ""} onChange={(e) => edit(row, { remarks: e.target.value })} /></td>
              <td><button className="submit-button" disabled={busy || !drafts[row.candidateId]?.score} onClick={() => save(row)}>{row.score === null ? "Save grade" : "Update grade"}</button></td>
            </tr>)}
          </tbody></table></div></section>}
      <footer><span>PMC OCS MANAGEMENT SYSTEM</span><span>UNOFFICIAL ROBLOX ROLEPLAY COMMUNITY PLATFORM</span><span>© {new Date().getFullYear()} OCS</span></footer>
    </main>
  );
}
