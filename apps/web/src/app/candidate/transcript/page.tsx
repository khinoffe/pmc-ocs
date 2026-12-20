"use client";

import { useEffect, useState } from "react";

const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";
type IssuedRecord = { id: string; transcriptNo: string; status: "ISSUED" | "REVOKED"; issuedAt: string; revokedAt: string | null; snapshot: Transcript };
type Transcript = {
  generatedAt: string;
  candidate: { robloxUsername: string | null; displayName: string; cadetNumber: string | null; courseCode: string | null; programCode: string | null };
  summary: { subjectsWithGrades: number; subjectsOnRecord: number; totalUnits: number; earnedUnits: number; overallPercentage: number | null; status: string };
  subjects: { code: string; title: string; units: number; phaseCode: string; phaseName: string; earned: number; possible: number; assessmentCount: number; percentage: number | null; assessments: { title: string; score: number; maxScore: number; percentage: number; updatedAt: string }[] }[];
  notice: string;
};

export default function CandidateTranscriptPage() {
  const [record, setRecord] = useState<Transcript | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [issued, setIssued] = useState<IssuedRecord[]>([]);
  const [transcriptNo, setTranscriptNo] = useState("");
  useEffect(() => {
    fetch(API + "/academics/me/transcript", { credentials: "include" })
      .then(async response => {
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.message ?? "Unable to retrieve academic record.");
        return data as Transcript;
      })
      .then(setRecord)
      .catch(reason => setError(reason instanceof Error ? reason.message : "Unable to retrieve academic record."))
      .finally(() => setLoading(false));
    fetch(API + "/academics/me/transcripts/issued", { credentials: "include" })
      .then(async response => { const data = await response.json().catch(() => []); if (!response.ok) throw new Error("Unable to retrieve issued transcript history."); return data as IssuedRecord[]; })
      .then(setIssued)
      .catch(reason => setError(reason instanceof Error ? reason.message : "Unable to retrieve issued transcript history."));
  }, []);
  return <main className="site-shell staff-page">
    <nav className="topbar"><a className="brand" href="/"><span className="brand-mark">OCS</span><span><strong>OFFICER CANDIDATE SCHOOL</strong><small>CADET SELF-SERVICE</small></span></a><div className="staff-nav"><a href="/candidate/cor">Certificate of Registration</a><a href="/candidate/exams">Examinations</a><a href="/candidate/graduation">Graduation</a><a href="/notifications">Notifications</a></div></nav>
    <section className="staff-heading"><div><div className="eyebrow"><span className="eyebrow-line"/> ACADEMIC SERVICES</div><h1>Academic<br/><em>Transcript.</em></h1><p className="hero-description">A consolidated view of recorded assessments, subject performance, and academic units.</p></div><div className="queue-count"><span>OVERALL PERFORMANCE</span><strong>{record?.summary.overallPercentage == null ? "—" : record.summary.overallPercentage + "%"}</strong><small>{record?.summary.status.replaceAll("_", " ") ?? "RECORD STATUS"}</small></div></section>
    {loading && <p className="form-subtitle">Retrieving your academic record…</p>}
    {error && <p className="form-error" role="alert">{error}</p>}
    {record && <>
      <section className="dashboard-grid" style={{marginBottom:24}}>
        <article className="dashboard-card"><span>CADET ID</span><strong>{record.candidate.cadetNumber ?? "Pending"}</strong></article>
        <article className="dashboard-card"><span>PROGRAM / COURSE</span><strong>{record.candidate.programCode ?? "—"} / {record.candidate.courseCode ?? "—"}</strong></article>
        <article className="dashboard-card"><span>SUBJECTS GRADED</span><strong>{record.summary.subjectsWithGrades} / {record.summary.subjectsOnRecord}</strong></article>
        <article className="dashboard-card"><span>UNITS EARNED</span><strong>{record.summary.earnedUnits} / {record.summary.totalUnits}</strong></article>
      </section>
      <section className="panel-card">
        <div className="panel-heading"><div><span className="eyebrow">OFFICIAL ACADEMIC RECORD</span><h2>{record.candidate.robloxUsername ?? record.candidate.displayName}</h2></div><button className="submit-button" onClick={() => window.print()}>Print / Save as PDF</button></div>
        {record.subjects.length === 0 ? <p className="form-subtitle">No subjects or grades have been recorded yet. Contact the Academics Department if this seems incorrect.</p> : <div style={{overflowX:"auto"}}><table className="data-table"><thead><tr><th>PHASE</th><th>SUBJECT</th><th>UNITS</th><th>ASSESSMENTS</th><th>SCORE</th><th>AVERAGE</th></tr></thead><tbody>{record.subjects.map(subject => <tr key={subject.code}><td>{subject.phaseCode}</td><td><strong>{subject.code}</strong><br/><small>{subject.title}</small></td><td>{subject.units}</td><td>{subject.assessmentCount}</td><td>{subject.assessmentCount ? subject.earned + " / " + subject.possible : "—"}</td><td>{subject.percentage == null ? "Pending" : subject.percentage + "%"}</td></tr>)}</tbody></table></div>}
        {transcriptNo && <p className="form-subtitle"><strong>Official transcript number:</strong> {transcriptNo}</p>}
        <p className="form-subtitle" style={{marginTop:20}}>{record.notice}</p>
        <p className="form-subtitle">Generated {new Date(record.generatedAt).toLocaleString()} · Results reflect grades recorded at the time of generation.</p>
      </section>
      <section className="personnel-panel" style={{marginTop:24}}><div className="personnel-panel-head"><div><span className="form-kicker">REGISTRAR-ISSUED DOCUMENTS</span><h2>Transcript history</h2></div></div>{issued.length===0?<p className="form-subtitle">No official transcript has been issued yet.</p>:issued.map(item=><article key={item.id} className="personnel-create" style={{marginTop:12}}><div style={{display:"flex",justifyContent:"space-between",gap:12,flexWrap:"wrap"}}><div><strong>{item.transcriptNo}</strong><p className="form-subtitle">Issued {new Date(item.issuedAt).toLocaleString()}</p></div><span className="status-pill">{item.status}</span></div><button className="secondary-button" disabled={item.status!=="ISSUED"} onClick={()=>{setRecord(item.snapshot);setTranscriptNo(item.transcriptNo);window.setTimeout(()=>window.print(),100);}}>Print issued snapshot / Save as PDF</button>{item.status==="REVOKED"&&<p className="form-subtitle">This transcript has been revoked and is no longer valid.</p>}</article>)}</section>
    </>}
    <footer><span>PMC OCS MANAGEMENT SYSTEM</span><span>ACADEMIC RECORDS</span><span>© {new Date().getFullYear()} OCS</span></footer>
  </main>;
}
