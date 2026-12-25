"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useState } from "react";
import type { CommandEndorsementRecommendation, WeightedScreeningSummary } from "@pmc-ocs/shared";
import { Icon } from "../../../components/icon";
import { SlidingPill } from "../../../components/sliding-pill";
import { apiGet, apiPost, formatApiError } from "../../../lib/api";

type Cycle = { id: string; title: string; status: string };
type Exam = {
  id: string;
  title: string;
  status: string;
  holdResults: boolean;
  durationMinutes: number;
  totalPoints: number;
  passingPoints: number;
  _count?: { questions: number; attempts: number };
};
type AppRow = {
  id: string;
  trackingCode: string;
  status: string;
  applicant: { displayName: string; robloxUsername: string | null };
  commandEndorsement?: { status: string; recommendation: string; endorsedAt: string } | null;
};
type Criterion = { id: string; name: string; description: string | null; weight: number };
type InterviewerOption = { id: string; displayName: string; positionTitle: string | null };
type Interview = {
  id: string;
  scheduledAt: string;
  durationMinutes: number;
  status: string;
  application: { trackingCode: string; applicant: { displayName: string; robloxUsername: string | null } };
  interviewer: { displayName: string };
  evaluation: { score: number; recommendation: string } | null;
};
type ApplicationScreeningSummary = {
  id: string;
  trackingCode: string;
  weightedSummary: WeightedScreeningSummary;
  screeningScores: {
    id: string;
    score: number;
    criterion: { name: string; weight: number };
    reviewer: { displayName: string };
  }[];
};

type ScreeningTab = "rubric" | "exams" | "interviews" | "board";

async function loadApplications(): Promise<AppRow[]> {
  const all: AppRow[] = [];
  for (let page = 1; page <= 20; page++) {
    const r = await apiGet<{ data?: AppRow[]; pagination?: { hasNextPage: boolean } }>(
      `/applications?page=${page}&pageSize=50`,
    );
    all.push(...(r.data ?? []));
    if (!r.pagination?.hasNextPage) break;
  }
  return all;
}

