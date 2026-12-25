"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  ADMISSION_STATUS_LABELS,
  APPLICATION_STATUSES,
  VERIFICATION_CHECK_KEYS,
  VERIFICATION_CHECK_LABELS,
  isEligibleForCommandEndorsement,
  requiresStatusNotes,
  type AdmissionProcessingRecord,
  type AdmissionsPipelineCounts,
  type CommandAdmissionDecisionRecord,
  type CommandEndorsementRecommendation,
  type OpaaCommandEndorsement,
  type VerificationCheckKey,
  type VerificationState,
  type WeightedScreeningSummary,
} from "@pmc-ocs/shared";
import { Icon } from "../../../components/icon";
import { apiFetch, apiGet, apiPatch, apiPost, formatApiError } from "../../../lib/api";
import { downloadFile } from "../../../lib/download";

type CycleOption = { id: string; title: string; status: string };

type ApplicationItem = {
  id: string;
  trackingCode: string;
  status: string;
  declaredAge: number;
  currentRank: string;
  currentUnit: string;
  currentPosition: string;
  course: string;
  program: string;
  recruitmentCycleId?: string | null;
  recruitmentCycle?: { id: string; title: string; slug: string } | null;
  submittedAt: string;
  updatedAt?: string;
  applicant: {
    id?: string;
    displayName: string;
    email?: string | null;
    robloxUsername: string | null;
    robloxUserId: string | null;
  };
  cadetRecord?: { id: string; cadetNumber: string; status: string } | null;
  selectionDecision?: { outcome: string; rationale: string; decidedAt: string } | null;
  _count?: { screeningScores: number; examAttempts: number; interviews: number };
  verificationSummary?: { state: VerificationState; completedCount: number; totalCount: number; percent: number };
  assignedReviewerName?: string | null;
  audioCheckStatus?: "NOT_CHECKED" | "VERIFIED" | "ISSUES_REPORTED";
  commandEndorsement?: OpaaCommandEndorsement | null;
  commandDecision?: CommandAdmissionDecisionRecord | null;
};

type ReviewEntry = {
  id: string;
  action: string;
  notes: string | null;
  createdAt: string;
  reviewer: { id: string; displayName: string };
};

type ApplicationDossier = ApplicationItem & {
  reviews: ReviewEntry[];
  screeningScores: {
    id: string;
    score: number;
    notes: string | null;
    criterion: { id: string; name: string; weight: number };
    reviewer: { id: string; displayName: string };
  }[];
  examAttempts: {
    id: string;
    status: string;
    score: number | null;
    submittedAt: string | null;
    exam: { id: string; title: string; totalPoints: number; passingPoints: number; holdResults: boolean };
  }[];
  interviews: {
    id: string;
    scheduledAt: string;
    status: string;
    interviewer: { id: string; displayName: string };
    evaluation: { score: number; recommendation: string; comments: string | null } | null;
  }[];
  processing: AdmissionProcessingRecord;
  screeningSummary: WeightedScreeningSummary;
};

type QueueResponse = {
  data: ApplicationItem[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPreviousPage: boolean;
  };
  pipelineCounts?: AdmissionsPipelineCounts;
};

const NEXT_TRANSITIONS: Record<string, string[]> = {
  SUBMITTED: ["UNDER_REVIEW", "FOR_CORRECTION", "REJECTED"],
  UNDER_REVIEW: ["FOR_CORRECTION", "FOR_EXAMINATION", "REJECTED"],
  FOR_CORRECTION: ["SUBMITTED", "REJECTED"],
  FOR_EXAMINATION: ["EXAMINATION_COMPLETED", "REJECTED"],
  EXAMINATION_COMPLETED: ["PASSED", "FAILED"],
  PASSED: ["FINAL_APPLICATION", "REJECTED", "WAITLISTED"],
  FINAL_APPLICATION: ["FOR_INTERVIEW", "REJECTED"],
  FOR_INTERVIEW: ["FOR_SELECTION_BOARD", "REJECTED"],
  FOR_SELECTION_BOARD: ["WAITLISTED", "REJECTED"],
  WAITLISTED: ["REJECTED"],
};

