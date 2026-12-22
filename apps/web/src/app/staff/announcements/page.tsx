"use client";

import { FormEvent, useEffect, useState } from "react";
import { BrandMarks } from "../../../components/brand";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";
type Announcement = {
  id: string; slug: string; title: string; excerpt: string; content: string;
  isPublished: boolean; publishedAt: string | null; startsAt: string | null; endsAt: string | null; updatedAt: string;
};
type Draft = { title: string; excerpt: string; content: string; startsAt: string; endsAt: string; isPublished: boolean };
const emptyDraft: Draft = { title: "", excerpt: "", content: "", startsAt: "", endsAt: "", isPublished: false };

function toLocalInput(value: string | null) {
  if (!value) return "";
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}
function toIso(value: string) {
  return value ? new Date(value).toISOString() : null;
}

export default function StaffAnnouncementsPage() {
  const [items, setItems] = useState<Announcement[]>([]);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [editingId, setEditingId] = useState("");
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function load() {
    const response = await fetch(`${API_URL}/public/announcements/manage`, { credentials: "include" });
    const data = await response.json();
    if (!response.ok) throw new Error(data.message ?? "Announcement management access is required.");
    setItems(data);
  }

  useEffect(() => {
    let active = true;
    fetch(`${API_URL}/public/announcements/manage`, { credentials: "include" })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.message ?? "Sign in with an account that has announcements.manage permission.");
        if (active) setItems(data);
      })
      .catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : "Unable to load announcements."); })
      .finally(() => { if (active) setReady(true); });
    return () => { active = false; };
  }, []);

  function startEdit(item: Announcement) {
    setEditingId(item.id);
    setDraft({
      title: item.title, excerpt: item.excerpt, content: item.content,
      startsAt: toLocalInput(item.startsAt), endsAt: toLocalInput(item.endsAt), isPublished: item.isPublished,
    });
    setNotice("");
    setError("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function reset() { setDraft(emptyDraft); setEditingId(""); }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setError(""); setNotice("");
    const payload = {
      title: draft.title, excerpt: draft.excerpt, content: draft.content,
      startsAt: toIso(draft.startsAt), endsAt: toIso(draft.endsAt), isPublished: draft.isPublished,
    };
    try {
      const response = await fetch(editingId ? `${API_URL}/public/announcements/${editingId}` : `${API_URL}/public/announcements`, {
        method: editingId ? "PATCH" : "POST", credentials: "include",
        headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message ?? "Announcement could not be saved.");
      await load();
      setNotice(editingId ? "Announcement updated." : "Announcement created.");
      reset();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Announcement could not be saved."); }
    finally { setBusy(false); }
  }

  return (
    <main className="site-shell staff-page">
      <nav className="topbar">
        <a className="brand" href="/"><BrandMarks /><span><strong>OFFICER CANDIDATE SCHOOL</strong><small>RECRUITMENT OPERATIONS</small></span></a>
        <div className="staff-nav" aria-label="Staff workspace navigation"><a href="/staff">Overview</a><a href="/staff/applications">Applications</a><a href="/staff/personnel">Personnel</a><a href="/staff/academics">Academics</a><a href="/staff/announcements">Announcements</a><a href="/staff/screening">Screening</a><a href="/">Public portal ↗</a></div>
      </nav>
      <section className="staff-heading">
        <div><div className="eyebrow"><span className="eyebrow-line" /> STAFF WORKSPACE</div><h1>Public notices.<br /><em>Managed here.</em></h1><p className="hero-description">Create, edit, publish, and schedule the announcements displayed on the public recruitment homepage.</p></div>
        <div className="queue-count"><span>ANNOUNCEMENTS</span><strong>{items.length.toString().padStart(2, "0")}</strong><small>Latest 100 records</small></div>
      </section>
      {!ready ? <p className="form-subtitle">Loading announcement workspace…</p> : error && items.length === 0 ? <section className="login-card queue-empty"><h2>Staff access required.</h2><p className="form-subtitle">{error}</p><a className="submit-button button-link" href="/">Return to portal <span>→</span></a></section> : <>
        <section className="login-card announcement-editor">
          <div className="card-topline"><span>{editingId ? "EDIT ANNOUNCEMENT" : "NEW ANNOUNCEMENT"}</span><span className="lock-icon">◆</span></div>
          <p className="form-kicker">PUBLIC COMMUNICATIONS</p><h2>{editingId ? "Update notice." : "Create a notice."}</h2>
          <p className="form-subtitle">Drafts stay private. Published notices appear on the public homepage only during their schedule window.</p>
          <form onSubmit={save}>
            <label htmlFor="announcement-title">TITLE</label>
            <input id="announcement-title" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} minLength={4} maxLength={120} required placeholder="Announcement title" />
            <label htmlFor="announcement-excerpt">SHORT SUMMARY</label>
            <input id="announcement-excerpt" value={draft.excerpt} onChange={(e) => setDraft({ ...draft, excerpt: e.target.value })} minLength={4} maxLength={240} required placeholder="A short summary for the homepage" />
            <label htmlFor="announcement-content">FULL CONTENT</label>
            <textarea id="announcement-content" value={draft.content} onChange={(e) => setDraft({ ...draft, content: e.target.value })} minLength={10} maxLength={12000} required rows={6} placeholder="Write the full announcement…" />
            <div className="form-two-col">
              <div><label htmlFor="announcement-start">PUBLISH FROM (OPTIONAL)</label><input id="announcement-start" type="datetime-local" value={draft.startsAt} onChange={(e) => setDraft({ ...draft, startsAt: e.target.value })} /></div>
              <div><label htmlFor="announcement-end">PUBLISH UNTIL (OPTIONAL)</label><input id="announcement-end" type="datetime-local" value={draft.endsAt} onChange={(e) => setDraft({ ...draft, endsAt: e.target.value })} /></div>
            </div>
            <label className="announcement-publish-toggle"><input type="checkbox" checked={draft.isPublished} onChange={(e) => setDraft({ ...draft, isPublished: e.target.checked })} /> Publish this announcement (subject to schedule)</label>
            {error && <p className="form-error" role="alert">{error}</p>}
            {notice && <p className="form-success" role="status">{notice}</p>}
            <div className="announcement-editor-actions"><button className="submit-button" type="submit" disabled={busy}>{busy ? "Saving…" : editingId ? "Save changes" : "Create announcement"} <span>→</span></button>{editingId && <button className="secondary-button" type="button" onClick={reset}>Cancel editing</button>}</div>
          </form>
        </section>
        <section className="announcement-management-list">
          <div className="updates-heading"><div><div className="eyebrow"><span className="eyebrow-line" /> CONTENT REGISTER</div><h2>Existing announcements.</h2></div></div>
          {items.length === 0 ? <p className="empty-updates">No announcements have been created yet.</p> : items.map((item) => <article className="managed-announcement" key={item.id}>
            <div><span className={item.isPublished ? "managed-status is-published" : "managed-status"}>{item.isPublished ? "PUBLISHED" : "DRAFT"}</span><h3>{item.title}</h3><p>{item.excerpt}</p><small>{item.slug} · Updated {new Date(item.updatedAt).toLocaleString()}</small>{(item.startsAt || item.endsAt) && <small className="schedule-line">Schedule: {item.startsAt ? new Date(item.startsAt).toLocaleString() : "Immediately"} – {item.endsAt ? new Date(item.endsAt).toLocaleString() : "No end date"}</small>}</div>
            <button className="secondary-button" type="button" onClick={() => startEdit(item)}>Edit notice</button>
          </article>)}
        </section>
      </>}
      <footer><span>PMC OCS MANAGEMENT SYSTEM</span><span>UNOFFICIAL ROBLOX ROLEPLAY COMMUNITY PLATFORM</span><span>© {new Date().getFullYear()} OCS</span></footer>
    </main>
  );
}
