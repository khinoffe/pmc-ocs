"use client";
import { Icon } from "../../../components/icon";
import { useSession } from "../../../components/session-context";

import { FormEvent, useCallback, useEffect, useState } from "react";

const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";
type Rank = { id: string; code: string; name: string; level: number };
type Unit = { id: string; code: string; name: string };
type Position = { id: string; code: string; title: string; officialTitle: string | null; classification: string | null; officeCode: string | null };
type Account = { id: string; displayName: string; robloxUsername: string | null };
type Change = { rank?: string | null; position?: string | null; office?: string | null; status?: string | null };
type History = { id: string; action: string; actor: string; createdAt: string; metadata: { from?: Change; to?: Change } | null };
const describe = (change?: Change) => change ? [change.rank, change.position, change.office, change.status?.replaceAll("_", " ")].filter(Boolean).join(" · ") : "";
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
  const session = useSession();
  const canManage = session?.state === "signed-in" && session.permissions.includes("personnel.manage");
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
  const [accountQuery, setAccountQuery] = useState("");
  const [accounts, setAccounts] = useState<Account[] | null>(null);
  const [history, setHistory] = useState<{ person: Person; rows: History[] } | null>(null);

  const load = useCallback(async (term = query) => {
    const [p, r, u, pos] = await Promise.all([
      request<Person[]>(`/personnel${term.trim() ? `?q=${encodeURIComponent(term.trim())}` : ""}`),
      request<Rank[]>("/organization/ranks"), request<Unit[]>("/organization/units"), request<Position[]>("/organization/positions"),
    ]);
    setPeople(p); setRanks(r); setUnits(u.filter((unit) => (unit as { isActive?: boolean }).isActive !== false)); setPositions(pos);
    setForm((current) => ({ ...current, rankId: current.rankId || r[0]?.id || "" }));
  }, [query]);

  useEffect(() => {
    let live = true;
    Promise.all([
      request<Person[]>("/personnel"), request<Rank[]>("/organization/ranks"),
      request<Unit[]>("/organization/units"), request<Position[]>("/organization/positions"),
    ]).then(([p, r, u, pos]) => {
      if (!live) return;
      setPeople(p); setRanks(r); setUnits(u.filter((unit) => (unit as { isActive?: boolean }).isActive !== false)); setPositions(pos);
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

  async function findAccounts() {
    setError("");
    try {
      const found = await request<Account[]>(`/personnel/accounts?q=${encodeURIComponent(accountQuery.trim())}`);
      setAccounts(found);
      setForm((v) => ({ ...v, userId: found[0]?.id ?? "" }));
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to search accounts."); }
  }

  async function change(person: Person, field: "status" | "rankId" | "positionId" | "organizationUnitId", value: string, label: string) {
    if (!window.confirm(`Change ${label} for ${person.user.displayName}?`)) return;
    setError(""); setNotice(""); setHistory(null);
    try {
      await request(`/personnel/${person.id}`, { method: "PATCH", body: JSON.stringify({ [field]: value || null }) });
      await load();
      setNotice(`${person.personnelNumber} updated.`);
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to update record."); }
  }

  async function showHistory(person: Person) {
    setError("");
    try { setHistory({ person, rows: await request<History[]>(`/personnel/${person.id}/history`) }); }
    catch (e) { setError(e instanceof Error ? e.message : "Unable to load history."); }
  }

  return <main className="site-shell staff-page">
    <section className="staff-heading"><div><div className="eyebrow"><span className="eyebrow-line" /> PERSONNEL ADMINISTRATION</div><h1>Personnel<br/><em>directory.</em></h1><p className="hero-description">Manage roleplay personnel records, ranks, appointments, and organizational assignments.</p></div><div className="queue-count"><span>REGISTERED PERSONNEL</span><strong>{people.length.toString().padStart(2,"0")}</strong><small>Records returned by directory search</small></div></section>
    {error && <p className="form-error" role="alert">{error}</p>}{notice && <p className="form-success" role="status">{notice}</p>}
    <section className="personnel-panel">
      <div className="personnel-panel-head"><div><span className="form-kicker">MASTER DIRECTORY</span><h2>Personnel records</h2></div><div className="personnel-search"><input aria-label="Search personnel" placeholder="Search number, Roblox name…" value={query} onChange={(e)=>setQuery(e.target.value)} onKeyDown={(e)=>{if(e.key==="Enter") void load(query).catch((x:unknown)=>setError(x instanceof Error?x.message:"Search failed."));}}/><button className="secondary-button" onClick={()=>void load(query).catch((x:unknown)=>setError(x instanceof Error?x.message:"Search failed."))}>Search</button></div></div>
      {!ready ? <p className="form-subtitle">Loading directory…</p> : people.length === 0 ? <p className="form-subtitle">No personnel records found.</p> : <div className="personnel-table-wrap"><table className="personnel-table"><thead><tr><th>PERSONNEL</th><th>RANK</th><th>POSITION AND OFFICE</th><th>STATUS</th><th>HISTORY</th></tr></thead><tbody>{people.map((p)=><tr key={p.id}>
          <td><strong>{p.user.displayName}</strong><small>{p.personnelNumber} · @{p.user.robloxUsername ?? "unknown"}</small>{p.position?.officialTitle && <small>{p.position.officialTitle}</small>}</td>
          <td>{canManage ? <select aria-label={`Rank of ${p.user.displayName}`} value={p.rank.id} onChange={(e)=>void change(p,"rankId",e.target.value,"the rank")}>{ranks.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select> : p.rank.name}</td>
          <td>{canManage ? <>
            <select aria-label={`Position of ${p.user.displayName}`} value={p.position?.id ?? ""} onChange={(e)=>void change(p,"positionId",e.target.value,"the position")}><option value="">No position</option>{p.position && !positions.some(x=>x.id===p.position?.id) && <option value={p.position.id}>{p.position.title} (retired)</option>}{positions.map(x=><option key={x.id} value={x.id}>{x.title}</option>)}</select>
            <select aria-label={`Office of ${p.user.displayName}`} value={p.organizationUnit?.id ?? ""} onChange={(e)=>void change(p,"organizationUnitId",e.target.value,"the office")}><option value="">Unassigned</option>{units.map(u=><option key={u.id} value={u.id}>{u.name}</option>)}</select>
          </> : <>{p.position?.title ?? "No position"}<small>{p.organizationUnit?.name ?? "Unassigned"}</small></>}{p.position?.classification && <small>{p.position.classification.replaceAll("_"," ")} position</small>}</td>
          <td>{canManage ? <select aria-label={`Status of ${p.user.displayName}`} value={p.status} onChange={(e)=>void change(p,"status",e.target.value,"the status")}>{["ACTIVE","INACTIVE","SUSPENDED","GRADUATED","DISCHARGED"].map(x=><option key={x}>{x}</option>)}</select> : <span className="status-pill">{p.status.replaceAll("_"," ")}</span>}</td>
          <td><button type="button" className="secondary-button" onClick={()=>void showHistory(p)}>View</button></td></tr>)}</tbody></table></div>}
    </section>
    {history && <section className="personnel-panel"><div className="personnel-panel-head"><div><span className="form-kicker">ASSIGNMENT HISTORY</span><h2>{history.person.user.displayName}</h2></div><button type="button" className="secondary-button" onClick={()=>setHistory(null)}>Close</button></div>
      {history.rows.length === 0 ? <p className="form-subtitle">No changes recorded since history tracking began.</p> : history.rows.map((row)=><p key={row.id} className="form-subtitle">{new Date(row.createdAt).toLocaleString()} · {row.actor} · {row.action === "PERSONNEL_REGISTERED" ? `Registered: ${describe(row.metadata?.to)}` : `${describe(row.metadata?.from)} → ${describe(row.metadata?.to)}`}</p>)}</section>}
    {canManage && <section className="personnel-create">
      <div><span className="form-kicker">NEW RECORD</span><h2>Register personnel</h2><p className="form-subtitle">Search for a staff account, then assign its rank, position, and office. Candidate accounts are not listed.</p></div>
      <form onSubmit={addPerson}>
        <label>FIND ACCOUNT<input value={accountQuery} onChange={(e)=>setAccountQuery(e.target.value)} onKeyDown={(e)=>{if(e.key==="Enter"){e.preventDefault();void findAccounts();}}} placeholder="Name, Roblox username, or email"/></label>
        <button type="button" className="secondary-button" disabled={accountQuery.trim().length < 2} onClick={()=>void findAccounts()}>Search accounts</button>
        {accounts && <label>ACCOUNT<select required value={form.userId} onChange={(e)=>setForm({...form,userId:e.target.value})}>{accounts.length === 0 && <option value="">No unregistered staff account matches</option>}{accounts.map(a=><option key={a.id} value={a.id}>{a.displayName}{a.robloxUsername ? ` (@${a.robloxUsername})` : ""}</option>)}</select></label>}
        <label>PERSONNEL NUMBER<input required minLength={2} maxLength={32} value={form.personnelNumber} onChange={(e)=>setForm({...form,personnelNumber:e.target.value})} placeholder="e.g. OCS-0001"/></label>
        <label>RANK<select required value={form.rankId} onChange={(e)=>setForm({...form,rankId:e.target.value})}><option value="">Select rank</option>{ranks.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
        <label>ORGANIZATIONAL UNIT<select value={form.organizationUnitId} onChange={(e)=>setForm({...form,organizationUnitId:e.target.value})}><option value="">Unassigned</option>{units.map(u=><option key={u.id} value={u.id}>{u.name}</option>)}</select></label>
        <label>POSITION<select value={form.positionId} onChange={(e)=>setForm({...form,positionId:e.target.value})}><option value="">No position</option>{positions.map(p=><option key={p.id} value={p.id}>{p.title}</option>)}</select></label>
        <button className="submit-button" disabled={busy || !ranks.length || !form.userId}>{busy ? "Saving…" : "Create personnel record"} <Icon name="arrow" /></button>
      </form>
    </section>}
    <footer><span>PMC OCS MANAGEMENT SYSTEM</span><span>UNOFFICIAL ROBLOX ROLEPLAY COMMUNITY PLATFORM</span><span>© {new Date().getFullYear()} OCS</span></footer>
  </main>;
}
