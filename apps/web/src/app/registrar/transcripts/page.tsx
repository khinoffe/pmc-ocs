"use client";

import { useCallback, useEffect, useState } from "react";

const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";
type Cadet = { id: string; cadetNumber: string; status: string; user: { id: string; displayName: string; robloxUsername: string | null }; application: { program: string; course: string } };
type Snapshot = { candidate: { robloxUsername: string | null; displayName: string; cadetNumber: string | null; programCode: string | null; courseCode: string | null }; summary: { subjectsWithGrades: number; subjectsOnRecord: number; totalUnits: number; earnedUnits: number; overallPercentage: number | null; status: string }; subjects: { code: string; title: string; units: number; phaseCode: string; earned: number; possible: number; assessmentCount: number; percentage: number | null }[]; notice: string };
type TranscriptRecord = { id: string; transcriptNo: string; status: "ISSUED" | "REVOKED"; issuedAt: string; revokedAt: string | null; snapshot: Snapshot };
async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(API + path, { ...init, credentials: "include", headers: { "Content-Type": "application/json", ...init?.headers } });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message ?? "The request could not be completed.");
  return data as T;
}

export default function RegistrarTranscriptsPage() {
  const [query, setQuery] = useState("");
  const [cadets, setCadets] = useState<Cadet[]>([]);
  const [selected, setSelected] = useState<Cadet | null>(null);
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [records, setRecords] = useState<TranscriptRecord[]>([]);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const search = useCallback(async (term: string) => {
    setBusy(true); setError("");
    try { setCadets(await request<Cadet[]>("/cadets" + (term.trim() ? "?q=" + encodeURIComponent(term.trim()) : ""))); }
    catch (e) { setError(e instanceof Error ? e.message : "Unable to load cadets."); }
    finally { setBusy(false); }
  }, []);
  useEffect(() => { void search(""); }, [search]);

  async function choose(cadet: Cadet) {
    setSelected(cadet); setSnapshot(null); setRecords([]); setError(""); setNotice(""); setBusy(true);
    try {
      const [current, issued] = await Promise.all([
        request<Snapshot>("/academics/candidates/" + cadet.user.id + "/transcript"),
        request<TranscriptRecord[]>("/academics/candidates/" + cadet.user.id + "/transcripts"),
      ]);
      setSnapshot(current); setRecords(issued);
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to load the transcript."); }
    finally { setBusy(false); }
  }

  async function issue() {
    if (!selected) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const issued = await request<TranscriptRecord & { snapshot: Snapshot }>("/academics/candidates/" + selected.user.id + "/transcript/issue", { method: "POST" });
      setRecords(old => [issued, ...old]); setNotice("Transcript issued: " + issued.transcriptNo);
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to issue transcript."); }
    finally { setBusy(false); }
  }

  async function revoke(record: TranscriptRecord) {
    if (reason.trim().length < 5) { setError("Enter a revocation reason of at least 5 characters."); return; }
    setBusy(true); setError(""); setNotice("");
    try {
      await request("/academics/transcripts/" + record.id + "/revoke", { method: "POST", body: JSON.stringify({ reason }) });
      setRecords(old => old.map(item => item.id === record.id ? { ...item, status: "REVOKED", revokedAt: new Date().toISOString() } : item));
      setReason(""); setNotice("Transcript " + record.transcriptNo + " has been revoked and the action was audit logged.");
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to revoke transcript."); }
    finally { setBusy(false); }
  }

  return <main className="site-shell staff-page">
    <nav className="topbar"><a className="brand" href="/"><span className="brand-mark">OCS</span><span><strong>OFFICER CANDIDATE SCHOOL</strong><small>REGISTRAR WORKSPACE</small></span></a><div className="staff-nav"><a href="/staff">Staff dashboard</a><a href="/notifications">Notifications</a></div></nav>
    <section className="staff-heading"><div><div className="eyebrow"><span className="eyebrow-line"/> ACADEMIC SERVICES / REGISTRAR</div><h1>Transcript<br/><em>management.</em></h1><p className="hero-description">Find a cadet, review the current academic record, issue a numbered snapshot, and revoke an invalid record with a documented reason.</p></div><div className="queue-count"><span>CADETS LOADED</span><strong>{cadets.length}</strong><small>Search the registered cadet directory</small></div></section>
    {error && <p className="form-error" role="alert">{error}</p>}{notice && <p className="form-success" role="status">{notice}</p>}
    <section className="personnel-panel">
      <div className="personnel-panel-head"><div><span className="form-kicker">CADET DIRECTORY</span><h2>Select a candidate</h2></div></div>
      <div style={{display:"flex",gap:10,margin:"18px 0",flexWrap:"wrap"}}><input aria-label="Search cadets" value={query} onChange={e=>setQuery(e.target.value)} onKeyDown={e=>{if(e.key==="Enter")void search(query)}} placeholder="Search cadet ID, Roblox username, or batch" style={{flex:"1 1 280px"}}/><button className="secondary-button" disabled={busy} onClick={()=>void search(query)}>Search</button></div>
      <div className="personnel-table-wrap"><table className="personnel-table"><thead><tr><th>CADET ID</th><th>ROBLOX USERNAME</th><th>PROGRAM / COURSE</th><th>STATUS</th><th>ACTION</th></tr></thead><tbody>{cadets.map(cadet=><tr key={cadet.id}><td>{cadet.cadetNumber}</td><td><strong>{cadet.user.robloxUsername ?? cadet.user.displayName}</strong></td><td>{cadet.application.program} / {cadet.application.course}</td><td>{cadet.status}</td><td><button className="secondary-button" onClick={()=>void choose(cadet)}>Review record →</button></td></tr>)}{cadets.length===0&&<tr><td colSpan={5}>No cadets found.</td></tr>}</tbody></table></div>
    </section>
    {selected&&<section className="personnel-panel" style={{marginTop:24}}>
      <div className="personnel-panel-head"><div><span className="form-kicker">SELECTED CADET · {selected.cadetNumber}</span><h2>{selected.user.robloxUsername ?? selected.user.displayName}</h2></div><button className="submit-button" style={{width:"auto"}} disabled={busy||!snapshot||snapshot.summary.status==="NO_GRADES_RECORDED"} onClick={()=>void issue()}>Issue transcript →</button></div>
      {busy&&!snapshot&&<p className="form-subtitle">Loading academic record…</p>}
      {snapshot&&<><div className="dashboard-grid" style={{marginBottom:22}}><article className="dashboard-card"><span>OVERALL PERFORMANCE</span><strong>{snapshot.summary.overallPercentage==null?"—":snapshot.summary.overallPercentage+"%"}</strong></article><article className="dashboard-card"><span>SUBJECTS GRADED</span><strong>{snapshot.summary.subjectsWithGrades}/{snapshot.summary.subjectsOnRecord}</strong></article><article className="dashboard-card"><span>UNITS EARNED</span><strong>{snapshot.summary.earnedUnits}/{snapshot.summary.totalUnits}</strong></article><article className="dashboard-card"><span>PROGRAM / COURSE</span><strong>{snapshot.candidate.programCode} / {snapshot.candidate.courseCode}</strong></article></div>
      <div className="personnel-table-wrap"><table className="personnel-table"><thead><tr><th>PHASE</th><th>SUBJECT</th><th>UNITS</th><th>ASSESSMENTS</th><th>POINTS</th><th>AVERAGE</th></tr></thead><tbody>{snapshot.subjects.map(subject=><tr key={subject.code}><td>{subject.phaseCode}</td><td><strong>{subject.code}</strong><small>{subject.title}</small></td><td>{subject.units}</td><td>{subject.assessmentCount}</td><td>{subject.earned}/{subject.possible}</td><td>{subject.percentage==null?"—":subject.percentage+"%"}</td></tr>)}</tbody></table></div></>}
      <div style={{marginTop:26}}><span className="form-kicker">ISSUED TRANSCRIPT REGISTER</span><h2 style={{fontFamily:"'Cormorant Garamond',serif",fontSize:30}}>Official record history</h2>
        {records.length===0?<p className="form-subtitle">No transcript has been issued for this cadet.</p>:records.map(record=><article key={record.id} className="personnel-create" style={{marginTop:12}}><div style={{display:"flex",justifyContent:"space-between",gap:12,flexWrap:"wrap"}}><div><strong>{record.transcriptNo}</strong><p className="form-subtitle">Issued {new Date(record.issuedAt).toLocaleString()} · {record.snapshot.summary.overallPercentage??"—"}% recorded performance</p></div><span className="status-pill">{record.status}</span></div>{record.status==="ISSUED"&&<div style={{display:"flex",gap:10,flexWrap:"wrap",alignItems:"center"}}><input value={reason} onChange={e=>setReason(e.target.value)} placeholder="Reason for revocation (required)" aria-label="Revocation reason" style={{flex:"1 1 250px"}}/><button className="secondary-button" disabled={busy} onClick={()=>void revoke(record)}>Revoke record</button></div>}{record.status==="REVOKED"&&<p className="form-subtitle">Revoked {record.revokedAt?new Date(record.revokedAt).toLocaleString():""} · See the audit log for the recorded reason.</p>}</article>)}
      </div>
    </section>}
    <footer><span>PMC OCS MANAGEMENT SYSTEM</span><span>REGISTRAR / ACADEMIC RECORDS</span><span>© {new Date().getFullYear()} OCS</span></footer>
  </main>;
}
