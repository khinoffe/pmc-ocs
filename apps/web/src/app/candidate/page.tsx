"use client";
import { nextStep, recruitmentNextStep } from "../../lib/next-step";
import { Icon } from "../../components/icon";
import { Bento } from "../../components/bento";
import { CANDIDATE_TILES } from "../../lib/dashboard-tiles";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";

const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";

type CandidateAccount = {
  displayName?: string;
  robloxUsername?: string | null;
  roles?: { key: string }[];
  isGraduate?: boolean;
};

type DegreeStatus = { id: string; applicationNumber: string; status: string; submittedAt: string | null; targetProgram: { name: string } };
type GradeSummary = { programCode: string; graded: number; total: number; percentage: number | null };

type Recruitment = { trackingCode: string; status: string; submittedAt: string };

const services = [
  { number: "01", title: "Degree applications", description: "Start an eligible program application, upload requirements, and follow registrar decisions.", href: "/candidate/degree-applications", label: "Manage applications" },
  { number: "02", title: "Entrance examinations", description: "Open assigned entrance assessments and review your examination access.", href: "/candidate/exams", label: "Open examinations" },
  { number: "03", title: "Academic transcript", description: "Review your enrollment, training phases, subjects, and released assessment results.", href: "/candidate/transcript", label: "View transcript" },
  { number: "04", title: "Attendance record", description: "Review attendance entries associated with your candidate or cadet record.", href: "/candidate/attendance", label: "View attendance" },
  { number: "05", title: "Discipline matters", description: "Access candidate-visible notices and updates on your own discipline matters.", href: "/candidate/discipline", label: "View discipline record" },
  { number: "06", title: "Graduation & commissioning", description: "Review completion clearances and issued graduation or commissioning records.", href: "/candidate/graduation", label: "View graduation record" },
  { number: "07", title: "Alumni profile", description: "Review your alumni registration and recorded commissioning history when eligible.", href: "/candidate/alumni", label: "Open alumni profile" },
];

