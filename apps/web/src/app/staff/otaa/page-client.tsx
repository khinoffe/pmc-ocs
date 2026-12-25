"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { canModifyCurriculum } from "@pmc-ocs/shared";
import { Icon, type IconName } from "../../../components/icon";
import { useSession } from "../../../components/session-context";
import { SlidingPill } from "../../../components/sliding-pill";
import { bentoSpanClass, moduleBentoSpan } from "../../../components/bento";
import { apiGet, formatApiError } from "../../../lib/api";

interface OtaaDashboardPayload {
  office: "OTAA";
  canModifyCurriculum: boolean;
  metrics: {
    degreePrograms: number;
    activeSubjects: number;
    activeEnrollments: number;
    totalAssessments: number;
    upcomingSessions: number;
    openHandoffs: number;
  };
  personalStaffDesk: {
    assignedSubjects: {
      id: string;
      code: string;
      title: string;
      units: number;
      phase: { name: string; program: { code: string; name: string } };
      _count: { assessments: number };
    }[];
    assessments: { id: string; title: string; maxScore: number; dueAt: string | null; subject: { code: string; title: string }; _count: { grades: number } }[];
    attendanceSessions: { id: string; title: string; sessionType: string; startsAt: string; location: string | null; _count: { entries: number } }[];
    curriculumGuardrail: string;
  };
}

type OtaaView = "office" | "desk";

const OTAA_MODULES: { href: string; label: string; icon: IconName; desc: string }[] = [
  { href: "/staff/academics", label: "Degree Programs & Curriculum", icon: "book", desc: "Manage academic catalogs, training phases, subjects, and instructor assignments." },
  { href: "/staff/grading", label: "Assessments & Grading", icon: "award", desc: "Create academic assessments, record grades, and monitor cadet evaluations." },
  { href: "/staff/attendance", label: "Classroom Sessions & Attendance", icon: "calendar", desc: "Schedule classroom/training sessions and record verified cadet attendance." },
  { href: "/staff/degree-transcripts", label: "Academic Records & Transcripts", icon: "archive", desc: "Review official cadet academic records, phase progression, and transcripts." },
  { href: "/staff/personnel", label: "Instructor Directory", icon: "people", desc: "Inspect assigned OTAA faculty roster and instructional qualifications." },
  { href: "/staff/handoffs", label: "Office Handoffs", icon: "out", desc: "Coordinate enrollment handoffs from OPAA and academic escalations." },
];

