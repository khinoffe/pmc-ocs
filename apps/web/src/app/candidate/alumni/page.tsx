"use client";
import { PortalNav } from "../../../components/portal-nav";
import { useEffect, useState } from "react";
import { BrandMarks } from "../../../components/brand";
const API=process.env.NEXT_PUBLIC_API_URL??"http://localhost:4000/api/v1";
type Alumni={alumniNumber:string;status:"ACTIVE"|"INACTIVE";currentRank:string|null;currentUnit:string|null;currentPosition:string|null;bio:string|null;activatedAt:string;cadet:{cadetNumber:string;commissioningRecord:{commissioningNo:string;rankName:string;unitName:string;positionName:string;commissionedAt:string}|null;application:{course:string;program:string};batch:{name:string}|null;graduationRecord:{graduationNo:string;graduationDate:string;honors:string|null}|null}};
export default function CandidateAlumniPage(){
 const [record,setRecord]=useState<Alumni|null>(null);const [error,setError]=useState("");const [loading,setLoading]=useState(true);
 useEffect(()=>{fetch(API+"/alumni/me",{credentials:"include"}).then(async r=>{const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.message??"No alumni record found.");return d as Alumni;}).then(setRecord).catch(e=>setError(e instanceof Error?e.message:"Unable to load alumni profile.")).finally(()=>setLoading(false));},[]);
 return <main className="site-shell staff-page">
  <nav className="topbar"><a className="brand" href="/"><BrandMarks /><span><strong>OFFICER CANDIDATE SCHOOL</strong><small>ALUMNI SELF-SERVICE</small></span></a><PortalNav area="candidate" /></nav>
  <section className="staff-heading"><div><div className="eyebrow"><span className="eyebrow-line"/> POST-GRADUATION SERVICES</div><h1>Alumni<br/><em>profile.</em></h1><p className="hero-description">Review your official PMC OCS alumni registration and commissioning history.</p></div><div className="queue-count"><span>ALUMNI STATUS</span><strong>{record?.status??"—"}</strong><small>{record?.alumniNumber??"Not registered"}</small></div></section>
  {loading&&<p className="form-subtitle">Loading alumni profile…</p>}{error&&<p className="form-error" role="alert">{error}</p>}
  {record&&<><section className="personnel-panel"><span className="form-kicker">ALUMNI IDENTIFICATION</span><h2>{record.alumniNumber}</h2><p className="form-subtitle">{record.cadet.cadetNumber} · {record.cadet.application.program} / {record.cadet.application.course} · {record.cadet.batch?.name??"Batch not recorded"}</p><p>Registered {new Date(record.activatedAt).toLocaleDateString()}</p></section>
  <section className="personnel-panel" style={{marginTop:20}}><span className="form-kicker">COMMISSIONING DETAILS</span><h2>{record.cadet.commissioningRecord?.rankName??record.currentRank??"No rank recorded"}</h2><p>{record.cadet.commissioningRecord?.positionName??record.currentPosition??"Position not recorded"} · {record.cadet.commissioningRecord?.unitName??record.currentUnit??"Unit not recorded"}</p><p className="form-subtitle">{record.cadet.commissioningRecord?record.cadet.commissioningRecord.commissioningNo+" · "+new Date(record.cadet.commissioningRecord.commissionedAt).toLocaleDateString():"No commissioning record is associated with this alumni profile."}</p></section>
  <section className="personnel-panel" style={{marginTop:20}}><span className="form-kicker">GRADUATION HISTORY</span><h2>{record.cadet.graduationRecord?.graduationNo??"Graduation record unavailable"}</h2><p>{record.cadet.graduationRecord?new Date(record.cadet.graduationRecord.graduationDate).toLocaleDateString():"—"} · {record.cadet.graduationRecord?.honors??"No honors recorded"}</p>{record.bio&&<p>{record.bio}</p>}</section></>}
  <footer><span>PMC OCS MANAGEMENT SYSTEM</span><span>ALUMNI SERVICES</span><span>© {new Date().getFullYear()} OCS</span></footer>
 </main>;
}
