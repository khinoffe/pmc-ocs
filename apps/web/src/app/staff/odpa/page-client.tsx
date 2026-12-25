"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { canAccessConfidentialDiscipline } from "@pmc-ocs/shared";
import { Icon, type IconName } from "../../../components/icon";
import { useSession } from "../../../components/session-context";
import { SlidingPill } from "../../../components/sliding-pill";
import { bentoSpanClass, moduleBentoSpan } from "../../../components/bento";
import { apiGet, formatApiError } from "../../../lib/api";

interface OdpaDashboardPayload {
  office: "ODPA";
  confidentialAccess: boolean;
  metrics: {
    reportedCases: number;
    activeInvestigations: number;
    scheduledHearings: number;
    pendingAppeals: number;
    openHandoffs: number;
    assignedEvidenceCount: number;
  };
  personalStaffDesk: {
    assignedCases: {
      id: string;
      caseNumber: string;
      category: string;
      severity: string;
      status: string;
      confidential: boolean;
      incidentAt: string;
      _count: { evidence: number; hearings: number };
    }[];
    upcomingHearings: {
      id: string;
      scheduledAt: string;
      location: string | null;
      status: string;
      disciplineCase: { caseNumber: string; category: string };
    }[];
    confidentialityNote: string;
  };
}

type OdpaView = "office" | "desk";

const ODPA_MODULES: { href: string; label: string; icon: IconName; desc: string }[] = [
  { href: "/staff/discipline", label: "Incident & Case Management", icon: "scale", desc: "Log incident reports, assign investigators, manage evidence, and track case progression." },
  { href: "/staff/discipline#hearings", label: "Hearing Management", icon: "gavel", desc: "Schedule disciplinary hearings, record outcomes, and maintain procedural fairness." },
  { href: "/staff/discipline#evidence", label: "Confidential Evidence Vault", icon: "lock", desc: "Upload and inspect case evidence under strict individual permission controls." },
  { href: "/staff/discipline#appeals", label: "Sanctions & Appeals", icon: "fileCheck", desc: "Track formal sanctions, warnings, suspensions, and independent appeal reviews." },
  { href: "/staff/handoffs", label: "Office Handoffs", icon: "out", desc: "Escalate major cases to School Command or coordinate clearances with OPAA." },
];

