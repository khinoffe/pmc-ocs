"use client";

import { useEffect, useMemo, useState } from "react";

const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";
type Cor = {
  corNumber: string; verificationCode: string; issuedAt: string; status: string;
  programCode: string; programName: string; phaseCode: string; phaseName: string; totalUnits: number;
  subjects: { id: string; subjectCode: string; title: string; units: number }[];
  cadet: { cadetNumber: string; robloxUsername: string; age: number; rank: string; unit: string; position: string; course: string; program: string; batch: string; admittedAt: string };
};
async function api<T>(path: string): Promise<T> {
  const response = await fetch(API + path, { credentials: "include" });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message ?? "Unable to load your COR.");
  return data as T;
}

const CODE39: Record<string, string> = {
  "0":"nnnwwnwnn","1":"wnnwnnnnw","2":"nnwwnnnnw","3":"wnwwnnnnn","4":"nnnwwnnnw",
  "5":"wnnwwnnnn","6":"nnwwwnnnn","7":"nnnwnnwnw","8":"wnnwnnwnn","9":"nnwwnnwnn",
  "A":"wnnnnwnnw","B":"nnwnnwnnw","C":"wnwnnwnnn","D":"nnnnwwnnw","E":"wnnnwwnnn",
  "F":"nnwnwwnnn","G":"nnnnnwwnw","H":"wnnnnwwnn","I":"nnwnnwwnn","J":"nnnnwwwnn",
  "K":"wnnnnnnww","L":"nnwnnnnww","M":"wnwnnnnwn","N":"nnnnwnnww","O":"wnnnwnnwn",
  "P":"nnwnwnnwn","Q":"nnnnnnwwn","R":"wnnnnnwwn","S":"nnwnnnwwn","T":"nnnnwnwwn",
  "U":"wwnnnnnnw","V":"nwwnnnnnw","W":"wwwnnnnnn","X":"nwnnwnnnw","Y":"wwnnwnnnn",
  "Z":"nwwnwnnnn","-":"nwnnnnwnw",".":"wwnnnnwnn"," ":"nwwnnnwnn","$":"nwnwnwnnn",
  "/":"nwnwnnnwn","+":"nwnnnwnwn","%":"nnnwnwnwn"
};
function Barcode({ value }: { value: string }) {
  const bars = useMemo(() => {
    const source = "*" + value.toUpperCase() + "*";
    let x = 8;
    const rects: { x: number; width: number }[] = [];
    for (const char of source) {
      const pattern = CODE39[char];
      if (!pattern) continue;
      [...pattern].forEach((width, index) => {
        const w = width === "w" ? 3 : 1;
        if (index % 2 === 0) rects.push({ x, width: w });
        x += w;
      });
      x += 1;
    }
    return { rects, width: x + 8 };
  }, [value]);
  return <svg role="img" aria-label={"Code 39 barcode " + value} viewBox={`0 0 ${bars.width} 58`} className="cor-barcode">
    {bars.rects.map((bar, i) => <rect key={i} x={bar.x} y="0" width={bar.width} height="42" fill="#171717" />)}
    <text x={bars.width / 2} y="54" textAnchor="middle" fontSize="7" letterSpacing="1">{value}</text>
  </svg>;
}

