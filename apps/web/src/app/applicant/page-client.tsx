"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { getApplicantStageCapabilities, type ApplicantStageCapabilities } from "@pmc-ocs/shared";
import { Icon } from "../../components/icon";
import { useSession } from "../../components/session-context";
import { apiGet, formatApiError } from "../../lib/api";

interface ApplicantDashboardPayload {
  stageCapabilities: ApplicantStageCapabilities;
  latestApplication: {
    id: string;
    trackingCode: string;
    status: string;
    submittedAt: string | null;
    cycle?: { title: string } | null;
  } | null;
  applications: {
    id: string;
    trackingCode: string;
    status: string;
    submittedAt: string | null;
    cycle?: { title: string } | null;
  }[];
  degreeApplications: {
    id: string;
    applicationNumber: string;
    status: string;
    submittedAt: string | null;
    targetProgram: { code: string; name: string };
  }[];
  examAttempts: {
    id: string;
    status: string;
    score: number | null;
    submittedAt: string | null;
    exam: { title: string; totalPoints: number; holdResults: boolean };
  }[];
  unreadNotifications: number;
}

const ADMISSION_STEPS = [
  "Application",
  "OPAA Verification",
  "Entrance Exam",
  "Exam Results",
  "Final Selection",
] as const;

export default function ApplicantDashboardClient() {
  const session = useSession();
  const signedIn = session?.state === "signed-in" ? session : null;
  const [data, setData] = useState<ApplicantDashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [micStatus, setMicStatus] = useState<"idle" | "checking" | "ready" | "denied">("idle");
  const [micMessage, setMicMessage] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const payload = await apiGet<ApplicantDashboardPayload>("/dashboards/applicant");
      setData(payload);
    } catch (cause) {
      setError(formatApiError(cause, "Admission progress data is temporarily unavailable."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const stageCaps =
    data?.stageCapabilities ?? getApplicantStageCapabilities(signedIn?.applicantStage ?? "DRAFT");

  async function runMicrophoneCheck() {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setMicStatus("denied");
      setMicMessage("Microphone access is not available in this browser environment.");
      return;
    }
    setMicStatus("checking");
    setMicMessage("Requesting microphone permission…");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const trackLabel = stream.getAudioTracks()[0]?.label || "Default microphone";
      stream.getTracks().forEach((track) => track.stop());
      setMicStatus("ready");
      setMicMessage(`Microphone verified and ready (${trackLabel}).`);
    } catch {
      setMicStatus("denied");
      setMicMessage("Microphone permission was denied or no audio input device was detected.");
    }
  }

  return (
    <main className="site-shell staff-page dashboard-page">
      <section className="bento-grid bento-hero-grid" aria-label="Applicant dashboard header">
        <article className="bento-welcome-card bento-span-xl">
          <div className="eyebrow">
            <span className="eyebrow-line" /> APPLICANT ADMISSIONS PORTAL
          </div>
          <h1>
            Your OCS <em>Application.</em>
          </h1>
          <p className="hero-description">
            Only the functions relevant to your current admission stage are unlocked here. Complete each requirement in
            order as OPAA verifies your submission.
          </p>
          <div className="bento-action-row">
            <Link className="submit-button button-link" href={stageCaps.nextActionHref}>
              {stageCaps.nextActionLabel} <Icon name="arrow" />
            </Link>
            <Link className="bento-pill-link" href="/track">
              Track status <Icon name="out" />
            </Link>
          </div>
        </article>

        <aside className="candidate-identity bento-identity-card bento-span-md" aria-label="Current admission stage">
          <span className="form-kicker">CURRENT STAGE</span>
          <strong>{stageCaps.stageLabel}</strong>
          <span>
            Step {stageCaps.stepIndex} of {stageCaps.totalSteps}
          </span>
          <small>
            {data?.latestApplication?.trackingCode
              ? `Tracking: ${data.latestApplication.trackingCode}`
              : signedIn?.displayName ?? "Applicant account"}
          </small>
        </aside>
      </section>

      {error && (
        <section className="bento-error-banner" role="alert">
          <p>{error}</p>
          <button type="button" className="bento-retry" onClick={() => void load()}>Retry</button>
        </section>
      )}

      <section className="bento-panel" aria-label="Admission stage progress">
        <div className="bento-panel-head">
          <div>
            <span className="form-kicker">APPLICATION PROGRESS</span>
            <h2>Admission Stage Stepper</h2>
          </div>
          <span className="status-pill">{stageCaps.stage.replaceAll("_", " ")}</span>
        </div>
        <ol className="stage-stepper">
          {ADMISSION_STEPS.map((label, idx) => {
            const stepNum = idx + 1;
            const state =
              stepNum < stageCaps.stepIndex
                ? "is-done"
                : stepNum === stageCaps.stepIndex
                  ? "is-current"
                  : "is-upcoming";
            return (
              <li key={label} className={`stage-step ${state}`}>
                <span className="stage-step-num">{stepNum < stageCaps.stepIndex ? "✓" : stepNum}</span>
                <strong>{label}</strong>
              </li>
            );
          })}
        </ol>
      </section>

      <section className="bento-grid" aria-label="Stage-relevant applicant workspaces">
        <article className="bento-panel bento-span-lg" id="requirements">
          <div className="bento-panel-head">
            <div>
              <span className="form-kicker">MY APPLICATION & REQUIREMENTS</span>
              <h3>Admission Submission</h3>
            </div>
          </div>
          {loading ? (
            <p className="bento-empty-note">Loading your application records…</p>
          ) : data && data.applications.length > 0 ? (
            <div className="bento-list-stack">
              {data.applications.map((item) => (
                <Link key={item.id} href={`/track?code=${item.trackingCode}`} className="bento-record-row">
                  <div>
                    <strong>{item.trackingCode}</strong>
                    <small>
                      {item.cycle?.title ?? "OCS Recruitment"}
                      {item.submittedAt ? ` · Submitted ${new Date(item.submittedAt).toLocaleDateString()}` : ""}
                    </small>
                  </div>
                  <span className="status-pill">{item.status.replaceAll("_", " ")}</span>
                </Link>
              ))}
            </div>
          ) : (
            <p className="bento-empty-note">
              No recruitment application submitted yet. Open My Application to complete your eligibility form and upload required documents.
            </p>
          )}
          <div className="bento-side-actions">
            <Link className="bento-pill-link" href="/apply">My Application <Icon name="arrow" /></Link>
            <Link className="bento-text-link" href="/track">Application Progress <Icon name="out" /></Link>
          </div>
        </article>

        {stageCaps.showEntranceExam && (
          <article className="bento-panel bento-span-lg">
            <div className="bento-panel-head">
              <div>
                <span className="form-kicker">STAGE UNLOCKED</span>
                <h3>Entrance Examination</h3>
              </div>
              <span className="status-pill">ACTION REQUIRED</span>
            </div>
            <p className="bento-empty-note">
              Your application is cleared for the OCS Entrance Examination. Review instructions carefully before starting your timed attempt.
            </p>
            <Link className="submit-button button-link" href="/candidate/exams">
              Open Entrance Examination <Icon name="arrow" />
            </Link>
          </article>
        )}

        {stageCaps.showMicrophoneCheck && (
          <article className="bento-panel bento-span-lg" id="mic-check">
            <div className="bento-panel-head">
              <div>
                <span className="form-kicker">AUDIO READINESS</span>
                <h3>Microphone Check</h3>
              </div>
              <span className="status-pill">{micStatus.toUpperCase()}</span>
            </div>
            <p className="bento-empty-note">
              Verify your microphone ahead of your oral screening or interview so OPAA evaluators can hear you clearly.
            </p>
            {micMessage && <p className="bento-inline-status" role="status">{micMessage}</p>}
            <button type="button" className="bento-pill-btn" onClick={() => void runMicrophoneCheck()}>
              <Icon name="mic" />
              <span>{micStatus === "checking" ? "Testing microphone…" : "Test microphone"}</span>
            </button>
          </article>
        )}

        {stageCaps.showExamResults && (
          <article className="bento-panel bento-span-lg" id="results">
            <div className="bento-panel-head">
              <div>
                <span className="form-kicker">EXAMINATION RESULTS</span>
                <h3>Released Scores</h3>
              </div>
            </div>
            {!data || data.examAttempts.length === 0 ? (
              <p className="bento-empty-note">No examination results have been released yet.</p>
            ) : (
              <div className="bento-list-stack">
                {data.examAttempts.map((attempt) => (
                  <div key={attempt.id} className="bento-record-row">
                    <div>
                      <strong>{attempt.exam.title}</strong>
                      <small>{attempt.submittedAt ? `Completed ${new Date(attempt.submittedAt).toLocaleDateString()}` : "In progress"}</small>
                    </div>
                    <span className="status-pill">
                      {attempt.score !== null ? `${attempt.score}/${attempt.exam.totalPoints}` : "Pending release"}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </article>
        )}

        {stageCaps.showFinalApplication && (
          <article className="bento-panel bento-span-lg">
            <div className="bento-panel-head">
              <div>
                <span className="form-kicker">FINAL STAGE</span>
                <h3>Final Application & Degree Enrollment</h3>
              </div>
            </div>
            <p className="bento-empty-note">
              Complete your final onboarding documentation and degree program admissions requirements.
            </p>
            <Link className="bento-pill-link" href="/candidate/degree-applications">
              Open Final Application <Icon name="arrow" />
            </Link>
          </article>
        )}
      </section>

      <footer>
        <span>PMC OCS MANAGEMENT SYSTEM</span>
        <span>APPLICANT PORTAL</span>
        <span>© {new Date().getFullYear()} OCS</span>
      </footer>
    </main>
  );
}