export default function StaffApplicationsPage() {
  const [items, setItems] = useState<ApplicationItem[]>([]);
  const [pagination, setPagination] = useState<QueueResponse["pagination"] | null>(null);
  const [pipeline, setPipeline] = useState<AdmissionsPipelineCounts | null>(null);
  const [cycles, setCycles] = useState<CycleOption[]>([]);
  const [authorized, setAuthorized] = useState(false);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busyId, setBusyId] = useState("");
  const [exportBusy, setExportBusy] = useState<"" | "pdf" | "excel">("");

  const [choices, setChoices] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [cycleFilter, setCycleFilter] = useState("");
  const [verificationFilter, setVerificationFilter] = useState("");
  const [sortBy, setSortBy] = useState<"newest" | "oldest" | "updated">("newest");
  const [page, setPage] = useState(1);

  const [dossierOpenId, setDossierOpenId] = useState("");
  const [dossiers, setDossiers] = useState<Record<string, ApplicationDossier>>({});
  const [dossierBusy, setDossierBusy] = useState("");
  const [verificationNotesDraft, setVerificationNotesDraft] = useState<Record<string, string>>({});
  const [endorseRec, setEndorseRec] = useState<Record<string, CommandEndorsementRecommendation>>({});
  const [endorseSummary, setEndorseSummary] = useState<Record<string, string>>({});

  const loadQueue = useCallback(
    async (
      nextPage = 1,
      nextSearch = search,
      nextStatus = statusFilter,
      nextCycle = cycleFilter,
      nextVerification = verificationFilter,
      nextSort = sortBy,
    ) => {
      const params = new URLSearchParams({
        page: String(nextPage),
        pageSize: "20",
        sort: nextSort,
      });
      if (nextSearch.trim()) params.set("search", nextSearch.trim());
      if (nextStatus) params.set("status", nextStatus);
      if (nextCycle) params.set("cycleId", nextCycle);
      if (nextVerification) params.set("verificationState", nextVerification);

      const result = await apiGet<QueueResponse>(`/applications?${params.toString()}`);
      setItems(result.data ?? []);
      setPagination(result.pagination ?? null);
      if (result.pipelineCounts) setPipeline(result.pipelineCounts);
      setPage(nextPage);
    },
    [search, statusFilter, cycleFilter, verificationFilter, sortBy],
  );

  useEffect(() => {
    let active = true;
    async function init() {
      try {
        const me = await apiFetch("/auth/me");
        if (!me.ok) {
          if (active) setError("Sign in with an authorized OPAA or School Command staff account.");
          return;
        }
        if (active) setAuthorized(true);
        const [queueResult, cycleRows] = await Promise.all([
          apiGet<QueueResponse>("/applications?page=1&pageSize=20&sort=newest"),
          apiGet<CycleOption[]>("/public/recruitment-cycles/manage").catch(() => []),
        ]);
        if (!active) return;
        setItems(queueResult.data ?? []);
        setPagination(queueResult.pagination ?? null);
        if (queueResult.pipelineCounts) setPipeline(queueResult.pipelineCounts);
        setCycles(cycleRows);
      } catch (cause) {
        if (active) setError(formatApiError(cause, "Unable to load the application queue."));
      } finally {
        if (active) setReady(true);
      }
    }
    void init();
    return () => {
      active = false;
    };
  }, []);

  async function applyFilters(overrideStatus?: string) {
    const targetStatus = overrideStatus !== undefined ? overrideStatus : statusFilter;
    if (overrideStatus !== undefined) setStatusFilter(overrideStatus);
    setError("");
    setNotice("");
    try {
      await loadQueue(1, search, targetStatus, cycleFilter, verificationFilter, sortBy);
    } catch (cause) {
      setError(formatApiError(cause, "Unable to filter applications."));
    }
  }

  async function refreshDossier(id: string) {
    setDossierBusy(id);
    try {
      const detail = await apiGet<ApplicationDossier>(`/applications/${id}`);
      setDossiers((current) => ({ ...current, [id]: detail }));
      setVerificationNotesDraft((current) => ({
        ...current,
        [id]: detail.processing.verificationNotes ?? "",
      }));
    } catch (cause) {
      setError(formatApiError(cause, "Unable to load applicant dossier."));
    } finally {
      setDossierBusy("");
    }
  }

  async function toggleDossier(id: string) {
    if (dossierOpenId === id) {
      setDossierOpenId("");
      return;
    }
    setDossierOpenId(id);
    await refreshDossier(id);
  }

  async function updateStatus(item: ApplicationItem) {
    const status = choices[item.id];
    if (!status) return;
    const noteText = (notes[item.id] ?? "").trim();
    if (requiresStatusNotes(status) && noteText.length < 5) {
      setError(
        status === "FOR_CORRECTION"
          ? "Provide clear correction instructions (at least 5 characters) before returning an application."
          : "Record a written rejection rationale (at least 5 characters) before rejecting.",
      );
      return;
    }

    setBusyId(item.id);
    setError("");
    setNotice("");
    try {
      await apiPatch(`/applications/${item.id}/status`, { status, notes: noteText });
      await loadQueue(page);
      if (dossierOpenId === item.id) await refreshDossier(item.id);
      setChoices((current) => {
        const next = { ...current };
        delete next[item.id];
        return next;
      });
      setNotes((current) => {
        const next = { ...current };
        delete next[item.id];
        return next;
      });
      setNotice(`Application ${item.trackingCode} moved to ${status.replaceAll("_", " ")}.`);
    } catch (cause) {
      setError(formatApiError(cause, "Status update failed."));
    } finally {
      setBusyId("");
    }
  }

  async function toggleCheck(appId: string, key: VerificationCheckKey, checked: boolean) {
    setBusyId(appId);
    setError("");
    setNotice("");
    try {
      await apiPatch(`/applications/${appId}/verification`, { checkKey: key, checked });
      await Promise.all([refreshDossier(appId), loadQueue(page)]);
      setNotice(`Verification item updated (${VERIFICATION_CHECK_LABELS[key]}).`);
    } catch (cause) {
      setError(formatApiError(cause, "Unable to update verification checklist."));
    } finally {
      setBusyId("");
    }
  }

  async function assignToMe(appId: string) {
    setBusyId(appId);
    setError("");
    setNotice("");
    try {
      await apiPatch(`/applications/${appId}/verification`, { assignToMe: true });
      await Promise.all([refreshDossier(appId), loadQueue(page)]);
      setNotice("Application assigned to your OPAA reviewer desk.");
    } catch (cause) {
      setError(formatApiError(cause, "Unable to assign reviewer."));
    } finally {
      setBusyId("");
    }
  }

  async function saveVerificationNotes(appId: string) {
    setBusyId(appId);
    setError("");
    setNotice("");
    try {
      await apiPatch(`/applications/${appId}/verification`, {
        verificationNotes: verificationNotesDraft[appId] ?? "",
      });
      await refreshDossier(appId);
      setNotice("OPAA verification notes saved to audit trail.");
    } catch (cause) {
      setError(formatApiError(cause, "Unable to save verification notes."));
    } finally {
      setBusyId("");
    }
  }

  async function endorseToCommand(item: ApplicationItem) {
    const summary = (endorseSummary[item.id] ?? "").trim();
    if (summary.length < 10) {
      setError("Enter an OPAA endorsement summary of at least 10 characters before endorsing to School Command.");
      return;
    }
    const recommendation = endorseRec[item.id] ?? "ACCEPT";
    setBusyId(item.id);
    setError("");
    setNotice("");
    try {
      await apiPost(`/applications/${item.id}/endorse`, { recommendation, summary });
      await Promise.all([refreshDossier(item.id), loadQueue(page)]);
      setEndorseSummary((current) => ({ ...current, [item.id]: "" }));
      setNotice(`Endorsed ${item.trackingCode} to School Command (${recommendation}).`);
    } catch (cause) {
      setError(formatApiError(cause, "Unable to endorse application to School Command."));
    } finally {
      setBusyId("");
    }
  }

  async function handleExport(format: "pdf" | "excel") {
    setExportBusy(format);
    setError("");
    try {
      await downloadFile(
        `/applications/export?format=${format}`,
        `pmc-ocs-opaa-admissions.${format === "excel" ? "xls" : "pdf"}`,
      );
      setNotice(`OPAA Admissions ${format.toUpperCase()} report downloaded.`);
    } catch (cause) {
      setError(formatApiError(cause, "Unable to export OPAA admissions report."));
    } finally {
      setExportBusy("");
    }
  }

  return (
    <main className="site-shell staff-page">
      <section className="staff-heading">
        <div>
          <div className="eyebrow">
            <span className="eyebrow-line" /> OPAA APPLICANT MANAGEMENT
          </div>
          <h1>
            Applicant<br />
            <em>management queue.</em>
          </h1>
          <p className="hero-description">
            Verify applicant eligibility, maintain OPAA review checklists, track screening and interview readiness, and
            endorse qualified candidates to School Command for final approval.
          </p>
          <div className="bento-side-actions">
            <Link className="bento-pill-link" href="/staff/screening">
              Screening &amp; Exams <Icon name="arrow" />
            </Link>
            <Link className="bento-text-link" href="/staff/cadets">
              Cadet Registration <Icon name="out" />
            </Link>
            <Link className="bento-text-link" href="/staff/degree-applications">
              Degree Admissions <Icon name="out" />
            </Link>
          </div>
        </div>
        <div className="queue-count">
          <span>TOTAL MATCHES</span>
          <strong>{(pagination?.total ?? 0).toString().padStart(2, "0")}</strong>
          <small>
            {pipeline
              ? `${pipeline.awaitingCommandApproval} endorsed to Command · ${pipeline.acceptedAwaitingRegistration} ready for Cadet Reg`
              : "Applications matching your filters"}
          </small>
        </div>
      </section>

      {authorized && pipeline && (
        <section className="s6-pipeline-strip" aria-label="Admissions pipeline summary">
          {[
            { label: "Submitted", count: pipeline.submitted, status: "SUBMITTED" },
            { label: "Under Review", count: pipeline.underReview, status: "UNDER_REVIEW" },
            { label: "For Correction", count: pipeline.forCorrection, status: "FOR_CORRECTION" },
            { label: "Entrance Exam", count: pipeline.forExamination + pipeline.examinationCompleted, status: "FOR_EXAMINATION" },
            { label: "Interview", count: pipeline.forInterview, status: "FOR_INTERVIEW" },
            { label: "Selection Board", count: pipeline.forSelectionBoard, status: "FOR_SELECTION_BOARD" },
            { label: "Command Approved", count: pipeline.accepted, status: "ACCEPTED" },
          ].map((stage) => (
            <button
              key={stage.label}
              type="button"
              className={`s6-pipeline-chip${statusFilter === stage.status ? " is-active" : ""}`}
              onClick={() => void applyFilters(statusFilter === stage.status ? "" : stage.status)}
            >
              <span>{stage.label}</span>
              <strong>{stage.count}</strong>
            </button>
          ))}
        </section>
      )}

      {authorized && (
        <section className="queue-filters s6-filter-grid" aria-label="Filter applications">
          <div>
            <label htmlFor="queue-search">SEARCH CANDIDATES</label>
            <input
              id="queue-search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") void applyFilters();
              }}
              placeholder="Tracking code, name, Roblox ID, unit, course…"
            />
          </div>
          <div>
            <label htmlFor="queue-status">APPLICATION STATUS</label>
            <select id="queue-status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">All statuses</option>
              {APPLICATION_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {ADMISSION_STATUS_LABELS[s] ?? s.replaceAll("_", " ")}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="queue-cycle">RECRUITMENT CYCLE</label>
            <select id="queue-cycle" value={cycleFilter} onChange={(e) => setCycleFilter(e.target.value)}>
              <option value="">All cycles</option>
              {cycles.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title} ({c.status})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="queue-verification">VERIFICATION</label>
            <select
              id="queue-verification"
              value={verificationFilter}
              onChange={(e) => setVerificationFilter(e.target.value)}
            >
              <option value="">All verification states</option>
              <option value="PENDING">Pending (0/5)</option>
              <option value="PARTIAL">In Progress (1–4/5)</option>
              <option value="VERIFIED">Verified (5/5)</option>
            </select>
          </div>
          <div>
            <label htmlFor="queue-sort">SORT ORDER</label>
            <select
              id="queue-sort"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as "newest" | "oldest" | "updated")}
            >
              <option value="newest">Newest submitted</option>
              <option value="oldest">Oldest submitted (FIFO)</option>
              <option value="updated">Recently updated</option>
            </select>
          </div>
          <div className="s6-filter-actions">
            <button type="button" className="submit-button" onClick={() => void applyFilters()}>
              Apply filters <Icon name="arrow" />
            </button>
            <button
              type="button"
              className="secondary-button"
              disabled={exportBusy !== ""}
              onClick={() => void handleExport("pdf")}
            >
              {exportBusy === "pdf" ? "Exporting…" : "PDF Report"}
            </button>
            <button
              type="button"
              className="secondary-button"
              disabled={exportBusy !== ""}
              onClick={() => void handleExport("excel")}
            >
              {exportBusy === "excel" ? "Exporting…" : "Excel Report"}
            </button>
          </div>
        </section>
      )}

      {notice && (
        <p className="form-success" role="status">
          {notice}
        </p>
      )}

      {!ready ? (
        <p className="form-subtitle">Loading OPAA recruitment queue…</p>
      ) : !authorized ? (
        <section className="login-card queue-empty">
          <h2>Staff sign-in required.</h2>
          <p className="form-subtitle">{error || "Please sign in with an authorized account."}</p>
          <Link className="submit-button button-link" href="/login">
            Go to sign in <Icon name="arrow" />
          </Link>
        </section>
      ) : (
        <>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          {items.length === 0 ? (
            <section className="login-card queue-empty">
              <h2>No applications found.</h2>
              <p className="form-subtitle">
                Try a different search, cycle, verification, or status filter, or check again after new submissions.
              </p>
            </section>
          ) : (
            <section className="application-queue">
              {items.map((item) => {
                const dossier = dossiers[item.id];
                const verif = item.verificationSummary;
                const isOpen = dossierOpenId === item.id;
                const nextOptions = NEXT_TRANSITIONS[item.status] ?? [];
                const canEndorse = isEligibleForCommandEndorsement(item.status);

                return (
                  <article className="application-review-card" key={item.id}>
                    <div className="application-card-head">
                      <div>
                        <span className="application-code">
                          {item.trackingCode}
                          {item.recruitmentCycle ? ` · ${item.recruitmentCycle.title}` : ""}
                        </span>
                        <h2>{item.applicant.displayName}</h2>
                        <p>
                          @{item.applicant.robloxUsername || "Roblox username unavailable"} · ID{" "}
                          {item.applicant.robloxUserId || "—"}
                          {item.assignedReviewerName ? ` · Reviewer: ${item.assignedReviewerName}` : ""}
                        </p>
                      </div>
                      <div className="s6-badge-stack">
                        <span className="status-pill">{item.status.replaceAll("_", " ")}</span>
                        {verif && (
                          <span className={`s6-verif-pill is-${verif.state.toLowerCase()}`}>
                            Checklist {verif.completedCount}/{verif.totalCount}
                          </span>
                        )}
                        {item.commandEndorsement?.status === "ENDORSED" && (
                          <span className="s6-verif-pill is-endorsed">
                            Endorsed ({item.commandEndorsement.recommendation})
                          </span>
                        )}
                        {item.cadetRecord && (
                          <span className="s6-verif-pill is-verified">
                            Cadet {item.cadetRecord.cadetNumber}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="candidate-facts">
                      <div>
                        <small>ROLEPLAY AGE</small>
                        <strong>{item.declaredAge}</strong>
                      </div>
                      <div>
                        <small>CURRENT RANK</small>
                        <strong>{item.currentRank}</strong>
                      </div>
                      <div>
                        <small>UNIT / DIVISION</small>
                        <strong>{item.currentUnit}</strong>
                      </div>
                      <div>
                        <small>POSITION</small>
                        <strong>{item.currentPosition}</strong>
                      </div>
                      <div>
                        <small>COURSE</small>
                        <strong>{item.course}</strong>
                      </div>
                      <div>
                        <small>PROGRAM</small>
                        <strong>{item.program}</strong>
                      </div>
                    </div>

                    {nextOptions.length > 0 && (
                      <div className="review-actions">
                        <div>
                          <label htmlFor={`next-${item.id}`}>NEXT WORKFLOW STATUS</label>
                          <select
                            id={`next-${item.id}`}
                            value={choices[item.id] ?? ""}
                            onChange={(e) =>
                              setChoices((current) => ({ ...current, [item.id]: e.target.value }))
                            }
                          >
                            <option value="">Select a valid transition</option>
                            {nextOptions.map((status) => (
                              <option value={status} key={status}>
                                {ADMISSION_STATUS_LABELS[status] ?? status.replaceAll("_", " ")}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label htmlFor={`notes-${item.id}`}>
                            {choices[item.id] === "FOR_CORRECTION"
                              ? "REQUIRED CORRECTION NOTE TO APPLICANT"
                              : choices[item.id] === "REJECTED"
                                ? "REQUIRED REJECTION RATIONALE"
                                : "REVIEW NOTE (OPTIONAL)"}
                          </label>
                          <input
                            id={`notes-${item.id}`}
                            value={notes[item.id] ?? ""}
                            onChange={(e) =>
                              setNotes((current) => ({ ...current, [item.id]: e.target.value }))
                            }
                            placeholder={
                              requiresStatusNotes(choices[item.id] ?? "")
                                ? "Required (at least 5 characters)"
                                : "Record a brief decision note"
                            }
                            maxLength={2000}
                          />
                        </div>
                        <button
                          type="button"
                          className="submit-button"
                          disabled={!choices[item.id] || busyId === item.id}
                          onClick={() => void updateStatus(item)}
                        >
                          {busyId === item.id ? "Saving…" : "Record decision"} <Icon name="arrow" />
                        </button>
                      </div>
                    )}

                    {item.status === "FOR_SELECTION_BOARD" && (
                      <p className="s6-governance-note">
                        Final <strong>ACCEPTED</strong> admission status requires School Commandant (or active Deputy
                        OIC) approval. Open the Applicant Dossier below to review weighted screening scores and submit
                        an official OPAA Endorsement to School Command.
                      </p>
                    )}

                    <div className="review-history-toggle s6-card-actions">
                      <button
                        type="button"
                        className="text-button"
                        onClick={() => void toggleDossier(item.id)}
                      >
                        {isOpen ? "Hide Applicant Dossier & Checklist" : "Open Applicant Dossier & Verification"}{" "}
                        <Icon name="out" />
                      </button>
                      <button
                        type="button"
                        className="text-button"
                        disabled={busyId === item.id}
                        onClick={() => void assignToMe(item.id)}
                      >
                        Assign to my desk
                      </button>
                      {item.status === "ACCEPTED" && !item.cadetRecord && (
                        <Link className="text-button" href="/staff/cadets">
                          Register as Cadet <Icon name="arrow" />
                        </Link>
                      )}
                    </div>

                    {isOpen && (
                      <div className="s6-dossier-panel">
                        {dossierBusy === item.id && !dossier ? (
                          <p className="form-subtitle">Loading full applicant dossier…</p>
                        ) : dossier ? (
                          <>
                            <div className="s6-dossier-grid">
                              <div className="s6-dossier-section">
                                <span className="form-kicker">PHASE 6A · OPAA VERIFICATION CHECKLIST</span>
                                <h3>
                                  Eligibility Verification ({dossier.verificationSummary?.completedCount ?? 0}/
                                  {dossier.verificationSummary?.totalCount ?? 5})
                                </h3>
                                <div className="s6-checklist">
                                  {VERIFICATION_CHECK_KEYS.map((key) => {
                                    const check = dossier.processing.verificationChecks[key];
                                    return (
                                      <label key={key} className="s6-check-row">
                                        <input
                                          type="checkbox"
                                          checked={Boolean(check?.checked)}
                                          disabled={busyId === item.id}
                                          onChange={(e) => void toggleCheck(item.id, key, e.target.checked)}
                                        />
                                        <span>
                                          <strong>{VERIFICATION_CHECK_LABELS[key]}</strong>
                                          {check?.checked && check.checkedByName && (
                                            <small>
                                              Verified by {check.checkedByName}
                                              {check.checkedAt
                                                ? ` · ${new Date(check.checkedAt).toLocaleDateString()}`
                                                : ""}
                                            </small>
                                          )}
                                        </span>
                                      </label>
                                    );
                                  })}
                                </div>
                                <div className="s6-inline-notes">
                                  <label htmlFor={`verif-notes-${item.id}`}>OPAA VERIFICATION NOTES</label>
                                  <textarea
                                    id={`verif-notes-${item.id}`}
                                    rows={2}
                                    value={verificationNotesDraft[item.id] ?? ""}
                                    onChange={(e) =>
                                      setVerificationNotesDraft((current) => ({
                                        ...current,
                                        [item.id]: e.target.value,
                                      }))
                                    }
                                    placeholder="Document verification findings, Roblox ID checks, or office remarks…"
                                  />
                                  <button
                                    type="button"
                                    className="secondary-button"
                                    disabled={busyId === item.id}
                                    onClick={() => void saveVerificationNotes(item.id)}
                                  >
                                    Save verification notes
                                  </button>
                                </div>
                              </div>

                              <div className="s6-dossier-section">
                                <span className="form-kicker">PHASE 6B · ASSESSMENT SNAPSHOT</span>
                                <h3>Screening, Exam &amp; Interview</h3>
                                <div className="s6-mini-stats">
                                  <div>
                                    <small>WEIGHTED RUBRIC</small>
                                    <strong>
                                      {dossier.screeningSummary.weightedAverage !== null
                                        ? `${dossier.screeningSummary.weightedAverage}/100`
                                        : "Not scored"}
                                    </strong>
                                    <span>
                                      {dossier.screeningSummary.criteriaScoredCount}/
                                      {dossier.screeningSummary.totalCriteriaCount} criteria
                                    </span>
                                  </div>
                                  <div>
                                    <small>ENTRANCE EXAM</small>
                                    <strong>
                                      {dossier.examAttempts[0]
                                        ? `${dossier.examAttempts[0].score ?? 0}/${dossier.examAttempts[0].exam.totalPoints}`
                                        : "No attempt"}
                                    </strong>
                                    <span>{dossier.examAttempts[0]?.status ?? "Pending"}</span>
                                  </div>
                                  <div>
                                    <small>INTERVIEW</small>
                                    <strong>
                                      {dossier.interviews[0]?.evaluation
                                        ? `${dossier.interviews[0].evaluation.score}/100`
                                        : dossier.interviews[0]?.status ?? "None"}
                                    </strong>
                                    <span>
                                      {dossier.interviews[0]?.evaluation?.recommendation ?? "Not evaluated"}
                                    </span>
                                  </div>
                                </div>

                                {dossier.processing.commandDecision && (
                                  <div className="s6-command-box">
                                    <strong>
                                      Command Decision: {dossier.processing.commandDecision.outcome}
                                    </strong>
                                    <p>{dossier.processing.commandDecision.rationale}</p>
                                    <small>
                                      {dossier.processing.commandDecision.decidedByName} (
                                      {dossier.processing.commandDecision.decidedByPosition})
                                      {dossier.processing.commandDecision.viaOicDelegation
                                        ? " · Acting OIC"
                                        : ""}{" "}
                                      · {new Date(dossier.processing.commandDecision.decidedAt).toLocaleString()}
                                    </small>
                                  </div>
                                )}

                                {canEndorse && (
                                  <div className="s6-endorse-box">
                                    <span className="form-kicker">ENDORSE TO SCHOOL COMMAND</span>
                                    <div className="s6-endorse-fields">
                                      <label htmlFor={`endorse-rec-${item.id}`}>RECOMMENDATION</label>
                                      <select
                                        id={`endorse-rec-${item.id}`}
                                        value={endorseRec[item.id] ?? "ACCEPT"}
                                        onChange={(e) =>
                                          setEndorseRec((current) => ({
                                            ...current,
                                            [item.id]: e.target.value as CommandEndorsementRecommendation,
                                          }))
                                        }
                                      >
                                        <option value="ACCEPT">Recommend Acceptance</option>
                                        <option value="WAITLIST">Recommend Waitlist</option>
                                        <option value="REJECT">Recommend Rejection</option>
                                      </select>
                                      <label htmlFor={`endorse-sum-${item.id}`}>OPAA ENDORSEMENT SUMMARY</label>
                                      <textarea
                                        id={`endorse-sum-${item.id}`}
                                        rows={2}
                                        value={endorseSummary[item.id] ?? ""}
                                        onChange={(e) =>
                                          setEndorseSummary((current) => ({
                                            ...current,
                                            [item.id]: e.target.value,
                                          }))
                                        }
                                        placeholder="Summarize verification, screening rubric, exam, and interview readiness for School Command…"
                                      />
                                      <button
                                        type="button"
                                        className="submit-button"
                                        disabled={busyId === item.id}
                                        onClick={() => void endorseToCommand(item)}
                                      >
                                        {item.commandEndorsement?.status === "ENDORSED"
                                          ? "Update Command Endorsement"
                                          : "Endorse to School Command"}{" "}
                                        <Icon name="arrow" />
                                      </button>
                                    </div>
                                  </div>
                                )}
                              </div>
                            </div>

                            <div className="review-history">
                              <span className="form-kicker">AUDIT &amp; REVIEW HISTORY</span>
                              {dossier.reviews.length === 0 ? (
                                <p>No review actions recorded yet.</p>
                              ) : (
                                dossier.reviews.map((entry) => (
                                  <div className="review-history-entry" key={entry.id}>
                                    <strong>{entry.action.replaceAll("_", " ")}</strong>
                                    <span>
                                      {entry.reviewer.displayName} ·{" "}
                                      {new Date(entry.createdAt).toLocaleString()}
                                    </span>
                                    {entry.notes && <p>{entry.notes}</p>}
                                  </div>
                                ))
                              )}
                            </div>
                          </>
                        ) : null}
                      </div>
                    )}

                    <p className="submitted-date">
                      Submitted {new Date(item.submittedAt).toLocaleString()}
                    </p>
                  </article>
                );
              })}
            </section>
          )}
        </>
      )}

      {authorized && pagination && pagination.totalPages > 1 && (
        <div className="queue-pagination">
          <button
            type="button"
            className="secondary-button"
            disabled={!pagination.hasPreviousPage}
            onClick={() => void loadQueue(page - 1)}
          >
            Previous
          </button>
          <span>
            Page {pagination.page} of {pagination.totalPages}
          </span>
          <button
            type="button"
            className="secondary-button"
            disabled={!pagination.hasNextPage}
            onClick={() => void loadQueue(page + 1)}
          >
            Next
          </button>
        </div>
      )}

      <footer>
        <span>PMC OCS MANAGEMENT SYSTEM</span>
        <span>OPAA APPLICANT MANAGEMENT</span>
        <span>© {new Date().getFullYear()} OCS</span>
      </footer>
    </main>
  );
}