export default function CandidateCorPage() {
  const [cor, setCor] = useState<Cor | null>(null);
  const [error, setError] = useState("");
  useEffect(() => { let live = true; api<Cor>("/cors/mine").then(data => { if (live) setCor(data); }).catch(e => { if (live) setError(e instanceof Error ? e.message : "Unable to load COR."); }); return () => { live = false; }; }, []);
  if (error) return <main className="site-shell staff-page"><nav className="topbar"><a className="brand" href="/"><span className="brand-mark">OCS</span><span><strong>OFFICER CANDIDATE SCHOOL</strong><small>CADET PORTAL</small></span></a></nav><section className="personnel-panel"><h1>Certificate of Registration</h1><p className="form-error">{error}</p><a className="submit-button" href="/">Return to portal</a></section></main>;
  if (!cor) return <main className="site-shell staff-page"><section className="personnel-panel"><p className="form-subtitle">Loading your Certificate of Registration…</p></section></main>;
  const verifyUrl = typeof window !== "undefined" ? window.location.origin + "/verify-cor/" + cor.verificationCode : "";
  return <main className="site-shell staff-page cor-page">
    <nav className="topbar no-print"><a className="brand" href="/"><span className="brand-mark">OCS</span><span><strong>OFFICER CANDIDATE SCHOOL</strong><small>CADET SELF-SERVICE</small></span></a><div className="staff-nav"><a href="/candidate/exams">Examinations</a><a href="/notifications">Notifications</a><button className="submit-button" onClick={() => window.print()}>Download / Print COR ↓</button></div></nav>
    <div className="cor-toolbar no-print"><div><span className="eyebrow">OFFICIAL ACADEMIC RECORD</span><h1>Your Certificate of<br/><em>Registration.</em></h1><p className="hero-description">Your enrollment is complete. This is your currently issued COR. Use the print option to save a PDF copy.</p></div><div className="queue-count"><span>DOCUMENT STATUS</span><strong>ISSUED</strong><small>{cor.corNumber}</small></div></div>
    <article className="cor-sheet">
      <header className="cor-header">
        <img src="/assets/pmc-seal.webp" alt="Philippine Marine Corps seal" />
        <div className="cor-heading"><span>REPUBLIC OF THE PHILIPPINES · ROLEPLAY ACADEMY</span><h2>PHILIPPINE MARINE CORPS</h2><h3>OFFICER CANDIDATE SCHOOL</h3><p>CERTIFICATE OF REGISTRATION</p></div>
        <img src="/assets/ocs-crest.webp" alt="Officer Candidate School crest" />
      </header>
      <div className="cor-meta"><span><b>COR NO.</b>{cor.corNumber}</span><span><b>ISSUED</b>{new Date(cor.issuedAt).toLocaleDateString()}</span><span><b>STATUS</b>{cor.status}</span></div>
      <section className="cor-section"><h3>CADET INFORMATION</h3><div className="cor-fields">
        <div><small>CADET NAME / ROBLOX USERNAME</small><strong>{cor.cadet.robloxUsername}</strong></div>
        <div><small>CADET IDENTIFICATION NUMBER</small><strong>{cor.cadet.cadetNumber}</strong></div>
        <div><small>RANK</small><strong>{cor.cadet.rank}</strong></div>
        <div><small>AGE</small><strong>{cor.cadet.age}</strong></div>
        <div><small>UNIT / DIVISION</small><strong>{cor.cadet.unit}</strong></div>
        <div><small>POSITION</small><strong>{cor.cadet.position}</strong></div>
        <div><small>COURSE</small><strong>{cor.cadet.course}</strong></div>
        <div><small>PROGRAM</small><strong>{cor.programCode} — {cor.programName}</strong></div>
        <div><small>TRAINING PHASE</small><strong>{cor.phaseCode} — {cor.phaseName}</strong></div>
        <div><small>CADET BATCH</small><strong>{cor.cadet.batch}</strong></div>
        <div><small>DATE ENROLLED</small><strong>{new Date(cor.cadet.admittedAt).toLocaleDateString()}</strong></div>
      </div></section>
      <section className="cor-section"><h3>REGISTERED SUBJECTS</h3><table className="cor-subjects"><thead><tr><th>NO.</th><th>SUBJECT CODE</th><th>SUBJECT TITLE</th><th>UNITS</th></tr></thead><tbody>{cor.subjects.map((subject,index)=><tr key={subject.id}><td>{index+1}</td><td>{subject.subjectCode}</td><td>{subject.title}</td><td>{subject.units}</td></tr>)}</tbody><tfoot><tr><td colSpan={3}>TOTAL ACADEMIC UNITS</td><td>{cor.totalUnits}</td></tr></tfoot></table></section>
      <section className="cor-bottom"><div className="cor-barcode-wrap"><Barcode value={cor.verificationCode}/><small>SCAN BARCODE TO VERIFY THIS CERTIFICATE</small><span>{verifyUrl}</span></div><div className="cor-remarks"><b>REGISTRATION CERTIFICATION</b><p>This certifies that the cadet identified above is officially enrolled in the listed PMC Officer Candidate School program and training phase as of the issuance date.</p><p className="cor-signature">OFFICE OF THE REGISTRAR</p><small>PMC · OFFICER CANDIDATE SCHOOL</small></div></section>
      <footer className="cor-footer"><span>OFFICIAL DIGITAL RECORD · {cor.corNumber}</span><span>VERIFY: {cor.verificationCode}</span><span>UNOFFICIAL ROBLOX ROLEPLAY COMMUNITY PLATFORM</span></footer>
    </article>
    <p className="cor-disclaimer no-print">This document is issued digitally by the PMC OCS roleplay platform. Barcode verification checks the live issuance record.</p>
  </main>;
}
