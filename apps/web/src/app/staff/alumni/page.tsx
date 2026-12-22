"use client";

import { useCallback, useEffect, useState } from "react";
import { BrandMarks } from "../../../components/brand";

const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";
type Alumni = {
  id:string; alumniNumber:string; status:"ACTIVE"|"INACTIVE"; currentRank:string|null;
  currentUnit:string|null; currentPosition:string|null; bio:string|null; activatedAt:string;
  cadet:{cadetNumber:string;status:string;user:{robloxUsername:string|null;displayName:string};
    application:{course:string;program:string};batch:{name:string;code:string}|null;
    graduationRecord:{graduationNo:string;graduationDate:string;courseCode:string;programCode:string;honors:string|null;status:string}|null;
    commissioningRecord:{commissioningNo:string;rankName:string;unitName:string;positionName:string;commissionedAt:string}|null};
};
type Graduate = {id:string;cadetNumber:string;status:string;user:{robloxUsername:string|null;displayName:string};application:{course:string;program:string};graduationRecord:{graduationNo:string;status:string}|null};
async function api<T>(path:string,init?:RequestInit):Promise<T>{
 const r=await fetch(API+path,{...init,credentials:"include",headers:{"Content-Type":"application/json",...init?.headers}});
 const d=await r.json().catch(()=>({})); if(!r.ok) throw new Error(d.message??"Request failed."); return d as T;
}
export default function AlumniManagementPage(){
 const [rows,setRows]=useState<Alumni[]>([]);const [graduates,setGraduates]=useState<Graduate[]>([]);
 const [query,setQuery]=useState("");const [status,setStatus]=useState("ACTIVE");const [graduateQuery,setGraduateQuery]=useState("");
 const [selected,setSelected]=useState<Alumni|null>(null);const [busy,setBusy]=useState(false);const [error,setError]=useState("");const [notice,setNotice]=useState("");
 const load=useCallback(async()=>{const data=await api<Alumni[]>("/alumni?"+new URLSearchParams({q:query,status}));setRows(data);setSelected(current=>current?data.find(x=>x.id===current.id)??null:data[0]??null);},[query,status]);
 useEffect(()=>{void load().catch(e=>setError(e instanceof Error?e.message:"Unable to load alumni."));},[load]);
 async function searchGraduates(){setBusy(true);setError("");try{const data=await api<Graduate[]>("/graduation/cadets"+(graduateQuery.trim()?"?q="+encodeURIComponent(graduateQuery.trim()):""));setGraduates(data.filter(x=>x.status==="GRADUATED"&&x.graduationRecord?.status==="ISSUED"));}catch(e){setError(e instanceof Error?e.message:"Unable to find graduates.");}finally{setBusy(false);}}
 async function activate(id:string){setBusy(true);setError("");setNotice("");try{await api("/alumni/cadets/"+id+"/activate",{method:"POST"});setNotice("Graduate registered in the alumni directory.");await load();await searchGraduates();}catch(e){setError(e instanceof Error?e.message:"Unable to activate alumni record.");}finally{setBusy(false);}}
 async function update(){if(!selected)return;setBusy(true);setError("");setNotice("");try{await api("/alumni/"+selected.id,{method:"PATCH",body:JSON.stringify({status:selected.status,currentRank:selected.currentRank??"",currentUnit:selected.currentUnit??"",currentPosition:selected.currentPosition??"",bio:selected.bio??""})});setNotice("Alumni profile updated and audit logged.");await load();}catch(e){setError(e instanceof Error?e.message:"Unable to update profile.");}finally{setBusy(false);}}
 return <main className="site-shell staff-page">
  <nav className="topbar"><a className="brand" href="/"><BrandMarks /><span><strong>OFFICER CANDIDATE SCHOOL</strong><small>ALUMNI & POST-GRADUATION</small></span></a><div className="staff-nav"><a href="/staff/academics">Academics</a><a href="/staff/graduation">Graduation</a><a href="/staff/attendance">Attendance</a><a href="/notifications">Notifications</a></div></nav>
  <section className="staff-heading"><div><div className="eyebrow"><span className="eyebrow-line"/> PERSONNEL & ALUMNI RELATIONS</div><h1>Alumni<br/><em>directory.</em></h1><p className="hero-description">Maintain the academy's post-graduation registry and commissioning history.</p></div><div className="queue-count"><span>ALUMNI RECORDS</span><strong>{rows.length.toString().padStart(2,"0")}</strong><small>Matching records · max 200</small></div></section>
  {error&&<p className="form-error" role="alert">{error}</p>}{notice&&<p className="form-success" role="status">{notice}</p>}
  <section className="personnel-panel">
   <div className="personnel-panel-head"><div><span className="form-kicker">ALUMNI REGISTRY</span><h2>Registered alumni</h2></div><div style={{display:"flex",gap:10,flexWrap:"wrap"}}><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search alumni, cadet, Roblox username"/><select value={status} onChange={e=>setStatus(e.target.value)}><option value="ACTIVE">Active</option><option value="INACTIVE">Inactive</option></select><button className="submit-button" onClick={()=>void load()}>Search</button></div></div>
   <div className="personnel-table-wrap"><table className="personnel-table"><thead><tr><th>ALUMNI</th><th>PROGRAM / COURSE</th><th>RANK / UNIT</th><th>STATUS</th></tr></thead><tbody>{rows.map(r=><tr key={r.id} onClick={()=>setSelected(r)} style={{cursor:"pointer",background:selected?.id===r.id?"rgba(190,151,76,.10)":undefined}}><td><strong>{r.cadet.user.robloxUsername??r.cadet.user.displayName}</strong><small>{r.alumniNumber} · {r.cadet.cadetNumber}</small></td><td>{r.cadet.application.program} / {r.cadet.application.course}</td><td>{r.currentRank??"—"}<small>{r.currentUnit??"Unit not set"}</small></td><td>{r.status}</td></tr>)}</tbody></table>{rows.length===0&&<p className="form-subtitle">No alumni records match this filter.</p>}</div>
  </section>
  <section className="personnel-create">
   <div><span className="form-kicker">POST-GRADUATION PROFILE</span><h2>{selected?selected.cadet.user.robloxUsername??selected.cadet.user.displayName:"Select an alumnus"}</h2><p className="form-subtitle">{selected?selected.alumniNumber+" · "+selected.cadet.graduationRecord?.graduationNo:"Choose a record from the directory to review or update it."}</p>
    {selected&&<div className="personnel-panel" style={{marginTop:18}}><h3>Academy history</h3><p>{selected.cadet.application.program} / {selected.cadet.application.course} · {selected.cadet.batch?.name??"No batch"}</p><p>Graduation: {selected.cadet.graduationRecord?new Date(selected.cadet.graduationRecord.graduationDate).toLocaleDateString():"—"} · {selected.cadet.graduationRecord?.honors??"No honors recorded"}</p><p>Commissioning: {selected.cadet.commissioningRecord?.commissioningNo??"Not recorded"}</p></div>}
   </div>
   {selected&&<form onSubmit={e=>{e.preventDefault();void update();}}>
    <label>ALUMNI STATUS<select value={selected.status} onChange={e=>setSelected({...selected,status:e.target.value as Alumni["status"]})}><option value="ACTIVE">Active</option><option value="INACTIVE">Inactive</option></select></label>
    <label>CURRENT ACADEMY RANK<input maxLength={100} value={selected.currentRank??""} onChange={e=>setSelected({...selected,currentRank:e.target.value})}/></label>
    <label>UNIT / DIVISION<input maxLength={120} value={selected.currentUnit??""} onChange={e=>setSelected({...selected,currentUnit:e.target.value})}/></label>
    <label>POSITION<input maxLength={120} value={selected.currentPosition??""} onChange={e=>setSelected({...selected,currentPosition:e.target.value})}/></label>
    <label>ALUMNI BIO<textarea maxLength={1000} value={selected.bio??""} onChange={e=>setSelected({...selected,bio:e.target.value})} placeholder="Optional academy profile note."/></label>
    <button className="submit-button" disabled={busy}>Save alumni profile <span>→</span></button>
   </form>}
  </section>
  <section className="personnel-panel" style={{marginTop:24}}>
   <div className="personnel-panel-head"><div><span className="form-kicker">ALUMNI INTAKE</span><h2>Register a graduate</h2><p className="form-subtitle">Only graduates with an issued graduation record can be registered.</p></div></div>
   <div style={{display:"flex",gap:10,flexWrap:"wrap",margin:"16px 0"}}><input value={graduateQuery} onChange={e=>setGraduateQuery(e.target.value)} placeholder="Search graduated cadet"/><button className="submit-button" disabled={busy} onClick={()=>void searchGraduates()}>Find graduates</button></div>
   <div className="personnel-table-wrap"><table className="personnel-table"><thead><tr><th>GRADUATE</th><th>COURSE</th><th>GRADUATION RECORD</th><th>ACTION</th></tr></thead><tbody>{graduates.map(g=><tr key={g.id}><td><strong>{g.user.robloxUsername??g.user.displayName}</strong><small>{g.cadetNumber}</small></td><td>{g.application.program} / {g.application.course}</td><td>{g.graduationRecord?.graduationNo}</td><td><button className="submit-button" disabled={busy} onClick={()=>void activate(g.id)}>Register alumni</button></td></tr>)}</tbody></table>{graduates.length===0&&<p className="form-subtitle">Search for eligible graduates to begin.</p>}</div>
  </section>
  <footer><span>PMC OCS MANAGEMENT SYSTEM</span><span>ALUMNI RELATIONS</span><span>© {new Date().getFullYear()} OCS</span></footer>
 </main>;
}
