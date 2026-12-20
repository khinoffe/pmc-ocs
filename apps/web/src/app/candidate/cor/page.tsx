"use client";

import { useEffect, useMemo, useState } from "react";

const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";
type Subject = { code: string; title: string; units: number };
type Certificate = {
  certificateNo: string; verificationCode: string; courseCode: string; programCode: string;
  phaseCode: string; phaseName: string; batchName: string | null; subjects: Subject[];
  totalUnits: number; issuedAt: string; status: string;
  cadet: { cadetNumber: string; robloxUsername: string; age: number; rank: string; unit: string; position: string; admittedAt: string };
};
const code39: Record<string,string> = {
  "0":"nnnwwnwnn","1":"wnnwnnnnw","2":"nnwwnnnnw","3":"wnwwnnnnn","4":"nnnwwnnnw",
  "5":"wnnwwnnnn","6":"nnwwwnnnn","7":"nnnwnnwnw","8":"wnnwnnwnn","9":"nnwwnnwnn",
  "A":"wnnnnwnnw","B":"nnwnnwnnw","C":"wnwnnwnnn","D":"nnnnwwnnw","E":"wnnnwwnnn",
  "F":"nnwnwwnnn","G":"nnnnnwwnw","H":"wnnnnwwnn","I":"nnwnnwwnn","J":"nnnnwwwnn",
  "K":"wnnnnnnww","L":"nnwnnnnww","M":"wnwnnnnwn","N":"nnnnwnnww","O":"wnnnwnnwn",
  "P":"nnwnwnnwn","Q":"nnnnnnwww","R":"wnnnnnwwn","S":"nnwnnnwwn","T":"nnnnwnwwn",
  "U":"wwnnnnnnw","V":"nwwnnnnnw","W":"wwwnnnnnn","X":"nwnnwnnnw","Y":"wwnnwnnnn",
  "Z":"nwwnwnnnn","-":"nwnnnnwnw","*":"nwnnwnwnn"
};
function Barcode({ value }: { value: string }) {
  const bars = useMemo(() => {
    const chars = ("*" + value.toUpperCase() + "*").split("");
    let x = 0; const rects: {x:number;width:number}[] = [];
    chars.forEach((char, ci) => {
      const pattern = code39[char] ?? "nnnwwnwnn";
      pattern.split("").forEach((part, i) => {
        const width = part === "w" ? 3 : 1;
        if (i % 2 === 0) rects.push({x,width});
        x += width;
      });
      if (ci < chars.length - 1) x += 1;
    });
    return { rects, width: x };
  }, [value]);
  return <svg role="img" aria-label={`Code 39 barcode for ${value}`} viewBox={`0 0 ${bars.width} 64`} width="100%" height="72" preserveAspectRatio="none">
    <rect width={bars.width} height="64" fill="white"/>
    {bars.rects.map((r,i)=><rect key={i} x={r.x} y="2" width={r.width} height="54" fill="#171512"/>)}
  </svg>;
}

