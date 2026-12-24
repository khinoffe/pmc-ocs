"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Icon, IconName } from "../../../components/icon";
import { SlidingPill, type SlidingPillOption } from "../../../components/sliding-pill";
import { sumCounts } from "../../../lib/dashboard-tiles";

type CommandView = "all" | "opaa" | "odpa" | "operations";
const COMMAND_VIEWS: readonly SlidingPillOption<CommandView>[] = [
  { value: "all", label: "All offices" },
  { value: "opaa", label: "OPAA" },
  { value: "odpa", label: "ODPA" },
  { value: "operations", label: "Operations" },
];

const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";
type Count = { label: string; count: number };
type Overview = {
  generatedAt: string;
  applications: Count[];
  cadets: Count[];
  personnel: Count[];
  discipline: Count[];
  openHandoffs: Count[];
  awaitingCommandDecision: number;
  publishedAnnouncements: number;
  audit: Count[] | null;
};

const words = (value: string) => value.replace(/[_.]/g, " ").toLowerCase();

function KpiTile({
  label,
  value,
  note,
  icon,
  href,
  span,
  featured,
}: {
  label: string;
  value: number;
  note: string;
  icon: IconName;
  href?: string;
  span: "sm" | "md" | "lg";
  featured?: boolean;
}) {
  const className = `bento-tile bento-span-${span}${featured ? " bento-tile--featured" : ""}`;
  const body = (
    <>
      <span className="bento-head">
        <span className="bento-icon"><Icon name={icon} /></span>
        <span className="bento-label">{label}</span>
        {href && <Icon name="out" className="bento-corner" />}
      </span>
      <strong className="bento-value">{value}</strong>
      <small className="bento-note">{note}</small>
    </>
  );
  if (href) return <Link className={className} href={href}>{body}</Link>;
  return <article className={className}>{body}</article>;
}

