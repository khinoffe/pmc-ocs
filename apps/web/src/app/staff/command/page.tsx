"use client";
import Link from "next/link";
import { useEffect, useState } from "react";

const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";
type Count = { label: string; count: number };
type Overview = { generatedAt: string; applications: Count[]; cadets: Count[]; personnel: Count[]; discipline: Count[]; openHandoffs: Count[]; awaitingCommandDecision: number; publishedAnnouncements: number; audit: Count[] | null };

const words = (value: string) => value.replace(/[_.]/g, " ").toLowerCase();

function Panel({ kicker, title, rows }: { kicker: string; title: string; rows: Count[] }) {
  return <section className="personnel-panel"><div className="personnel-panel-head"><div><span className="form-kicker">{kicker}</span><h2>{title}</h2></div></div>
    {rows.length === 0 ? <p className="form-subtitle">No records yet.</p>
      : <div className="personnel-table-wrap"><table className="personnel-table"><tbody>{rows.map((row) => <tr key={row.label}><td>{words(row.label)}</td><td><strong>{row.count}</strong></td></tr>)}</tbody></table></div>}
  </section>;
}

export default function CommandPage() {
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    fetch(`${API}/command/overview`, { credentials: "include" })
      .then(async (response) => { if (!response.ok) throw new Error((await response.json().catch(() => ({}))).message ?? "Unable to load the overview."); return response.json(); })
      .then(setData)
      .catch((cause) => setError(cause instanceof Error ? cause.message : "Unable to load the overview."));
  }, []);

  return (
    <main className="site-shell staff-page">
      <section className="staff-heading"><div><div className="eyebrow"><span className="eyebrow-line" /> HIGH COMMAND</div><h1>Command<br /><em>overview.</em></h1><p className="hero-description">School-wide counts across the offices. Individual records stay with the office that owns them.</p></div></section>
      {error && <p className="form-error" role="alert">{error}</p>}
      {!data ? !error && <p className="form-subtitle">Loading the overview…</p> : <>
        <p className="form-subtitle">As of {new Date(data.generatedAt).toLocaleString()} · <Link href="/staff/discipline">{data.awaitingCommandDecision} major case(s) awaiting command decision</Link> · <Link href="/staff/handoffs">Office handoffs</Link> · {data.publishedAnnouncements} published announcement(s)</p>
        <div className="bento-panels">
        <Panel kicker="OPAA" title="Applications by status" rows={data.applications} />
        <Panel kicker="OPAA" title="Cadets by status" rows={data.cadets} />
        <Panel kicker="OPAA" title="Personnel by status" rows={data.personnel} />
        <Panel kicker="ODPA" title="Discipline cases by status" rows={data.discipline} />
        <Panel kicker="ALL OFFICES" title="Open handoffs" rows={data.openHandoffs} />
        {data.audit && <Panel kicker="LAST 30 DAYS" title="Most frequent audited actions" rows={data.audit} />}
        </div>
      </>}
      <footer><span>PMC OCS MANAGEMENT SYSTEM</span><span>UNOFFICIAL ROBLOX ROLEPLAY COMMUNITY PLATFORM</span><span>© {new Date().getFullYear()} OCS</span></footer>
    </main>
  );
}
