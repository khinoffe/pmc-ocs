"use client";

import { useCallback, useEffect, useState } from "react";

const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";
const areas = ["ACADEMIC", "ATTENDANCE", "DISCIPLINE", "LOGISTICS", "ADMINISTRATIVE"] as const;
type Clearance = { id:string; area:string; status:string; notes:string; reviewedAt:string; reviewedBy?:{displayName:string} };
type Cadet = { id:string; cadetNumber:string; status:string; user:{id:string;displayName:string;robloxUsername:string|null}; batch:{name:string}|null; application:{course:string;program:string}; completionClearances:Clearance[]; graduationRecord:{id:string;graduationNo:string;graduationDate:string;status:string;honors:string|null;commissioning:{commissioningNo:string;rankName:string;unitName:string;positionName:string;commissionedAt:string}|null}|null };

async function api<T>(path:string, init?:RequestInit):Promise<T>{
 const response=await fetch(API+path,{...init,credentials:"include",headers:{"Content-Type":"application/json",...init?.headers}});
 const data=await response.json().catch(()=>({}));
 if(!response.ok) throw new Error(data.message??"Request failed.");
 return data as T;
}

export default function GraduationManagementPage(){
 const [rows,setRows]=useState<Cadet[]>([]);
 const [selectedId,setSelectedId]=useState("");
 const [query,setQuery]=useState("");
 const [area,setArea]=useState<(typeof areas)[number]>("ACADEMIC");
 const [clearanceStatus,setClearanceStatus]=useState("CLEARED");
 const [notes,setNotes]=useState("");
 const [graduationDate,setGraduationDate]=useState("");
 const [honors,setHonors]=useState("");
 const [rankName,setRankName]=useState("Second Lieutenant");
 const [unitName,setUnitName]=useState("");
 const [positionName,setPositionName]=useState("Officer");
 const [commissionedAt,setCommissionedAt]=useState("");
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 const selected=rows.find(row=>row.id===selectedId)??null;
 const load=useCallback(async()=>{const data=await api<Cadet[]>("/graduation/cadets"+(query.trim()?"?q="+encodeURIComponent(query.trim()):""));setRows(data);if(!selectedId&&data[0])setSelectedId(data[0].id);},[query,selectedId]);
 useEffect(()=>{void load().catch(e=>setError(e instanceof Error?e.message:"Unable to load cadets."));},[load]);
 async function act(path:string,body:unknown,message:string){
  setBusy(true);setError("");setNotice("");
  try{await api(path,{method:"POST",body:JSON.stringify(body)});await load();setNotice(message);}
  catch(e){setError(e instanceof Error?e.message:"Action failed.");}
  finally{setBusy(false);}
 }
 return <main className="site-shell staff-page">
  <nav className="topbar"><a className="brand" href="/"><span className="brand-mark">OCS</span><span><strong>OFFICER CANDIDATE SCHOOL</strong><small>GRADUATION & COMMISSIONING</small></span></a><div className="staff-nav"><a href="/staff/academics">Academics</a><a href="/staff/attendance">Attendance</a><a href="/staff/discipline">Conduct</a><a href="/staff/alumni">Alumni</a><a href="/notifications">Notifications</a></div></nav>
  <section className="staff-heading"><div><div className="eyebrow"><span className="eyebrow-line"/> ACADEMIC & PERSONNEL ADMINISTRATION</div><h1>Completion &<br/><em>graduation.</em></h1><p className="hero-description">Review each cadet's required clearances, issue graduation records, and record commissioning details.</p></div><div className="queue-count"><span>CADET RECORDS</span><strong>{rows.length.toString().padStart(2,"0")}</strong><small>Matching cadets</small></div></section>
  {error&&<p className="form-error" role="alert">{error}</p>}{notice&&<p className="form-success" role="status">{notice}</p>}
  <section className="personnel-panel">
   <div className="personnel-panel-head"><div><span className="form-kicker">CADET ROSTER</span><h2>Completion candidates</h2></div><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search cadet ID or Roblox username"/></div>
   <div className="personnel-table-wrap"><table className="personnel-table"><thead><tr><th>CADET</th><th>PROGRAM / COURSE</th><th>STATUS</th><th>CLEARANCES</th></tr></thead><tbody>{rows.map(c=><tr key={c.id} onClick={()=>setSelectedId(c.id)} style={{cursor:"pointer",background:selectedId===c.id?"rgba(190,151,76,.10)":undefined}}><td><strong>{c.user.robloxUsername??c.user.displayName}</strong><small>{c.cadetNumber}</small></td><td>{c.application.program} / {c.application.course}</td><td>{c.status}</td><td>{c.completionClearances.filter(x=>x.status==="CLEARED").length} / {areas.length}</td></tr>)}</tbody></table></div>
  </section>
  {selected&&<section className="personnel-create">
   <div><span className="form-kicker">SELECTED CADET</span><h2>{selected.user.robloxUsername??selected.user.displayName}</h2><p className="form-subtitle">{selected.cadetNumber} · {selected.application.program} / {selected.application.course} · {selected.batch?.name??"No batch assigned"}</p>
    <div className="personnel-panel" style={{marginTop:18}}><h3>Completion clearances</h3>{areas.map(a=>{const c=selected.completionClearances.find(x=>x.area===a);return <div key={a} style={{display:"flex",justifyContent:"space-between",gap:12,padding:"10px 0",borderBottom:"1px solid var(--line, #ddd)"}}><span>{a.replaceAll("_"," ")}</span><strong>{c?.status??"PENDING"}</strong></div>})}</div>
    {selected.graduationRecord&&<div className="personnel-panel" style={{marginTop:18}}><h3>Graduation record</h3><p><strong>{selected.graduationRecord.graduationNo}</strong> · {selected.graduationRecord.status}</p><p className="form-subtitle">Graduation date: {new Date(selected.graduationRecord.graduationDate).toLocaleDateString()} {selected.graduationRecord.honors?"· "+selected.graduationRecord.honors:""}</p>{selected.graduationRecord.commissioning&&<p className="form-subtitle">Commissioned as {selected.graduationRecord.commissioning.rankName}, {selected.graduationRecord.commissioning.positionName} · {selected.graduationRecord.commissioning.unitName}</p>}</div>}
   </div>
   <form onSubmit={e=>{e.preventDefault();void act("/graduation/cadets/"+selected.id+"/clearances",{area,status:clearanceStatus,notes},"Clearance saved.");}}>
    <span className="form-kicker">CLEARANCE REVIEW</span><h2>Record clearance</h2>
    <label>DEPARTMENT / AREA<select value={area} onChange={e=>setArea(e.target.value as typeof area)}>{areas.map(a=><option key={a} value={a}>{a.replaceAll("_"," ")}</option>)}</select></label>
    <label>DECISION<select value={clearanceStatus} onChange={e=>setClearanceStatus(e.target.value)}><option value="CLEARED">Cleared</option><option value="NOT_CLEARED">Not cleared</option></select></label>
    <label>REVIEW NOTES<textarea required minLength={5} value={notes} onChange={e=>setNotes(e.target.value)} placeholder="Record the basis for this clearance decision."/></label>
    <button className="submit-button" disabled={busy||selected.status!=="ACTIVE"}>Save clearance <span>→</span></button>
   </form>
   <form onSubmit={e=>{e.preventDefault();void act("/graduation/cadets/"+selected.id+"/graduate",{graduationDate:new Date(graduationDate).toISOString(),honors:honors||undefined},"Graduation record issued.");}}>
    <span className="form-kicker">GRADUATION APPROVAL</span><h2>Issue graduation</h2>
    <p className="form-subtitle">All five clearance areas must be marked CLEARED before the system permits issuance.</p>
    <label>GRADUATION DATE<input required type="date" value={graduationDate} onChange={e=>setGraduationDate(e.target.value)}/></label>
    <label>HONORS / DISTINCTION<input maxLength={120} value={honors} onChange={e=>setHonors(e.target.value)} placeholder="Optional; do not enter unless approved"/></label>
    <button className="submit-button" disabled={busy||selected.status!=="ACTIVE"||selected.completionClearances.filter(x=>x.status==="CLEARED").length!==areas.length}>Issue graduation record <span>→</span></button>
   </form>
   <form onSubmit={e=>{e.preventDefault();void act("/graduation/cadets/"+selected.id+"/commission",{rankName,unitName,positionName,commissionedAt:new Date(commissionedAt).toISOString()},"Commissioning record issued.");}}>
    <span className="form-kicker">COMMISSIONING</span><h2>Record commissioning</h2>
    <p className="form-subtitle">Commissioning is a separate approval and requires an issued graduation record.</p>
    <label>RANK<input required value={rankName} onChange={e=>setRankName(e.target.value)} maxLength={100}/></label>
    <label>UNIT / DIVISION<input required value={unitName} onChange={e=>setUnitName(e.target.value)} maxLength={120}/></label>
    <label>POSITION<input required value={positionName} onChange={e=>setPositionName(e.target.value)} maxLength={120}/></label>
    <label>COMMISSIONING DATE<input required type="date" value={commissionedAt} onChange={e=>setCommissionedAt(e.target.value)}/></label>
    <button className="submit-button" disabled={busy||!selected.graduationRecord||selected.graduationRecord.status!=="ISSUED"||!!selected.graduationRecord.commissioning}>Issue commissioning record <span>→</span></button>
   </form>
  </section>}
 </main>;
}
