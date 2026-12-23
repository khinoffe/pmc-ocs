"use client";

import { FormEvent, useState } from "react";
import { BrandMarks } from "../../../components/brand";
import { PortalNav } from "../../../components/portal-nav";

const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";
type Section = { label: string; hits: { title: string; detail: string; href: string }[]; hasMore: boolean };

export default function SearchPage() {
  const [query, setQuery] = useState("");
  const [term, setTerm] = useState("");
  const [page, setPage] = useState(1);
  const [type, setType] = useState("");
  const [sections, setSections] = useState<Section[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function run(q: string, nextPage: number) {
    setBusy(true); setError("");
    try {
      const response = await fetch(`${API}/search?q=${encodeURIComponent(q)}&page=${nextPage}`, { credentials: "include" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message ?? "Search failed.");
      setSections(data.sections); setTerm(q); setPage(nextPage);
    } catch (e) { setError(e instanceof Error ? e.message : "Search failed."); }
    finally { setBusy(false); }
  }
  function submit(event: FormEvent) {
    event.preventDefault(); setType("");
    if (query.trim().length >= 2) void run(query.trim(), 1);
    else setError("Enter at least two characters.");
  }
  const shown = (sections ?? []).filter((s) => !type || s.label === type);

  return <main className="site-shell staff-page">
    <nav className="topbar"><a className="brand" href="/"><BrandMarks /><span><strong>OFFICER CANDIDATE SCHOOL</strong><small>RECORD SEARCH</small></span></a><PortalNav area="staff" /></nav>
    <section className="command-banner"><h1><em>Search records.</em></h1><p>Names, emails, personnel, cadet and application numbers, subject codes, programs, offices, positions and ranks. Results include only what your account may read.</p></section>
    <section className="personnel-panel">
      <form className="queue-filters" onSubmit={submit}>
        <div><input aria-label="Search records" value={query} maxLength={80} onChange={(e) => setQuery(e.target.value)} placeholder="Search…" /></div>
        <div><select aria-label="Filter by record type" value={type} onChange={(e) => setType(e.target.value)}><option value="">All record types</option>{(sections ?? []).map((s) => <option key={s.label}>{s.label}</option>)}</select></div>
        <button className="submit-button" disabled={busy}>{busy ? "Searching…" : "Search"}</button>
      </form>
      {error && <p className="form-error" role="alert">{error}</p>}
      {sections && !shown.length && !busy && <p className="form-subtitle">No records found for “{term}”.</p>}
      {shown.map((section) => <div key={section.label}><h2>{section.label}</h2><div className="personnel-table-wrap"><table className="personnel-table"><tbody>{section.hits.map((hit, i) => <tr key={i}><td><a href={hit.href}><strong>{hit.title}</strong></a><small>{hit.detail}</small></td></tr>)}</tbody></table></div></div>)}
      {sections && (page > 1 || sections.some((s) => s.hasMore)) && <div style={{ display: "flex", gap: 10, marginTop: 18 }}>
        <button className="secondary-button" disabled={busy || page === 1} onClick={() => void run(term, page - 1)}>Previous</button>
        <button className="secondary-button" disabled={busy || !sections.some((s) => s.hasMore)} onClick={() => void run(term, page + 1)}>Next</button>
      </div>}
    </section>
  </main>;
}
