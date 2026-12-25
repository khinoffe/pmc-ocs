"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Icon, type IconName } from "../../components/icon";
import { useSession } from "../../components/session-context";
import { bentoSpanClass, moduleBentoSpan } from "../../components/bento";
import { apiGet, formatApiError } from "../../lib/api";

interface CadetDashboardPayload {
  cadetRecord: {
    id: string;
    cadetNumber: string;
    status: string;
    admittedAt: string;
    batch?: { code: string; name: string } | null;
  } | null;
  activeEnrollment: {
    id: string;
    enrollmentNumber: string;
    status: string;
    degreeLevel: string;
    program: { code: string; name: string };
  } | null;
  latestCor: { id: string; corNumber: string; status: string; issuedAt: string } | null;
  attendance: { status: string; count: number }[];
  recentGrades: {
    id: string;
    score: number;
    updatedAt: string;
    assessment: { title: string; maxScore: number; subject: { code: string; title: string } };
  }[];
  ownDisciplineCount: number;
  announcements: { id: string; slug: string; title: string; publishedAt: string | null }[];
  unreadNotifications: number;
}

const CADET_SERVICES: { href: string; label: string; icon: IconName; desc: string }[] = [
  { href: "/candidate/transcript", label: "My Grades & Academic Records", icon: "award", desc: "Review released assessment scores, subjects, and official academic transcripts." },
  { href: "/candidate/attendance", label: "Classroom Sessions & Attendance", icon: "check", desc: "Inspect your classroom session schedule and recorded attendance standing." },
  { href: "/candidate/exams", label: "Examinations", icon: "target", desc: "Open assigned examinations and check scheduled assessment windows." },
  { href: "/candidate/cor", label: "My Certificate of Registration", icon: "shield", desc: "Download and verify your official OPAA-issued Certificate of Registration." },
  { href: "/candidate/discipline", label: "Report an Incident", icon: "scale", desc: "Submit a confidential conduct report or review notices involving your account." },
  { href: "/announcements", label: "School Announcements", icon: "megaphone", desc: "Read official notices, schedules, and formations published by OCS." },
];

