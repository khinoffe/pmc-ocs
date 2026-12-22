"use client";
import { Icon } from "../../components/icon";
import { PortalNav } from "../../components/portal-nav";
import { useCallback, useEffect, useState } from "react";
import { BrandMarks } from "../../components/brand";

const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";
type NotificationItem = { id:string; type:string; title:string; message:string; href:string|null; readAt:string|null; createdAt:string };
type Preference = { type:string; inAppEnabled:boolean; emailEnabled:boolean };
async function api<T>(path:string, init?:RequestInit):Promise<T>{
  const response=await fetch(API+path,{...init,credentials:"include",headers:{"Content-Type":"application/json",...init?.headers}});
  const data=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error(data.message??"Notification request failed.");
  return data as T;
}
export default function NotificationsPage(){
  const [items,setItems]=useState<NotificationItem[]>([]);
  const [preferences,setPreferences]=useState<Preference[]>([]);
  const [unread,setUnread]=useState(0);
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const load=useCallback(async()=>{
    const [list,count,prefs]=await Promise.all([
      api<{data:NotificationItem[]}>("/notifications?page=1&pageSize=50"),
      api<{count:number}>("/notifications/unread-count"),
      api<Preference[]>("/notifications/preferences"),
    ]);
    setItems(list.data);setUnread(count.count);setPreferences(prefs);
  },[]);
  useEffect(()=>{void load().catch(e=>setError(e.message));},[load]);
  async function markRead(id:string){
    setBusy(true);setError("");
    try{await api("/notifications/"+id+"/read",{method:"PATCH"});await load();}
    catch(e){setError(e instanceof Error?e.message:"Unable to update notification.");}
    finally{setBusy(false);}
  }
  async function markAllRead(){
    setBusy(true);setError("");
    try{await api("/notifications/read-all",{method:"POST"});await load();}
    catch(e){setError(e instanceof Error?e.message:"Unable to update notifications.");}
    finally{setBusy(false);}
  }
  async function togglePreference(type:string,channel:"inAppEnabled"|"emailEnabled",value:boolean){
    const current=preferences.find(p=>p.type===type);if(!current)return;
    const next={...current,[channel]:value};setBusy(true);setError("");
    try{await api("/notifications/preferences",{method:"PUT",body:JSON.stringify(next)});await load();}
    catch(e){setError(e instanceof Error?e.message:"Unable to save preference.");}
    finally{setBusy(false);}
  }
  return <main className="site-shell staff-page">
    <nav className="topbar"><a className="brand" href="/"><BrandMarks /><span><strong>OFFICER CANDIDATE SCHOOL</strong><small>NOTIFICATION CENTER</small></span></a><PortalNav area="shared" /></nav>
    <section className="staff-heading"><div><div className="eyebrow"><span className="eyebrow-line"/> PERSONAL INBOX</div><h1>Notifications<br/><em>& updates.</em></h1><p className="hero-description">Application, screening, academic, staff, and system updates for your account.</p></div><div className="queue-count"><span>UNREAD</span><strong>{unread.toString().padStart(2,"0")}</strong><small>For this account only</small></div></section>
    {error&&<p className="form-error" role="alert">{error}</p>}
    <section className="personnel-panel"><div className="personnel-panel-head"><div><span className="form-kicker">YOUR INBOX</span><h2>Recent notifications</h2></div><button className="submit-button" disabled={busy||unread===0} onClick={()=>void markAllRead()}>Mark all read</button></div>
      {items.length===0?<p className="form-subtitle">You have no notifications yet.</p>:<div className="notification-list">{items.map(item=><article key={item.id} className="notification-item" aria-label={item.readAt?"Read notification":"Unread notification"}>
        <div className="notification-item-head"><span className="form-kicker">{item.type.replaceAll("_"," ")}</span><time>{new Date(item.createdAt).toLocaleString()}</time></div>
        <h3>{item.title}</h3><p>{item.message}</p>
        <div className="notification-actions">{item.href&&<a href={item.href}>Open update <Icon name="out" /></a>}{!item.readAt&&<button className="submit-button" disabled={busy} onClick={()=>void markRead(item.id)}>Mark as read</button>}</div>
      </article>)}</div>}
    </section>
    <section className="personnel-panel"><div className="personnel-panel-head"><div><span className="form-kicker">DELIVERY SETTINGS</span><h2>Notification preferences</h2><p className="form-subtitle">In-app alerts are enabled by default. Email is opt-in and requires a verified email address.</p></div></div>
      <div className="personnel-table-wrap"><table className="personnel-table"><thead><tr><th>CATEGORY</th><th>IN-APP</th><th>EMAIL</th></tr></thead><tbody>{preferences.map(pref=><tr key={pref.type}><td><strong>{pref.type.replaceAll("_"," ")}</strong></td><td><input type="checkbox" checked={pref.inAppEnabled} disabled={busy} onChange={e=>void togglePreference(pref.type,"inAppEnabled",e.target.checked)}/></td><td><input type="checkbox" checked={pref.emailEnabled} disabled={busy} onChange={e=>void togglePreference(pref.type,"emailEnabled",e.target.checked)}/></td></tr>)}</tbody></table></div>
    </section>
    <footer><span>PMC OCS MANAGEMENT SYSTEM</span><span>UNOFFICIAL ROBLOX ROLEPLAY COMMUNITY PLATFORM</span><span>© {new Date().getFullYear()} OCS</span></footer>
  </main>;
}
