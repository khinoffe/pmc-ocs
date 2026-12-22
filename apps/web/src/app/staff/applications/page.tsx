"use client";

import { useEffect, useState } from "react";
import { BrandMarks } from "../../../components/brand";
const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";
type Application = {
  id: string; trackingCode: string; status: string; declaredAge: number;
  currentRank: string; currentUnit: string; currentPosition: string; course: string; program: string; submittedAt: string;
  applicant: { displayName: string; robloxUsername: string | null; robloxUserId: string | null };
};
type Review = { id: string; action: string; notes: string | null; createdAt: string; reviewer: { id: string; displayName: string } };
type QueueResponse = { data: Application[]; pagination: { page: number; pageSize: number; total: number; totalPages: number; hasNextPage: boolean; hasPreviousPage: boolean } };
const NEXT: Record<string, string[]> = {
  SUBMITTED: ["UNDER_REVIEW", "FOR_CORRECTION", "REJECTED"], UNDER_REVIEW: ["FOR_CORRECTION", "FOR_EXAMINATION", "REJECTED"],
  FOR_CORRECTION: ["SUBMITTED", "REJECTED"], FOR_EXAMINATION: ["EXAMINATION_COMPLETED", "REJECTED"],
  EXAMINATION_COMPLETED: ["PASSED", "FAILED"], PASSED: ["FINAL_APPLICATION", "REJECTED", "WAITLISTED"],
  FINAL_APPLICATION: ["FOR_INTERVIEW", "REJECTED"], FOR_INTERVIEW: ["FOR_SELECTION_BOARD", "REJECTED"],
  FOR_SELECTION_BOARD: ["ACCEPTED", "REJECTED", "WAITLISTED"], WAITLISTED: ["ACCEPTED", "REJECTED"],
};
const STATUSES = ["SUBMITTED","UNDER_REVIEW","FOR_CORRECTION","FOR_EXAMINATION","EXAMINATION_COMPLETED","PASSED","FAILED","FINAL_APPLICATION","FOR_INTERVIEW","FOR_SELECTION_BOARD","ACCEPTED","REJECTED","WAITLISTED"];
export default function StaffApplicationsPage() {
  const [items, setItems] = useState<Application[]>([]);
  const [pagination, setPagination] = useState<QueueResponse["pagination"] | null>(null);
  const [authorized, setAuthorized] = useState(false);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState("");
  const [choices, setChoices] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(1);
  const [history, setHistory] = useState<Record<string, Review[]>>({});
  const [historyOpen, setHistoryOpen] = useState("");
  const [historyBusy, setHistoryBusy] = useState("");

  async function loadQueue(nextPage = page, nextSearch = search, nextStatus = statusFilter) {
    const params = new URLSearchParams({ page: String(nextPage), pageSize: "20" });
    if (nextSearch.trim()) params.set("search", nextSearch.trim());
    if (nextStatus) params.set("status", nextStatus);
    const response = await fetch(`${API_URL}/applications?${params.toString()}`, { credentials: "include" });
    const result = await response.json();
    if (!response.ok) throw new Error(result.message ?? "You do not have permission to view the recruitment queue.");
    setItems(result.data ?? []);
    setPagination(result.pagination ?? null);
    setPage(nextPage);
  }
  useEffect(() => {
    let active = true;
    async function init() {
      try {
        const me = await fetch(`${API_URL}/auth/me`, { credentials: "include" });
        if (!me.ok) { if (active) setError("Sign in with an authorized recruitment staff account."); return; }
        if (active) setAuthorized(true);
        await loadQueue(1, "", "");
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : "Unable to load the application queue.");
      } finally { if (active) setReady(true); }
    }
    void init();
    return () => { active = false; };
  }, []);
  async function applyFilters() {
    setError("");
    try { await loadQueue(1, search, statusFilter); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to filter applications."); }
  }
  async function updateStatus(item: Application) {
    const status = choices[item.id]; if (!status) return;
    setBusyId(item.id); setError("");
    try {
      const response = await fetch(`${API_URL}/applications/${item.id}/status`, {
        method: "PATCH", credentials: "include", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, notes: notes[item.id] ?? "" }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message ?? "Status update failed.");
      await loadQueue();
      setChoices((current) => { const next = { ...current }; delete next[item.id]; return next; });
      setNotes((current) => { const next = { ...current }; delete next[item.id]; return next; });
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Status update failed."); }
    finally { setBusyId(""); }
  }
  async function toggleHistory(id: string) {
    if (historyOpen === id) { setHistoryOpen(""); return; }
    setHistoryOpen(id);
    if (history[id]) return;
    setHistoryBusy(id);
    try {
      const response = await fetch(`${API_URL}/applications/${id}/history`, { credentials: "include" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message ?? "Unable to load review history.");
      setHistory((current) => ({ ...current, [id]: result }));
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to load review history."); }
    finally { setHistoryBusy(""); }
  }
  return (
    <main className="site-shell staff-page">
      <nav className="topbar"><a className="brand" href="/"><BrandMarks /><span><strong>OFFICER CANDIDATE SCHOOL</strong><small>RECRUITMENT OPERATIONS</small></span></a><div className="staff-nav" aria-label="Staff workspace navigation"><a href="/staff">Overview</a><a href="/staff/applications">Applications</a><a href="/staff/personnel">Personnel</a><a href="/staff/academics">Academics</a><a href="/staff/announcements">Announcements</a><a href="/staff/screening">Screening</a><a href="/">Public portal ↗</a></div></nav>
      <section className="staff-heading"><div><div className="eyebrow"><span className="eyebrow-line" /> STAFF WORKSPACE</div><h1>Application<br /><em>review queue.</em></h1><p className="hero-description">Review submitted candidate profiles and record each recruitment decision. Every status change is retained in the audit trail.</p></div><div className="queue-count"><span>TOTAL MATCHES</span><strong>{(pagination?.total ?? 0).toString().padStart(2, "0")}</strong><small>Applications matching your filters</small></div></section>
      {authorized && <section className="queue-filters"><div><label htmlFor="queue-search">SEARCH CANDIDATES</label><input id="queue-search" value={search} onChange={(e) => setSearch(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") void applyFilters(); }} placeholder="Tracking code, Roblox ID, username, unit…" /></div><div><label htmlFor="queue-status">APPLICATION STATUS</label><select id="queue-status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}><option value="">All statuses</option>{STATUSES.map((s) => <option key={s} value={s}>{s.replaceAll("_", " ")}</option>)}</select></div><button className="submit-button" onClick={() => void applyFilters()}>Apply filters <span>→</span></button></section>}
      {!ready ? <p className="form-subtitle">Loading recruitment queue…</p> : !authorized ? <section className="login-card queue-empty"><h2>Staff sign-in required.</h2><p className="form-subtitle">{error || "Please sign in with an authorized account."}</p><a className="submit-button button-link" href="/">Go to sign in <span>→</span></a></section> : error ? <p className="form-error" role="alert">{error}</p> : items.length === 0 ? <section className="login-card queue-empty"><h2>No applications found.</h2><p className="form-subtitle">Try a different search or status filter, or check again after new submissions.</p></section> : <section className="application-queue">{items.map((item) => <article className="application-review-card" key={item.id}>
        <div className="application-card-head"><div><span className="application-code">{item.trackingCode}</span><h2>{item.applicant.displayName}</h2><p>@{item.applicant.robloxUsername || "Roblox username unavailable"} · ID {item.applicant.robloxUserId || "—"}</p></div><span className="status-pill">{item.status.replaceAll("_", " ")}</span></div>
        <div className="candidate-facts"><div><small>ROLEPLAY AGE</small><strong>{item.declaredAge}</strong></div><div><small>CURRENT RANK</small><strong>{item.currentRank}</strong></div><div><small>UNIT / DIVISION</small><strong>{item.currentUnit}</strong></div><div><small>POSITION</small><strong>{item.currentPosition}</strong></div><div><small>COURSE</small><strong>{item.course}</strong></div><div><small>PROGRAM</small><strong>{item.program}</strong></div></div>
        <div className="review-actions"><div><label htmlFor={`next-${item.id}`}>NEXT STATUS</label><select id={`next-${item.id}`} value={choices[item.id] ?? ""} onChange={(e) => setChoices((current) => ({ ...current, [item.id]: e.target.value }))}><option value="">Select a valid transition</option>{(NEXT[item.status] ?? []).map((status) => <option value={status} key={status}>{status.replaceAll("_", " ")}</option>)}</select></div><div><label htmlFor={`notes-${item.id}`}>REVIEW NOTE (OPTIONAL)</label><input id={`notes-${item.id}`} value={notes[item.id] ?? ""} onChange={(e) => setNotes((current) => ({ ...current, [item.id]: e.target.value }))} placeholder="Record a brief decision note" maxLength={2000} /></div><button className="submit-button" disabled={!choices[item.id] || busyId === item.id} onClick={() => updateStatus(item)}>{busyId === item.id ? "Saving…" : "Record decision"} <span>→</span></button></div>
        <div className="review-history-toggle"><button type="button" className="text-button" onClick={() => void toggleHistory(item.id)}>{historyOpen === item.id ? "Hide review history" : "View review history"} <span>↗</span></button></div>
        {historyOpen === item.id && <div className="review-history">{historyBusy === item.id ? <p>Loading review history…</p> : (history[item.id] ?? []).length === 0 ? <p>No review actions recorded yet.</p> : (history[item.id] ?? []).map((entry) => <div className="review-history-entry" key={entry.id}><strong>{entry.action.replaceAll("_", " ")}</strong><span>{entry.reviewer.displayName} · {new Date(entry.createdAt).toLocaleString()}</span>{entry.notes && <p>{entry.notes}</p>}</div>)}</div>}
        <p className="submitted-date">Submitted {new Date(item.submittedAt).toLocaleString()}</p>
      </article>)}</section>}
      {authorized && pagination && pagination.totalPages > 1 && <div className="queue-pagination"><button className="secondary-button" disabled={!pagination.hasPreviousPage} onClick={() => void loadQueue(page - 1)}>Previous</button><span>Page {pagination.page} of {pagination.totalPages}</span><button className="secondary-button" disabled={!pagination.hasNextPage} onClick={() => void loadQueue(page + 1)}>Next</button></div>}
      <footer><span>PMC OCS MANAGEMENT SYSTEM</span><span>UNOFFICIAL ROBLOX ROLEPLAY COMMUNITY PLATFORM</span><span>© {new Date().getFullYear()} OCS</span></footer>
    </main>
  );
}
