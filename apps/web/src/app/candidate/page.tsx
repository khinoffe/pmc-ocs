"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { nextStep, recruitmentNextStep } from "../../lib/next-step";
import { Icon } from "../../components/icon";
import { Bento, bentoSpanClass, moduleBentoSpan } from "../../components/bento";
import { CANDIDATE_TILES } from "../../lib/dashboard-tiles";
import { useSession } from "../../components/session-context";
import { SlidingPill, type SlidingPillOption } from "../../components/sliding-pill";

const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";

type CandidateAccount = {
  displayName?: string;
  robloxUsername?: string | null;
  roles?: { key: string }[];
  isGraduate?: boolean;
};

type DegreeStatus = { id: string; applicationNumber: string; status: string; submittedAt: string | null; targetProgram: { name: string } };
type Recruitment = { trackingCode: string; status: string; submittedAt: string };
type GradesState =
  | { kind: "loading" }
  | { kind: "error" }
  | { kind: "none" }
  | { kind: "ready"; code: string; graded: number; total: number; percentage: number | null };

type ServiceCategory = "all" | "admissions" | "academics" | "records";

const services = [
  { number: "01", category: "admissions" as const, icon: "file" as const, title: "Degree applications", description: "Start an eligible program application, upload requirements, and follow registrar decisions.", href: "/candidate/degree-applications", label: "Manage applications" },
  { number: "02", category: "admissions" as const, icon: "target" as const, title: "Entrance examinations", description: "Open assigned entrance assessments and review your examination access.", href: "/candidate/exams", label: "Open examinations" },
  { number: "03", category: "academics" as const, icon: "book" as const, title: "Academic transcript", description: "Review your enrollment, training phases, subjects, and released assessment results.", href: "/candidate/transcript", label: "View transcript" },
  { number: "04", category: "academics" as const, icon: "calendar" as const, title: "Attendance record", description: "Review attendance entries associated with your candidate or cadet record.", href: "/candidate/attendance", label: "View attendance" },
  { number: "05", category: "records" as const, icon: "scale" as const, title: "Discipline matters", description: "Access candidate-visible notices and updates on your own discipline matters.", href: "/candidate/discipline", label: "View discipline record" },
  { number: "06", category: "records" as const, icon: "cap" as const, title: "Graduation & commissioning", description: "Review completion clearances and issued graduation or commissioning records.", href: "/candidate/graduation", label: "View graduation record" },
  { number: "07", category: "records" as const, icon: "award" as const, title: "Alumni profile", description: "Review your alumni registration and recorded commissioning history when eligible.", href: "/candidate/alumni", label: "Open alumni profile" },
];

function GradesTile() {
  const [state, setState] = useState<GradesState>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setState({ kind: "loading" });
    fetch(`${API}/degree/enrollments/mine`, { credentials: "include" })
      .then((res) => { if (!res.ok) throw new Error(); return res.json(); })
      .then(async (rows: { id: string; status: string; program?: { code?: string } }[]) => {
        const current = Array.isArray(rows) ? (rows.find((row) => row.status === "ACTIVE") ?? rows[0]) : undefined;
        if (!current) {
          if (active) setState({ kind: "none" });
          return;
        }
        const tx = await fetch(`${API}/degree/enrollments/${encodeURIComponent(current.id)}/transcript`, { credentials: "include" });
        if (!tx.ok) throw new Error();
        const data = await tx.json();
        const graded = Number(data?.summary?.gradedAssessmentCount ?? 0);
        const total = Number(data?.summary?.assessmentCount ?? 0);
        const percentage = typeof data?.summary?.percentage === "number" ? data.summary.percentage : null;
        if (active) setState({ kind: "ready", code: data?.program?.code ?? current.program?.code ?? "Transcript", graded, total, percentage });
      })
      .catch(() => { if (active) setState({ kind: "error" }); });
    return () => { active = false; };
  }, [attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  if (state.kind === "error") {
    return (
      <article className="bento-tile bento-span-sm is-error">
        <span className="bento-head">
          <span className="bento-icon"><Icon name="book" /></span>
          <span className="bento-label">Grades & transcript</span>
        </span>
        <strong className="bento-value">—</strong>
        <small className="bento-note">Unable to load right now.</small>
        <div className="bento-actions">
          <button type="button" className="bento-retry" onClick={retry}>Retry</button>
          <Link className="bento-open" href="/candidate/transcript">Open page <Icon name="arrow" /></Link>
        </div>
      </article>
    );
  }

  return (
    <Link className={`bento-tile bento-span-sm${state.kind === "loading" ? " is-loading" : ""}`} href="/candidate/transcript" aria-busy={state.kind === "loading"}>
      <span className="bento-head">
        <span className="bento-icon"><Icon name="book" /></span>
        <span className="bento-label">Grades & transcript</span>
        <Icon name="out" className="bento-corner" />
      </span>
      {state.kind === "loading" ? (
        <>
          <span className="bento-skeleton bento-skeleton-value" aria-hidden="true" />
          <span className="bento-skeleton bento-skeleton-note" aria-hidden="true" />
        </>
      ) : state.kind === "none" ? (
        <>
          <strong className="bento-value">—</strong>
          <small className="bento-note">No active enrollment yet</small>
        </>
      ) : (
        <>
          <strong className="bento-value">{state.percentage !== null ? `${state.percentage.toFixed(1)}%` : `${state.graded}/${state.total}`}</strong>
          <small className="bento-note">{state.code} · {state.graded} of {state.total} graded</small>
        </>
      )}
    </Link>
  );
}

