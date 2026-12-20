"use client";

import { FormEvent, useEffect, useState } from "react";
const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";
type Cycle = { id: string; slug: string; title: string; description: string | null; status: "DRAFT" | "OPEN" | "CLOSED" | "ARCHIVED"; opensAt: string | null; closesAt: string | null; createdAt: string; _count?: { applications: number } };
type Draft = { title: string; slug: string; description: string; opensAt: string; closesAt: string };
const emptyDraft: Draft = { title: "", slug: "", description: "", opensAt: "", closesAt: "" };
function dateInput(value: string | null) { if (!value) return ""; const date = new Date(value); return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16); }
function slugify(value: string) { return value.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 150); }
export default function StaffRecruitmentPage() {
  const [cycles, setCycles] = useState<Cycle[]>([]);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  async function load() {
    const response = await fetch(`${API_URL}/public/recruitment-cycles/manage`, { credentials: "include" });
    const data = await response.json();
    if (!response.ok) throw new Error(data.message ?? "Recruitment management access is required.");
    setCycles(data);
  }
  useEffect(() => {
    let active = true;
    fetch(`${API_URL}/public/recruitment-cycles/manage`, { credentials: "include" })
      .then(async (response) => { const data = await response.json(); if (!response.ok) throw new Error(data.message ?? "Sign in with recruitment.manage permission."); if (active) setCycles(data); })
      .catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : "Unable to load recruitment cycles."); })
      .finally(() => { if (active) setReady(true); });
    return () => { active = false; };
  }, []);
  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch(`${API_URL}/public/recruitment-cycles`, {
        method: "POST", credentials: "include", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: draft.title, slug: draft.slug || slugify(draft.title), description: draft.description,
          opensAt: draft.opensAt ? new Date(draft.opensAt).toISOString() : undefined,
          closesAt: draft.closesAt ? new Date(draft.closesAt).toISOString() : undefined,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message ?? "Recruitment cycle could not be created.");
      await load(); setDraft(emptyDraft); setNotice("Recruitment cycle created as a draft. Open it when it is ready.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Recruitment cycle could not be created."); }
    finally { setBusy(false); }
  }
  async function changeStatus(cycle: Cycle, status: "OPEN" | "CLOSED" | "ARCHIVED") {
    setBusyId(cycle.id); setError(""); setNotice("");
    try {
      const response = await fetch(`${API_URL}/public/recruitment-cycles/${cycle.id}/status`, {
        method: "PATCH", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message ?? "Recruitment cycle status could not be updated.");
      await load(); setNotice(`“${cycle.title}” is now ${status.toLowerCase()}.`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Status update failed."); }
    finally { setBusyId(""); }
  }
  return (
    <main className="site-shell staff-page">
      <nav className="topbar"><a className="brand" href="/"><span className="brand-mark">OCS</span><span><strong>OFFICER CANDIDATE SCHOOL</strong><small>RECRUITMENT OPERATIONS</small></span></a><div className="staff-nav"><a href="/staff/applications">Application queue</a><a href="/staff/announcements">Announcements</a><a href="/notifications">Notifications</a><a href="/">Public portal ↗</a></div></nav>
      <section className="staff-heading"><div><div className="eyebrow"><span className="eyebrow-line" /> STAFF WORKSPACE</div><h1>Recruitment<br /><em>cycle control.</em></h1><p className="hero-description">Create intake periods, set opening and closing dates, and control which recruitment cycle accepts candidate applications.</p></div><div className="queue-count"><span>RECRUITMENT CYCLES</span><strong>{cycles.length.toString().padStart(2, "0")}</strong><small>Latest 100 records</small></div></section>
      {!ready ? <p className="form-subtitle">Loading recruitment cycles…</p> : error && cycles.length === 0 ? <section className="login-card queue-empty"><h2>Staff access required.</h2><p className="form-subtitle">{error}</p><a className="submit-button button-link" href="/">Return to portal <span>→</span></a></section> : <>
        <section className="login-card announcement-editor">
          <div className="card-topline"><span>NEW RECRUITMENT CYCLE</span><span className="lock-icon">◆</span></div><p className="form-kicker">CANDIDATE INTAKE</p><h2>Create an intake period.</h2><p className="form-subtitle">New cycles begin as drafts. Opening a cycle automatically closes any other currently open cycle.</p>
          <form onSubmit={create}>
            <label htmlFor="cycle-title">CYCLE TITLE</label><input id="cycle-title" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value, slug: draft.slug || slugify(e.target.value) })} minLength={4} maxLength={120} required placeholder="e.g. Officer Candidate Class 2027-A" />
            <label htmlFor="cycle-slug">PUBLIC SLUG</label><input id="cycle-slug" value={draft.slug} onChange={(e) => setDraft({ ...draft, slug: slugify(e.target.value) })} minLength={3} maxLength={160} required placeholder="officer-candidate-class-2027-a" />
            <label htmlFor="cycle-description">DESCRIPTION (OPTIONAL)</label><textarea id="cycle-description" rows={3} maxLength={2000} value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} placeholder="Describe the recruitment intake…" />
            <div className="form-two-col"><div><label htmlFor="cycle-open">OPENS AT (OPTIONAL)</label><input id="cycle-open" type="datetime-local" value={draft.opensAt} onChange={(e) => setDraft({ ...draft, opensAt: e.target.value })} /></div><div><label htmlFor="cycle-close">CLOSES AT (OPTIONAL)</label><input id="cycle-close" type="datetime-local" value={draft.closesAt} onChange={(e) => setDraft({ ...draft, closesAt: e.target.value })} /></div></div>
            {error && <p className="form-error" role="alert">{error}</p>}{notice && <p className="form-success" role="status">{notice}</p>}
            <button className="submit-button" type="submit" disabled={busy}>{busy ? "Creating…" : "Create draft cycle"} <span>→</span></button>
          </form>
        </section>
        <section className="announcement-management-list"><div className="updates-heading"><div><div className="eyebrow"><span className="eyebrow-line" /> INTAKE REGISTER</div><h2>Recruitment cycles.</h2></div></div>
          {cycles.length === 0 ? <p className="empty-updates">No recruitment cycles have been created yet.</p> : cycles.map((cycle) => <article className="managed-announcement" key={cycle.id}>
            <div><span className={`managed-status ${cycle.status === "OPEN" ? "is-published" : ""}`}>{cycle.status}</span><h3>{cycle.title}</h3><p>{cycle.description || "No description provided."}</p><small>{cycle.slug} · {(cycle._count?.applications ?? 0)} application(s)</small><small className="schedule-line">{cycle.opensAt ? new Date(cycle.opensAt).toLocaleString() : "No opening date"} – {cycle.closesAt ? new Date(cycle.closesAt).toLocaleString() : "No closing date"}</small></div>
            <div className="cycle-actions">{cycle.status === "DRAFT" && <button className="secondary-button" disabled={busyId === cycle.id} onClick={() => void changeStatus(cycle, "OPEN")}>Open cycle</button>}{cycle.status === "OPEN" && <button className="secondary-button" disabled={busyId === cycle.id} onClick={() => void changeStatus(cycle, "CLOSED")}>Close cycle</button>}{cycle.status !== "ARCHIVED" && cycle.status !== "OPEN" && <button className="secondary-button" disabled={busyId === cycle.id} onClick={() => void changeStatus(cycle, "ARCHIVED")}>Archive</button>}</div>
          </article>)}
        </section>
      </>}
      <footer><span>PMC OCS MANAGEMENT SYSTEM</span><span>UNOFFICIAL ROBLOX ROLEPLAY COMMUNITY PLATFORM</span><span>© {new Date().getFullYear()} OCS</span></footer>
    </main>
  );
}