export default function CandidateDashboardPage() {
  const [account, setAccount] = useState<CandidateAccount | null>(null);
  const [ready, setReady] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [applications, setApplications] = useState<DegreeStatus[]>([]);
  const [listError, setListError] = useState(false);
  const [recruitment, setRecruitment] = useState<Recruitment[]>([]);
  const [grades, setGrades] = useState<GradeSummary | null>(null);
  const [attempt, setAttempt] = useState(0);

  const retry = useCallback(() => {
    setListError(false);
    setReady(false);
    setAttempt((current) => current + 1);
  }, []);

  useEffect(() => {
    let active = true;
    async function loadAccount() {
      try {
        let response = await fetch(`${API}/auth/me`, { credentials: "include" });
        if (response.status === 401) {
          const refreshed = await fetch(`${API}/auth/refresh`, { method: "POST", credentials: "include" });
          if (refreshed.ok) response = await fetch(`${API}/auth/me`, { credentials: "include" });
        }
        if (response.ok) {
          const data = await response.json();
          if (active) {
            setAccount(data);
            setSignedIn(true);
            setListError(false);
          }
          const [mine, own, enrollmentsRes] = await Promise.all([
            fetch(`${API}/degree/applications/mine`, { credentials: "include" }),
            fetch(`${API}/applications/mine`, { credentials: "include" }),
            fetch(`${API}/degree/enrollments/mine`, { credentials: "include" }),
          ]);
          const list = mine.ok ? await mine.json() : [];
          if (active && !mine.ok) setListError(true);
          if (active && Array.isArray(list)) setApplications(list);
          const ownList = own.ok ? await own.json() : [];
          if (active && !own.ok) setListError(true);
          if (active && Array.isArray(ownList)) setRecruitment(ownList);
          if (enrollmentsRes.ok) {
            const enrollments = await enrollmentsRes.json();
            const current = Array.isArray(enrollments) ? (enrollments.find((row: { status: string }) => row.status === "ACTIVE") ?? enrollments[0]) : null;
            if (current?.id) {
              const transcriptRes = await fetch(`${API}/degree/enrollments/${encodeURIComponent(current.id)}/transcript`, { credentials: "include" });
              if (transcriptRes.ok) {
                const transcript = await transcriptRes.json() as {
                  program?: { code?: string };
                  summary?: { gradedAssessmentCount?: number; assessmentCount?: number; percentage?: number | null };
                };
                if (active && transcript.summary) {
                  setGrades({
                    programCode: transcript.program?.code ?? current.program?.code ?? "Current",
                    graded: transcript.summary.gradedAssessmentCount ?? 0,
                    total: transcript.summary.assessmentCount ?? 0,
                    percentage: typeof transcript.summary.percentage === "number" ? transcript.summary.percentage : null,
                  });
                }
              }
            }
          }
        }
      } catch {
        // Keep the portal useful when the API is temporarily unavailable.
      } finally {
        if (active) setReady(true);
      }
    }
    void loadAccount();
    return () => { active = false; };
  }, [attempt]);

  return (
    <main className="site-shell staff-page candidate-dashboard">

      <section className="candidate-welcome">
        <div>
          <div className="eyebrow"><span className="eyebrow-line" /> PRIVATE CANDIDATE WORKSPACE</div>
          <h1>Your OCS<br /><em>portal.</em></h1>
          <p className="hero-description">A single place to manage your application, review academic records, and access candidate services throughout your OCS journey.</p>
        </div>
        <aside className="candidate-identity">
          <span className="form-kicker">ACCOUNT ACCESS</span>
          {!ready ? <strong>Checking session…</strong> : signedIn ? <>
            <strong>{account?.displayName || "Candidate account"}</strong>
            <span>{account?.robloxUsername ? `@${account.robloxUsername}` : "Authenticated account"}</span>
            <small>Signed in · Candidate services</small>
          </> : <>
            <strong>Sign-in required</strong>
            <span>Access your private records securely.</span>
            <a className="submit-button button-link" href="/login">Go to sign in <Icon name="arrow" /></a>
          </>}
        </aside>
      </section>

      {listError && <p className="form-error" role="alert">Your applications could not be loaded. <button type="button" className="secondary-button" onClick={retry}>Retry</button></p>}
      {recruitment.length > 0 && <section className="candidate-applications" aria-label="My OCS application">
        <span className="form-kicker">MY OCS APPLICATION</span>
        {recruitment.map((item) => <a className="candidate-application" key={item.trackingCode} href={item.status === "FOR_EXAMINATION" ? "/candidate/exams" : item.status === "FOR_CORRECTION" ? "/apply" : `/track?code=${item.trackingCode}`}>
          <span><strong>{item.trackingCode}</strong><small>Submitted {new Date(item.submittedAt).toLocaleDateString()}</small><small>{recruitmentNextStep(item.status)}</small></span>
          <span className="status-pill">{item.status.replaceAll("_", " ")}</span>
        </a>)}
      </section>}
      {applications.length > 0 && <section className="candidate-applications" aria-label="My applications">
        <span className="form-kicker">MY APPLICATIONS</span>
        {applications.map((item) => <a className="candidate-application" key={item.id} href="/candidate/degree-applications">
          <span><strong>{item.applicationNumber}</strong><small>{item.targetProgram.name}{item.submittedAt ? ` · Submitted ${new Date(item.submittedAt).toLocaleDateString()}` : ""}</small><small>{nextStep(item.status)}</small></span>
          <span className="status-pill">{item.status.replaceAll("_", " ")}</span>
        </a>)}
      </section>}

      {signedIn && <Bento label="At a glance" tiles={CANDIDATE_TILES} />}
      {signedIn && grades && (
        <section className="bento" aria-label="Academic grades summary">
          <Link className="bento-tile is-wide" href="/candidate/transcript">
            <span className="bento-head"><Icon name="book" />Grades &amp; transcript ({grades.programCode})</span>
            <strong>{grades.percentage === null ? `${grades.graded}/${grades.total}` : `${grades.percentage.toFixed(1)}%`}</strong>
            <small>{grades.graded} of {grades.total} assessments graded · Descriptive total only (open transcript for details)</small>
          </Link>
        </section>
      )}

      <section className="candidate-portal-intro">
        <div><span className="form-kicker">CANDIDATE SERVICES</span><h2>Manage your journey.</h2></div>
        <p>Some services become available only after the relevant application, enrollment, or staff approval has been recorded.</p>
      </section>

      <section className="candidate-service-grid" aria-label="Candidate services">
        {services.filter((service) => account?.isGraduate || !["/candidate/graduation", "/candidate/alumni"].includes(service.href)).map((service) => (
          <article className="candidate-service-card" key={service.number}>
            <span className="staff-workspace-number">SERVICE {service.number}</span>
            <h2>{service.title}</h2>
            <p>{service.description}</p>
            <a href={service.href}>{service.label}<Icon name="arrow" /></a>
          </article>
        ))}
      </section>

      <section className="candidate-help-band">
        <div><span className="form-kicker">PORTAL GUIDANCE</span><h2>Need assistance?</h2></div>
        <p>If a record is missing or a service is unavailable, contact your assigned OCS staff through the established community support channel. Do not submit another application just to request a status update.</p>
      </section>

      <footer><span>PMC OCS MANAGEMENT SYSTEM</span><span>UNOFFICIAL ROBLOX ROLEPLAY COMMUNITY PLATFORM</span><span>© {new Date().getFullYear()} OCS</span></footer>
    </main>
  );
}
