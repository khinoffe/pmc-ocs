"use client";

import { useEffect, useState } from "react";
import { BrandMarks } from "../../../components/brand";
import { downloadPdf, request } from "../../../lib/download";

type Phase = { id: string; code: string; name: string; subjectCount: number; units: number };
type Row = {
  id: string; enrollmentNumber: string; status: string;
  student: { displayName: string; robloxUsername: string | null; cadetRecord: { cadetNumber: string } | null };
  program: { code: string; name: string }; phases: Phase[];
  cor: { corNumber: string; status: string; issuedAt: string } | null;
};

export default function StaffCorPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [phases, setPhases] = useState<Record<string, string>>({});
  const [reasons, setReasons] = useState<Record<string, string>>({});

  const load = async () => setRows(await (await request("/degree/registrar/cor")).json());
  useEffect(() => {
    load().catch((cause: Error) => setError(cause.message)).finally(() => setReady(true));
  }, []);

  async function run(id: string, action: () => Promise<unknown>) {
    setBusy(id); setError("");
    try { await action(); await load(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Request failed."); }
    finally { setBusy(""); }
  }
  const post = (path: string, body: object) => request(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

  return (
    <main className="site-shell staff-page">
      <nav className="topbar"><a className="brand" href="/"><BrandMarks /><span><strong>OFFICER CANDIDATE SCHOOL</strong><small>REGISTRAR WORKSPACE</small></span></a><div className="staff-nav"><a href="/staff/degree-applications">Degree admissions</a><a href="/staff/degree-transcripts">Transcripts</a><a href="/verify">Verify a COR</a><a href="/">Public portal ↗</a></div></nav>
      <section className="page-head"><h1>Certificates of Registration</h1><p>Generate, download and revoke CORs for enrolled students.</p></section>
      {error && <p className="form-error" role="alert">{error}</p>}
      {!ready ? <p className="form-subtitle">Loading enrollments…</p> : rows.length === 0 ? <p className="form-subtitle">{error ? "Sign in with a registrar account." : "No enrollments yet. Approve a degree application first."}</p> : (
        <section className="application-queue">{rows.map((row) => {
          const usable = row.phases.filter((phase) => phase.subjectCount > 0);
          const selected = phases[row.id] ?? usable[0]?.id ?? "";
          const issued = row.cor?.status === "ISSUED";
          const blocker = !row.student.cadetRecord ? "No cadet record yet. Register this student as a cadet first."
            : !row.student.robloxUsername ? "No Roblox username on file."
            : usable.length === 0 ? "No training phase of this program has active subjects. Add subjects in Academics first." : "";
          return (
            <article className="application-review-card" key={row.id}>
              <div className="application-card-head"><div><span className="application-code">{row.enrollmentNumber}</span><h2>{row.student.displayName}</h2><p>{row.student.cadetRecord?.cadetNumber ?? "No cadet ID"} · {row.program.code}</p></div><span className="status-pill">{row.cor ? `COR ${row.cor.status}` : "NO COR"}</span></div>
              {row.cor && <p className="form-subtitle">{row.cor.corNumber} · {new Date(row.cor.issuedAt).toLocaleDateString()}</p>}
              {row.cor && <button className="secondary-button" disabled={busy === row.id} onClick={() => void run(row.id, () => downloadPdf(`/degree/registrar/cor/${row.id}/download`, `${row.cor!.corNumber}.pdf`))}>Download PDF</button>}
              {issued ? (
                <div className="review-actions"><div><label htmlFor={`reason-${row.id}`}>REVOCATION REASON</label><input id={`reason-${row.id}`} maxLength={500} value={reasons[row.id] ?? ""} onChange={(event) => setReasons({ ...reasons, [row.id]: event.target.value })} /></div>
                  <button className="secondary-button" disabled={busy === row.id || (reasons[row.id] ?? "").trim().length < 3} onClick={() => { if (window.confirm(`Revoke ${row.cor!.corNumber}?`)) void run(row.id, () => post(`/degree/registrar/cor/${row.id}/revoke`, { reason: reasons[row.id] })); }}>Revoke COR</button></div>
              ) : blocker ? <p className="form-subtitle">{blocker}</p> : (
                <div className="review-actions"><div><label htmlFor={`phase-${row.id}`}>TRAINING PHASE</label><select id={`phase-${row.id}`} value={selected} onChange={(event) => setPhases({ ...phases, [row.id]: event.target.value })}>{usable.map((phase) => <option key={phase.id} value={phase.id}>{phase.code} · {phase.name} ({phase.subjectCount} subjects, {phase.units} units)</option>)}</select></div>
                  <button className="submit-button" disabled={busy === row.id} onClick={() => void run(row.id, () => post(`/degree/registrar/cor/${row.id}`, { phaseId: selected }))}>{row.cor ? "Reissue COR" : "Generate COR"} <span>→</span></button></div>
              )}
            </article>
          );
        })}</section>
      )}
      <footer><span>PMC OCS MANAGEMENT SYSTEM</span><span>UNOFFICIAL ROBLOX ROLEPLAY COMMUNITY PLATFORM</span><span>© {new Date().getFullYear()} OCS</span></footer>
    </main>
  );
}
