"use client";
import { Icon } from "../../../components/icon";

import type { AttendanceStatus } from "@pmc-ocs/shared";
import { useCallback, useEffect, useState } from "react";
import { clockState, SessionClock, Timing, useServerNow } from "../../../components/session-clock";
import { apiGet, apiPatch, apiPost, formatApiError } from "../../../lib/api";

type Cadet = { id: string; cadetNumber: string; status: string; user: { id: string; displayName: string; robloxUsername: string | null }; application: { program: string; course: string } };
type Session = Timing & { serverTime: string; id: string; title: string; sessionType: string; startsAt: string; location: string | null; _count: { entries: number }; totals: { present: number; absent: number; late: number; excused: number } };
type SessionDetail = Timing & { id: string; title: string; notes: string | null; entries: { id: string; status: AttendanceStatus; remarks: string | null; candidate: { id: string; displayName: string; robloxUsername: string | null; cadetRecord: { cadetNumber: string } | null } }[] };
type Performance = { id: string; category: string; rating: number; notes: string; recordedAt: string; recordedBy: { displayName: string } };

export default function AttendanceManagementPage() {
  const [cadets, setCadets] = useState<Cadet[]>([]);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [query, setQuery] = useState("");
  const [title, setTitle] = useState("");
  const [sessionType, setSessionType] = useState("FORMATION");
  const [startsAt, setStartsAt] = useState(new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0,16));
  const [location, setLocation] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [warning, setWarning] = useState("");
  const [instructions, setInstructions] = useState("");
  const [newEnd, setNewEnd] = useState("");
  const [reason, setReason] = useState("");
  const [selected, setSelected] = useState<Record<string, AttendanceStatus>>({});
  const [activeCadet, setActiveCadet] = useState<Cadet | null>(null);
  const [detail, setDetail] = useState<SessionDetail | null>(null);
  const [performance, setPerformance] = useState<Performance[]>([]);
  const [category, setCategory] = useState("FORMATION");
  const [rating, setRating] = useState(3);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    try { setSessions(await apiGet<Session[]>("/attendance/sessions")); }
    catch (e) { setError(formatApiError(e, "Unable to load attendance workspace.")); }
    // The roll-call list needs attendance.manage; read-only accounts still see the register.
    try { setCadets(await apiGet<Cadet[]>("/attendance/roster")); } catch { setCadets([]); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function search() {
    setBusy(true); setError("");
    try { setCadets(await apiGet<Cadet[]>("/attendance/roster" + (query.trim() ? "?q=" + encodeURIComponent(query.trim()) : ""))); }
    catch (e) { setError(formatApiError(e, "Search failed.")); }
    finally { setBusy(false); }
  }
  function setStatus(id: string, status: AttendanceStatus) { setSelected(old => ({ ...old, [id]: status })); }
  const now = useServerNow(sessions[0]?.serverTime);
  async function changeSession(action: "extend" | "cancel") {
    if (!detail) return;
    if (reason.trim().length < 5 || (action === "extend" && !newEnd)) { setError(action === "extend" ? "Enter the new end time and a reason." : "Enter a reason for cancelling."); return; }
    setBusy(true); setError(""); setNotice("");
    try {
      await apiPost(`/attendance/sessions/${detail.id}/${action}`, action === "extend" ? { endsAt: new Date(newEnd).toISOString(), reason } : { reason });
      setDetail(await apiGet<SessionDetail>("/attendance/sessions/" + detail.id));
      setNewEnd(""); setReason(""); setNotice(action === "extend" ? "Session extended." : "Session cancelled."); await load();
    } catch (e) { setError(formatApiError(e, "Unable to change the session.")); }
    finally { setBusy(false); }
  }
  async function createSession() {
    const entries = Object.entries(selected).map(([candidateId, status]) => ({ candidateId, status }));
    if (!title.trim() || !entries.length) { setError("Enter a session title and select at least one cadet."); return; }
    if (!endsAt || new Date(endsAt) <= new Date(startsAt)) { setError("Enter an end time after the start time."); return; }
    setBusy(true); setError(""); setNotice("");
    try {
      const created = await apiPost<Session>("/attendance/sessions", { title, sessionType, startsAt: new Date(startsAt).toISOString(), location, endsAt: new Date(endsAt).toISOString(), ...(warning ? { warningMinutes: Number(warning) } : {}), ...(instructions.trim() ? { notes: instructions.trim() } : {}), entries });
      setNotice("Attendance session created with " + created._count.entries + " cadet entries.");
      setTitle(""); setInstructions(""); setEndsAt(""); setSelected({}); await load();
    } catch (e) { setError(formatApiError(e, "Unable to create session.")); }
    finally { setBusy(false); }
  }
  async function savePerformance() {
    if (!activeCadet || notes.trim().length < 5) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await apiPost("/attendance/performance", { candidateId: activeCadet.user.id, category, rating, notes });
      setNotice("Performance record saved for " + activeCadet.cadetNumber + ".");
      setNotes("");
      setPerformance(await apiGet<Performance[]>("/attendance/candidates/" + activeCadet.user.id + "/performance"));
    } catch (e) { setError(formatApiError(e, "Unable to save performance record.")); }
    finally { setBusy(false); }
  }

  return <main className="site-shell staff-page">
    <section className="staff-heading"><div><div className="eyebrow"><span className="eyebrow-line"/> CADET DEVELOPMENT / PHASE 16</div><h1>Attendance &<br/><em>performance.</em></h1><p className="hero-description">Record daily attendance, formation and parade participation, then maintain structured cadet performance observations.</p></div><div className="queue-count"><span>RECORDED SESSIONS</span><strong>{sessions.length}</strong><small>Latest 100 attendance sessions</small></div></section>
    {error&&<p className="form-error" role="alert">{error}</p>}{notice&&<p className="form-success" role="status">{notice}</p>}
    <section className="personnel-panel">
      <div className="personnel-panel-head"><div><span className="form-kicker">ATTENDANCE ROLL CALL</span><h2>Create a session</h2><p className="form-subtitle">Choose the session type, date and participating cadets. Every selected cadet receives one status entry.</p></div></div>
      <div className="form-grid stack-gap-md">
        <label className="form-field"><span>SESSION TITLE</span><input value={title} onChange={e=>setTitle(e.target.value)} placeholder="e.g. Morning Formation"/></label>
        <label className="form-field"><span>SESSION TYPE</span><select value={sessionType} onChange={e=>setSessionType(e.target.value)}><option value="ACADEMIC">Academic</option><option value="FORMATION">Formation</option><option value="PARADE">Parade</option><option value="PHYSICAL_TRAINING">Physical Training</option><option value="OTHER">Other</option></select></label>
        <label className="form-field"><span>STARTS</span><input type="datetime-local" value={startsAt} onChange={e=>setStartsAt(e.target.value)}/></label>
        <label className="form-field"><span>LOCATION</span><input value={location} onChange={e=>setLocation(e.target.value)} placeholder="Optional location"/></label>
        <label className="form-field"><span>ENDS (LOCKS)</span><input type="datetime-local" value={endsAt} onChange={e=>setEndsAt(e.target.value)}/></label>
        <label className="form-field"><span>WARNING MINUTES</span><input type="number" min="0" max="1440" value={warning} onChange={e=>setWarning(e.target.value)} placeholder="Optional"/></label>
        <label className="form-field form-span-full"><span>INSTRUCTIONS</span><textarea rows={3} maxLength={1000} value={instructions} onChange={e=>setInstructions(e.target.value)} placeholder="Optional instructions shown to cadets"/></label>
      </div>
      <div className="inline-toolbar inline-toolbar--spaced"><input aria-label="Search cadets" className="toolbar-grow" value={query} onChange={e=>setQuery(e.target.value)} onKeyDown={e=>{if(e.key==="Enter")void search()}} placeholder="Search cadet ID or Roblox username"/><button className="secondary-button" disabled={busy} onClick={()=>void search()}>Search cadets</button></div>
      <div className="personnel-table-wrap"><table className="personnel-table"><thead><tr><th>CADET</th><th>PROGRAM / COURSE</th><th>ATTENDANCE STATUS</th><th>PERFORMANCE</th></tr></thead><tbody>{cadets.map(c=> <tr key={c.id}><td><strong>{c.cadetNumber}</strong><small>{c.user.robloxUsername??c.user.displayName}</small></td><td>{c.application.program} / {c.application.course}</td><td><select aria-label={"Attendance status for "+c.cadetNumber} value={selected[c.user.id]??""} onChange={e=>{if(e.target.value)setStatus(c.user.id,e.target.value as AttendanceStatus);else setSelected(old=>{const n={...old};delete n[c.user.id];return n;})}}><option value="">Not selected</option><option value="PRESENT">Present</option><option value="ABSENT">Absent</option><option value="LATE">Late</option><option value="EXCUSED">Excused</option></select></td><td><button className="secondary-button" onClick={()=>{setActiveCadet(c);setPerformance([]);void apiGet<Performance[]>("/attendance/candidates/"+c.user.id+"/performance").then(setPerformance).catch(e=>setError(formatApiError(e,"Unable to load observations.")));}}>Add observation / History</button></td></tr>)}{cadets.length===0&&<tr><td colSpan={4}>No cadets found.</td></tr>}</tbody></table></div>
      <div className="inline-toolbar inline-toolbar--between stack-gap-md"><span className="form-subtitle">{Object.keys(selected).length} cadet(s) selected for roll call</span><button className="submit-button btn-auto" disabled={busy} onClick={()=>void createSession()}>Save attendance session <Icon name="arrow" /></button></div>
    </section>
    {activeCadet&&<section className="personnel-panel stack-gap-lg"><div className="personnel-panel-head"><div><span className="form-kicker">CADET PERFORMANCE OBSERVATION</span><h2>{activeCadet.cadetNumber} · {activeCadet.user.robloxUsername??activeCadet.user.displayName}</h2></div><button className="secondary-button" onClick={()=>setActiveCadet(null)}>Close</button></div><div className="form-grid stack-gap-sm"><label className="form-field"><span>CATEGORY</span><select value={category} onChange={e=>setCategory(e.target.value)}><option>FORMATION</option><option>LEADERSHIP</option><option>DISCIPLINE</option><option>TEAMWORK</option><option>PHYSICAL_FITNESS</option><option>ACADEMIC</option><option>GENERAL</option></select></label><label className="form-field"><span>RATING (1–5)</span><select value={rating} onChange={e=>setRating(Number(e.target.value))}>{[1,2,3,4,5].map(n=><option key={n} value={n}>{n} / 5</option>)}</select></label><label className="form-field form-span-full"><span>OBSERVATION NOTES</span><textarea value={notes} onChange={e=>setNotes(e.target.value)} rows={4} placeholder="Describe observable conduct or performance. Avoid unsupported personal judgments."/></label></div><button className="submit-button btn-auto stack-gap-sm" disabled={busy||notes.trim().length<5} onClick={()=>void savePerformance()}>Save performance record <Icon name="arrow" /></button></section>}
    {detail&&<section className="personnel-panel stack-gap-lg"><div className="personnel-panel-head"><div><span className="form-kicker">SESSION ROLL CALL</span><h2>{detail.title}</h2></div><button className="secondary-button" onClick={()=>setDetail(null)}>Close</button></div><p className="form-subtitle"><SessionClock session={detail} now={now}/></p>{detail.notes&&<p className="form-subtitle">{detail.notes}</p>}{!detail.cancelledAt&&<div className="form-grid"><label className="form-field"><span>NEW END TIME</span><input type="datetime-local" value={newEnd} onChange={e=>setNewEnd(e.target.value)}/></label><label className="form-field"><span>REASON (RECORDED IN AUDIT)</span><input value={reason} maxLength={500} onChange={e=>setReason(e.target.value)}/></label><button className="secondary-button" disabled={busy} onClick={()=>void changeSession("extend")}>Extend session</button><button className="secondary-button" disabled={busy} onClick={()=>void changeSession("cancel")}>Cancel session</button></div>}<div className="personnel-table-wrap"><table className="personnel-table"><thead><tr><th>CADET</th><th>STATUS</th><th>REMARKS</th></tr></thead><tbody>{detail.entries.map(entry=><tr key={entry.id}><td><strong>{entry.candidate.cadetRecord?.cadetNumber??"Cadet"}</strong><small>{entry.candidate.robloxUsername??entry.candidate.displayName}</small></td><td><select disabled={clockState(detail,now).closed} value={entry.status} onChange={async e=>{const status=e.target.value as AttendanceStatus;try{await apiPatch("/attendance/entries/"+entry.id,{status,remarks:entry.remarks??""});setDetail(old=>old?({...old,entries:old.entries.map(row=>row.id===entry.id?{...row,status}:row)}):old);await load();}catch(err){setError(formatApiError(err,"Unable to update attendance."));}}}><option value="PRESENT">Present</option><option value="ABSENT">Absent</option><option value="LATE">Late</option><option value="EXCUSED">Excused</option></select></td><td>{entry.remarks??"—"}</td></tr>)}</tbody></table></div></section>}
    {activeCadet&&<section className="personnel-panel stack-gap-lg"><div className="personnel-panel-head"><div><span className="form-kicker">RECORDED OBSERVATIONS</span><h2>{performance.length} performance record(s)</h2></div></div>{performance.map(p=><article className="personnel-create card-stack-item" key={p.id}><strong>{p.category} · {p.rating}/5</strong><p className="form-subtitle">{p.notes}</p><small>{p.recordedBy.displayName} · {new Date(p.recordedAt).toLocaleString()}</small></article>)}</section>}
    <section className="personnel-panel stack-gap-lg"><div className="personnel-panel-head"><div><span className="form-kicker">ATTENDANCE REGISTER</span><h2>Recent sessions</h2></div></div><div className="personnel-table-wrap"><table className="personnel-table"><thead><tr><th>SESSION</th><th>TYPE</th><th>DATE</th><th>STATE</th><th>ENTRIES</th><th>PRESENT</th><th>ABSENT</th><th>LATE</th><th>EXCUSED</th><th>DETAILS</th></tr></thead><tbody>{sessions.map(s=><tr key={s.id}><td><strong>{s.title}</strong><small>{s.location??"Location not set"}</small></td><td>{s.sessionType.replaceAll("_"," ")}</td><td>{new Date(s.startsAt).toLocaleString()}</td><td><SessionClock session={s} now={now}/></td><td>{s._count.entries}</td><td>{s.totals.present}</td><td>{s.totals.absent}</td><td>{s.totals.late}</td><td>{s.totals.excused}</td><td><button className="secondary-button" onClick={()=>void apiGet<SessionDetail>("/attendance/sessions/"+s.id).then(setDetail).catch(e=>setError(formatApiError(e,"Unable to load session.")))}>View / Correct</button></td></tr>)}{sessions.length===0&&<tr><td colSpan={10}>No attendance sessions recorded yet.</td></tr>}</tbody></table></div></section>
    <footer><span>PMC OCS MANAGEMENT SYSTEM</span><span>CADET DEVELOPMENT</span><span>© {new Date().getFullYear()} OCS</span></footer>
  </main>;
}
