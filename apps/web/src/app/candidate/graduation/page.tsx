"use client";

import { useEffect, useState } from "react";
const API=process.env.NEXT_PUBLIC_API_URL??"http://localhost:4000/api/v1";
type RecordData={cadetNumber:string;status:string;user:{robloxUsername:string|null;displayName:string};application:{course:string;program:string};batch:{name:string}|null;completionClearances:{area:string;status:string;notes:string;reviewedAt:string}[];graduationRecord:{graduationNo:string;graduationDate:string;courseCode:string;programCode:string;batchSnapshot:string|null;honors:string|null;status:string;commissioning:{commissioningNo:string;rankName:string;unitName:string;positionName:string;commissionedAt:string}|null}|null};
export default function CandidateGraduationPage(){
 const [record,setRecord]=useState<RecordData|null>(null);const [error,setError]=useState("");const [loading,setLoading]=useState(true);
 useEffect(()=>{fetch(API+"/graduation/me",{credentials:"include"}).then(async r=>{const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.message??"Unable to retrieve graduation record.");return d as RecordData;}).then(setRecord).catch(e=>setError(e instanceof Error?e.message:"Unable to retrieve record.")).finally(()=>setLoading(false));},[]);
 return <main className="site-shell staff-page">
  <nav className="topbar"><a className="brand" href="/"><span className="brand-mark">OCS</span><span><strong>OFFICER CANDIDATE SCHOOL</strong><small>CADET SELF-SERVICE</small></span></a><div className="staff-nav"><a href="/candidate/transcript">Transcript</a><a href="/candidate/attendance">Attendance</a><a href="/candidate/alumni">Alumni</a><a href="/notifications">Notifications</a></div></nav>
  <section className="staff-heading"><div><div className="eyebrow"><span className="eyebrow-line"/> ACADEMIC SERVICES</div><h1>Graduation &<br/><em>commissioning.</em></h1><p className="hero-description">View your completion clearance status and official graduation or commissioning records.</p></div><div className="queue-count"><span>CADET STATUS</span><strong>{record?.status??"—"}</strong><small>{record?.cadetNumber??"Cadet record"}</small></div></section>
  {loading&&<p className="form-subtitle">Loading your record…</p>}{error&&<p className="form-error" role="alert">{error}</p>}
  {record&&<>
   <section className="personnel-panel"><div className="personnel-panel-head"><div><span className="form-kicker">COMPLETION CLEARANCES</span><h2>{record.user.robloxUsername??record.user.displayName}</h2></div><span>{record.cadetNumber}</span></div>
    {["ACADEMIC","ATTENDANCE","DISCIPLINE","LOGISTICS","ADMINISTRATIVE"].map(a=>{const c=record.completionClearances.find(x=>x.area===a);return <article key={a} className="dashboard-card" style={{margin:"10px 0"}}><span>{a.replaceAll("_"," ")}</span><strong>{c?.status??"PENDING"}</strong>{c&&<small>{c.notes}</small>}</article>})}
   </section>
   <section className="panel-card" style={{marginTop:24}}><div className="panel-heading"><div><span className="eyebrow">OFFICIAL GRADUATION RECORD</span><h2>{record.graduationRecord?.graduationNo??"Not yet issued"}</h2></div>{record.graduationRecord&&<button className="submit-button" onClick={()=>window.print()}>Print / Save as PDF</button>}</div>
    {record.graduationRecord?<><p><strong>{record.graduationRecord.programCode} / {record.graduationRecord.courseCode}</strong></p><p className="form-subtitle">Graduated {new Date(record.graduationRecord.graduationDate).toLocaleDateString()} · {record.graduationRecord.batchSnapshot??"No batch recorded"} · {record.graduationRecord.status}</p>{record.graduationRecord.honors&&<p>Distinction: {record.graduationRecord.honors}</p>}</>:<p className="form-subtitle">Your graduation record will appear here after all required clearances are approved and the registrar issues the record.</p>}
   </section>
   <section className="panel-card" style={{marginTop:24}}><div className="panel-heading"><div><span className="eyebrow">COMMISSIONING RECORD</span><h2>{record.graduationRecord?.commissioning?.commissioningNo??"Not yet issued"}</h2></div>{record.graduationRecord?.commissioning&&<button className="submit-button" onClick={()=>window.print()}>Print / Save as PDF</button>}</div>
    {record.graduationRecord?.commissioning?<><p><strong>{record.graduationRecord.commissioning.rankName}</strong> · {record.graduationRecord.commissioning.positionName}</p><p className="form-subtitle">{record.graduationRecord.commissioning.unitName} · {new Date(record.graduationRecord.commissioning.commissionedAt).toLocaleDateString()}</p></>:<p className="form-subtitle">Commissioning is a separate process and will appear here once approved.</p>}
   </section>
  </>}
  <footer><span>PMC OCS MANAGEMENT SYSTEM</span><span>GRADUATION RECORDS</span><span>© {new Date().getFullYear()} OCS</span></footer>
 </main>;
}