export default function CadetDashboardClient() {
  const session = useSession();
  const signedIn = session?.state === "signed-in" ? session : null;
  const [data, setData] = useState<CadetDashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const payload = await apiGet<CadetDashboardPayload>("/dashboards/cadet");
      setData(payload);
    } catch (cause) {
      setError(formatApiError(cause, "Cadet records are temporarily unavailable."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const presentCount = data?.attendance.find((row) => row.status === "PRESENT")?.count ?? 0;
  const totalAttendance = (data?.attendance ?? []).reduce((acc, row) => acc + row.count, 0);

  return (
    <main className="site-shell staff-page dashboard-page">
      <section className="bento-grid bento-hero-grid" aria-label="Cadet dashboard header">
        <article className="bento-welcome-card bento-span-xl">
          <div className="eyebrow">
            <span className="eyebrow-line" /> OFFICER CADET WORKSPACE
          </div>
          <h1>
            Cadet <em>Command Deck.</em>
          </h1>
          <p className="hero-description">
            Your subjects, class schedule, examinations, grades, attendance, Certificate of Registration, and official
            requests — strictly isolated to your own authorized cadet record.
          </p>
        </article>

        <aside className="candidate-identity bento-identity-card bento-span-md" id="personnel" aria-label="Cadet identity">
          <span className="form-kicker">CADET RECORD</span>
          <strong>{signedIn?.displayName ?? "Officer Cadet"}</strong>
          <span>
            {data?.cadetRecord?.cadetNumber
              ? `Cadet No. ${data.cadetRecord.cadetNumber}`
              : signedIn?.robloxUsername
                ? `@${signedIn.robloxUsername}`
                : "Verified Cadet Account"}
          </span>
          <small>
            {data?.cadetRecord?.batch
              ? `${data.cadetRecord.batch.name} · ${data.cadetRecord.status}`
              : "Personal record isolation active"}
          </small>
        </aside>
      </section>

      {error && (
        <section className="bento-error-banner" role="alert">
          <p>{error}</p>
          <button type="button" className="bento-retry" onClick={() => void load()}>Retry</button>
        </section>
      )}

      <section className="bento-grid" aria-label="Cadet summary KPIs">
        <Link href="/candidate/cor" className={`bento-tile bento-span-sm${loading ? " is-loading" : ""}`}>
          <span className="bento-head">
            <span className="bento-icon"><Icon name="shield" /></span>
            <span className="bento-label">Certificate of Registration</span>
            <Icon name="out" className="bento-corner" />
          </span>
          <strong className="bento-value">{data?.latestCor ? data.latestCor.status : "—"}</strong>
          <small className="bento-note">{data?.latestCor ? data.latestCor.corNumber : "Check COR status"}</small>
        </Link>

        <Link href="/candidate/transcript" className={`bento-tile bento-span-sm${loading ? " is-loading" : ""}`}>
          <span className="bento-head">
            <span className="bento-icon"><Icon name="book" /></span>
            <span className="bento-label">Active Program</span>
            <Icon name="out" className="bento-corner" />
          </span>
          <strong className="bento-value">{data?.activeEnrollment?.program.code ?? "—"}</strong>
          <small className="bento-note">{data?.activeEnrollment?.program.name ?? "View enrollment"}</small>
        </Link>

        <Link href="/candidate/attendance" className={`bento-tile bento-span-sm${loading ? " is-loading" : ""}`}>
          <span className="bento-head">
            <span className="bento-icon"><Icon name="check" /></span>
            <span className="bento-label">Attendance Standing</span>
            <Icon name="out" className="bento-corner" />
          </span>
          <strong className="bento-value">{totalAttendance > 0 ? `${presentCount}/${totalAttendance}` : "—"}</strong>
          <small className="bento-note">Present sessions recorded</small>
        </Link>

        <Link href="/candidate/discipline" className={`bento-tile bento-span-sm${loading ? " is-loading" : ""}`}>
          <span className="bento-head">
            <span className="bento-icon"><Icon name="scale" /></span>
            <span className="bento-label">My Discipline Notices</span>
            <Icon name="out" className="bento-corner" />
          </span>
          <strong className="bento-value">{typeof data?.ownDisciplineCount === "number" ? data.ownDisciplineCount : "—"}</strong>
          <small className="bento-note">Private account records only</small>
        </Link>
      </section>

      <section className="bento-grid" id="subjects" aria-label="Grades and requests">
        <article className="bento-panel bento-span-lg" id="schedule">
          <div className="bento-panel-head">
            <div>
              <span className="form-kicker">RECENT EVALUATIONS</span>
              <h3>My Latest Released Grades</h3>
            </div>
            <Link className="bento-text-link" href="/candidate/transcript">Full transcript <Icon name="arrow" /></Link>
          </div>
          {!data || data.recentGrades.length === 0 ? (
            <p className="bento-empty-note">No graded assessments have been released for your account yet.</p>
          ) : (
            <div className="bento-list-stack">
              {data.recentGrades.map((grade) => (
                <div key={grade.id} className="bento-record-row">
                  <div>
                    <strong>{grade.assessment.subject.code} · {grade.assessment.title}</strong>
                    <small>{grade.assessment.subject.title}</small>
                  </div>
                  <span className="status-pill">{grade.score} / {grade.assessment.maxScore}</span>
                </div>
              ))}
            </div>
          )}
        </article>

        <article className="bento-panel bento-span-lg" id="inc">
          <div className="bento-panel-head">
            <div>
              <span className="form-kicker">OFFICIAL REQUESTS</span>
              <h3>INC, Subject Drops & Document Requests</h3>
            </div>
          </div>
          <ul className="bento-check-list" id="drops">
            <li><Icon name="alert" /> <span><strong>INC Completion Requests:</strong> Coordinate with your OTAA subject instructor through official academic records.</span></li>
            <li><Icon name="file" /> <span><strong>Subject Drop Requests:</strong> Formal drops require OTAA verification before registrar adjustment.</span></li>
            <li id="documents"><Icon name="fileCheck" /> <span><strong>Document & COR Requests:</strong> Download active COR certificates or request OPAA verification copies.</span></li>
          </ul>
          <div className="bento-side-actions">
            <Link className="bento-pill-link" href="/candidate/cor">My COR <Icon name="arrow" /></Link>
            <Link className="bento-text-link" href="/help">Request guidance <Icon name="out" /></Link>
          </div>
        </article>
      </section>

      <section className="bento-section" aria-label="Cadet services">
        <div className="bento-section-head">
          <h2>Cadet Workspaces</h2>
          <span className="bento-section-count">{CADET_SERVICES.length} services</span>
        </div>
        <div className="bento-grid bento-modules">
          {CADET_SERVICES.map((svc, idx) => (
            <Link
              key={svc.href}
              href={svc.href}
              className={`module-card bento-module-card ${bentoSpanClass(moduleBentoSpan(idx, CADET_SERVICES.length))}`}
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
        <span>CADET PORTAL</span>
        <span>© {new Date().getFullYear()} OCS</span>
      </footer>
    </main>
  );
}