export default function OdpaDashboardClient() {
  const session = useSession();
  const signedIn = session?.state === "signed-in" ? session : null;
  const [view, setView] = useState<OdpaView>("office");
  const [data, setData] = useState<OdpaDashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const payload = await apiGet<OdpaDashboardPayload>("/dashboards/odpa");
      setData(payload);
    } catch (cause) {
      setError(formatApiError(cause, "ODPA disciplinary records are temporarily unavailable."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const confidentialAllowed =
    data?.confidentialAccess ??
    canAccessConfidentialDiscipline({
      userId: signedIn?.userId ?? "",
      roles: signedIn?.roles ?? [],
      rolePermissions: signedIn?.permissions ?? [],
      positionCode: signedIn?.position?.code ?? null,
      officeCode: signedIn?.officeCode ?? null,
      oicDelegation: signedIn?.oicDelegation ?? null,
    });

  const m = data?.metrics;
  const desk = data?.personalStaffDesk;

  return (
    <main className="site-shell staff-page dashboard-page">
      <section className="bento-grid bento-hero-grid" aria-label="ODPA dashboard header">
        <article className="command-banner bento-hero-card bento-span-xl">
          <div className="eyebrow">
            <span className="eyebrow-line" /> OFFICE OF DISCIPLINE & PERSONNEL ACCOUNTABILITY
          </div>
          {signedIn?.position && (
            <p className="bento-identity-line">
              {signedIn.displayName} · {signedIn.position.officialTitle}
            </p>
          )}
          <h1>
            ODPA <em>Accountability.</em>
          </h1>
          <p>
            Incident intake, case investigations, evidence protection, hearings, sanctions, appeals, and personnel
            accountability — with your personal ODPA investigative workload embedded inside this workspace.
          </p>
          <div className="bento-guardrail-note">
            <Icon name={confidentialAllowed ? "shield" : "lock"} />
            <span>
              {desk?.confidentialityNote ??
                (confidentialAllowed
                  ? "Confidential Clearance: Active for authorized confidential evidence and case files."
                  : "Confidential Clearance: Restricted — confidential evidence downloads require individual permission.")}
            </span>
          </div>
        </article>

        <aside className="bento-side-summary bento-span-md" aria-label="ODPA active counts">
          <span className="form-kicker">ODPA SNAPSHOT</span>
          <div className="bento-stat-list">
            <div className="bento-stat-row">
              <strong>{m ? m.reportedCases : "—"}</strong>
              <span>New reported incidents</span>
            </div>
            <div className="bento-stat-row">
              <strong>{m ? m.activeInvestigations : "—"}</strong>
              <span>Active investigations</span>
            </div>
            <div className="bento-stat-row">
              <strong>{m ? m.scheduledHearings : "—"}</strong>
              <span>Scheduled hearings</span>
            </div>
          </div>
          <div className="bento-side-actions">
            <Link className="bento-pill-link" href="/staff/discipline">Open case docket <Icon name="arrow" /></Link>
            <Link className="bento-text-link" href="/staff/handoffs">Handoffs <Icon name="out" /></Link>
          </div>
        </aside>
      </section>

      {error && (
        <section className="bento-error-banner" role="alert">
          <p>{error}</p>
          <button type="button" className="bento-retry" onClick={() => void load()}>Retry</button>
        </section>
      )}

      <div className="bento-filter-bar">
        <SlidingPill
          label="Switch between ODPA Disciplinary Operations and My ODPA Staff Desk"
          options={[
            { value: "office", label: "Disciplinary Operations", count: ODPA_MODULES.length },
            { value: "desk", label: "My ODPA Staff Desk", count: desk?.assignedCases.length ?? 0 },
          ]}
          value={view}
          onChange={setView}
        />
      </div>

      {view === "office" ? (
        <>
          <section className="bento-grid" id="reports" aria-label="ODPA operational KPIs">
            {[
              { label: "Reported incidents", value: m?.reportedCases, href: "/staff/discipline", icon: "alert" as IconName },
              { label: "Active investigations", value: m?.activeInvestigations, href: "/staff/discipline#investigations", icon: "target" as IconName },
              { label: "Scheduled hearings", value: m?.scheduledHearings, href: "/staff/discipline#hearings", icon: "gavel" as IconName },
              { label: "Pending appeals", value: m?.pendingAppeals, href: "/staff/discipline#appeals", icon: "fileCheck" as IconName },
            ].map((tile) => (
              <Link key={tile.label} href={tile.href} className={`bento-tile bento-span-sm${loading ? " is-loading" : ""}`}>
                <span className="bento-head">
                  <span className="bento-icon"><Icon name={tile.icon} /></span>
                  <span className="bento-label">{tile.label}</span>
                  <Icon name="out" className="bento-corner" />
                </span>
                <strong className="bento-value">{typeof tile.value === "number" ? tile.value : "—"}</strong>
                <small className="bento-note">{loading ? "Loading live count…" : "Live ODPA metric"}</small>
              </Link>
            ))}
          </section>

          <section className="bento-section" aria-label="ODPA workspaces">
            <div className="bento-section-head">
              <h2>ODPA Workspaces</h2>
              <span className="bento-section-count">{ODPA_MODULES.length} workspaces</span>
            </div>
            <div className="bento-grid bento-modules">
              {ODPA_MODULES.map((mod, idx) => (
                <Link
                  key={mod.href}
                  href={mod.href}
                  className={`module-card bento-module-card ${bentoSpanClass(moduleBentoSpan(idx, ODPA_MODULES.length))}`}
                >
                  <div className="bento-module-top">
                    <span className="module-icon"><Icon name={mod.icon} /></span>
                    <Icon name="out" className="bento-corner" />
                  </div>
                  <strong className="bento-module-title">{mod.label}</strong>
                  <p>{mod.desc}</p>
                  <span className="module-open">Open <Icon name="arrow" /></span>
                </Link>
              ))}
            </div>
          </section>

          <section className="bento-grid" id="warnings" aria-label="Sanctions and accountability records">
            <article className="bento-panel bento-span-md" id="suspensions">
              <span className="form-kicker">SANCTIONS & WARNINGS</span>
              <h3>Warning & Suspension Records</h3>
              <p className="bento-empty-note">
                Review active formal warnings, temporary suspensions, and corrective actions issued through ODPA decisions.
              </p>
              <Link className="bento-text-link" href="/staff/discipline">Open disciplinary cases <Icon name="arrow" /></Link>
            </article>
            <article className="bento-panel bento-span-md" id="accountability">
              <span className="form-kicker">PERSONNEL ACCOUNTABILITY</span>
              <h3>Institutional Conduct Standards</h3>
              <p className="bento-empty-note">
                Monitor compliance clearances for cadets and staff, ensuring unresolved major cases are escalated to School Command.
              </p>
              <Link className="bento-text-link" href="/staff/handoffs">Coordinate with offices <Icon name="arrow" /></Link>
            </article>
            <article className="bento-panel bento-span-md" id="history">
              <span className="form-kicker">ARCHIVE</span>
              <h3>Disciplinary History</h3>
              <p className="bento-empty-note">
                Closed and dismissed disciplinary cases remain auditable with complete chain-of-custody event logs.
              </p>
              <Link className="bento-text-link" href="/staff/discipline">Browse case history <Icon name="arrow" /></Link>
            </article>
          </section>
        </>
      ) : (
        <section className="bento-grid" aria-label="Personal ODPA staff desk">
          <article className="bento-panel bento-span-lg">
            <div className="bento-panel-head">
              <div>
                <span className="form-kicker">ASSIGNED INVESTIGATIONS</span>
                <h3>My Active Cases</h3>
              </div>
              <span className="bento-section-count">{desk?.assignedCases.length ?? 0} assigned</span>
            </div>
            {!desk || desk.assignedCases.length === 0 ? (
              <p className="bento-empty-note">No active investigations or disciplinary cases are currently assigned to you.</p>
            ) : (
              <div className="bento-list-stack">
                {desk.assignedCases.map((c) => (
                  <Link key={c.id} href="/staff/discipline" className="bento-record-row">
                    <div>
                      <strong>{c.caseNumber} · {c.category}</strong>
                      <small>
                        Severity: {c.severity} · {c._count.evidence} evidence · {c._count.hearings} hearings
                      </small>
                    </div>
                    <span className="status-pill">{c.status.replaceAll("_", " ")}</span>
                  </Link>
                ))}
              </div>
            )}
          </article>

          <article className="bento-panel bento-span-lg">
            <div className="bento-panel-head">
              <div>
                <span className="form-kicker">HEARINGS & DEADLINES</span>
                <h3>Upcoming Hearing Schedule</h3>
              </div>
              <span className="bento-section-count">{m?.assignedEvidenceCount ?? 0} evidence items</span>
            </div>
            {!desk || desk.upcomingHearings.length === 0 ? (
              <p className="bento-empty-note">No hearings are scheduled for your assigned cases right now.</p>
            ) : (
              <div className="bento-list-stack">
                {desk.upcomingHearings.map((h) => (
                  <Link key={h.id} href="/staff/discipline" className="bento-record-row">
                    <div>
                      <strong>{h.disciplineCase.caseNumber} · {h.disciplineCase.category}</strong>
                      <small>{new Date(h.scheduledAt).toLocaleString()} {h.location ? `· ${h.location}` : ""}</small>
                    </div>
                    <span className="status-pill">{h.status}</span>
                  </Link>
                ))}
              </div>
            )}
          </article>
        </section>
      )}

      <footer>
        <span>PMC OCS MANAGEMENT SYSTEM</span>
        <span>ODPA WORKSPACE</span>
        <span>© {new Date().getFullYear()} OCS</span>
      </footer>
    </main>
  );
}
