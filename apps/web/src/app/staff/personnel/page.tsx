"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { BrandMarks } from "../../../components/brand";

const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";
type Rank = { id: string; code: string; name: string; level: number };
type Unit = { id: string; code: string; name: string };
type Position = { id: string; code: string; title: string };
type Person = {
  id: string; personnelNumber: string; status: string; joinedAt: string;
  user: { id: string; displayName: string; robloxUsername: string | null; robloxUserId: string | null };
  rank: Rank; position: Position | null; organizationUnit: Unit | null;
};

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API}${path}`, { ...init, credentials: "include", headers: { "Content-Type": "application/json", ...init?.headers } });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message ?? "Request failed.");
  return data as T;
}

export default function PersonnelPage() {
  const [people, setPeople] = useState<Person[]>([]);
  const [ranks, setRanks] = useState<Rank[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [positions, setPositions] = useState<Position[]>([]);
  const [query, setQuery] = useState("");
  const [form, setForm] = useState({ userId: "", personnelNumber: "", rankId: "", positionId: "", organizationUnitId: "" });
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async (term = query) => {
    const [p, r, u, pos] = await Promise.all([
      request<Person[]>(`/personnel${term.trim() ? `?q=${encodeURIComponent(term.trim())}` : ""}`),
      request<Rank[]>("/organization/ranks"), request<Unit[]>("/organization/units"), request<Position[]>("/organization/positions"),
    ]);
    setPeople(p); setRanks(r); setUnits(u); setPositions(pos);
    setForm((current) => ({ ...current, rankId: current.rankId || r[0]?.id || "" }));
  }, [query]);

  useEffect(() => {
    let live = true;
    Promise.all([
      request<Person[]>("/personnel"), request<Rank[]>("/organization/ranks"),
      request<Unit[]>("/organization/units"), request<Position[]>("/organization/positions"),
    ]).then(([p, r, u, pos]) => {
      if (!live) return;
      setPeople(p); setRanks(r); setUnits(u); setPositions(pos);
      setForm((current) => ({ ...current, rankId: r[0]?.id ?? "" }));
    }).catch((e: unknown) => { if (live) setError(e instanceof Error ? e.message : "Unable to load personnel."); })
      .finally(() => { if (live) setReady(true); });
    return () => { live = false; };
  }, []);

  async function addPerson(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    try {
      await request<Person>("/personnel", { method: "POST", body: JSON.stringify({
        ...form, positionId: form.positionId || undefined, organizationUnitId: form.organizationUnitId || undefined,
      }) });
      setForm((v) => ({ ...v, userId: "", personnelNumber: "" }));
      await load("");
      setNotice("Personnel record created.");
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to create personnel record."); }
    finally { setBusy(false); }
  }

  async function changeStatus(person: Person, status: string) {
    setError(""); setNotice("");
    try {
      await request(`/personnel/${person.id}`, { method: "PATCH", body: JSON.stringify({ status }) });
      await load();
      setNotice(`${person.personnelNumber} updated.`);
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to update record."); }
  }

  return <main className="site-shell staff-page">
    <nav className="topbar"><a className="brand" href="/"><BrandMarks /><span><strong>OFFICER CANDIDATE SCHOOL</strong><small>PERSONNEL MANAGEMENT</small></span></a><div className="staff-nav" aria-label="Staff workspace navigation"><a href="/staff">Overview</a><a href="/staff/applications">Applications</a><a href="/staff/personnel">Personnel</a><a href="/staff/academics">Academics</a><a href="/staff/announcements">Announcements</a><a href="/staff/screening">Screening</a><a href="/">Public portal ↗</a></div></nav>
    <section className="staff-heading"><div><div className="eyebrow"><span className="eyebrow-line" /> PERSONNEL ADMINISTRATION</div><h1>Personnel<br/><em>directory.</em></h1><p className="hero-description">Manage roleplay personnel records, ranks, appointments, and organizational assignments.</p></div><div className="queue-count"><span>REGISTERED PERSONNEL</span><strong>{people.length.toString().padStart(2,"0")}</strong><small>Records returned by directory search</small></div></section>
    {error && <p className="form-error" role="alert">{error}</p>}{notice && <p className="form-success" role="status">{notice}</p>}
    <section className="personnel-panel">
      <div className="personnel-panel-head"><div><span className="form-kicker">MASTER DIRECTORY</span><h2>Personnel records</h2></div><div className="personnel-search"><input aria-label="Search personnel" placeholder="Search number, Roblox name…" value={query} onChange={(e)=>setQuery(e.target.value)} onKeyDown={(e)=>{if(e.key==="Enter") void load(query).catch((x:unknown)=>setError(x instanceof Error?x.message:"Search failed."));}}/><button className="secondary-button" onClick={()=>void load(query).catch((x:unknown)=>setError(x instanceof Error?x.message:"Search failed."))}>Search</button></div></div>
      {!ready ? <p className="form-subtitle">Loading directory…</p> : people.length === 0 ? <p className="form-subtitle">No personnel records found.</p> : <div className="personnel-table-wrap"><table className="personnel-table"><thead><tr><th>PERSONNEL</th><th>RANK</th><th>UNIT / POSITION</th><th>STATUS</th><th>UPDATE STATUS</th></tr></thead><tbody>{people.map((p)=><tr key={p.id}><td><strong>{p.user.displayName}</strong><small>{p.personnelNumber} · @{p.user.robloxUsername ?? "unknown"}</small></td><td>{p.rank.name}</td><td>{p.organizationUnit?.name ?? "Unassigned"}<small>{p.position?.title ?? "No position"}</small></td><td><span className="status-pill">{p.status.replaceAll("_"," ")}</span></td><td><select aria-label={`Update ${p.personnelNumber} status`} value={p.status} onChange={(e)=>void changeStatus(p,e.target.value)}>{["ACTIVE","INACTIVE","SUSPENDED","GRADUATED","DISCHARGED"].map(s=><option key={s}>{s}</option>)}</select></td></tr>)}</tbody></table></div>}
    </section>
    <section className="personnel-create">
      <div><span className="form-kicker">NEW RECORD</span><h2>Register personnel</h2><p className="form-subtitle">Link an existing platform account using its internal account ID. Roblox identity remains the account's source of truth.</p></div>
      <form onSubmit={addPerson}>
        <label>PLATFORM ACCOUNT ID<input required minLength={1} maxLength={64} value={form.userId} onChange={(e)=>setForm({...form,userId:e.target.value})} placeholder="Paste the existing account ID"/></label>
        <label>PERSONNEL NUMBER<input required minLength={2} maxLength={32} value={form.personnelNumber} onChange={(e)=>setForm({...form,personnelNumber:e.target.value})} placeholder="e.g. OCS-0001"/></label>
        <label>RANK<select required value={form.rankId} onChange={(e)=>setForm({...form,rankId:e.target.value})}><option value="">Select rank</option>{ranks.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
        <label>ORGANIZATIONAL UNIT<select value={form.organizationUnitId} onChange={(e)=>setForm({...form,organizationUnitId:e.target.value})}><option value="">Unassigned</option>{units.map(u=><option key={u.id} value={u.id}>{u.name}</option>)}</select></label>
        <label>POSITION<select value={form.positionId} onChange={(e)=>setForm({...form,positionId:e.target.value})}><option value="">No position</option>{positions.map(p=><option key={p.id} value={p.id}>{p.title}</option>)}</select></label>
        <button className="submit-button" disabled={busy || !ranks.length}>{busy ? "Saving…" : "Create personnel record"} <span>→</span></button>
      </form>
    </section>
    <footer><span>PMC OCS MANAGEMENT SYSTEM</span><span>UNOFFICIAL ROBLOX ROLEPLAY COMMUNITY PLATFORM</span><span>© {new Date().getFullYear()} OCS</span></footer>
  </main>;
}