function Panel({
  kicker,
  title,
  rows,
  span = "md",
}: {
  kicker: string;
  title: string;
  rows: Count[];
  span?: "md" | "lg" | "full";
}) {
  return (
    <section className={`personnel-panel bento-panel bento-span-${span}`}>
      <div className="personnel-panel-head">
        <div>
          <span className="form-kicker">{kicker}</span>
          <h2>{title}</h2>
        </div>
        <span className="bento-section-count">{sumCounts(rows)} total</span>
      </div>
      {rows.length === 0 ? (
        <p className="form-subtitle">No records yet.</p>
      ) : (
        <div className="personnel-table-wrap">
          <table className="personnel-table">
            <tbody>
              {rows.map((row) => (
                <tr key={row.label}>
                  <td>{words(row.label)}</td>
                  <td className="bento-table-count"><strong>{row.count}</strong></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export default function CommandPage() {
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [view, setView] = useState<CommandView>("all");

  useEffect(() => {
    let active = true;
    setError("");
    setData(null);
    fetch(`${API}/command/overview`, { credentials: "include" })
      .then(async (response) => {
        if (!response.ok) throw new Error((await response.json().catch(() => ({}))).message ?? "Unable to load the overview.");
        return response.json();
      })
      .then((result) => { if (active) setData(result); })
      .catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : "Unable to load the overview."); });
    return () => { active = false; };
  }, [attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  return (
    <main className="site-shell staff-page dashboard-page">
      <section className="bento-grid bento-hero-grid" aria-label="High command header">
        <article className="command-banner bento-hero-card bento-span-xl">
          <div className="eyebrow"><span className="eyebrow-line" /> HIGH COMMAND</div>
          <h1>Command <em>overview.</em></h1>
          <p>School-wide counts across the offices. Individual records stay with the office that owns them.</p>
        </article>

        <aside className="bento-side-summary bento-span-md" aria-label="Snapshot status">
          <span className="form-kicker">REPORT SNAPSHOT</span>
          {data ? (
            <>
              <strong className="bento-snapshot-time">{new Date(data.generatedAt).toLocaleString()}</strong>
              <p className="bento-snapshot-note">Live aggregated totals from OPAA, OTAA, and ODPA.</p>
            </>
          ) : error ? (
            <p className="bento-snapshot-note">Overview could not be loaded.</p>
          ) : (
            <p className="bento-snapshot-note">Loading live office counts…</p>
          )}
          <div className="bento-side-actions">
            <button type="button" className="bento-retry" onClick={retry}>Refresh overview</button>
          </div>
        </aside>
      </section>

      {error && (
        <section className="bento-error-banner" role="alert">
          <p>{error}</p>
          <button type="button" className="bento-retry" onClick={retry}>Retry</button>
        </section>
      )}

      {!data && !error && (
        <section className="bento-grid" aria-busy="true" aria-label="Loading overview metrics">
          {["lg", "sm", "sm", "sm", "sm", "sm", "sm"].map((span, idx) => (
            <div key={idx} className={`bento-tile bento-span-${span} is-loading`}>
              <span className="bento-skeleton bento-skeleton-label" aria-hidden="true" />
              <span className="bento-skeleton bento-skeleton-value" aria-hidden="true" />
              <span className="bento-skeleton bento-skeleton-note" aria-hidden="true" />
            </div>
          ))}
        </section>
      )}

      {data && (
        <>
          <section className="bento-grid" aria-label="Key institutional counts">
            <KpiTile
              label="Awaiting command decision"
              value={data.awaitingCommandDecision}
              note={data.awaitingCommandDecision ? "Major discipline cases waiting" : "No case is waiting"}
              icon="scale"
              href="/staff/discipline"
              span="lg"
              featured
            />
            <KpiTile
              label="Open handoffs"
              value={sumCounts(data.openHandoffs)}
              note="Active items across offices"
              icon="out"
              href="/staff/handoffs"
              span="sm"
            />
            <KpiTile
              label="Announcements"
              value={data.publishedAnnouncements}
              note="Currently published notices"
              icon="megaphone"
              href="/staff/announcements"
              span="sm"
            />
            <KpiTile
              label="Applications"
              value={sumCounts(data.applications)}
              note="OPAA total across statuses"
              icon="file"
              span="sm"
            />
            <KpiTile
              label="Cadets"
              value={sumCounts(data.cadets)}
              note="OPAA cadet records"
              icon="cap"
              span="sm"
            />
            <KpiTile
              label="Personnel"
              value={sumCounts(data.personnel)}
              note="OPAA personnel records"
              icon="people"
              span="sm"
            />
            <KpiTile
              label="Discipline cases"
              value={sumCounts(data.discipline)}
              note="ODPA recorded cases"
              icon="shield"
              span="sm"
            />
          </section>

          <div className="bento-filter-bar">
            <SlidingPill
              label="Filter command overview by office"
              options={COMMAND_VIEWS}
              value={view}
              onChange={setView}
            />
          </div>

          <section className="bento-grid bento-panels" aria-label="Counts by office and status">
            {(view === "all" || view === "opaa") && (
              <Panel kicker="OPAA" title="Applications by status" rows={data.applications} span="lg" />
            )}
            {(view === "all" || view === "opaa") && (
              <Panel kicker="OPAA" title="Cadets by status" rows={data.cadets} span="lg" />
            )}
            {(view === "all" || view === "opaa") && (
              <Panel kicker="OPAA" title="Personnel by status" rows={data.personnel} span={view === "opaa" ? "full" : "md"} />
            )}
            {(view === "all" || view === "odpa") && (
              <Panel kicker="ODPA" title="Discipline cases by status" rows={data.discipline} span={view === "odpa" ? "full" : "md"} />
            )}
            {(view === "all" || view === "operations") && (
              <Panel kicker="ALL OFFICES" title="Open handoffs" rows={data.openHandoffs} span={view === "operations" ? "full" : "md"} />
            )}
            {(view === "all" || view === "operations") && data.audit && (
              <Panel kicker="LAST 30 DAYS" title="Most frequent audited actions" rows={data.audit} span="full" />
            )}
          </section>
        </>
      )}

      <footer><span>PMC OCS MANAGEMENT SYSTEM</span><span>UNOFFICIAL ROBLOX ROLEPLAY COMMUNITY PLATFORM</span><span>© {new Date().getFullYear()} OCS</span></footer>
    </main>
  );
}
