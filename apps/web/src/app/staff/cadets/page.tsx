"use client";

import { useCallback, useEffect, useState } from "react";

const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";
type Cadet = {
  id: string; cadetNumber: string; status: string; admittedAt: string; notes: string | null;
  user: { id: string; displayName: string; robloxUsername: string | null };
  batch: { id: string; code: string; name: string } | null;
  application: { trackingCode: string; program: string | null; course: string | null };
};
type Batch = { id: string; code: string; name: string; startsAt: string | null; endsAt: string | null; _count: { cadets: number } };

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API}${path}`, {
    ...init, credentials: "include",
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message ?? "Request failed.");
  return data as T;
}

const STATUSES = ["ACTIVE", "ON_LEAVE", "SUSPENDED", "GRADUATED", "DISMISSED"];

export default function CadetsPage() {
  const [cadets, setCadets] = useState<Cadet[]>([]);
  const [batches, setBatches] = useState<Batch[]>([]);
  const [query, setQuery] = useState("");
  const [applicationId, setApplicationId] = useState("");
  const [batchId, setBatchId] = useState("");
  const [batchForm, setBatchForm] = useState({ code: "", name: "", startsAt: "", endsAt: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadCadets = useCallback(async () => {
    const rows = await api<Cadet[]>(`/cadets?q=${encodeURIComponent(query)}`);
    setCadets(rows);
  }, [query]);
  const loadBatches = useCallback(async () => {
    setBatches(await api<Batch[]>("/cadets/batches"));
  }, []);

  useEffect(() => { void loadCadets().catch(e => setError(e instanceof Error ? e.message : "Unable to load cadets.")); }, [loadCadets]);
  useEffect(() => { void loadBatches().catch(e => setError(e instanceof Error ? e.message : "Unable to load batches.")); }, [loadBatches]);

  async function createBatch(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    try {
      await api("/cadets/batches", { method: "POST", body: JSON.stringify({
        ...batchForm, startsAt: batchForm.startsAt || undefined, endsAt: batchForm.endsAt || undefined,
      }) });
      setBatchForm({ code: "", name: "", startsAt: "", endsAt: "" });
      await loadBatches(); setNotice("Cadet batch created.");
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to create batch."); }
    finally { setBusy(false); }
  }

  async function enroll(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    try {
      const cadet = await api<Cadet>("/cadets/enroll", { method: "POST", body: JSON.stringify({
        applicationId: applicationId.trim(), batchId: batchId || undefined,
      }) });
      setApplicationId(""); await loadCadets(); setNotice(`Applicant enrolled as ${cadet.cadetNumber}.`);
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to enroll applicant."); }
    finally { setBusy(false); }
  }

  async function updateStatus(cadet: Cadet, status: string) {
    setBusy(true); setError(""); setNotice("");
    try {
      await api(`/cadets/${cadet.id}/status`, { method: "PATCH", body: JSON.stringify({ status, notes: cadet.notes ?? undefined }) });
      await loadCadets(); setNotice(`${cadet.cadetNumber} status updated to ${status.replaceAll("_", " ")}.`);
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to update cadet status."); }
    finally { setBusy(false); }
  }

  return <main className="site-shell staff-page">
    <nav className="topbar"><a className="brand" href="/"><span className="brand-mark">OCS</span><span><strong>OFFICER CANDIDATE SCHOOL</strong><small>CADET MANAGEMENT</small></span></a><div className="staff-nav"><a href="/staff/academics">Academics</a><a href="/staff/grading">Grading</a><a href="/staff/departments">Departments</a><a href="/">Public portal ↗</a></div></nav>
    <section className="staff-heading"><div><div className="eyebrow"><span className="eyebrow-line" /> CADET ADMINISTRATION</div><h1>Cadet<br/><em>registry.</em></h1><p className="hero-description">Enroll accepted applicants, organize training batches, and maintain cadet status records.</p></div><div className="queue-count"><span>REGISTERED CADETS</span><strong>{cadets.length.toString().padStart(2, "0")}</strong><small>Matching records shown</small></div></section>
    {error && <p className="form-error" role="alert">{error}</p>}{notice && <p className="form-success" role="status">{notice}</p>}
    <section className="personnel-create">
      <div><span className="form-kicker">CADET INTAKE</span><h2>Enroll accepted applicant</h2><p className="form-subtitle">Enter the application ID from the accepted applicant's record. Only accepted applications can be enrolled.</p></div>
      <form onSubmit={e => void enroll(e)}>
        <label>APPLICATION ID<input required value={applicationId} onChange={e => setApplicationId(e.target.value)} placeholder="Application record ID"/></label>
        <label>CADET BATCH<select value={batchId} onChange={e => setBatchId(e.target.value)}><option value="">No batch assignment</option>{batches.map(b => <option key={b.id} value={b.id}>{b.code} — {b.name}</option>)}</select></label>
        <button className="submit-button" disabled={busy || !applicationId.trim()}>{busy ? "Processing…" : "Enroll as cadet"} <span>→</span></button>
      </form>
      <form onSubmit={e => void createBatch(e)}>
        <label>BATCH CODE<input required maxLength={40} value={batchForm.code} onChange={e => setBatchForm({ ...batchForm, code: e.target.value })} placeholder="OCS-CLASS-2027"/></label>
        <label>BATCH NAME<input required maxLength={120} value={batchForm.name} onChange={e => setBatchForm({ ...batchForm, name: e.target.value })} placeholder="Officer Candidate Class 2027"/></label>
        <label>START DATE<input type="date" value={batchForm.startsAt} onChange={e => setBatchForm({ ...batchForm, startsAt: e.target.value })}/></label>
        <label>END DATE<input type="date" value={batchForm.endsAt} onChange={e => setBatchForm({ ...batchForm, endsAt: e.target.value })}/></label>
        <button className="submit-button" disabled={busy}>{busy ? "Saving…" : "Create batch"} <span>→</span></button>
      </form>
    </section>
    <section className="personnel-panel">
      <div className="personnel-panel-head"><div><span className="form-kicker">TRAINING COHORTS</span><h2>Cadet batches</h2></div></div>
      <div className="personnel-table-wrap"><table className="personnel-table"><thead><tr><th>BATCH</th><th>TRAINING PERIOD</th><th>CADETS</th></tr></thead><tbody>{batches.map(b => <tr key={b.id}><td><strong>{b.name}</strong><small>{b.code}</small></td><td>{b.startsAt ? new Date(b.startsAt).toLocaleDateString() : "TBD"} – {b.endsAt ? new Date(b.endsAt).toLocaleDateString() : "TBD"}</td><td>{b._count.cadets}</td></tr>)}{batches.length === 0 && <tr><td colSpan={3}>No active batches created.</td></tr>}</tbody></table></div>
    </section>
    <section className="personnel-panel">
      <div className="personnel-panel-head"><div><span className="form-kicker">CADET RECORDS</span><h2>Officer candidate registry</h2></div><input aria-label="Search cadets" value={query} onChange={e => setQuery(e.target.value)} placeholder="Search cadet, Roblox username, batch…"/></div>
      <div className="personnel-table-wrap"><table className="personnel-table"><thead><tr><th>CADET</th><th>BATCH / PROGRAM</th><th>ADMITTED</th><th>STATUS</th><th>UPDATE STATUS</th></tr></thead><tbody>{cadets.map(c => <tr key={c.id}><td><strong>{c.user.displayName}</strong><small>{c.cadetNumber} · @{c.user.robloxUsername ?? "—"}</small></td><td>{c.batch?.name ?? "Unassigned"}<small>{c.application.program ?? c.application.course ?? "OCS Applicant"}</small></td><td>{new Date(c.admittedAt).toLocaleDateString()}</td><td>{c.status.replaceAll("_", " ")}</td><td><select aria-label={`Update status for ${c.cadetNumber}`} value={c.status} disabled={busy} onChange={e => void updateStatus(c, e.target.value)}>{STATUSES.map(s => <option key={s} value={s}>{s.replaceAll("_", " ")}</option>)}</select></td></tr>)}{cadets.length === 0 && <tr><td colSpan={5}>No cadet records found.</td></tr>}</tbody></table></div>
    </section>
  </main>;
}
