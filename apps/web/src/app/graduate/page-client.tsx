"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Icon, type IconName } from "../../components/icon";
import { useSession } from "../../components/session-context";
import { bentoSpanClass, moduleBentoSpan } from "../../components/bento";
import { apiGet, formatApiError } from "../../lib/api";

interface GraduateDashboardPayload {
  graduationRecord: {
    graduationNo: string;
    graduationDate: string;
    courseCode: string;
    programCode: string;
    honors: string | null;
    status: string;
  };
  commissioningRecord: {
    commissioningNo: string;
    rankName: string;
    unitName: string;
    positionName: string;
    commissionedAt: string;
  } | null;
  alumniRecord: {
    alumniNumber: string;
    status: string;
    currentRank: string | null;
    currentUnit: string | null;
    currentPosition: string | null;
  } | null;
  batch: { code: string; name: string } | null;
  academicHistory: {
    id: string;
    enrollmentNumber: string;
    degreeLevel: string;
    status: string;
    program: { code: string; name: string };
  }[];
  degreeApplications: {
    id: string;
    applicationNumber: string;
    status: string;
    targetProgram: { code: string; name: string };
  }[];
  activeAlumniCount: number;
  announcements: { id: string; slug: string; title: string; publishedAt: string | null }[];
}

const GRADUATE_SERVICES: { href: string; label: string; icon: IconName; desc: string }[] = [
  { href: "/candidate/graduation", label: "My Graduation Certificate", icon: "cap", desc: "Inspect your officially issued graduation record, honors, and commissioning credentials." },
  { href: "/candidate/transcript", label: "Academic History", icon: "book", desc: "Review completed training phases, subjects, and official OCS transcripts." },
  { href: "/candidate/degree-applications", label: "Post-Graduation Degree Applications", icon: "file", desc: "Apply for Master's or Doctorate degree tracks and track OPAA review progress." },
  { href: "/candidate/alumni", label: "Alumni Directory & Profile", icon: "people", desc: "Maintain your verified alumni standing, rank updates, and unit assignment." },
  { href: "/announcements", label: "Events & Announcements", icon: "megaphone", desc: "Follow alumni assemblies, commissioning ceremonies, and official school notices." },
  { href: "/candidate/discipline", label: "Report an Incident", icon: "scale", desc: "Submit a formal conduct report directly to ODPA." },
];