export default function OtaaDashboardClient() {
  const session = useSession();
  const signedIn = session?.state === "signed-in" ? session : null;
  const [view, setView] = useState<OtaaView>("office");
  const [data, setData] = useState<OtaaDashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const payload = await apiGet<OtaaDashboardPayload>("/dashboards/otaa");
      setData(payload);
    } catch (cause) {
      setError(formatApiError(cause, "OTAA academic data is temporarily unavailable."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const curriculumAllowed =
    data?.canModifyCurriculum ??
    canModifyCurriculum({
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
      <section className="bento-grid bento-hero-grid" aria-label="OTAA dashboard header">
        <article className="command-banner bento-hero-card bento-span-xl">
          <div className="eyebrow">
            <span className="eyebrow-line" /> OFFICE OF TRAINING & ACADEMIC AFFAIRS
          </div>
          {signedIn?.position && (
            <p className="bento-identity-line">
              {signedIn.displayName} · {signedIn.position.officialTitle}
            </p>
          )}
          <h1>
            OTAA <em>Academics.</em>
          </h1>
          <p>
            Degree programs, curriculum structure, classroom sessions, examinations, assessments, grading, and attendance
            — paired with your personal OTAA teaching and grading desk.
          </p>
          <div className="bento-guardrail-note">
            <Icon name={curriculumAllowed ? "shield" : "lock"} />
            <span>
              {desk?.curriculumGuardrail ??
                (curriculumAllowed
                  ? "Curriculum Governance: Authorized to approve and modify official curriculum definitions."
                  : "Curriculum Governance: Official curriculum definitions are protected — edits require OTAA Dean or Command approval.")}
            </span>
          </div>
        </article>

        <aside className="bento-side-summary bento-span-md" aria-label="OTAA academic snapshot">
          <span className="form-kicker">ACADEMIC SNAPSHOT</span>
          <div className="bento-stat-list">
            <div className="bento-stat-row">
              <strong>{m ? m.degreePrograms : "—"}</strong>
              <span>Active degree programs</span>
            </div>
            <div className="bento-stat-row">
              <strong>{m ? m.activeSubjects : "—"}</strong>
              <span>Catalog subjects</span>
            </div>
            <div className="bento-stat-row">
              <strong>{m ? m.activeEnrollments : "—"}</strong>
              <span>Active enrollments</span>
            </div>
          </div>
          <div className="bento-side-actions">
            <Link className="bento-pill-link" href="/staff/grading">Grading desk <Icon name="arrow" /></Link>
            <Link className="bento-text-link" href="/staff/attendance">Sessions <Icon name="out" /></Link>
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
          label="Switch between OTAA Academic Operations and My OTAA Staff Desk"
          options={[
            { value: "office", label: "Academic Operations", count: OTAA_MODULES.length },
            { value: "desk", label: "My OTAA Staff Desk", count: desk?.assignedSubjects.length ?? 0 },
          ]}
          value={view}
          onChange={setView}
        />
      </div>

      {view === "office" ? (
        <>
          <section className="bento-grid" id="overview" aria-label="OTAA KPIs">
            {[
              { label: "Active enrollments", value: m?.activeEnrollments, href: "/staff/degree-transcripts", icon: "clipboard" as IconName },
              { label: "Total assessments", value: m?.totalAssessments, href: "/staff/grading", icon: "award" as IconName },
              { label: "Upcoming sessions", value: m?.upcomingSessions, href: "/staff/attendance", icon: "calendar" as IconName },
              { label: "Open OTAA handoffs", value: m?.openHandoffs, href: "/staff/handoffs", icon: "out" as IconName },
            ].map((tile) => (
              <Link key={tile.label} href={tile.href} className={`bento-tile bento-span-sm${loading ? " is-loading" : ""}`}>
                <span className="bento-head">
                  <span className="bento-icon"><Icon name={tile.icon} /></span>
                  <span className="bento-label">{tile.label}</span>
                  <Icon name="out" className="bento-corner" />
                </span>
                <strong className="bento-value">{typeof tile.value === "number" ? tile.value : "—"}</strong>
                <small className="bento-note">{loading ? "Loading live count…" : "Live OTAA metric"}</small>
              </Link>
            ))}
          </section>

          <section className="bento-section" id="enrollments" aria-label="OTAA academic workspaces">
            <div className="bento-section-head">
              <h2>OTAA Academic Workspaces</h2>
              <span className="bento-section-count">{OTAA_MODULES.length} workspaces</span>
            </div>
            <div className="bento-grid bento-modules">
              {OTAA_MODULES.map((mod, idx) => (
                <Link
                  key={mod.href}
                  href={mod.href}
                  className={`module-card bento-module-card ${bentoSpanClass(moduleBentoSpan(idx, OTAA_MODULES.length))}`}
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

          <section className="bento-grid" id="specialization" aria-label="Academic governance queues">
            <article className="bento-panel bento-span-md" id="faculty">
              <span className="form-kicker">FACULTY & SPECIALIZATION</span>
              <h3>Batch Specialization & Faculty Intake</h3>
              <p className="bento-empty-note">
                Track batch specialization elections, faculty applications, and instructor allocations coordinated with School Command.
              </p>
              <Link className="bento-text-link" href="/staff/academics">Manage academic catalog <Icon name="arrow" /></Link>
            </article>
            <article className="bento-panel bento-span-md" id="inc">
              <span className="form-kicker">EXCEPTIONS & REQUESTS</span>
              <h3>INC & Subject Drop Requests</h3>
              <p className="bento-empty-note">
                Review Incomplete (INC) completions, subject drop requests, and academic standing adjustments in Grading and Transcripts.
              </p>
              <Link className="bento-text-link" href="/staff/degree-transcripts" id="drops">Open academic records <Icon name="arrow" /></Link>
            </article>
            <article className="bento-panel bento-span-md" id="exams">
              <span className="form-kicker">EVALUATION & REPORTS</span>
              <h3>Examinations & Academic Reports</h3>
              <p className="bento-empty-note">
                Review examination release status, assessment completion rates, and phase progression analytics.
              </p>
              <Link className="bento-text-link" href="/staff/grading" id="reports">Open grading & assessments <Icon name="arrow" /></Link>
            </article>
          </section>
        </>
      ) : (
        <section className="bento-grid" aria-label="Personal OTAA staff desk">
          <article className="bento-panel bento-span-lg">
            <div className="bento-panel-head">
              <div>
                <span className="form-kicker">TEACHING ASSIGNMENTS</span>
                <h3>My Assigned Subjects</h3>
              </div>
              <span className="bento-section-count">{desk?.assignedSubjects.length ?? 0} subjects</span>
            </div>
            {!desk || desk.assignedSubjects.length === 0 ? (
              <p className="bento-empty-note">No subjects are currently assigned to your account.</p>
            ) : (
              <div className="bento-list-stack">
                {desk.assignedSubjects.map((subj) => (
                  <Link key={subj.id} href="/staff/academics" className="bento-record-row">
                    <div>
                      <strong>{subj.code} — {subj.title}</strong>
                      <small>{subj.phase.program.code} · {subj.phase.name} · {subj.units} units</small>
                    </div>
                    <span className="status-pill">{subj._count.assessments} assessments</span>
                  </Link>
                ))}
              </div>
            )}
          </article>

          <article className="bento-panel bento-span-lg">
            <div className="bento-panel-head">
              <div>
                <span className="form-kicker">GRADING & ATTENDANCE WORKLOAD</span>
                <h3>My Assessments & Sessions</h3>
              </div>
            </div>
            {!desk || (desk.assessments.length === 0 && desk.attendanceSessions.length === 0) ? (
              <p className="bento-empty-note">No assessments or classroom sessions created under your account yet.</p>
            ) : (
              <div className="bento-list-stack">
                {desk.assessments.map((a) => (
                  <Link key={a.id} href="/staff/grading" className="bento-record-row">
                    <div>
                      <strong>{a.title}</strong>
                      <small>{a.subject.code} · Max {a.maxScore} pts</small>
                    </div>
                    <span className="status-pill">{a._count.grades} graded</span>
                  </Link>
                ))}
                {desk.attendanceSessions.map((s) => (
                  <Link key={s.id} href="/staff/attendance" className="bento-record-row">
                    <div>
                      <strong>{s.title}</strong>
                      <small>{new Date(s.startsAt).toLocaleString()} {s.location ? `· ${s.location}` : ""}</small>
                    </div>
                    <span className="status-pill">{s._count.entries} entries</span>
                  </Link>
                ))}
              </div>
            )}
          </article>
        </section>
      )}

      <footer>
        <span>PMC OCS MANAGEMENT SYSTEM</span>
        <span>OTAA WORKSPACE</span>
        <span>© {new Date().getFullYear()} OCS</span>
      </footer>
    </main>
  );
}
