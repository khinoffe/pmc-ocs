"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";

const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";
type Program = { id: string; code: string; name: string; description: string | null; _count: { phases: number } };
type Phase = { id: string; code: string; name: string; sequence: number; description: string | null; _count: { subjects: number } };
type Subject = { id: string; code: string; title: string; units: number; description: string | null; instructor: { id: string; displayName: string; robloxUsername: string | null } | null };
type Instructor = { id: string; displayName: string; robloxUsername: string | null };

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API}${path}`, { ...init, credentials: "include", headers: { "Content-Type": "application/json", ...init?.headers } });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message ?? "Request failed.");
  return data as T;
}

export default function AcademicsPage() {
  const [programs, setPrograms] = useState<Program[]>([]);
  const [phases, setPhases] = useState<Phase[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [instructors, setInstructors] = useState<Instructor[]>([]);
  const [assignment, setAssignment] = useState({ subjectId: "", instructorId: "" });
  const [programId, setProgramId] = useState("");
  const [phaseId, setPhaseId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [programForm, setProgramForm] = useState({ code: "", name: "", description: "" });
  const [phaseForm, setPhaseForm] = useState({ code: "", name: "", sequence: "1", description: "" });
  const [subjectForm, setSubjectForm] = useState({ code: "", title: "", units: "1", description: "" });

  const loadPrograms = useCallback(async () => {
    const rows = await api<Program[]>("/academics/programs");
    setPrograms(rows);
    if (!programId && rows[0]) setProgramId(rows[0].id);
  }, [programId]);

  useEffect(() => { void loadPrograms().catch((e: unknown) => setError(e instanceof Error ? e.message : "Unable to load programs.")); }, [loadPrograms]);
  useEffect(() => {
    api<Instructor[]>("/academics/instructors")
      .then(setInstructors)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : "Unable to load instructors."));
  }, []);

  useEffect(() => {
    if (!programId) { setPhases([]); setPhaseId(""); return; }
    let active = true;
    api<Phase[]>(`/academics/programs/${programId}/phases`).then(rows => {
      if (!active) return;
      setPhases(rows);
      setPhaseId(current => rows.some(row => row.id === current) ? current : rows[0]?.id ?? "");
    }).catch((e: unknown) => { if (active) setError(e instanceof Error ? e.message : "Unable to load phases."); });
    return () => { active = false; };
  }, [programId]);

  useEffect(() => {
    if (!phaseId) { setSubjects([]); return; }
    let active = true;
    api<Subject[]>(`/academics/phases/${phaseId}/subjects`).then(rows => { if (active) setSubjects(rows); })
      .catch((e: unknown) => { if (active) setError(e instanceof Error ? e.message : "Unable to load subjects."); });
    return () => { active = false; };
  }, [phaseId]);

  async function submit(event: FormEvent, path: string, body: unknown, reset: () => void) {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    try { await api(path, { method: "POST", body: JSON.stringify(body) }); reset(); await loadPrograms(); setNotice("Academic record saved."); }
    catch (e) { setError(e instanceof Error ? e.message : "Unable to save academic record."); }
    finally { setBusy(false); }
  }

  async function refreshPhases() {
    if (!programId) return;
    const rows = await api<Phase[]>(`/academics/programs/${programId}/phases`);
    setPhases(rows); setPhaseId(rows[0]?.id ?? "");
  }
  async function refreshSubjects() {
    if (!phaseId) return;
    setSubjects(await api<Subject[]>(`/academics/phases/${phaseId}/subjects`));
  }

  async function assignInstructor(event: FormEvent) {
    event.preventDefault();
    if (!assignment.subjectId || !assignment.instructorId) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await api(`/academics/subjects/${assignment.subjectId}/instructor`, {
        method: "POST", body: JSON.stringify({ instructorId: assignment.instructorId }),
      });
      await refreshSubjects();
      setNotice("Instructor assigned successfully.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to assign instructor.");
    } finally {
      setBusy(false);
    }
  }

  return <main className="site-shell staff-page">
    <nav className="topbar"><a className="brand" href="/"><span className="brand-mark">OCS</span><span><strong>OFFICER CANDIDATE SCHOOL</strong><small>ACADEMIC MANAGEMENT</small></span></a><div className="staff-nav"><a href="/staff/personnel">Personnel</a><a href="/staff/screening">Recruitment</a><a href="/">Public portal ↗</a></div></nav>
    <section className="staff-heading"><div><div className="eyebrow"><span className="eyebrow-line" /> ACADEMIC ADMINISTRATION</div><h1>Academic<br/><em>programs.</em></h1><p className="hero-description">Organize OCS programs into training phases and subjects, then assign eligible instructors.</p></div><div className="queue-count"><span>ACTIVE PROGRAMS</span><strong>{programs.length.toString().padStart(2, "0")}</strong><small>Programs in the academic catalog</small></div></section>
    {error && <p className="form-error" role="alert">{error}</p>}{notice && <p className="form-success" role="status">{notice}</p>}
    <section className="personnel-panel">
      <div className="personnel-panel-head"><div><span className="form-kicker">ACADEMIC CATALOG</span><h2>Program structure</h2></div><select aria-label="Select academic program" value={programId} onChange={e => setProgramId(e.target.value)}><option value="">Select program</option>{programs.map(p => <option key={p.id} value={p.id}>{p.code} — {p.name}</option>)}</select></div>
      <div className="personnel-table-wrap"><table className="personnel-table"><thead><tr><th>PHASE</th><th>SEQUENCE</th><th>SUBJECTS</th></tr></thead><tbody>{phases.map(p => <tr key={p.id} onClick={() => setPhaseId(p.id)}><td><strong>{p.name}</strong><small>{p.code}</small></td><td>{p.sequence}</td><td>{p._count.subjects}</td></tr>)}</tbody></table></div>
      <div className="personnel-panel-head"><div><span className="form-kicker">SUBJECTS</span><h2>{phases.find(p => p.id === phaseId)?.name ?? "Select a phase"}</h2></div></div>
      <div className="personnel-table-wrap"><table className="personnel-table"><thead><tr><th>SUBJECT</th><th>UNITS</th><th>INSTRUCTOR</th></tr></thead><tbody>{subjects.map(s => <tr key={s.id}><td><strong>{s.title}</strong><small>{s.code}</small></td><td>{s.units}</td><td>{s.instructor ? s.instructor.displayName : "Unassigned"}</td></tr>)}</tbody></table></div>
      <form className="personnel-create" onSubmit={e => void assignInstructor(e)}>
        <div><span className="form-kicker">INSTRUCTOR ASSIGNMENT</span><h2>Assign an instructor</h2><p className="form-subtitle">Only active accounts with an academic or training role are listed.</p></div>
        <label>SUBJECT<select required value={assignment.subjectId} onChange={e => setAssignment({ ...assignment, subjectId: e.target.value })}><option value="">Select subject</option>{subjects.map(subject => <option key={subject.id} value={subject.id}>{subject.code} — {subject.title}</option>)}</select></label>
        <label>INSTRUCTOR<select required value={assignment.instructorId} onChange={e => setAssignment({ ...assignment, instructorId: e.target.value })}><option value="">Select instructor</option>{instructors.map(person => <option key={person.id} value={person.id}>{person.displayName}{person.robloxUsername ? ` (@${person.robloxUsername})` : ""}</option>)}</select></label>
        <button className="submit-button" disabled={busy || !assignment.subjectId || !assignment.instructorId}>{busy ? "Saving…" : "Assign instructor"} <span>→</span></button>
      </form>
    </section>
    <section className="personnel-create">
      <div><span className="form-kicker">BUILD THE CURRICULUM</span><h2>Create academic records</h2><p className="form-subtitle">Create the program first, add its phases in sequence, then add subjects to each phase.</p></div>
      <form onSubmit={e => void submit(e, "/academics/programs", programForm, () => { setProgramForm({ code: "", name: "", description: "" }); })}>
        <label>PROGRAM CODE<input required maxLength={80} value={programForm.code} onChange={e => setProgramForm({ ...programForm, code: e.target.value })} placeholder="e.g. OCS-BASIC"/></label>
        <label>PROGRAM NAME<input required maxLength={160} value={programForm.name} onChange={e => setProgramForm({ ...programForm, name: e.target.value })} placeholder="Officer Candidate Basic Course"/></label>
        <label>DESCRIPTION<input value={programForm.description} onChange={e => setProgramForm({ ...programForm, description: e.target.value })} placeholder="Optional description"/></label>
        <button className="submit-button" disabled={busy}>{busy ? "Saving…" : "Create program"} <span>→</span></button>
      </form>
      <form onSubmit={e => void submit(e, `/academics/programs/${programId}/phases`, { ...phaseForm, sequence: Number(phaseForm.sequence) }, () => { setPhaseForm({ code: "", name: "", sequence: "1", description: "" }); void refreshPhases(); })}>
        <label>PROGRAM<select required value={programId} onChange={e => setProgramId(e.target.value)}><option value="">Select program</option>{programs.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
        <label>PHASE CODE<input required value={phaseForm.code} onChange={e => setPhaseForm({ ...phaseForm, code: e.target.value })} placeholder="PHASE-01"/></label>
        <label>PHASE NAME<input required value={phaseForm.name} onChange={e => setPhaseForm({ ...phaseForm, name: e.target.value })} placeholder="Foundational Training"/></label>
        <label>SEQUENCE<input required type="number" min="1" value={phaseForm.sequence} onChange={e => setPhaseForm({ ...phaseForm, sequence: e.target.value })}/></label>
        <button className="submit-button" disabled={busy || !programId}>{busy ? "Saving…" : "Add phase"} <span>→</span></button>
      </form>
      <form onSubmit={e => void submit(e, `/academics/phases/${phaseId}/subjects`, { ...subjectForm, units: Number(subjectForm.units) }, () => { setSubjectForm({ code: "", title: "", units: "1", description: "" }); void refreshSubjects(); })}>
        <label>PHASE<select required value={phaseId} onChange={e => setPhaseId(e.target.value)}><option value="">Select phase</option>{phases.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
        <label>SUBJECT CODE<input required value={subjectForm.code} onChange={e => setSubjectForm({ ...subjectForm, code: e.target.value })} placeholder="e.g. OCS-101"/></label>
        <label>SUBJECT TITLE<input required value={subjectForm.title} onChange={e => setSubjectForm({ ...subjectForm, title: e.target.value })} placeholder="Leadership Fundamentals"/></label>
        <label>UNITS<input required type="number" min="1" value={subjectForm.units} onChange={e => setSubjectForm({ ...subjectForm, units: e.target.value })}/></label>
        <button className="submit-button" disabled={busy || !phaseId}>{busy ? "Saving…" : "Add subject"} <span>→</span></button>
      </form>
    </section>
  </main>;
}
