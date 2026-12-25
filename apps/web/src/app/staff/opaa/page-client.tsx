"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Icon, type IconName } from "../../../components/icon";
import { useSession } from "../../../components/session-context";
import { SlidingPill } from "../../../components/sliding-pill";
import { bentoSpanClass, moduleBentoSpan } from "../../../components/bento";
import { apiBlob, apiGet, formatApiError } from "../../../lib/api";

interface AdmissionsPipelineCounts {
  total: number;
  submitted: number;
  underReview: number;
  forCorrection: number;
  forExamination: number;
  examinationCompleted: number;
  passed: number;
  failed: number;
  finalApplication: number;
  forInterview: number;
  forSelectionBoard: number;
  awaitingCommandApproval: number;
  accepted: number;
  acceptedAwaitingRegistration: number;
  registeredCadets: number;
  waitlisted: number;
  rejected: number;
}

interface OpaaDashboardPayload {
  office: "OPAA";
  metrics: {
    pendingApplications: number;
    verificationQueue: number;
    activeCadets: number;
    activeBatches: number;
    activePersonnel: number;
    issuedCors: number;
    openHandoffs: number;
    activeCycles: number;
  };
  admissionsPipeline?: AdmissionsPipelineCounts;
  openCycle?: {
    id: string;
    slug: string;
    title: string;
    opensAt: string | null;
    closesAt: string | null;
    _count: { applications: number };
  } | null;
  batches?: {
    id: string;
    code: string;
    name: string;
    startsAt: string | null;
    _count: { cadets: number };
  }[];
  personalStaffDesk: {
    assignedApplications: { id: string; trackingCode: string; status: string; submittedAt: string | null; applicant: { displayName: string } }[];
    pendingVerificationCount: number;
    assignedHandoffs: { id: string; reference: string; fromOffice: string; summary: string; status: string; nextAction: string }[];
    unreadNotifications: { id: string; title: string; message: string; href: string | null; createdAt: string }[];
    responsibilities: string[];
  };
}

type OpaaView = "office" | "desk";

const OPAA_MODULES: { href: string; label: string; icon: IconName; desc: string }[] = [
  { href: "/staff/applications", label: "Applicant Management", icon: "file", desc: "Review incoming applications, verification checklists, dossiers, and Command endorsements." },
  { href: "/staff/screening", label: "Admission Processing", icon: "target", desc: "Manage weighted screening rubrics, entrance exams, interviews, and board recommendations." },
  { href: "/staff/degree-applications", label: "Degree Verification", icon: "fileCheck", desc: "Verify uploaded requirements and approve eligible degree admissions." },
  { href: "/staff/recruitment", label: "Recruitment Cycles", icon: "calendar", desc: "Create, schedule, edit, open, and close institutional recruitment cycles." },
  { href: "/staff/cadets", label: "Cadet Registration & Batches", icon: "cap", desc: "Register Command-approved candidates, assign batches, and hand off to OTAA." },
  { href: "/staff/personnel", label: "Personnel Records", icon: "people", desc: "Maintain official staff/faculty rosters, ranks, positions, and office assignments." },
  { href: "/staff/cor", label: "COR Management", icon: "shield", desc: "Generate, reissue, verify, and revoke Certificates of Registration." },
  { href: "/staff/alumni", label: "Records & Archives", icon: "archive", desc: "Maintain alumni registries, graduation archives, and historical records." },
  { href: "/staff/handoffs", label: "Office Handoffs", icon: "out", desc: "Coordinate formal document and workflow handoffs with OTAA and ODPA." },
];

