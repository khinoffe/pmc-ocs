"use client";
import { Icon } from "../../../components/icon";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { CatalogAssign } from "../../../components/catalog-assign";
import { apiGet, apiPost, apiRequest, formatApiError } from "../../../lib/api";

type Program = { id: string; code: string; name: string; description: string | null; _count: { phases: number } };
type Phase = { id: string; code: string; name: string; sequence: number; description: string | null; _count: { subjects: number } };
type Subject = { id: string; code: string; title: string; units: number; description: string | null; instructor: { id: string; displayName: string; robloxUsername: string | null } | null };

export default function AcademicsPage() {
  const [programs, setPrograms] = useState<Program[]>([]);
  const [phases, setPhases] = useState<Phase[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [programId, setProgramId] = useState("");
  const [phaseId, setPhaseId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [programForm, setProgramForm] = useState({ code: "", name: "", description: "" });
  const [phaseForm, setPhaseForm] = useState({ code: "", name: "", sequence: "1", description: "" });
  const [subjectForm, setSubjectForm] = useState({ code: "", title: "", units: "1", description: "" });

  const loadPrograms = useCallback(async () => {
    const rows = await apiGet<Program[]>("/academics/programs");
    setPrograms(rows);
    if (!programId && rows[0]) setProgramId(rows[0].id);
  }, [programId]);

  useEffect(() => { void loadPrograms().catch((e: unknown) => setError(formatApiError(e, "Unable to load programs."))); }, [loadPrograms]);

  useEffect(() => {
    if (!programId) { setPhases([]); setPhaseId(""); return; }
    let active = true;
    apiGet<Phase[]>(`/academics/programs/${programId}/phases`).then(rows => {
      if (!active) return;
      setPhases(rows);
      setPhaseId(current => rows.some(row => row.id === current) ? current : rows[0]?.id ?? "");
    }).catch((e: unknown) => { if (active) setError(formatApiError(e, "Unable to load phases.")); });
    return () => { active = false; };
  }, [programId]);

  useEffect(() => {
    if (!phaseId) { setSubjects([]); return; }
    let active = true;
    apiGet<Subject[]>(`/academics/phases/${phaseId}/subjects`).then(rows => { if (active) setSubjects(rows); })
      .catch((e: unknown) => { if (active) setError(formatApiError(e, "Unable to load subjects.")); });
    return () => { active = false; };
  }, [phaseId]);

  async function submit(event: FormEvent, path: string, body: unknown, reset: () => void) {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    try { await apiPost(path, body); reset(); await loadPrograms(); setNotice("Academic record saved."); }
    catch (e) { setError(formatApiError(e, "Unable to save academic record.")); }
    finally { setBusy(false); }
  }

  async function refreshPhases() {
    if (!programId) return;
    const rows = await apiGet<Phase[]>(`/academics/programs/${programId}/phases`);
    setPhases(rows); setPhaseId(rows[0]?.id ?? "");
  }
  async function refreshSubjects() {
    if (!phaseId) return;
    setSubjects(await apiGet<Subject[]>(`/academics/phases/${phaseId}/subjects`));
  }

  return <main className="site-shell staff-page">
    <section className="staff-heading"><div><div className="eyebrow"><span className="eyebrow-line" /> ACADEMIC ADMINISTRATION</div><h1>Academic<br/><em>programs.</em></h1><p className="hero-description">Organize OCS programs into training phases and subjects, then assign eligible instructors.</p></div><div className="queue-count"><span>ACTIVE PROGRAMS</span><strong>{programs.length.toString().padStart(2, "0")}</strong><small>Programs in the academic catalog</small></div></section>
    {error && <p className="form-error" role="alert">{error}</p>}{notice && <p className="form-success" role="status">{notice}</p>}
    <section className="personnel-panel">
      <div className="personnel-panel-head"><div><span className="form-kicker">ACADEMIC CATALOG</span><h2>Program structure</h2></div><select aria-label="Select academic program" value={programId} onChange={e => setProgramId(e.target.value)}><option value="">Select program</option>{programs.map(p => <option key={p.id} value={p.id}>{p.code} — {p.name}</option>)}</select></div>
      <div className="personnel-table-wrap"><table className="personnel-table"><thead><tr><th>PHASE</th><th>SEQUENCE</th><th>SUBJECTS</th></tr></thead><tbody>{phases.map(p => <tr key={p.id} onClick={() => setPhaseId(p.id)}><td><strong>{p.name}</strong><small>{p.code}</small></td><td>{p.sequence}</td><td>{p._count.subjects}</td></tr>)}</tbody></table></div>
      <div className="personnel-panel-head"><div><span className="form-kicker">SUBJECTS</span><h2>{phases.find(p => p.id === phaseId)?.name ?? "Select a phase"}</h2></div></div>
      <div className="personnel-table-wrap"><table className="personnel-table"><thead><tr><th>SUBJECT</th><th>UNITS</th><th>INSTRUCTOR</th></tr></thead><tbody>{subjects.map(s => <tr key={s.id}><td><strong>{s.title}</strong><small>{s.code}</small></td><td>{s.units}</td><td>{s.instructor ? s.instructor.displayName : "Unassigned"}</td></tr>)}</tbody></table></div>
    </section>
    <CatalogAssign programs={programs} api={apiRequest} onAssigned={() => { void refreshSubjects(); void loadPrograms(); }} />
    <section className="personnel-create">
      <div><span className="form-kicker">BUILD THE CURRICULUM</span><h2>Create academic records</h2><p className="form-subtitle">Create the program first, add its phases in sequence, then add subjects to each phase.</p></div>
      <form onSubmit={e => void submit(e, "/academics/programs", programForm, () => { setProgramForm({ code: "", name: "", description: "" }); })}>
        <label>PROGRAM CODE<input required maxLength={80} value={programForm.code} onChange={e => setProgramForm({ ...programForm, code: e.target.value })} placeholder="e.g. OCS-BASIC"/></label>
        <label>PROGRAM NAME<input required maxLength={160} value={programForm.name} onChange={e => setProgramForm({ ...programForm, name: e.target.value })} placeholder="Officer Candidate Basic Course"/></label>
        <label>DESCRIPTION<input value={programForm.description} onChange={e => setProgramForm({ ...programForm, description: e.target.value })} placeholder="Optional description"/></label>
        <button className="submit-button" disabled={busy}>{busy ? "Saving…" : "Create program"} <Icon name="arrow" /></button>
      </form>
      <form onSubmit={e => void submit(e, `/academics/programs/${programId}/phases`, { ...phaseForm, sequence: Number(phaseForm.sequence) }, () => { setPhaseForm({ code: "", name: "", sequence: "1", description: "" }); void refreshPhases(); })}>
        <label>PROGRAM<select required value={programId} onChange={e => setProgramId(e.target.value)}><option value="">Select program</option>{programs.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
        <label>PHASE CODE<input required value={phaseForm.code} onChange={e => setPhaseForm({ ...phaseForm, code: e.target.value })} placeholder="PHASE-01"/></label>
        <label>PHASE NAME<input required value={phaseForm.name} onChange={e => setPhaseForm({ ...phaseForm, name: e.target.value })} placeholder="Foundational Training"/></label>
        <label>SEQUENCE<input required type="number" min="1" value={phaseForm.sequence} onChange={e => setPhaseForm({ ...phaseForm, sequence: e.target.value })}/></label>
        <button className="submit-button" disabled={busy || !programId}>{busy ? "Saving…" : "Add phase"} <Icon name="arrow" /></button>
      </form>
      <form onSubmit={e => void submit(e, `/academics/phases/${phaseId}/subjects`, { ...subjectForm, units: Number(subjectForm.units) }, () => { setSubjectForm({ code: "", title: "", units: "1", description: "" }); void refreshSubjects(); })}>
        <label>PHASE<select required value={phaseId} onChange={e => setPhaseId(e.target.value)}><option value="">Select phase</option>{phases.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
        <label>SUBJECT CODE<input required value={subjectForm.code} onChange={e => setSubjectForm({ ...subjectForm, code: e.target.value })} placeholder="e.g. OCS-101"/></label>
        <label>SUBJECT TITLE<input required value={subjectForm.title} onChange={e => setSubjectForm({ ...subjectForm, title: e.target.value })} placeholder="Leadership Fundamentals"/></label>
        <label>UNITS<input required type="number" min="1" value={subjectForm.units} onChange={e => setSubjectForm({ ...subjectForm, units: e.target.value })}/></label>
        <button className="submit-button" disabled={busy || !phaseId}>{busy ? "Saving…" : "Add subject"} <Icon name="arrow" /></button>
      </form>
    </section>
  </main>;
}