export default function CandidateCorPage() {
  const [cor,setCor] = useState<Certificate|null>(null);
  const [error,setError] = useState("");
  const [loading,setLoading] = useState(true);
  useEffect(() => {
    fetch(API + "/cadets/me/cor", { credentials: "include" })
      .then(async r => { const d = await r.json().catch(()=>({})); if(!r.ok) throw new Error(d.message ?? "Unable to load your COR."); return d as Certificate; })
      .then(setCor).catch(e=>setError(e instanceof Error?e.message:"Unable to load your COR."))
      .finally(()=>setLoading(false));
  }, []);
  const verifyUrl = typeof window !== "undefined" && cor ? `${window.location.origin}/cor/verify/${cor.verificationCode}` : "";
  return <main className="site-shell staff-page cor-page">
    <nav className="topbar no-print"><a className="brand" href="/"><span className="brand-mark">OCS</span><span><strong>OFFICER CANDIDATE SCHOOL</strong><small>CADET SELF-SERVICE</small></span></a><div className="staff-nav"><a href="/">Public portal</a><a href="/notifications">Notifications</a></div></nav>
    <section className="staff-heading no-print"><div><div className="eyebrow"><span className="eyebrow-line"/> REGISTRAR SERVICES</div><h1>Certificate of<br/><em>Registration.</em></h1><p className="hero-description">Your official enrollment record. Keep a copy for your records and use the barcode to verify its authenticity.</p></div><div className="queue-count"><span>DOCUMENT STATUS</span><strong>{cor?.status ?? "—"}</strong><small>Issued by PMC OCS Registrar</small></div></section>
    {loading && <p className="form-subtitle no-print">Retrieving your official registration record…</p>}
    {error && <p className="form-error no-print" role="alert">{error}</p>}
    {cor && <article className="cor-sheet">
      <header className="cor-header">
        <img src="/assets/ocs-crest.webp" alt="Officer Candidate School crest"/>
        <div><p>PHILIPPINE MARINE CORPS · ROLEPLAY ACADEMY</p><h1>OFFICER CANDIDATE SCHOOL</h1><h2>CERTIFICATE OF REGISTRATION</h2><small>OFFICIAL CADET ENROLLMENT RECORD</small></div>
        <img src="/assets/pmc-seal.webp" alt="Philippine Marine Corps seal"/>
      </header>
      <div className="cor-meta"><span>Certificate No. <strong>{cor.certificateNo}</strong></span><span>Issued: <strong>{new Date(cor.issuedAt).toLocaleDateString()}</strong></span></div>
      <section className="cor-section"><h3>CADET INFORMATION</h3><div className="cor-grid">
        <div><small>CADET ID</small><strong>{cor.cadet.cadetNumber}</strong></div>
        <div><small>ROBLOX USERNAME</small><strong>{cor.cadet.robloxUsername}</strong></div>
        <div><small>AGE</small><strong>{cor.cadet.age}</strong></div>
        <div><small>RANK</small><strong>{cor.cadet.rank}</strong></div>
        <div><small>UNIT / DIVISION</small><strong>{cor.cadet.unit}</strong></div>
        <div><small>POSITION</small><strong>{cor.cadet.position}</strong></div>
      </div></section>
      <section className="cor-section"><h3>ACADEMIC REGISTRATION</h3><div className="cor-grid">
        <div><small>PROGRAM</small><strong>{cor.programCode}</strong></div>
        <div><small>COURSE</small><strong>{cor.courseCode}</strong></div>
        <div><small>TRAINING PHASE</small><strong>{cor.phaseCode} · {cor.phaseName}</strong></div>
        <div><small>CADET BATCH</small><strong>{cor.batchName ?? "Not assigned"}</strong></div>
        <div><small>DATE ENROLLED</small><strong>{new Date(cor.cadet.admittedAt).toLocaleDateString()}</strong></div>
        <div><small>ACADEMIC LOAD</small><strong>{cor.totalUnits} TOTAL UNITS</strong></div>
      </div></section>
      <section className="cor-section"><h3>REGISTERED SUBJECTS</h3><table className="cor-table"><thead><tr><th>NO.</th><th>SUBJECT CODE</th><th>SUBJECT TITLE</th><th>UNITS</th></tr></thead><tbody>
        {cor.subjects.length ? cor.subjects.map((s,i)=><tr key={s.code}><td>{i+1}</td><td>{s.code}</td><td>{s.title}</td><td>{s.units}</td></tr>) : <tr><td colSpan={4}>No subjects were configured for this phase at the time of enrollment. Contact the Registrar for an updated COR.</td></tr>}
      </tbody><tfoot><tr><td colSpan={3}>TOTAL ACADEMIC UNITS</td><td>{cor.totalUnits}</td></tr></tfoot></table></section>
      <footer className="cor-footer"><div className="cor-barcode"><Barcode value={cor.verificationCode}/><strong>{cor.verificationCode}</strong><small>SCAN OR ENTER CODE AT THE VERIFICATION PORTAL</small></div><div className="cor-verification"><strong>OFFICIAL DIGITAL RECORD</strong><span>Certificate status: {cor.status}</span><span>Verification code: {cor.verificationCode}</span><span>{verifyUrl}</span></div></footer>
      <p className="cor-disclaimer">This digitally issued Certificate of Registration is valid only while its verification status is ISSUED. Any alteration invalidates this document. PMC OCS is a fictional Roblox roleplay academy.</p>
      <div className="no-print cor-actions"><button className="submit-button" onClick={()=>window.print()}>Print / Save as PDF ↓</button><a className="submit-button secondary-button" href={verifyUrl} target="_blank" rel="noreferrer">Verify certificate ↗</a></div>
    </article>}
    <footer className="no-print"><span>PMC OCS MANAGEMENT SYSTEM</span><span>OFFICIAL CADET RECORD</span><span>© {new Date().getFullYear()} OCS</span></footer>
    <style jsx global>{`
      .cor-sheet{max-width:900px;margin:30px auto 60px;padding:42px;background:#fffdf8;color:#24201c;border:1px solid #d9cfbd;box-shadow:0 18px 60px #211b1420}
      .cor-header{display:grid;grid-template-columns:100px 1fr 100px;align-items:center;gap:18px;text-align:center;border-bottom:3px double #8b6c2e;padding-bottom:24px}
      .cor-header img{width:90px;height:90px;object-fit:contain}.cor-header p{font-size:10px;letter-spacing:2px;color:#7a1722;margin:0 0 8px}.cor-header h1{font:700 21px Georgia,serif;margin:0;color:#64121d}.cor-header h2{font:700 17px Georgia,serif;letter-spacing:1px;margin:8px 0}.cor-header small{font-size:9px;letter-spacing:2px}
      .cor-meta{display:flex;justify-content:space-between;padding:16px 0;border-bottom:1px solid #d9cfbd;font-size:11px}.cor-section{margin-top:24px}.cor-section h3{font-size:11px;letter-spacing:1.7px;color:#741923;border-bottom:1px solid #b99b60;padding-bottom:8px}
      .cor-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:18px 24px;padding:12px 0}.cor-grid div{display:flex;flex-direction:column;gap:5px}.cor-grid small{font-size:9px;letter-spacing:1px;color:#776d60}.cor-grid strong{font-size:13px}
      .cor-table{width:100%;border-collapse:collapse;font-size:11px}.cor-table th{background:#681520;color:#fff;text-align:left;font-size:9px;letter-spacing:1px}.cor-table th,.cor-table td{padding:10px;border:1px solid #d9cfbd}.cor-table tfoot{font-weight:bold;background:#f1eadc}
      .cor-footer{display:grid;grid-template-columns:1fr 1fr;gap:35px;align-items:center;margin-top:32px;border-top:1px solid #d9cfbd;padding-top:20px}.cor-barcode{text-align:center}.cor-barcode strong,.cor-barcode small{display:block;letter-spacing:2px;font-size:10px;margin-top:5px}.cor-barcode small{font-size:8px;letter-spacing:1px}.cor-verification{display:flex;flex-direction:column;gap:7px;font-size:9px;overflow-wrap:anywhere}.cor-verification strong{color:#741923;letter-spacing:1px}
      .cor-disclaimer{font-size:9px;color:#746b60;line-height:1.6;margin-top:24px}.cor-actions{display:flex;gap:12px;margin-top:24px}.secondary-button{background:#f1eadc!important;color:#64121d!important;border:1px solid #cdbb99!important}
      @media(max-width:640px){.cor-sheet{padding:18px;margin:18px 0}.cor-header{grid-template-columns:55px 1fr 55px;gap:7px}.cor-header img{width:54px;height:54px}.cor-header h1{font-size:14px}.cor-header h2{font-size:12px}.cor-header p{font-size:7px}.cor-grid{grid-template-columns:repeat(2,1fr)}.cor-footer{grid-template-columns:1fr}.cor-table{font-size:9px}.cor-table th,.cor-table td{padding:6px}}
      @media print{@page{size:A4 portrait;margin:12mm}body{background:#fff!important}.no-print,.topbar,.staff-heading,footer:not(.cor-footer){display:none!important}.cor-sheet{max-width:none;margin:0;padding:0;border:0;box-shadow:none}.cor-header{break-inside:avoid}.cor-section{break-inside:avoid}.cor-table{break-inside:auto}.cor-table tr{break-inside:avoid}}
    `}</style>
  </main>;
}