export default function OpaaDashboardClient() {
  const session = useSession();
  const signedIn = session?.state === "signed-in" ? session : null;
  const [view, setView] = useState<OpaaView>("office");
  const [data, setData] = useState<OpaaDashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const payload = await apiGet<OpaaDashboardPayload>("/dashboards/opaa");
      setData(payload);
    } catch (cause) {
      setError(formatApiError(cause, "OPAA dashboard data is temporarily unavailable."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function downloadReport(endpoint: string, filename: string, label: string) {
    setExporting(label);
    setError("");
    setNotice("");
    try {
      const blob = await apiBlob(endpoint);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setNotice(`${label} downloaded.`);
    } catch (cause) {
      setError(formatApiError(cause, `Unable to export ${label}.`));
    } finally {
      setExporting(null);
    }
  }

  const m = data?.metrics;
  const p = data?.admissionsPipeline;
  const desk = data?.personalStaffDesk;

  const pipelineStages = [
    { label: "Submitted", value: p?.submitted, href: "/staff/applications" },
    { label: "Under Review", value: p?.underReview, href: "/staff/applications" },
    { label: "Entrance Exam", value: p ? p.forExamination + p.examinationCompleted : undefined, href: "/staff/screening" },
    { label: "Interviews", value: p?.forInterview, href: "/staff/screening" },
    { label: "Awaiting Command", value: p?.awaitingCommandApproval, href: "/staff/command#admissions" },
    { label: "Ready to Register", value: p?.acceptedAwaitingRegistration, href: "/staff/cadets" },
    { label: "Registered Cadets", value: p?.registeredCadets, href: "/staff/cadets" },
  ];

  return (
    <main className="site-shell staff-page dashboard-page">
      <section className="bento-grid bento-hero-grid" aria-label="OPAA dashboard header">
        <article className="command-banner bento-hero-card bento-span-xl">
          <div className="eyebrow">
            <span className="eyebrow-line" /> OFFICE OF PERSONNEL &amp; ADMINISTRATIVE AFFAIRS
          </div>
          {signedIn?.position && (
            <p className="bento-identity-line">
              {signedIn.displayName} · {signedIn.position.officialTitle}
            </p>
          )}
          <h1>
            OPAA <em>Operations.</em>
          </h1>
          <p>
            Admissions intake, verification, screening coordination, Command endorsement, cadet registration, batch
            administration, COR issuance, and institutional records — with your personal OPAA staff workload embedded
            directly inside this office workspace.
          </p>
        </article>

        <aside className="bento-side-summary bento-span-md" aria-label="OPAA key counts">
          <span className="form-kicker">OPAA SNAPSHOT</span>
          <div className="bento-stat-list">
            <div className="bento-stat-row">
              <strong>{m ? m.pendingApplications : "—"}</strong>
              <span>Applications awaiting review</span>
            </div>
            <div className="bento-stat-row">
              <strong>{p ? p.acceptedAwaitingRegistration : "—"}</strong>
              <span>Command-approved awaiting Cadet Reg</span>
            </div>
            <div className="bento-stat-row">
              <strong>{m ? m.activeCadets : "—"}</strong>
              <span>Active registered cadets</span>
            </div>
          </div>
          <div className="bento-side-actions">
            <Link className="bento-pill-link" href="/staff/applications">Open intake queue <Icon name="arrow" /></Link>
            <Link className="bento-text-link" href="/staff/cadets">Cadet registration <Icon name="out" /></Link>
          </div>
        </aside>
      </section>

      {error && (
        <section className="bento-error-banner" role="alert">
          <p>{error}</p>
          <button type="button" className="bento-retry" onClick={() => void load()}>Retry</button>
        </section>
      )}
      {notice && <p className="form-success" role="status">{notice}</p>}

      <div className="bento-filter-bar">
        <SlidingPill
          label="Switch between OPAA Office Operations and My OPAA Staff Desk"
          options={[
            { value: "office", label: "Office Operations", count: OPAA_MODULES.length },
            { value: "desk", label: "My OPAA Staff Desk", count: desk?.assignedApplications.length ?? 0 },
          ]}
          value={view}
          onChange={setView}
        />
      </div>

      {view === "office" ? (
        <>
          <section className="bento-panel" aria-label="Admissions pipeline funnel and OPAA reporting">
            <div className="bento-panel-head">
              <div>
                <span className="form-kicker">END-TO-END ADMISSIONS FUNNEL</span>
                <h2>Admissions Pipeline &amp; OPAA Reports</h2>
              </div>
              <div className="s6-filter-actions">
                <button
                  type="button"
                  className="secondary-button"
                  disabled={exporting !== null}
                  onClick={() => void downloadReport("/applications/export?format=pdf", "pmc-ocs-admissions-report.pdf", "Admissions PDF Report")}
                >
                  <Icon name="file" /> {exporting === "Admissions PDF Report" ? "Exporting…" : "Admissions PDF"}
                </button>
                <button
                  type="button"
                  className="secondary-button"
                  disabled={exporting !== null}
                  onClick={() => void downloadReport("/applications/export?format=excel", "pmc-ocs-admissions-report.xls", "Admissions Excel Report")}
                >
                  <Icon name="layers" /> {exporting === "Admissions Excel Report" ? "Exporting…" : "Admissions Excel"}
                </button>
                <button
                  type="button"
                  className="secondary-button"
                  disabled={exporting !== null}
                  onClick={() => void downloadReport("/cadets/export?format=pdf", "pmc-ocs-cadet-roster.pdf", "Cadet Roster PDF")}
                >
                  <Icon name="cap" /> {exporting === "Cadet Roster PDF" ? "Exporting…" : "Cadet Roster PDF"}
                </button>
              </div>
            </div>

            <div className="s6-pipeline-strip">
              {pipelineStages.map((stage) => (
                <Link key={stage.label} href={stage.href} className="s6-pipeline-chip">
                  <span>{stage.label}</span>
                  <strong>{typeof stage.value === "number" ? stage.value : "—"}</strong>
                </Link>
              ))}
            </div>

            <div className="s5-meta-grid">
              <div className="s5-meta-item">
                <span>Active Recruitment Cycle</span>
                <strong>
                  {data?.openCycle
                    ? `${data.openCycle.title} (${data.openCycle._count.applications} applicants)`
                    : "No open recruitment cycle"}
                </strong>
              </div>
              <div className="s5-meta-item">
                <span>Active Cadet Batches</span>
                <strong>
                  {data?.batches && data.batches.length > 0
                    ? data.batches.map((b) => `${b.code} (${b._count.cadets})`).join(" · ")
                    : `${m?.activeBatches ?? 0} active`}
                </strong>
              </div>
              <div className="s5-meta-item">
                <span>Total Applications Processed</span>
                <strong>{p ? `${p.total} total · ${p.waitlisted} waitlisted · ${p.rejected} rejected` : "—"}</strong>
              </div>
            </div>
          </section>

          <section className="bento-grid" aria-label="OPAA operational KPIs" id="reports">
            {[
              { label: "Pending applications", value: m?.pendingApplications, href: "/staff/applications", icon: "file" as IconName },
              { label: "Verification queue", value: m?.verificationQueue, href: "/staff/degree-applications", icon: "fileCheck" as IconName },
              { label: "Open recruitment cycles", value: m?.activeCycles, href: "/staff/recruitment", icon: "calendar" as IconName },
              { label: "Active batches", value: m?.activeBatches, href: "/staff/cadets", icon: "layers" as IconName },
              { label: "Active personnel", value: m?.activePersonnel, href: "/staff/personnel", icon: "people" as IconName },
              { label: "Open OPAA handoffs", value: m?.openHandoffs, href: "/staff/handoffs", icon: "out" as IconName },
            ].map((tile) => (
              <Link key={tile.label} href={tile.href} className={`bento-tile bento-span-sm${loading ? " is-loading" : ""}`}>
                <span className="bento-head">
                  <span className="bento-icon"><Icon name={tile.icon} /></span>
                  <span className="bento-label">{tile.label}</span>
                  <Icon name="out" className="bento-corner" />
                </span>
                <strong className="bento-value">{typeof tile.value === "number" ? tile.value : "—"}</strong>
                <small className="bento-note">{loading ? "Loading live count…" : "Live OPAA metric"}</small>
              </Link>
            ))}
          </section>

          <section className="bento-section" id="documents" aria-label="OPAA operational workspaces">
            <div className="bento-section-head">
              <h2>OPAA Workspaces</h2>
              <span className="bento-section-count">{OPAA_MODULES.length} workspaces</span>
            </div>
            <div className="bento-grid bento-modules">
              {OPAA_MODULES.map((mod, idx) => (
                <Link
                  key={mod.href}
                  href={mod.href}
                  className={`module-card bento-module-card ${bentoSpanClass(moduleBentoSpan(idx, OPAA_MODULES.length))}`}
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
        </>
      ) : (
        <section className="bento-grid" aria-label="Personal OPAA staff landing">
          <article className="bento-panel bento-span-lg">
            <div className="bento-panel-head">
              <div>
                <span className="form-kicker">ASSIGNED APPLICATION TASKS</span>
                <h3>Pending Applications &amp; Verifications</h3>
              </div>
              <span className="bento-section-count">{desk?.assignedApplications.length ?? 0} open</span>
            </div>
            {!desk || desk.assignedApplications.length === 0 ? (
              <p className="bento-empty-note">No pending application tasks assigned right now.</p>
            ) : (
              <div className="bento-list-stack">
                {desk.assignedApplications.map((app) => (
                  <Link key={app.id} href="/staff/applications" className="bento-record-row">
                    <div>
                      <strong>{app.trackingCode} · {app.applicant.displayName}</strong>
                      <small>{app.submittedAt ? `Submitted ${new Date(app.submittedAt).toLocaleDateString()}` : "Draft"}</small>
                    </div>
                    <span className="status-pill">{app.status.replaceAll("_", " ")}</span>
                  </Link>
                ))}
              </div>
            )}
          </article>

          <article className="bento-panel bento-span-lg">
            <div className="bento-panel-head">
              <div>
                <span className="form-kicker">ADMINISTRATIVE WORKLOAD</span>
                <h3>Assigned Handoffs &amp; Responsibilities</h3>
              </div>
            </div>
            <ul className="bento-check-list">
              {(desk?.responsibilities ?? [
                "Verify applicant submissions and admission documents.",
                "Process cadet registration, batch assignment, and COR issuance.",
                "Maintain official personnel records and respond to office handoffs.",
              ]).map((item) => (
                <li key={item}><Icon name="check" /> <span>{item}</span></li>
              ))}
            </ul>
            {desk && desk.assignedHandoffs.length > 0 && (
              <div className="bento-list-stack">
                {desk.assignedHandoffs.map((h) => (
                  <Link key={h.id} href="/staff/handoffs" className="bento-record-row">
                    <div>
                      <strong>{h.reference} ({h.fromOffice} → OPAA)</strong>
                      <small>{h.nextAction}</small>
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
        <span>OPAA WORKSPACE</span>
        <span>© {new Date().getFullYear()} OCS</span>
      </footer>
    </main>
  );
}