export default function ScreeningPage() {
  const [tab, setTab] = useState<ScreeningTab>("rubric");
  const [cycles, setCycles] = useState<Cycle[]>([]);
  const [cycleId, setCycleId] = useState("");
  const [exams, setExams] = useState<Exam[]>([]);
  const [apps, setApps] = useState<AppRow[]>([]);
  const [criteria, setCriteria] = useState<Criterion[]>([]);
  const [interviews, setInterviews] = useState<Interview[]>([]);
  const [interviewers, setInterviewers] = useState<InterviewerOption[]>([]);
  const [appSummary, setAppSummary] = useState<ApplicationScreeningSummary | null>(null);

  const [scoreForm, setScoreForm] = useState({ applicationId: "", criterionId: "", score: "", notes: "" });
  const [interviewForm, setInterviewForm] = useState({
    applicationId: "",
    interviewerId: "",
    scheduledAt: "",
    durationMinutes: "30",
  });
  const [evaluationDrafts, setEvaluationDrafts] = useState<
    Record<string, { score: string; recommendation: string; strengths: string; concerns: string; comments: string }>
  >({});
  const [criterion, setCriterion] = useState({ name: "", description: "", weight: "1" });
  const [exam, setExam] = useState({
    title: "",
    instructions: "",
    durationMinutes: "30",
    totalPoints: "10",
    passingPoints: "7",
    holdResults: false,
  });
  const [questionDrafts, setQuestionDrafts] = useState<
    Record<string, { prompt: string; options: string; correctOptionIndex: string; points: string; position: string }>
  >({});
  const [releaseConfirmId, setReleaseConfirmId] = useState("");
  const [endorseForm, setEndorseForm] = useState<{
    applicationId: string;
    recommendation: CommandEndorsementRecommendation;
    summary: string;
  }>({ applicationId: "", recommendation: "ACCEPT", summary: "" });
  const [decision, setDecision] = useState({ applicationId: "", outcome: "WAITLISTED", rationale: "" });

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadCycleData = useCallback(async (id: string) => {
    if (!id) return;
    const [e, cr] = await Promise.all([
      apiGet<Exam[]>(`/screening/cycles/${id}/exams`).catch(() => []),
      apiGet<Criterion[]>(`/screening/cycles/${id}/criteria`).catch(() => []),
    ]);
    setExams(e);
    setCriteria(cr);
  }, []);

  const loadAll = useCallback(
    async (overrideCycleId?: string) => {
      const [cycleRows, appRows, interviewRows, interviewerRows] = await Promise.all([
        apiGet<Cycle[]>("/public/recruitment-cycles/manage").catch(() => []),
        loadApplications().catch(() => []),
        apiGet<Interview[]>("/screening/interviews").catch(() => []),
        apiGet<InterviewerOption[]>("/screening/interviewers").catch(() => []),
      ]);
      setCycles(cycleRows);
      setApps(appRows);
      setInterviews(interviewRows);
      setInterviewers(interviewerRows);
      const nextId =
        overrideCycleId ||
        cycleId ||
        cycleRows.find((x) => x.status === "OPEN")?.id ||
        cycleRows[0]?.id ||
        "";
      if (nextId) {
        setCycleId(nextId);
        await loadCycleData(nextId);
      }
    },
    [cycleId, loadCycleData],
  );

  useEffect(() => {
    let live = true;
    loadAll()
      .catch((e) => {
        if (live) setError(formatApiError(e, "Unable to load screening workspace."));
      });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function inspectWeightedScore(applicationId: string) {
    if (!applicationId) {
      setAppSummary(null);
      return;
    }
    try {
      const summary = await apiGet<ApplicationScreeningSummary>(
        `/screening/applications/${applicationId}/summary`,
      );
      setAppSummary(summary);
    } catch {
      setAppSummary(null);
    }
  }

  async function run(fn: () => Promise<unknown>, message: string) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await fn();
      await loadAll(cycleId);
      if (scoreForm.applicationId) {
        await inspectWeightedScore(scoreForm.applicationId);
      }
      setNotice(message);
    } catch (e) {
      setError(formatApiError(e, "Action failed."));
    } finally {
      setBusy(false);
    }
  }

  function addCriterion(e: FormEvent) {
    e.preventDefault();
    void run(async () => {
      await apiPost(`/screening/cycles/${cycleId}/criteria`, {
        ...criterion,
        weight: Number(criterion.weight),
      });
      setCriterion({ name: "", description: "", weight: "1" });
    }, "Screening criterion saved.");
  }

  function createExam(e: FormEvent) {
    e.preventDefault();
    void run(async () => {
      await apiPost("/screening/exams", {
        cycleId,
        ...exam,
        durationMinutes: Number(exam.durationMinutes),
        totalPoints: Number(exam.totalPoints),
        passingPoints: Number(exam.passingPoints),
      });
      setExam({
        title: "",
        instructions: "",
        durationMinutes: "30",
        totalPoints: "10",
        passingPoints: "7",
        holdResults: false,
      });
    }, "Entrance exam draft created.");
  }

  function addQuestion(e: FormEvent, examId: string) {
    e.preventDefault();
    const draft = questionDrafts[examId] ?? {
      prompt: "",
      options: "",
      correctOptionIndex: "0",
      points: "1",
      position: "0",
    };
    const options = draft.options
      .split("\n")
      .map((x) => x.trim())
      .filter(Boolean);
    void run(async () => {
      await apiPost(`/screening/exams/${examId}/questions`, {
        prompt: draft.prompt,
        options,
        correctOptionIndex: Number(draft.correctOptionIndex),
        points: Number(draft.points),
        position: Number(draft.position),
      });
      setQuestionDrafts((cur) => ({
        ...cur,
        [examId]: {
          prompt: "",
          options: "",
          correctOptionIndex: "0",
          points: "1",
          position: String(Number(draft.position) + 1),
        },
      }));
    }, "Question added to exam draft.");
  }

  const interviewEligible = apps.filter((a) => a.status === "FOR_INTERVIEW");
  const boardEligible = apps.filter(
    (a) => a.status === "FOR_SELECTION_BOARD" || a.status === "WAITLISTED",
  );

  return (
    <main className="site-shell staff-page staff-screening">
      <section className="staff-heading">
        <div>
          <div className="eyebrow">
            <span className="eyebrow-line" /> PHASE 6B · ADMISSION PROCESSING
          </div>
          <h1>
            Screening &amp;<br />
            <em>selection.</em>
          </h1>
          <p className="hero-description">
            Configure weighted screening rubrics, administer entrance exams, conduct interviews, and submit OPAA
            endorsements to School Command for final admission approval.
          </p>
          <div className="bento-side-actions">
            <Link className="bento-pill-link" href="/staff/applications">
              Applicant Queue <Icon name="arrow" />
            </Link>
            <Link className="bento-text-link" href="/staff/command">
              Command Approvals <Icon name="out" />
            </Link>
          </div>
        </div>
        <div className="queue-count">
          <span>APPLICATIONS LOADED</span>
          <strong>{apps.length.toString().padStart(2, "0")}</strong>
          <small>
            {interviewEligible.length} for interview · {boardEligible.length} at selection board
          </small>
        </div>
      </section>

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="form-success" role="status">
          {notice}
        </p>
      )}

      <section className="personnel-panel">
        <div className="personnel-panel-head">
          <div>
            <span className="form-kicker">RECRUITMENT CYCLE</span>
            <h2>Admission Processing Workspace</h2>
          </div>
          <select
            aria-label="Recruitment cycle"
            value={cycleId}
            onChange={(e) => {
              const next = e.target.value;
              setCycleId(next);
              void loadCycleData(next).catch((x) =>
                setError(formatApiError(x, "Unable to load screening cycle.")),
              );
            }}
          >
            {cycles.length === 0 && <option value="">No recruitment cycles yet</option>}
            {cycles.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title} · {c.status}
              </option>
            ))}
          </select>
        </div>

        <div className="bento-filter-bar">
          <SlidingPill
            label="Switch admission processing workspace section"
            options={[
              { value: "rubric", label: "Rubric & Scoring", count: criteria.length },
              { value: "exams", label: "Entrance Exams", count: exams.length },
              { value: "interviews", label: "Interviews", count: interviews.length },
              { value: "board", label: "Board & Endorsement", count: boardEligible.length },
            ]}
            value={tab}
            onChange={setTab}
          />
        </div>

        {tab === "rubric" && (
          <>
            <div className="personnel-create">
              <div>
                <span className="form-kicker">SCREENING RUBRIC</span>
                <h2>Add weighted criterion</h2>
                <p className="form-subtitle">
                  Define cycle scoring weights before OPAA reviewers evaluate applicants. Weighted totals compute
                  automatically per candidate.
                </p>
              </div>
              <form onSubmit={addCriterion}>
                <label>
                  CRITERION NAME
                  <input
                    required
                    minLength={2}
                    value={criterion.name}
                    onChange={(e) => setCriterion({ ...criterion, name: e.target.value })}
                    placeholder="e.g. Leadership Potential"
                  />
                </label>
                <label>
                  DESCRIPTION
                  <input
                    value={criterion.description}
                    onChange={(e) => setCriterion({ ...criterion, description: e.target.value })}
                    placeholder="Evaluation standard and rubric guidance"
                  />
                </label>
                <label>
                  WEIGHT
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={criterion.weight}
                    onChange={(e) => setCriterion({ ...criterion, weight: e.target.value })}
                  />
                </label>
                <button className="submit-button" disabled={busy || !cycleId}>
                  Save criterion <Icon name="arrow" />
                </button>
              </form>
            </div>

            <div className="personnel-table-wrap">
              <table className="personnel-table">
                <thead>
                  <tr>
                    <th>CRITERION</th>
                    <th>WEIGHT</th>
                    <th>DESCRIPTION</th>
                  </tr>
                </thead>
                <tbody>
                  {criteria.length === 0 ? (
                    <tr>
                      <td colSpan={3}>No active screening criteria configured for this cycle yet.</td>
                    </tr>
                  ) : (
                    criteria.map((x) => (
                      <tr key={x.id}>
                        <td>
                          <strong>{x.name}</strong>
                        </td>
                        <td>{x.weight}</td>
                        <td>{x.description ?? "—"}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="personnel-create">
              <div>
                <span className="form-kicker">APPLICANT SCORING</span>
                <h2>Record screening score</h2>
                <p className="form-subtitle">
                  Select an applicant to inspect their live weighted rubric score and record criterion assessments.
                </p>
                {appSummary && (
                  <div className="s6-command-box">
                    <strong>
                      {appSummary.trackingCode} · Weighted Average:{" "}
                      {appSummary.weightedSummary.weightedAverage !== null
                        ? `${appSummary.weightedSummary.weightedAverage}/100`
                        : "Not scored yet"}
                    </strong>
                    <small>
                      {appSummary.weightedSummary.criteriaScoredCount}/
                      {appSummary.weightedSummary.totalCriteriaCount} criteria scored (
                      {appSummary.weightedSummary.completionPercent}%) ·{" "}
                      {appSummary.weightedSummary.reviewerCount} reviewer(s)
                    </small>
                  </div>
                )}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void run(
                    () =>
                      apiPost(`/screening/applications/${scoreForm.applicationId}/scores`, {
                        criterionId: scoreForm.criterionId,
                        score: Number(scoreForm.score),
                        notes: scoreForm.notes,
                      }),
                    "Screening score saved and weighted average recalculated.",
                  );
                }}
              >
                <label>
                  APPLICATION
                  <select
                    required
                    value={scoreForm.applicationId}
                    onChange={(e) => {
                      const id = e.target.value;
                      setScoreForm({ ...scoreForm, applicationId: id });
                      void inspectWeightedScore(id);
                    }}
                  >
                    <option value="">Select application</option>
                    {apps.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.trackingCode} · {a.applicant.displayName} ({a.status.replaceAll("_", " ")})
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  CRITERION
                  <select
                    required
                    value={scoreForm.criterionId}
                    onChange={(e) => setScoreForm({ ...scoreForm, criterionId: e.target.value })}
                  >
                    <option value="">Select criterion</option>
                    {criteria.map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.name} · weight {x.weight}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  SCORE (0–100)
                  <input
                    required
                    type="number"
                    min="0"
                    max="100"
                    value={scoreForm.score}
                    onChange={(e) => setScoreForm({ ...scoreForm, score: e.target.value })}
                  />
                </label>
                <label>
                  REVIEW NOTES
                  <textarea
                    value={scoreForm.notes}
                    onChange={(e) => setScoreForm({ ...scoreForm, notes: e.target.value })}
                  />
                </label>
                <button
                  className="submit-button"
                  disabled={busy || !scoreForm.applicationId || !scoreForm.criterionId}
                >
                  Save screening score <Icon name="arrow" />
                </button>
              </form>
            </div>
          </>
        )}

        {tab === "exams" && (
          <>
            <div className="personnel-create">
              <div>
                <span className="form-kicker">ENTRANCE EXAM</span>
                <h2>Create exam draft</h2>
                <p className="form-subtitle">
                  Duration, passing threshold, and score release hold are configurable per cycle exam. Publishing
                  requires questions whose points sum to total points.
                </p>
              </div>
              <form onSubmit={createExam}>
                <label>
                  EXAM TITLE
                  <input
                    required
                    minLength={3}
                    value={exam.title}
                    onChange={(e) => setExam({ ...exam, title: e.target.value })}
                  />
                </label>
                <label>
                  INSTRUCTIONS
                  <input
                    value={exam.instructions}
                    onChange={(e) => setExam({ ...exam, instructions: e.target.value })}
                  />
                </label>
                <label>
                  DURATION (MINUTES)
                  <input
                    type="number"
                    min="1"
                    value={exam.durationMinutes}
                    onChange={(e) => setExam({ ...exam, durationMinutes: e.target.value })}
                  />
                </label>
                <label>
                  TOTAL POINTS
                  <input
                    type="number"
                    min="1"
                    value={exam.totalPoints}
                    onChange={(e) => setExam({ ...exam, totalPoints: e.target.value })}
                  />
                </label>
                <label>
                  PASSING POINTS
                  <input
                    type="number"
                    min="0"
                    value={exam.passingPoints}
                    onChange={(e) => setExam({ ...exam, passingPoints: e.target.value })}
                  />
                </label>
                <label>
                  RESULTS RELEASE POLICY
                  <select
                    value={exam.holdResults ? "held" : "now"}
                    onChange={(e) => setExam({ ...exam, holdResults: e.target.value === "held" })}
                  >
                    <option value="now">Show to applicant immediately</option>
                    <option value="held">Hold until OPAA releases results</option>
                  </select>
                </label>
                <button className="submit-button" disabled={busy || !cycleId}>
                  Create exam draft <Icon name="arrow" />
                </button>
              </form>
            </div>

            <div className="personnel-table-wrap">
              <table className="personnel-table">
                <thead>
                  <tr>
                    <th>EXAM</th>
                    <th>STATUS</th>
                    <th>QUESTIONS / ATTEMPTS</th>
                    <th>ACTIONS</th>
                  </tr>
                </thead>
                <tbody>
                  {exams.length === 0 ? (
                    <tr>
                      <td colSpan={4}>No entrance exams created for this cycle yet.</td>
                    </tr>
                  ) : (
                    exams.map((x) => {
                      const qDraft = questionDrafts[x.id] ?? {
                        prompt: "",
                        options: "",
                        correctOptionIndex: "0",
                        points: "1",
                        position: String(x._count?.questions ?? 0),
                      };
                      return (
                        <tr key={x.id}>
                          <td>
                            <strong>{x.title}</strong>
                            <small>
                              {x.durationMinutes} min · {x.passingPoints}/{x.totalPoints} passing
                            </small>
                            <small>
                              {x.holdResults ? "Results held until released" : "Results shown immediately"}
                            </small>
                          </td>
                          <td>
                            <span className="status-pill">{x.status}</span>
                          </td>
                          <td>
                            {x._count?.questions ?? 0} / {x._count?.attempts ?? 0}
                          </td>
                          <td>
                            {x.status === "DRAFT" && (
                              <form onSubmit={(e) => addQuestion(e, x.id)} className="stack-gap-sm">
                                <input
                                  aria-label="Question prompt"
                                  required
                                  placeholder="Question prompt"
                                  value={qDraft.prompt}
                                  onChange={(e) =>
                                    setQuestionDrafts((cur) => ({
                                      ...cur,
                                      [x.id]: { ...qDraft, prompt: e.target.value },
                                    }))
                                  }
                                />
                                <textarea
                                  aria-label="Answer options, one per line"
                                  required
                                  placeholder={"Option A\nOption B"}
                                  value={qDraft.options}
                                  onChange={(e) =>
                                    setQuestionDrafts((cur) => ({
                                      ...cur,
                                      [x.id]: { ...qDraft, options: e.target.value },
                                    }))
                                  }
                                />
                                <div className="form-grid">
                                  <label>
                                    Correct index (0-based)
                                    <input
                                      type="number"
                                      min="0"
                                      value={qDraft.correctOptionIndex}
                                      onChange={(e) =>
                                        setQuestionDrafts((cur) => ({
                                          ...cur,
                                          [x.id]: { ...qDraft, correctOptionIndex: e.target.value },
                                        }))
                                      }
                                    />
                                  </label>
                                  <label>
                                    Points
                                    <input
                                      type="number"
                                      min="1"
                                      value={qDraft.points}
                                      onChange={(e) =>
                                        setQuestionDrafts((cur) => ({
                                          ...cur,
                                          [x.id]: { ...qDraft, points: e.target.value },
                                        }))
                                      }
                                    />
                                  </label>
                                  <label>
                                    Position
                                    <input
                                      type="number"
                                      min="0"
                                      value={qDraft.position}
                                      onChange={(e) =>
                                        setQuestionDrafts((cur) => ({
                                          ...cur,
                                          [x.id]: { ...qDraft, position: e.target.value },
                                        }))
                                      }
                                    />
                                  </label>
                                </div>
                                <div className="inline-toolbar">
                                  <button className="secondary-button" disabled={busy}>
                                    Add question
                                  </button>
                                  <button
                                    type="button"
                                    className="submit-button"
                                    disabled={busy || !(x._count?.questions)}
                                    onClick={() =>
                                      void run(
                                        () => apiPost(`/screening/exams/${x.id}/publish`),
                                        "Exam published for eligible applicants.",
                                      )
                                    }
                                  >
                                    Publish exam <Icon name="arrow" />
                                  </button>
                                </div>
                              </form>
                            )}
                            {x.holdResults && x.status !== "DRAFT" && (
                              <div className="stack-gap-sm">
                                {releaseConfirmId === x.id ? (
                                  <div className="s6-confirm-inline">
                                    <p>
                                      Release all waiting results for <strong>{x.title}</strong> and notify applicants?
                                    </p>
                                    <div className="inline-toolbar">
                                      <button
                                        type="button"
                                        className="submit-button"
                                        disabled={busy}
                                        onClick={() => {
                                          setReleaseConfirmId("");
                                          void run(
                                            () => apiPost(`/screening/exams/${x.id}/release`),
                                            "Waiting exam results released.",
                                          );
                                        }}
                                      >
                                        Confirm release
                                      </button>
                                      <button
                                        type="button"
                                        className="secondary-button"
                                        onClick={() => setReleaseConfirmId("")}
                                      >
                                        Cancel
                                      </button>
                                    </div>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    className="submit-button"
                                    disabled={busy}
                                    onClick={() => setReleaseConfirmId(x.id)}
                                  >
                                    Release held results
                                  </button>
                                )}
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}

        {tab === "interviews" && (
          <>
            <div className="personnel-create">
              <div>
                <span className="form-kicker">INTERVIEW SCHEDULING</span>
                <h2>Schedule oral screening interview</h2>
                <p className="form-subtitle">
                  Assign an authorized OPAA / selection evaluator and future date for applicants at FOR_INTERVIEW stage.
                </p>
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void run(async () => {
                    await apiPost("/screening/interviews", {
                      ...interviewForm,
                      durationMinutes: Number(interviewForm.durationMinutes),
                      scheduledAt: new Date(interviewForm.scheduledAt).toISOString(),
                    });
                    setInterviewForm({
                      applicationId: "",
                      interviewerId: "",
                      scheduledAt: "",
                      durationMinutes: "30",
                    });
                  }, "Interview scheduled and applicant notified.");
                }}
              >
                <label>
                  APPLICATION (FOR INTERVIEW)
                  <select
                    required
                    value={interviewForm.applicationId}
                    onChange={(e) =>
                      setInterviewForm({ ...interviewForm, applicationId: e.target.value })
                    }
                  >
                    <option value="">Select application</option>
                    {interviewEligible.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.trackingCode} · {a.applicant.displayName}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  ASSIGNED INTERVIEWER
                  {interviewers.length > 0 ? (
                    <select
                      required
                      value={interviewForm.interviewerId}
                      onChange={(e) =>
                        setInterviewForm({ ...interviewForm, interviewerId: e.target.value })
                      }
                    >
                      <option value="">Select authorized interviewer</option>
                      {interviewers.map((staff) => (
                        <option key={staff.id} value={staff.id}>
                          {staff.displayName}
                          {staff.positionTitle ? ` — ${staff.positionTitle}` : ""}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      required
                      placeholder="Authorized interviewer account ID"
                      value={interviewForm.interviewerId}
                      onChange={(e) =>
                        setInterviewForm({ ...interviewForm, interviewerId: e.target.value })
                      }
                    />
                  )}
                </label>
                <label>
                  DATE &amp; TIME
                  <input
                    required
                    type="datetime-local"
                    value={interviewForm.scheduledAt}
                    onChange={(e) =>
                      setInterviewForm({ ...interviewForm, scheduledAt: e.target.value })
                    }
                  />
                </label>
                <label>
                  DURATION (MINUTES)
                  <input
                    required
                    type="number"
                    min="5"
                    value={interviewForm.durationMinutes}
                    onChange={(e) =>
                      setInterviewForm({ ...interviewForm, durationMinutes: e.target.value })
                    }
                  />
                </label>
                <button className="submit-button" disabled={busy || !interviewForm.applicationId}>
                  Schedule interview <Icon name="arrow" />
                </button>
              </form>
            </div>

            <div className="personnel-table-wrap">
              <table className="personnel-table">
                <thead>
                  <tr>
                    <th>CANDIDATE</th>
                    <th>WHEN</th>
                    <th>INTERVIEWER</th>
                    <th>STATUS / EVALUATION</th>
                    <th>RECORD EVALUATION</th>
                  </tr>
                </thead>
                <tbody>
                  {interviews.length === 0 ? (
                    <tr>
                      <td colSpan={5}>No interviews scheduled yet.</td>
                    </tr>
                  ) : (
                    interviews.map((iv) => {
                      const ev = evaluationDrafts[iv.id] ?? {
                        score: "",
                        recommendation: "RECOMMEND",
                        strengths: "",
                        concerns: "",
                        comments: "",
                      };
                      return (
                        <tr key={iv.id}>
                          <td>
                            <strong>{iv.application.applicant.displayName}</strong>
                            <small>{iv.application.trackingCode}</small>
                          </td>
                          <td>
                            {new Date(iv.scheduledAt).toLocaleString()}
                            <small>{iv.durationMinutes} minutes</small>
                          </td>
                          <td>{iv.interviewer.displayName}</td>
                          <td>
                            <span className="status-pill">{iv.status}</span>
                            {iv.evaluation && (
                              <small>
                                {iv.evaluation.score}/100 · {iv.evaluation.recommendation}
                              </small>
                            )}
                          </td>
                          <td>
                            {iv.status === "SCHEDULED" && (
                              <form
                                className="stack-gap-sm"
                                onSubmit={(e) => {
                                  e.preventDefault();
                                  void run(
                                    () =>
                                      apiPost(`/screening/interviews/${iv.id}/evaluation`, {
                                        ...ev,
                                        score: Number(ev.score),
                                      }),
                                    "Interview evaluation saved; candidate advanced to Selection Board.",
                                  );
                                }}
                              >
                                <label>
                                  SCORE (0–100)
                                  <input
                                    required
                                    type="number"
                                    min="0"
                                    max="100"
                                    value={ev.score}
                                    onChange={(e) =>
                                      setEvaluationDrafts((cur) => ({
                                        ...cur,
                                        [iv.id]: { ...ev, score: e.target.value },
                                      }))
                                    }
                                  />
                                </label>
                                <label>
                                  RECOMMENDATION
                                  <input
                                    required
                                    value={ev.recommendation}
                                    onChange={(e) =>
                                      setEvaluationDrafts((cur) => ({
                                        ...cur,
                                        [iv.id]: { ...ev, recommendation: e.target.value },
                                      }))
                                    }
                                  />
                                </label>
                                <label>
                                  STRENGTHS
                                  <textarea
                                    value={ev.strengths}
                                    onChange={(e) =>
                                      setEvaluationDrafts((cur) => ({
                                        ...cur,
                                        [iv.id]: { ...ev, strengths: e.target.value },
                                      }))
                                    }
                                  />
                                </label>
                                <label>
                                  CONCERNS / COMMENTS
                                  <textarea
                                    value={ev.comments}
                                    onChange={(e) =>
                                      setEvaluationDrafts((cur) => ({
                                        ...cur,
                                        [iv.id]: { ...ev, comments: e.target.value },
                                      }))
                                    }
                                  />
                                </label>
                                <button className="secondary-button" disabled={busy}>
                                  Save evaluation
                                </button>
                              </form>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}

        {tab === "board" && (
          <>
            <div className="personnel-create">
              <div>
                <span className="form-kicker">OPAA ENDORSEMENT TO SCHOOL COMMAND</span>
                <h2>Endorse for Command Approval</h2>
                <p className="form-subtitle">
                  Submit qualified Selection Board candidates with their weighted rubric, exam, and interview record to
                  the School Commandant (or active Deputy OIC) for final acceptance approval.
                </p>
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void run(async () => {
                    await apiPost(`/applications/${endorseForm.applicationId}/endorse`, {
                      recommendation: endorseForm.recommendation,
                      summary: endorseForm.summary,
                    });
                    setEndorseForm({ applicationId: "", recommendation: "ACCEPT", summary: "" });
                  }, "Candidate endorsed to School Command for final admission approval.");
                }}
              >
                <label>
                  SELECTION BOARD CANDIDATE
                  <select
                    required
                    value={endorseForm.applicationId}
                    onChange={(e) =>
                      setEndorseForm({ ...endorseForm, applicationId: e.target.value })
                    }
                  >
                    <option value="">Select candidate</option>
                    {boardEligible.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.trackingCode} · {a.applicant.displayName} · {a.status}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  OPAA RECOMMENDATION
                  <select
                    value={endorseForm.recommendation}
                    onChange={(e) =>
                      setEndorseForm({
                        ...endorseForm,
                        recommendation: e.target.value as CommandEndorsementRecommendation,
                      })
                    }
                  >
                    <option value="ACCEPT">Recommend Acceptance</option>
                    <option value="WAITLIST">Recommend Waitlist</option>
                    <option value="REJECT">Recommend Rejection</option>
                  </select>
                </label>
                <label>
                  ENDORSEMENT SUMMARY (MIN 10 CHARS)
                  <textarea
                    required
                    minLength={10}
                    rows={3}
                    value={endorseForm.summary}
                    onChange={(e) => setEndorseForm({ ...endorseForm, summary: e.target.value })}
                    placeholder="Summarize weighted score, entrance exam result, and interview performance for School Command…"
                  />
                </label>
                <button className="submit-button" disabled={busy || !endorseForm.applicationId}>
                  Endorse to School Command <Icon name="arrow" />
                </button>
              </form>
            </div>

            <div className="personnel-create">
              <div>
                <span className="form-kicker">SELECTION BOARD DISPOSITION</span>
                <h2>Record board waitlist or rejection</h2>
                <p className="form-subtitle">
                  OPAA selection officers may record Waitlisted or Rejected outcomes with written rationale. Final
                  Accepted status is reserved for School Command approval.
                </p>
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void run(async () => {
                    await apiPost("/screening/decisions", decision);
                    setDecision({ applicationId: "", outcome: "WAITLISTED", rationale: "" });
                  }, "Selection board disposition recorded.");
                }}
              >
                <label>
                  APPLICATION
                  <select
                    required
                    value={decision.applicationId}
                    onChange={(e) => setDecision({ ...decision, applicationId: e.target.value })}
                  >
                    <option value="">Select application</option>
                    {boardEligible.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.trackingCode} · {a.applicant.displayName} · {a.status}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  OUTCOME
                  <select
                    value={decision.outcome}
                    onChange={(e) => setDecision({ ...decision, outcome: e.target.value })}
                  >
                    <option value="WAITLISTED">Waitlisted</option>
                    <option value="REJECTED">Rejected</option>
                    <option value="ACCEPTED">Accepted (Commandant / Acting OIC only)</option>
                  </select>
                </label>
                <label>
                  WRITTEN RATIONALE
                  <textarea
                    required
                    minLength={5}
                    value={decision.rationale}
                    onChange={(e) => setDecision({ ...decision, rationale: e.target.value })}
                  />
                </label>
                <button className="submit-button" disabled={busy || !decision.applicationId}>
                  Record board disposition <Icon name="arrow" />
                </button>
              </form>
            </div>
          </>
        )}
      </section>

      <footer>
        <span>PMC OCS MANAGEMENT SYSTEM</span>
        <span>OPAA ADMISSION PROCESSING</span>
        <span>© {new Date().getFullYear()} OCS</span>
      </footer>
    </main>
  );
}