export default function GraduateDashboardClient() {
  const session = useSession();
  const signedIn = session?.state === "signed-in" ? session : null;
  const [data, setData] = useState<GraduateDashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const payload = await apiGet<GraduateDashboardPayload>("/dashboards/graduate");
      setData(payload);
    } catch (cause) {
      setError(formatApiError(cause, "Verified graduate records are temporarily unavailable."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <main className="site-shell staff-page dashboard-page">
      <section className="bento-grid bento-hero-grid" aria-label="Graduate and alumni header">
        <article className="command-banner bento-hero-card bento-span-xl">
          <div className="eyebrow">
            <span className="eyebrow-line" /> VERIFIED GRADUATE & ALUMNI PORTAL
          </div>
          <h1>
            OCS <em>Graduate & Alumni.</em>
          </h1>
          <p>
            Verified graduation credentials, complete academic history, post-graduation degree and faculty applications,
            and the official PMC Officer Candidate School alumni network.
          </p>
        </article>

        <aside className="bento-side-summary bento-span-md" aria-label="Verified credential summary">
          <span className="form-kicker">VERIFIED CREDENTIAL</span>
          <div className="bento-stat-list">
            <div className="bento-stat-row">
              <strong>{data?.graduationRecord?.graduationNo ?? (loading ? "…" : "Verified")}</strong>
              <span>Official graduation record</span>
            </div>
            <div className="bento-stat-row">
              <strong>{data?.alumniRecord?.alumniNumber ?? "—"}</strong>
              <span>Alumni registry number</span>
            </div>
            <div className="bento-stat-row">
              <strong>{typeof data?.activeAlumniCount === "number" ? data.activeAlumniCount : "—"}</strong>
              <span>Active verified alumni</span>
            </div>
          </div>
          <div className="bento-side-actions">
            <Link className="bento-pill-link" href="/candidate/graduation">Certificate <Icon name="arrow" /></Link>
            <Link className="bento-text-link" href="/candidate/alumni">Alumni profile <Icon name="out" /></Link>
          </div>
        </aside>
      </section>

      {error && (
        <section className="bento-error-banner" role="alert">
          <p>{error}</p>
          <button type="button" className="bento-retry" onClick={() => void load()}>Retry</button>
        </section>
      )}

      <section className="bento-grid" id="application-status" aria-label="Post-graduation pathways">
        <article className="bento-panel bento-span-lg" id="faculty-apply">
          <div className="bento-panel-head">
            <div>
              <span className="form-kicker">POST-GRADUATION PATHWAYS</span>
              <h3>Degree & Faculty Applications</h3>
            </div>
          </div>
          {data && data.degreeApplications.length > 0 ? (
            <div className="bento-list-stack">
              {data.degreeApplications.map((app) => (
                <Link key={app.id} href="/candidate/degree-applications" className="bento-record-row">
                  <div>
                    <strong>{app.applicationNumber} · {app.targetProgram.code}</strong>
                    <small>{app.targetProgram.name}</small>
                  </div>
                  <span className="status-pill">{app.status.replaceAll("_", " ")}</span>
                </Link>
              ))}
            </div>
          ) : (
            <p className="bento-empty-note">
              No active post-graduation degree applications. Verified graduates may apply for advanced degree tracks or express interest in OCS faculty appointments.
            </p>
          )}
          <div className="bento-side-actions">
            <Link className="bento-pill-link" href="/candidate/degree-applications">Apply for degree program <Icon name="arrow" /></Link>
            <Link className="bento-text-link" href="/help">Faculty application guidelines <Icon name="out" /></Link>
          </div>
        </article>

        <article className="bento-panel bento-span-lg" id="activities">
          <div className="bento-panel-head">
            <div>
              <span className="form-kicker">ALUMNI NETWORK</span>
              <h3>Activities, Commissioning & Achievements</h3>
            </div>
          </div>
          {data?.commissioningRecord ? (
            <div className="bento-highlight-box" id="achievements">
              <strong>Commissioned: {data.commissioningRecord.rankName}</strong>
              <p>{data.commissioningRecord.positionName} · {data.commissioningRecord.unitName}</p>
              <small>
                Commissioning No. {data.commissioningRecord.commissioningNo} ·{" "}
                {new Date(data.commissioningRecord.commissionedAt).toLocaleDateString()}
              </small>
            </div>
          ) : (
            <p className="bento-empty-note" id="achievements">
              {signedIn?.displayName ?? "Graduate"} — Your verified graduation status grants permanent access to alumni events, directory listings, and achievement recognition.
            </p>
          )}
          <div className="bento-side-actions">
            <Link className="bento-pill-link" href="/candidate/alumni">Alumni directory <Icon name="arrow" /></Link>
            <Link className="bento-text-link" href="/announcements">Events & notices <Icon name="out" /></Link>
          </div>
        </article>
      </section>

      <section className="bento-section" aria-label="Graduate services">
        <div className="bento-section-head">
          <h2>Graduate & Alumni Workspaces</h2>
          <span className="bento-section-count">{GRADUATE_SERVICES.length} services</span>
        </div>
        <div className="bento-grid bento-modules">
          {GRADUATE_SERVICES.map((svc, idx) => (
            <Link
              key={svc.href}
              href={svc.href}
              className={`module-card bento-module-card ${bentoSpanClass(moduleBentoSpan(idx, GRADUATE_SERVICES.length))}`}
            >
              <div className="bento-module-top">
                <span className="module-icon"><Icon name={svc.icon} /></span>
                <Icon name="out" className="bento-corner" />
              </div>
              <strong className="bento-module-title">{svc.label}</strong>
              <p>{svc.desc}</p>
              <span className="module-open">Open <Icon name="arrow" /></span>
            </Link>
          ))}
        </div>
      </section>

      <footer>
        <span>PMC OCS MANAGEMENT SYSTEM</span>
        <span>VERIFIED GRADUATE & ALUMNI PORTAL</span>
        <span>© {new Date().getFullYear()} OCS</span>
      </footer>
    </main>
  );
}