export default function CandidateDashboardPage() {
  const session = useSession();
  const [account, setAccount] = useState<CandidateAccount | null>(null);
  const [ready, setReady] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [applications, setApplications] = useState<DegreeStatus[]>([]);
  const [listError, setListError] = useState(false);
  const [recruitment, setRecruitment] = useState<Recruitment[]>([]);
  const [attempt, setAttempt] = useState(0);
  const [category, setCategory] = useState<ServiceCategory>("all");

  useEffect(() => {
    let active = true;
    setListError(false);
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
          }
          const [mine, own] = await Promise.all([
            fetch(`${API}/degree/applications/mine`, { credentials: "include" }),
            fetch(`${API}/applications/mine`, { credentials: "include" }),
          ]);
          const list = mine.ok ? await mine.json() : null;
          const ownList = own.ok ? await own.json() : null;
          if (active && (!mine.ok || !own.ok)) setListError(true);
          if (active && Array.isArray(list)) setApplications(list);
          if (active && Array.isArray(ownList)) setRecruitment(ownList);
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

  const retryApplications = useCallback(() => setAttempt((n) => n + 1), []);
  const previewSignedIn = process.env.NODE_ENV === "development" && session?.state === "signed-in" && session.isCandidate;
  const showSignedIn = signedIn || previewSignedIn;
  const isGraduate = Boolean(account?.isGraduate) || (process.env.NODE_ENV === "development" && session?.state === "signed-in" && session.isGraduate);
  const visibleServices = services.filter((service) => isGraduate || !["/candidate/graduation", "/candidate/alumni"].includes(service.href));
  const categoryOptions = useMemo<SlidingPillOption<ServiceCategory>[]>(() => [
    { value: "all", label: "All services", count: visibleServices.length },
    { value: "admissions", label: "Admissions", count: visibleServices.filter((s) => s.category === "admissions").length },
    { value: "academics", label: "Academics", count: visibleServices.filter((s) => s.category === "academics").length },
    { value: "records", label: isGraduate ? "Records & alumni" : "Records", count: visibleServices.filter((s) => s.category === "records").length },
  ], [visibleServices, isGraduate]);
  const filteredServices = category === "all" ? visibleServices : visibleServices.filter((s) => s.category === category);
  const hasBothLists = recruitment.length > 0 && applications.length > 0;

  return (
    <main className="site-shell staff-page candidate-dashboard dashboard-page">
      <section className="bento-grid bento-hero-grid" aria-label="Candidate workspace welcome">
        <article className="bento-welcome-card bento-span-xl">
          <div className="eyebrow"><span className="eyebrow-line" /> PRIVATE CANDIDATE WORKSPACE</div>
          <h1>Your OCS <em>portal.</em></h1>
          <p className="hero-description">A single place to manage your application, review academic records, and access candidate services throughout your OCS journey.</p>
        </article>

        <aside className="candidate-identity bento-identity-card bento-span-md" aria-label="Account access">
          <span className="form-kicker">ACCOUNT ACCESS</span>
          {!ready && !previewSignedIn ? (
            <strong>Checking session…</strong>
          ) : showSignedIn ? (
            <>
              <strong>{account?.displayName || "Candidate account"}</strong>
              <span>{account?.robloxUsername ? `@${account.robloxUsername}` : previewSignedIn ? "Local preview session" : "Authenticated account"}</span>
              <small>{isGraduate ? "Signed in · Graduate & candidate services" : "Signed in · Candidate services"}</small>
            </>
          ) : (
            <>
              <strong>Sign-in required</strong>
              <span>Access your private records securely.</span>
              <Link className="submit-button button-link" href="/login">Go to sign in <Icon name="arrow" /></Link>
            </>
          )}
        </aside>
      </section>

      {listError && (
        <section className="bento-error-banner" role="alert">
          <p>Your applications could not be loaded right now.</p>
          <button type="button" className="bento-retry" onClick={retryApplications}>Retry</button>
        </section>
      )}

      {(recruitment.length > 0 || applications.length > 0) && (
        <section className="bento-grid bento-applications-grid" aria-label="Active applications">
          {recruitment.length > 0 && (
            <div className={`bento-app-group ${hasBothLists ? "bento-span-lg" : "bento-span-full"}`}>
              <span className="form-kicker">MY OCS APPLICATION</span>
              <div className="candidate-applications">
                {recruitment.map((item) => (
                  <Link className="candidate-application" key={item.trackingCode} href={item.status === "FOR_EXAMINATION" ? "/candidate/exams" : item.status === "FOR_CORRECTION" ? "/apply" : `/track?code=${item.trackingCode}`}>
                    <span>
                      <strong>{item.trackingCode}</strong>
                      <small>Submitted {new Date(item.submittedAt).toLocaleDateString()}</small>
                      <small>{recruitmentNextStep(item.status)}</small>
                    </span>
                    <span className="status-pill">{item.status.replaceAll("_", " ")}</span>
                  </Link>
                ))}
              </div>
            </div>
          )}

          {applications.length > 0 && (
            <div className={`bento-app-group ${hasBothLists ? "bento-span-lg" : "bento-span-full"}`}>
              <span className="form-kicker">MY DEGREE APPLICATIONS</span>
              <div className="candidate-applications">
                {applications.map((item) => (
                  <Link className="candidate-application" key={item.id} href="/candidate/degree-applications">
                    <span>
                      <strong>{item.applicationNumber}</strong>
                      <small>{item.targetProgram.name}{item.submittedAt ? ` · Submitted ${new Date(item.submittedAt).toLocaleDateString()}` : ""}</small>
                      <small>{nextStep(item.status)}</small>
                    </span>
                    <span className="status-pill">{item.status.replaceAll("_", " ")}</span>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {showSignedIn && <Bento label="At a glance" tiles={CANDIDATE_TILES} extra={<GradesTile />} />}

      <section className="bento-section" aria-label="Candidate services">
        <div className="bento-section-head">
          <div>
            <span className="form-kicker">CANDIDATE SERVICES</span>
            <h2>Manage your journey.</h2>
          </div>
          <span className="bento-section-count">{filteredServices.length} {filteredServices.length === 1 ? "service" : "services"}</span>
        </div>

        <div className="bento-filter-bar">
          <SlidingPill
            label="Filter candidate services"
            options={categoryOptions}
            value={category}
            onChange={setCategory}
          />
        </div>

        <div className="bento-grid bento-modules">
          {filteredServices.map((service, index) => (
            <Link
              className={`module-card bento-module-card ${bentoSpanClass(moduleBentoSpan(index, filteredServices.length))}`}
              key={service.number}
              href={service.href}
            >
              <div className="bento-module-top">
                <span className="module-icon"><Icon name={service.icon} /></span>
                <span className="bento-service-num">SERVICE {service.number}</span>
              </div>
              <strong className="bento-module-title">{service.title}</strong>
              <p>{service.description}</p>
              <span className="module-open">{service.label} <Icon name="arrow" /></span>
            </Link>
          ))}
        </div>
      </section>

      <section className="bento-grid bento-help-grid" aria-label="Portal guidance">
        <article className="candidate-help-band bento-span-full">
          <div>
            <span className="form-kicker">PORTAL GUIDANCE</span>
            <h2>Need assistance?</h2>
          </div>
          <p>If a record is missing or a service is unavailable, contact your assigned OCS staff through the established community support channel. Do not submit another application just to request a status update.</p>
        </article>
      </section>

      <footer><span>PMC OCS MANAGEMENT SYSTEM</span><span>UNOFFICIAL ROBLOX ROLEPLAY COMMUNITY PLATFORM</span><span>© {new Date().getFullYear()} OCS</span></footer>
    </main>
  );
}
