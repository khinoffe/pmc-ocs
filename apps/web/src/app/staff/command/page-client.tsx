"use client";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  APPOINTMENT_CLASSIFICATIONS,
  APPOINTMENT_STATUSES,
  INSTITUTIONAL_OFFICE_LABELS,
  OFFICIAL_POSITIONS,
  OFFICIAL_POSITION_MAP,
  POSITION_DERIVED_PERMISSIONS,
  POSITION_TO_DEFAULT_ROLE,
  canApproveAppointment,
  canDesignateOic,
  canInitiateAppointment,
  canInitiateDirective,
  isValidGmailAddress,
  type AppointmentClassification,
  type CommandAdmissionDecisionOutcome,
  type CommandAdmissionDecisionRecord,
  type CommandDirective,
  type InstitutionalOfficeCode,
  type OfficialPositionCode,
  type OicDelegation,
  type OpaaCommandEndorsement,
  type StaffAppointmentRecord,
} from "@pmc-ocs/shared";
import { Icon } from "../../../components/icon";
import { useSession } from "../../../components/session-context";
import { SlidingPill, type SlidingPillOption } from "../../../components/sliding-pill";
import { apiDelete, apiFetch, apiGet, apiPatch, apiPost, formatApiError } from "../../../lib/api";

type Count = { label: string; count: number };
type Overview = {
  generatedAt: string;
  applications: Count[];
  cadets: Count[];
  personnel: Count[];
  discipline: Count[];
  academics?: Count[];
  openHandoffs: Count[];
  awaitingCommandDecision: number;
  publishedAnnouncements: number;
  pendingAppointments?: number;
  approvedAwaitingInvitation?: number;
  invitationsSent?: number;
  activeAppointments?: number;
  activeDirectives?: number;
  officialPositionsCount?: number;
  oicDelegation?: OicDelegation | null;
  audit: Count[] | null;
  authority?: {
    canInitiateDirective: boolean;
    canInitiateAppointment: boolean;
    canApproveAppointment: boolean;
    canDesignateOic: boolean;
    canAudit: boolean;
    isActingOic: boolean;
  };
};

type AuditRow = {
  id: string;
  action: string;
  targetType: string;
  targetId: string;
  actorName: string;
  createdAt: string;
};

type InvitationSendResult = {
  appointment: StaffAppointmentRecord;
  deliveryStatus: string;
  attempts: number;
  error?: string;
  developmentPreviewUrl?: string;
};

type CommandAdmissionCandidate = {
  id: string;
  trackingCode: string;
  status: string;
  course: string;
  program: string;
  currentRank: string;
  currentUnit: string;
  recruitmentCycleTitle: string | null;
  submittedAt: string;
  applicant: { id: string; displayName: string; email: string | null; robloxUsername: string | null };
  verificationSummary: { state: string; completedCount: number; totalCount: number };
  weightedScreeningScore: number | null;
  examSummary: string | null;
  interviewSummary: string | null;
  commandEndorsement: OpaaCommandEndorsement | null;
  commandDecision: CommandAdmissionDecisionRecord | null;
};

type CommandRecentAdmission = {
  id: string;
  trackingCode: string;
  status: string;
  course: string;
  program: string;
  applicant: { displayName: string; robloxUsername: string | null };
  selectionDecision: { outcome: string; rationale: string; decidedAt: string; decidedBy: { displayName: string } } | null;
  cadetRecord: { cadetNumber: string; status: string } | null;
  commandDecision: CommandAdmissionDecisionRecord | null;
};

type CommandAdmissionsResponse = {
  pendingApproval: CommandAdmissionCandidate[];
  recentDecisions: CommandRecentAdmission[];
};

type CommandTab = "overview" | "appointments" | "admissions" | "directives" | "audit";

const pretty = (label: string) =>
  label
    .replaceAll("_", " ")
    .toLowerCase()
    .replace(/^./, (c) => c.toUpperCase());
const sum = (rows: Count[] | undefined) => (rows ?? []).reduce((total, row) => total + row.count, 0);

function appointmentBadgeClass(status: string): string {
  if (status === "ACTIVE" || status === "APPROVED") return "s5-badge is-active";
  if (status === "PENDING_APPROVAL" || status === "INVITATION_SENT" || status === "INVITATION_ACCEPTED" || status === "EMAIL_VERIFIED" || status === "ACCOUNT_LINKED") {
    return "s5-badge is-pending";
  }
  if (status === "DRAFT") return "s5-badge is-draft";
  return "s5-badge is-danger";
}

function MetricBreakdown({ title, subtitle, rows, href }: { title: string; subtitle: string; rows: Count[]; href?: string }) {
  return (
    <article className="bento-panel bento-span-md">
      <div className="bento-panel-head">
        <div>
          <span className="form-kicker">{subtitle}</span>
          <h3>{title}</h3>
        </div>
        <strong className="bento-panel-total">{sum(rows)}</strong>
      </div>
      {rows.length === 0 ? (
        <p className="bento-empty-note">No records recorded yet.</p>
      ) : (
        <ul className="bento-count-list">
          {rows.map((row) => (
            <li key={row.label}>
              <span>{pretty(row.label)}</span>
              <strong>{row.count}</strong>
            </li>
          ))}
        </ul>
      )}
      {href && (
        <Link className="bento-text-link" href={href}>
          Open workspace <Icon name="arrow" />
        </Link>
      )}
    </article>
  );
}

export default function SchoolCommandDashboard() {
  const session = useSession();
  const signedIn = session?.state === "signed-in" ? session : null;

  const [tab, setTab] = useState<CommandTab>("overview");
  const [data, setData] = useState<Overview | null>(null);
  const [directives, setDirectives] = useState<CommandDirective[]>([]);
  const [appointments, setAppointments] = useState<StaffAppointmentRecord[]>([]);
  const [admissionsQueue, setAdmissionsQueue] = useState<CommandAdmissionCandidate[]>([]);
  const [recentAdmissions, setRecentAdmissions] = useState<CommandRecentAdmission[]>([]);
  const [admissionDrawer, setAdmissionDrawer] = useState<{
    applicationId: string;
    outcome: CommandAdmissionDecisionOutcome;
  } | null>(null);
  const [admissionRationale, setAdmissionRationale] = useState("");
  const [auditRows, setAuditRows] = useState<AuditRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [devPreviewLink, setDevPreviewLink] = useState<string | null>(null);
  const [exporting, setExporting] = useState<"pdf" | "excel" | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Directive form state
  const [dirTitle, setDirTitle] = useState("");
  const [dirBody, setDirBody] = useState("");
  const [dirOffice, setDirOffice] = useState<"ALL" | "OPAA" | "OTAA" | "ODPA">("ALL");
  const [dirPriority, setDirPriority] = useState<"ROUTINE" | "PRIORITY" | "IMMEDIATE">("ROUTINE");

  // Stage 5 Direct Staff Appointment initiation state
  const [apptEmail, setApptEmail] = useState("");
  const [apptFullName, setApptFullName] = useState("");
  const [apptPosCode, setApptPosCode] = useState<OfficialPositionCode>("SENIOR_INSTRUCTOR");
  const [apptClassification, setApptClassification] = useState<AppointmentClassification>("INITIAL");
  const [apptJustification, setApptJustification] = useState("");
  const [apptRemarks, setApptRemarks] = useState("");

  // Stage 5 Appointment filters & detail inspector
  const [apptSearch, setApptSearch] = useState("");
  const [apptStatusFilter, setApptStatusFilter] = useState<string>("ALL");
  const [apptOfficeFilter, setApptOfficeFilter] = useState<string>("ALL");
  const [selectedApptId, setSelectedApptId] = useState<string | null>(null);

  // Inline action drawer state (reject / cancel / revoke / approve / renew)
  const [actionDrawer, setActionDrawer] = useState<{
    appointmentId: string;
    kind: "approve" | "reject" | "cancel" | "revoke" | "renew";
  } | null>(null);
  const [actionReason, setActionReason] = useState("");
  const [renewClassification, setRenewClassification] = useState<"REAPPOINTMENT" | "RENEWAL" | "TRANSFER" | "ACTING">("RENEWAL");
  const [renewPosCode, setRenewPosCode] = useState<OfficialPositionCode>("SENIOR_INSTRUCTOR");
  const [inviteExpiryHours, setInviteExpiryHours] = useState<number>(72);

  // OIC delegation form state
  const [oicUserId, setOicUserId] = useState("");
  const [oicReason, setOicReason] = useState("");
  const [oicExpiresAt, setOicExpiresAt] = useState("");

  const subjectForUi = useMemo(
    () => ({
      userId: signedIn?.userId ?? "",
      status: "ACTIVE",
      roles: signedIn?.roles ?? [],
      rolePermissions: signedIn?.permissions ?? [],
      positionCode: signedIn?.position?.code ?? null,
      officeCode: signedIn?.officeCode ?? null,
      oicDelegation: data?.oicDelegation ?? signedIn?.oicDelegation ?? null,
    }),
    [signedIn, data?.oicDelegation],
  );

  const canDirective = data?.authority?.canInitiateDirective ?? canInitiateDirective(subjectForUi);
  const canRequestAppt = data?.authority?.canInitiateAppointment ?? canInitiateAppointment(subjectForUi);
  const canApproveAppt = data?.authority?.canApproveAppointment ?? canApproveAppointment(subjectForUi);
  const canManageOic = data?.authority?.canDesignateOic ?? canDesignateOic(subjectForUi);
  const canAudit = data?.authority?.canAudit ?? Boolean(signedIn?.permissions.includes("audit.read"));

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [ov, dirs, appts, adm] = await Promise.all([
        apiGet<Overview>("/command/overview"),
        apiGet<CommandDirective[]>("/command/directives").catch(() => []),
        apiGet<StaffAppointmentRecord[]>("/command/appointments").catch(() => []),
        apiGet<CommandAdmissionsResponse>("/command/admissions").catch(() => ({
          pendingApproval: [],
          recentDecisions: [],
        })),
      ]);
      setData(ov);
      setDirectives(Array.isArray(dirs) ? dirs : []);
      setAppointments(Array.isArray(appts) ? appts : []);
      setAdmissionsQueue(Array.isArray(adm?.pendingApproval) ? adm.pendingApproval : []);
      setRecentAdmissions(Array.isArray(adm?.recentDecisions) ? adm.recentDecisions : []);
      if (ov.authority?.canAudit) {
        const logs = await apiGet<AuditRow[]>("/command/audit?limit=40").catch(() => []);
        setAuditRows(Array.isArray(logs) ? logs : []);
      }
    } catch (cause) {
      setError(formatApiError(cause, "Command oversight service is currently unavailable."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const hash = window.location.hash.replace("#", "");
    if (hash === "approvals" || hash === "appointments") setTab("appointments");
    else if (hash === "admissions") setTab("admissions");
    else if (hash === "directives") setTab("directives");
    else if (hash === "audit") setTab("audit");
  }, []);

  const selectedPosMeta = OFFICIAL_POSITION_MAP[apptPosCode];
  const selectedPosPermissions = POSITION_DERIVED_PERMISSIONS[apptPosCode] ?? [];
  const selectedPosRole = POSITION_TO_DEFAULT_ROLE[apptPosCode];
  const emailValid = apptEmail.trim().length === 0 || isValidGmailAddress(apptEmail);

  async function handleExport(format: "pdf" | "excel") {
    setExporting(format);
    setNotice("");
    try {
      const response = await apiFetch(`/command/reports/export?format=${format}`, { cache: "no-store" });
      if (!response.ok) throw new Error("Export failed.");
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `pmc-ocs-command-report.${format === "excel" ? "xls" : "pdf"}`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      setNotice(`Institutional ${format.toUpperCase()} report downloaded.`);
    } catch (cause) {
      setNotice(formatApiError(cause, `Unable to export ${format.toUpperCase()} report while API is offline.`));
    } finally {
      setExporting(null);
    }
  }

  async function submitDirective(event: FormEvent) {
    event.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setNotice("");
    try {
      const created = await apiPost<CommandDirective>("/command/directives", {
        title: dirTitle,
        body: dirBody,
        targetOffice: dirOffice,
        priority: dirPriority,
      });
      setDirectives((prev) => [created, ...prev]);
      setDirTitle("");
      setDirBody("");
      setNotice("Command directive issued and recorded in the audit log.");
    } catch (cause) {
      setNotice(formatApiError(cause, "Could not issue command directive."));
    } finally {
      setSubmitting(false);
    }
  }

  async function updateDirective(id: string, status: CommandDirective["status"]) {
    try {
      const updated = await apiPatch<CommandDirective>(`/command/directives/${encodeURIComponent(id)}`, { status });
      setDirectives((prev) => prev.map((d) => (d.id === id ? updated : d)));
    } catch (cause) {
      setNotice(formatApiError(cause, "Could not update directive status."));
    }
  }

  async function submitAppointment(saveAsDraft: boolean) {
    if (submitting) return;
    if (!isValidGmailAddress(apptEmail)) {
      setNotice("Direct staff appointments require a valid Gmail address (@gmail.com or @googlemail.com).");
      return;
    }
    if (apptFullName.trim().length < 2) {
      setNotice("Enter the appointee's full name (minimum 2 characters).");
      return;
    }
    if (apptJustification.trim().length < 8) {
      setNotice("Provide an appointment justification (minimum 8 characters).");
      return;
    }
    setSubmitting(true);
    setNotice("");
    setDevPreviewLink(null);
    try {
      const created = await apiPost<StaffAppointmentRecord>("/command/appointments", {
        recipientEmail: apptEmail.trim().toLowerCase(),
        recipientFullName: apptFullName.trim(),
        proposedPositionCode: apptPosCode,
        proposedOfficeCode: selectedPosMeta.officeCode,
        appointmentClassification: apptClassification,
        proposedPermissions: [...selectedPosPermissions],
        justification: apptJustification.trim(),
        remarks: apptRemarks.trim() || undefined,
        saveAsDraft,
      });
      setAppointments((prev) => [created, ...prev]);
      setSelectedApptId(created.id);
      setApptEmail("");
      setApptFullName("");
      setApptJustification("");
      setApptRemarks("");
      setNotice(
        saveAsDraft
          ? "Staff appointment saved as draft. Submit when ready for School Commandant approval."
          : "Staff appointment submitted for final School Commandant approval.",
      );
    } catch (cause) {
      setNotice(formatApiError(cause, "Could not initiate staff appointment."));
    } finally {
      setSubmitting(false);
    }
  }

  async function submitDraft(id: string) {
    setSubmitting(true);
    setNotice("");
    try {
      const updated = await apiPost<StaffAppointmentRecord>(`/command/appointments/${encodeURIComponent(id)}/submit`, {});
      setAppointments((prev) => prev.map((item) => (item.id === id ? updated : item)));
      setNotice("Draft appointment submitted for School Commandant approval.");
    } catch (cause) {
      setNotice(formatApiError(cause, "Could not submit appointment draft."));
    } finally {
      setSubmitting(false);
    }
  }

  async function sendOrResendInvitation(id: string, resend: boolean) {
    setSubmitting(true);
    setNotice("");
    setDevPreviewLink(null);
    try {
      const result = await apiPost<InvitationSendResult>(
        `/command/appointments/${encodeURIComponent(id)}/send-invitation`,
        { resend, expiryHours: inviteExpiryHours },
      );
      setAppointments((prev) => prev.map((item) => (item.id === id ? result.appointment : item)));
      setSelectedApptId(id);
      if (result.developmentPreviewUrl) {
        setDevPreviewLink(result.developmentPreviewUrl);
      }
      if (result.deliveryStatus === "FAILED") {
        setNotice(`Gmail delivery failed after ${result.attempts} attempt(s): ${result.error ?? "Check Gmail configuration."}`);
      } else if (result.deliveryStatus === "DEVELOPMENT_PREVIEW") {
        setNotice("Gmail is not configured in this development environment. Single-use preview onboarding link generated below.");
      } else {
        setNotice(`Appointment invitation accepted by Gmail API (valid for ${inviteExpiryHours} hours).`);
      }
    } catch (cause) {
      setNotice(formatApiError(cause, "Unable to issue onboarding invitation."));
    } finally {
      setSubmitting(false);
    }
  }

  async function runActionDrawer(event: FormEvent) {
    event.preventDefault();
    if (!actionDrawer || submitting) return;
    setSubmitting(true);
    setNotice("");
    try {
      const { appointmentId, kind } = actionDrawer;
      if (kind === "approve" || kind === "reject") {
        const updated = await apiPost<StaffAppointmentRecord>(
          `/command/appointments/${encodeURIComponent(appointmentId)}/decide`,
          {
            decision: kind === "approve" ? "APPROVED" : "REJECTED",
            decisionNotes: kind === "approve" ? actionReason.trim() || undefined : undefined,
            rejectionReason: kind === "reject" ? actionReason.trim() : undefined,
          },
        );
        setAppointments((prev) => prev.map((item) => (item.id === appointmentId ? updated : item)));
        setNotice(
          kind === "approve"
            ? "Appointment approved by School Command. You may now send the Gmail onboarding invitation."
            : "Appointment rejected and recorded in the audit log.",
        );
      } else if (kind === "cancel") {
        const updated = await apiPost<StaffAppointmentRecord>(
          `/command/appointments/${encodeURIComponent(appointmentId)}/cancel`,
          { reason: actionReason.trim() },
        );
        setAppointments((prev) => prev.map((item) => (item.id === appointmentId ? updated : item)));
        setNotice("Appointment cancelled and any open invitation revoked.");
      } else if (kind === "revoke") {
        const updated = await apiPost<StaffAppointmentRecord>(
          `/command/appointments/${encodeURIComponent(appointmentId)}/revoke`,
          { reason: actionReason.trim() },
        );
        setAppointments((prev) => prev.map((item) => (item.id === appointmentId ? updated : item)));
        setNotice("Appointment revoked. Linked invitations and restricted sessions have been terminated.");
      } else if (kind === "renew") {
        const created = await apiPost<StaffAppointmentRecord>(
          `/command/appointments/${encodeURIComponent(appointmentId)}/renew`,
          {
            appointmentClassification: renewClassification,
            proposedPositionCode: renewPosCode,
            proposedOfficeCode: OFFICIAL_POSITION_MAP[renewPosCode].officeCode,
            justification: actionReason.trim(),
          },
        );
        setAppointments((prev) => [created, ...prev]);
        setSelectedApptId(created.id);
        setNotice(`${pretty(renewClassification)} created and submitted for School Commandant approval. Prior history and revoked permissions are preserved.`);
      }
      setActionDrawer(null);
      setActionReason("");
    } catch (cause) {
      setNotice(formatApiError(cause, "Action could not be completed."));
    } finally {
      setSubmitting(false);
    }
  }

  async function submitOic(event: FormEvent) {
    event.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setNotice("");
    try {
      const delegation = await apiPost<OicDelegation>("/command/oic-delegation", {
        delegateUserId: oicUserId,
        reason: oicReason,
        expiresAt: new Date(oicExpiresAt).toISOString(),
      });
      setData((prev) => (prev ? { ...prev, oicDelegation: delegation } : prev));
      setOicUserId("");
      setOicReason("");
      setOicExpiresAt("");
      setNotice("Official OIC delegation recorded for Deputy School Commandant.");
    } catch (cause) {
      setNotice(formatApiError(cause, "Unable to designate OIC."));
    } finally {
      setSubmitting(false);
    }
  }

  async function revokeOic() {
    try {
      await apiDelete("/command/oic-delegation");
      setData((prev) => (prev ? { ...prev, oicDelegation: null } : prev));
      setNotice("OIC delegation revoked.");
    } catch (cause) {
      setNotice(formatApiError(cause, "Unable to revoke OIC delegation."));
    }
  }

  const pendingAppointments = appointments.filter((a) => a.status === "PENDING_APPROVAL");
  const filteredAppointments = useMemo(() => {
    const q = apptSearch.trim().toLowerCase();
    return appointments.filter((item) => {
      if (apptStatusFilter !== "ALL" && item.status !== apptStatusFilter) return false;
      if (apptOfficeFilter !== "ALL" && item.proposedOfficeCode !== apptOfficeFilter) return false;
      if (q) {
        const posTitle = OFFICIAL_POSITION_MAP[item.proposedPositionCode]?.officialTitle.toLowerCase() ?? "";
        const hay = [
          item.recipientFullName,
          item.recipientEmail,
          item.proposedPositionCode,
          posTitle,
          item.proposedOfficeCode,
          item.status,
          item.initiatedByName,
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [appointments, apptSearch, apptStatusFilter, apptOfficeFilter]);

  const selectedAppointment = useMemo(
    () => appointments.find((item) => item.id === selectedApptId) ?? null,
    [appointments, selectedApptId],
  );

  async function submitAdmissionDecision() {
    if (!admissionDrawer || submitting) return;
    const rationale = admissionRationale.trim();
    if (rationale.length < 8) {
      setNotice("Enter an official Command decision rationale (minimum 8 characters).");
      return;
    }
    setSubmitting(true);
    setNotice("");
    try {
      const result = await apiPost<{
        trackingCode: string;
        outcome: string;
        emailDeliveryStatus: string | null;
      }>(`/command/admissions/${encodeURIComponent(admissionDrawer.applicationId)}/decide`, {
        outcome: admissionDrawer.outcome,
        rationale,
      });
      setAdmissionDrawer(null);
      setAdmissionRationale("");
      await loadAll();
      setNotice(
        `Command decision ${result.outcome.replaceAll("_", " ")} recorded for ${result.trackingCode}${
          result.emailDeliveryStatus ? ` · Gmail notice: ${result.emailDeliveryStatus}` : ""
        }.`,
      );
    } catch (cause) {
      setNotice(formatApiError(cause, "Could not record Command admission decision."));
    } finally {
      setSubmitting(false);
    }
  }

  const tabOptions = useMemo<SlidingPillOption<CommandTab>[]>(
    () => [
      { value: "overview", label: "Institutional overview" },
      { value: "appointments", label: "Staff appointments", count: pendingAppointments.length },
      { value: "admissions", label: "Admission approvals", count: admissionsQueue.length },
      { value: "directives", label: "Directives & OIC", count: directives.filter((d) => d.status === "ACTIVE").length },
      ...(canAudit ? [{ value: "audit" as const, label: "Audit & accountability", count: auditRows.length }] : []),
    ],
    [pendingAppointments.length, admissionsQueue.length, directives, canAudit, auditRows.length],
  );

  const groupedPositions = useMemo(
    () => ({
      COMMAND: OFFICIAL_POSITIONS.filter((p) => p.officeCode === "COMMAND"),
      OPAA: OFFICIAL_POSITIONS.filter((p) => p.officeCode === "OPAA"),
      OTAA: OFFICIAL_POSITIONS.filter((p) => p.officeCode === "OTAA"),
      ODPA: OFFICIAL_POSITIONS.filter((p) => p.officeCode === "ODPA"),
    }),
    [],
  );

  const activeOic =
    data?.oicDelegation && !data.oicDelegation.revokedAt
      ? data.oicDelegation
      : signedIn?.oicDelegation ?? null;

  return (
    <main className="site-shell staff-page dashboard-page">
      <section className="bento-grid bento-hero-grid" aria-label="School Command header">
        <article className="command-banner bento-hero-card bento-span-xl">
          <div className="eyebrow">
            <span className="eyebrow-line" /> SCHOOL COMMAND HEADQUARTERS
          </div>
          {signedIn?.position && (
            <p className="bento-identity-line">
              {signedIn.displayName} · {signedIn.position.officialTitle}
              {signedIn.isActingOic ? " · Acting Officer-in-Charge (OIC)" : ""}
            </p>
          )}
          <h1>
            School <em>Command.</em>
          </h1>
          <p>
            Institutional oversight across OPAA, OTAA, and ODPA, executive approval authority for direct staff appointments
            and Gmail onboarding invitations, command directives, delegated OIC governance, and audit accountability.
          </p>
          <div className="bento-action-row" id="reports">
            <button
              type="button"
              className="bento-pill-btn"
              disabled={exporting !== null}
              onClick={() => void handleExport("pdf")}
            >
              <Icon name="download" />
              <span>{exporting === "pdf" ? "Generating PDF…" : "Export PDF Report"}</span>
            </button>
            <button
              type="button"
              className="bento-pill-btn is-secondary"
              disabled={exporting !== null}
              onClick={() => void handleExport("excel")}
            >
              <Icon name="chart" />
              <span>{exporting === "excel" ? "Generating Excel…" : "Export Excel Workbook"}</span>
            </button>
          </div>
        </article>

        <aside className="bento-side-summary bento-span-md" aria-label="Command readiness summary">
          <span className="form-kicker">COMMAND AUTHORITY</span>
          <div className="bento-stat-list">
            <div className="bento-stat-row">
              <strong>{data ? data.awaitingCommandDecision : "—"}</strong>
              <span>Escalated cases awaiting decision</span>
            </div>
            <div className="bento-stat-row">
              <strong>{data ? (data.pendingAppointments ?? pendingAppointments.length) : "—"}</strong>
              <span>Appointments awaiting Commandant</span>
            </div>
            <div className="bento-stat-row">
              <strong>{OFFICIAL_POSITIONS.length}</strong>
              <span>Official organizational positions</span>
            </div>
          </div>
          <div className="bento-side-actions">
            <Link className="bento-pill-link" href="/staff/opaa">OPAA <Icon name="out" /></Link>
            <Link className="bento-pill-link" href="/staff/otaa">OTAA <Icon name="out" /></Link>
            <Link className="bento-pill-link" href="/staff/odpa">ODPA <Icon name="out" /></Link>
          </div>
        </aside>
      </section>

      {notice && (
        <section className="bento-notice-banner" role="status">
          <div>
            <p>{notice}</p>
            {devPreviewLink && (
              <p>
                <Link className="bento-text-link" href={devPreviewLink.replace(/^https?:\/\/[^/]+/, "")}>
                  Open Development Preview Onboarding Link <Icon name="out" />
                </Link>
              </p>
            )}
          </div>
          <button type="button" className="bento-retry" onClick={() => { setNotice(""); setDevPreviewLink(null); }}>
            Dismiss
          </button>
        </section>
      )}

      {error && (
        <section className="bento-error-banner" role="alert">
          <p>{error}</p>
          <button type="button" className="bento-retry" onClick={() => void loadAll()}>Retry</button>
        </section>
      )}

      <div className="bento-filter-bar">
        <SlidingPill
          label="Switch School Command sections"
          options={tabOptions}
          value={tab}
          onChange={setTab}
        />
      </div>

      {tab === "overview" && (
        <>
          <section className="bento-grid" aria-label="Institutional oversight metrics">
            {loading ? (
              <article className="bento-panel bento-span-full">
                <p className="bento-empty-note">Loading live institutional metrics…</p>
              </article>
            ) : (
              <>
                <MetricBreakdown title="Admissions (OPAA)" subtitle="APPLICANTS" rows={data?.applications ?? []} href="/staff/applications" />
                <MetricBreakdown title="Cadet Corps" subtitle="CORPS REGISTRY" rows={data?.cadets ?? []} href="/staff/cadets" />
                <MetricBreakdown title="Personnel & Faculty" subtitle="STAFF ROSTER" rows={data?.personnel ?? []} href="/staff/personnel" />
                <MetricBreakdown title="Academics (OTAA)" subtitle="CURRICULUM" rows={data?.academics ?? []} href="/staff/academics" />
                <MetricBreakdown title="Discipline (ODPA)" subtitle="ACCOUNTABILITY" rows={data?.discipline ?? []} href="/staff/discipline" />
                <MetricBreakdown title="Cross-Office Handoffs" subtitle="COORDINATION" rows={data?.openHandoffs ?? []} href="/staff/handoffs" />
              </>
            )}
          </section>

          <section className="bento-section" aria-label="Official organizational structure">
            <div className="bento-section-head">
              <div>
                <span className="form-kicker">INSTITUTIONAL STRUCTURE</span>
                <h2>22 Official Organizational Positions</h2>
              </div>
              <span className="bento-section-count">Exact canonical charter</span>
            </div>
            <div className="bento-grid">
              {(["COMMAND", "OPAA", "OTAA", "ODPA"] as const).map((office) => (
                <article key={office} className="bento-panel bento-span-lg">
                  <div className="bento-panel-head">
                    <h3>{office === "COMMAND" ? "School Command" : office}</h3>
                    <span className="bento-section-count">{groupedPositions[office].length} positions</span>
                  </div>
                  <ol className="bento-position-list">
                    {groupedPositions[office].map((pos) => (
                      <li key={pos.code}>
                        <strong>{pos.officialTitle}</strong>
                        <small>{pos.tier.replaceAll("_", " ")}</small>
                      </li>
                    ))}
                  </ol>
                </article>
              ))}
            </div>
          </section>
        </>
      )}

      {tab === "appointments" && (
        <section className="bento-grid" id="appointments" aria-label="Direct staff appointment workflow and approval center">
          <article className="bento-panel bento-span-full" id="approvals">
            <div className="bento-panel-head">
              <div>
                <span className="form-kicker">STAGE 5 · DIRECT APPOINTMENT WORKFLOW</span>
                <h3>Staff Appointment Management & Approval Center</h3>
              </div>
              <span className="bento-section-count">
                {canApproveAppt ? "School Commandant / Active OIC Final Approval Active" : "Commandant Final Approval Required"}
              </span>
            </div>

            <div className="s5-summary-strip">
              <div className="s5-summary-tile">
                <span>Awaiting Commandant</span>
                <strong>{appointments.filter((a) => a.status === "PENDING_APPROVAL").length}</strong>
              </div>
              <div className="s5-summary-tile">
                <span>Approved · Ready to Invite</span>
                <strong>{appointments.filter((a) => a.status === "APPROVED").length}</strong>
              </div>
              <div className="s5-summary-tile">
                <span>Invitations Sent</span>
                <strong>{appointments.filter((a) => a.status === "INVITATION_SENT").length}</strong>
              </div>
              <div className="s5-summary-tile">
                <span>Active Appointments</span>
                <strong>{appointments.filter((a) => a.status === "ACTIVE").length}</strong>
              </div>
            </div>

            <div className="s5-toolbar" role="search" aria-label="Filter staff appointments">
              <input
                aria-label="Search appointments"
                placeholder="Search appointee name, Gmail, position, or initiator…"
                value={apptSearch}
                onChange={(e) => setApptSearch(e.target.value)}
              />
              <select
                aria-label="Filter by appointment status"
                value={apptStatusFilter}
                onChange={(e) => setApptStatusFilter(e.target.value)}
              >
                <option value="ALL">All 12 appointment statuses</option>
                {APPOINTMENT_STATUSES.map((st) => (
                  <option key={st} value={st}>{pretty(st)}</option>
                ))}
              </select>
              <select
                aria-label="Filter by office"
                value={apptOfficeFilter}
                onChange={(e) => setApptOfficeFilter(e.target.value)}
              >
                <option value="ALL">All offices</option>
                <option value="COMMAND">School Command</option>
                <option value="OPAA">OPAA</option>
                <option value="OTAA">OTAA</option>
                <option value="ODPA">ODPA</option>
              </select>
              <select
                aria-label="Default invitation expiry window"
                value={inviteExpiryHours}
                onChange={(e) => setInviteExpiryHours(Number(e.target.value))}
              >
                <option value={24}>Invite expiry: 24 hours</option>
                <option value={48}>Invite expiry: 48 hours</option>
                <option value={72}>Invite expiry: 72 hours (default)</option>
                <option value={168}>Invite expiry: 7 days</option>
              </select>
            </div>

            {filteredAppointments.length === 0 ? (
              <p className="bento-empty-note">
                No staff appointments match the current filter. Initiate a direct staff appointment below — staff onboarding is strictly separate from cadet admissions and entrance examinations.
              </p>
            ) : (
              <div className="bento-list-stack">
                {filteredAppointments.map((item) => {
                  const posTitle = OFFICIAL_POSITION_MAP[item.proposedPositionCode]?.officialTitle ?? item.proposedPositionCode;
                  const drawerOpen = actionDrawer?.appointmentId === item.id;
                  return (
                    <div key={item.id} className="bento-record-row">
                      <div>
                        <strong>
                          {item.recipientFullName} → {posTitle}
                        </strong>
                        <small>
                          {item.recipientEmail} · {item.proposedOfficeCode} · {pretty(item.appointmentClassification)} · Initiated by {item.initiatedByName} ({item.initiatedByPosition})
                        </small>
                        <p>{item.justification}</p>
                        {item.deliveryStatus !== "NOT_SENT" && (
                          <small>
                            Email delivery: {pretty(item.deliveryStatus)} ({item.deliveryAttempts} attempt{item.deliveryAttempts === 1 ? "" : "s"})
                            {item.invitationExpiresAt ? ` · Expires ${new Date(item.invitationExpiresAt).toLocaleString()}` : ""}
                          </small>
                        )}
                      </div>

                      <div className="bento-record-actions">
                        <span className={appointmentBadgeClass(item.status)}>{pretty(item.status)}</span>

                        <button
                          type="button"
                          className="bento-mini-btn"
                          onClick={() => setSelectedApptId(selectedApptId === item.id ? null : item.id)}
                        >
                          {selectedApptId === item.id ? "Hide details" : "Inspect"}
                        </button>

                        {item.status === "DRAFT" && canRequestAppt && (
                          <>
                            <button
                              type="button"
                              className="bento-mini-btn is-approve"
                              disabled={submitting}
                              onClick={() => void submitDraft(item.id)}
                            >
                              Submit for approval
                            </button>
                            <button
                              type="button"
                              className="bento-mini-btn is-reject"
                              onClick={() => {
                                setActionDrawer({ appointmentId: item.id, kind: "cancel" });
                                setActionReason("");
                              }}
                            >
                              Cancel
                            </button>
                          </>
                        )}

                        {item.status === "PENDING_APPROVAL" && canApproveAppt && (
                          <>
                            <button
                              type="button"
                              className="bento-mini-btn is-approve"
                              onClick={() => {
                                setActionDrawer({ appointmentId: item.id, kind: "approve" });
                                setActionReason("");
                              }}
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              className="bento-mini-btn is-reject"
                              onClick={() => {
                                setActionDrawer({ appointmentId: item.id, kind: "reject" });
                                setActionReason("");
                              }}
                            >
                              Reject
                            </button>
                          </>
                        )}

                        {item.status === "APPROVED" && canRequestAppt && (
                          <button
                            type="button"
                            className="bento-mini-btn is-approve"
                            disabled={submitting}
                            onClick={() => void sendOrResendInvitation(item.id, false)}
                          >
                            Send Gmail invite
                          </button>
                        )}

                        {(item.status === "INVITATION_SENT" || item.status === "EXPIRED") && canRequestAppt && (
                          <button
                            type="button"
                            className="bento-mini-btn is-approve"
                            disabled={submitting}
                            onClick={() => void sendOrResendInvitation(item.id, true)}
                          >
                            Resend invite
                          </button>
                        )}

                        {["APPROVED", "INVITATION_SENT", "EXPIRED", "ACTIVE"].includes(item.status) && canApproveAppt && (
                          <button
                            type="button"
                            className="bento-mini-btn is-reject"
                            onClick={() => {
                              setActionDrawer({ appointmentId: item.id, kind: "revoke" });
                              setActionReason("");
                            }}
                          >
                            Revoke
                          </button>
                        )}

                        {["ACTIVE", "EXPIRED", "REVOKED", "REJECTED"].includes(item.status) && canRequestAppt && (
                          <button
                            type="button"
                            className="bento-mini-btn"
                            onClick={() => {
                              setActionDrawer({ appointmentId: item.id, kind: "renew" });
                              setRenewPosCode(item.proposedPositionCode);
                              setRenewClassification(item.status === "ACTIVE" ? "RENEWAL" : "REAPPOINTMENT");
                              setActionReason("");
                            }}
                          >
                            Renew / Reappoint
                          </button>
                        )}
                      </div>

                      {drawerOpen && actionDrawer && (
                        <form className="s5-action-drawer" style={{ flexBasis: "100%" }} onSubmit={runActionDrawer}>
                          <strong>
                            {actionDrawer.kind === "approve" && "School Commandant Final Approval"}
                            {actionDrawer.kind === "reject" && "Reject Appointment (Reason Required)"}
                            {actionDrawer.kind === "cancel" && "Cancel Appointment (Reason Required)"}
                            {actionDrawer.kind === "revoke" && "Revoke Appointment & Restrict Access (Reason Required)"}
                            {actionDrawer.kind === "renew" && "Create Linked Renewal / Reappointment"}
                          </strong>

                          {actionDrawer.kind === "renew" && (
                            <div className="bento-form-row">
                              <div>
                                <label htmlFor={`renew-class-${item.id}`}>CLASSIFICATION</label>
                                <select
                                  id={`renew-class-${item.id}`}
                                  value={renewClassification}
                                  onChange={(e) =>
                                    setRenewClassification(e.target.value as "REAPPOINTMENT" | "RENEWAL" | "TRANSFER" | "ACTING")
                                  }
                                >
                                  <option value="RENEWAL">Renewal</option>
                                  <option value="REAPPOINTMENT">Reappointment</option>
                                  <option value="TRANSFER">Transfer</option>
                                  <option value="ACTING">Acting</option>
                                </select>
                              </div>
                              <div>
                                <label htmlFor={`renew-pos-${item.id}`}>OFFICIAL POSITION</label>
                                <select
                                  id={`renew-pos-${item.id}`}
                                  value={renewPosCode}
                                  onChange={(e) => setRenewPosCode(e.target.value as OfficialPositionCode)}
                                >
                                  {OFFICIAL_POSITIONS.map((pos) => (
                                    <option key={pos.code} value={pos.code}>
                                      [{pos.officeCode}] {pos.officialTitle}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            </div>
                          )}

                          <label htmlFor={`drawer-reason-${item.id}`}>
                            {actionDrawer.kind === "approve"
                              ? "APPROVAL REMARKS (OPTIONAL)"
                              : actionDrawer.kind === "renew"
                                ? "RENEWAL / REAPPOINTMENT JUSTIFICATION (REQUIRED)"
                                : "DOCUMENTED REASON (MINIMUM 8 CHARACTERS)"}
                          </label>
                          <textarea
                            id={`drawer-reason-${item.id}`}
                            rows={2}
                            value={actionReason}
                            onChange={(e) => setActionReason(e.target.value)}
                            required={actionDrawer.kind !== "approve"}
                            minLength={actionDrawer.kind === "approve" ? 0 : 8}
                            placeholder={
                              actionDrawer.kind === "approve"
                                ? "Optional remarks recorded in the official appointment log…"
                                : "State the official institutional basis for this action…"
                            }
                          />
                          <div className="bento-record-actions">
                            <button type="submit" className="bento-mini-btn is-approve" disabled={submitting}>
                              {submitting ? "Processing…" : "Confirm action"}
                            </button>
                            <button
                              type="button"
                              className="bento-mini-btn"
                              onClick={() => {
                                setActionDrawer(null);
                                setActionReason("");
                              }}
                            >
                              Cancel
                            </button>
                          </div>
                        </form>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {selectedAppointment && (
              <div className="s5-detail-panel" aria-label="Selected appointment details">
                <div className="bento-panel-head">
                  <div>
                    <span className="form-kicker">APPOINTMENT RECORD INSPECTOR</span>
                    <h3>
                      {selectedAppointment.recipientFullName} — {OFFICIAL_POSITION_MAP[selectedAppointment.proposedPositionCode]?.officialTitle}
                    </h3>
                  </div>
                  <button type="button" className="bento-mini-btn" onClick={() => setSelectedApptId(null)}>
                    Close inspector
                  </button>
                </div>

                <div className="s5-meta-grid">
                  <div className="s5-meta-item">
                    <span>Approved Gmail</span>
                    <strong>{selectedAppointment.recipientEmail}</strong>
                  </div>
                  <div className="s5-meta-item">
                    <span>Assigned Office</span>
                    <strong>{INSTITUTIONAL_OFFICE_LABELS[selectedAppointment.proposedOfficeCode]}</strong>
                  </div>
                  <div className="s5-meta-item">
                    <span>Classification</span>
                    <strong>{pretty(selectedAppointment.appointmentClassification)}</strong>
                  </div>
                  <div className="s5-meta-item">
                    <span>Lifecycle Status</span>
                    <strong>{pretty(selectedAppointment.status)}</strong>
                  </div>
                  <div className="s5-meta-item">
                    <span>Approving Officer</span>
                    <strong>
                      {selectedAppointment.approvedByName
                        ? `${selectedAppointment.approvedByName} (${new Date(selectedAppointment.approvedAt ?? "").toLocaleDateString()})`
                        : "Pending School Commandant"}
                    </strong>
                  </div>
                  <div className="s5-meta-item">
                    <span>Gmail Delivery</span>
                    <strong>{pretty(selectedAppointment.deliveryStatus)}</strong>
                  </div>
                </div>

                {selectedAppointment.rejectionReason && (
                  <p className="bento-inline-status">Rejection reason: {selectedAppointment.rejectionReason}</p>
                )}
                {selectedAppointment.revocationReason && (
                  <p className="bento-inline-status">Revocation reason: {selectedAppointment.revocationReason}</p>
                )}
                {selectedAppointment.lastDeliveryError && (
                  <p className="bento-inline-status">Last delivery error: {selectedAppointment.lastDeliveryError}</p>
                )}

                <div>
                  <span className="form-kicker">PROPOSED ROLE & PERMISSIONS ({selectedAppointment.proposedRoleKey})</span>
                  <div className="bento-tag-cloud" style={{ marginTop: 8 }}>
                    {selectedAppointment.proposedPermissions.map((perm) => (
                      <span key={perm} className="s5-perm-chip">{perm}</span>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="form-kicker">CHRONOLOGICAL AUDIT TIMELINE</span>
                  <ol className="s5-timeline" style={{ marginTop: 10 }}>
                    {selectedAppointment.history.map((entry, idx) => (
                      <li key={`${entry.at}-${idx}`}>
                        <strong>{pretty(entry.status)}</strong>
                        <small>{entry.actorName} · {new Date(entry.at).toLocaleString()}</small>
                        {entry.note && <p>{entry.note}</p>}
                      </li>
                    ))}
                  </ol>
                </div>
              </div>
            )}
          </article>

          <article className="bento-panel bento-span-full">
            <div className="bento-panel-head">
              <div>
                <span className="form-kicker">DIRECT STAFF APPOINTMENT · NO CADET ADMISSION FLOW</span>
                <h3>Initiate New Staff or Faculty Appointment</h3>
              </div>
              <span className="bento-section-count">4 School Command positions authorized</span>
            </div>
            {!canRequestAppt ? (
              <p className="bento-empty-note">
                Only the four authorized School Command positions (School Commandant, Deputy School Commandant, School Chief of Staff, and Commandant of Cadets) may initiate staff appointments.
              </p>
            ) : (
              <form
                className="bento-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  void submitAppointment(false);
                }}
              >
                <div className="bento-form-row">
                  <div>
                    <label htmlFor="appt-email">APPOINTEE GMAIL ADDRESS</label>
                    <input
                      id="appt-email"
                      type="email"
                      value={apptEmail}
                      onChange={(e) => setApptEmail(e.target.value)}
                      placeholder="officer.name@gmail.com"
                      required
                    />
                    {!emailValid && (
                      <small style={{ color: "#681c2b", fontWeight: 600 }}>
                        Must be a valid @gmail.com or @googlemail.com address.
                      </small>
                    )}
                  </div>
                  <div>
                    <label htmlFor="appt-name">FULL NAME OF APPOINTEE</label>
                    <input
                      id="appt-name"
                      value={apptFullName}
                      onChange={(e) => setApptFullName(e.target.value)}
                      placeholder="e.g. MAJ Juan Dela Cruz"
                      required
                      minLength={2}
                      maxLength={120}
                    />
                  </div>
                </div>

                <div className="bento-form-row">
                  <div>
                    <label htmlFor="appt-pos">OFFICIAL ORGANIZATIONAL POSITION (EXACT 22 POSITIONS)</label>
                    <select
                      id="appt-pos"
                      value={apptPosCode}
                      onChange={(e) => setApptPosCode(e.target.value as OfficialPositionCode)}
                    >
                      {(["COMMAND", "OPAA", "OTAA", "ODPA"] as InstitutionalOfficeCode[]).map((office) => (
                        <optgroup key={office} label={INSTITUTIONAL_OFFICE_LABELS[office]}>
                          {groupedPositions[office].map((pos) => (
                            <option key={pos.code} value={pos.code}>
                              {pos.officialTitle}
                            </option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="appt-class">APPOINTMENT CLASSIFICATION</label>
                    <select
                      id="appt-class"
                      value={apptClassification}
                      onChange={(e) => setApptClassification(e.target.value as AppointmentClassification)}
                    >
                      {APPOINTMENT_CLASSIFICATIONS.map((c) => (
                        <option key={c} value={c}>{pretty(c)}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="s5-meta-grid">
                  <div className="s5-meta-item">
                    <span>Validated Office Assignment</span>
                    <strong>{INSTITUTIONAL_OFFICE_LABELS[selectedPosMeta.officeCode]}</strong>
                  </div>
                  <div className="s5-meta-item">
                    <span>Mapped System Role</span>
                    <strong>{selectedPosRole}</strong>
                  </div>
                  <div className="s5-meta-item">
                    <span>Position Tier</span>
                    <strong>{pretty(selectedPosMeta.tier)}</strong>
                  </div>
                </div>

                <div>
                  <span className="form-kicker">PROPOSED PERMISSIONS REVIEW ({selectedPosPermissions.length})</span>
                  <div className="bento-tag-cloud" style={{ marginTop: 6 }}>
                    {selectedPosPermissions.map((perm) => (
                      <span key={perm} className="s5-perm-chip">{perm}</span>
                    ))}
                  </div>
                </div>

                <label htmlFor="appt-justification">APPOINTMENT JUSTIFICATION (REQUIRED)</label>
                <textarea
                  id="appt-justification"
                  rows={3}
                  value={apptJustification}
                  onChange={(e) => setApptJustification(e.target.value)}
                  placeholder="Qualifications, operational need, and command endorsement…"
                  required
                  minLength={8}
                />

                <label htmlFor="appt-remarks">ADDITIONAL REMARKS (OPTIONAL)</label>
                <input
                  id="appt-remarks"
                  value={apptRemarks}
                  onChange={(e) => setApptRemarks(e.target.value)}
                  placeholder="Optional administrative remarks or effective term notes"
                />

                <div className="bento-action-row">
                  <button type="submit" className="submit-button" disabled={submitting || !emailValid}>
                    {submitting ? "Submitting…" : "Submit for School Commandant approval"} <Icon name="arrow" />
                  </button>
                  <button
                    type="button"
                    className="bento-mini-btn"
                    disabled={submitting || !emailValid}
                    onClick={() => void submitAppointment(true)}
                  >
                    Save as Draft
                  </button>
                </div>
              </form>
            )}
          </article>
        </section>
      )}

      {tab === "directives" && (
        <section className="bento-grid" id="directives" aria-label="Command directives and OIC delegation">
          <article className="bento-panel bento-span-lg">
            <div className="bento-panel-head">
              <div>
                <span className="form-kicker">COMMAND DIRECTIVES</span>
                <h3>Active & Recent Orders</h3>
              </div>
              <span className="bento-section-count">{directives.length} directives</span>
            </div>
            {directives.length === 0 ? (
              <p className="bento-empty-note">No command directives issued yet.</p>
            ) : (
              <div className="bento-list-stack">
                {directives.map((dir) => (
                  <div key={dir.id} className="bento-record-row">
                    <div>
                      <strong>{dir.title}</strong>
                      <small>
                        Target: {dir.targetOffice} · Priority: {dir.priority} · Issued by {dir.issuedByName} ({dir.issuedByPosition})
                      </small>
                      <p>{dir.body}</p>
                    </div>
                    <div className="bento-record-actions">
                      <span className="status-pill">{dir.status}</span>
                      {canDirective && dir.status === "ACTIVE" && (
                        <button type="button" className="bento-mini-btn" onClick={() => void updateDirective(dir.id, "COMPLETED")}>
                          Mark complete
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
            {canDirective && (
              <form className="bento-form bento-form-divider" onSubmit={submitDirective}>
                <span className="form-kicker">ISSUE NEW DIRECTIVE</span>
                <label htmlFor="dir-title">DIRECTIVE TITLE</label>
                <input id="dir-title" value={dirTitle} onChange={(e) => setDirTitle(e.target.value)} required minLength={4} />
                <div className="bento-form-row">
                  <div>
                    <label htmlFor="dir-office">TARGET OFFICE</label>
                    <select id="dir-office" value={dirOffice} onChange={(e) => setDirOffice(e.target.value as "ALL" | "OPAA" | "OTAA" | "ODPA")}>
                      <option value="ALL">All Offices (OPAA, OTAA, ODPA)</option>
                      <option value="OPAA">OPAA</option>
                      <option value="OTAA">OTAA</option>
                      <option value="ODPA">ODPA</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="dir-priority">PRIORITY</label>
                    <select id="dir-priority" value={dirPriority} onChange={(e) => setDirPriority(e.target.value as "ROUTINE" | "PRIORITY" | "IMMEDIATE")}>
                      <option value="ROUTINE">Routine</option>
                      <option value="PRIORITY">Priority</option>
                      <option value="IMMEDIATE">Immediate</option>
                    </select>
                  </div>
                </div>
                <label htmlFor="dir-body">DIRECTIVE INSTRUCTIONS</label>
                <textarea id="dir-body" rows={3} value={dirBody} onChange={(e) => setDirBody(e.target.value)} required minLength={10} />
                <button type="submit" className="submit-button" disabled={submitting}>
                  {submitting ? "Issuing…" : "Issue command directive"} <Icon name="send" />
                </button>
              </form>
            )}
          </article>

          <article className="bento-panel bento-span-lg">
            <div className="bento-panel-head">
              <div>
                <span className="form-kicker">DELEGATED COMMAND AUTHORITY</span>
                <h3>Officer-in-Charge (OIC) Designation</h3>
              </div>
            </div>
            {activeOic ? (
              <div className="bento-highlight-box">
                <strong>Active OIC: {activeOic.delegateDisplayName || activeOic.delegateUserId}</strong>
                <p>{activeOic.reason}</p>
                <small>
                  Designated by {activeOic.designatedByName} · Expires {new Date(activeOic.expiresAt).toLocaleString()}
                </small>
                {canManageOic && (
                  <button type="button" className="bento-mini-btn is-reject" onClick={() => void revokeOic()}>
                    Revoke OIC designation
                  </button>
                )}
              </div>
            ) : (
              <p className="bento-empty-note">
                No active OIC delegation. The Deputy School Commandant exercises acting School Commandant authority only when officially designated here.
              </p>
            )}

            {canManageOic && (
              <form className="bento-form bento-form-divider" onSubmit={submitOic}>
                <span className="form-kicker">DESIGNATE DEPUTY SCHOOL COMMANDANT AS OIC</span>
                <label htmlFor="oic-user">DEPUTY SCHOOL COMMANDANT USER ID</label>
                <input id="oic-user" value={oicUserId} onChange={(e) => setOicUserId(e.target.value)} placeholder="Account ID of Deputy School Commandant" required />
                <label htmlFor="oic-exp">DELEGATION EXPIRES AT</label>
                <input id="oic-exp" type="datetime-local" value={oicExpiresAt} onChange={(e) => setOicExpiresAt(e.target.value)} required />
                <label htmlFor="oic-reason">OFFICIAL REASON / SCOPE</label>
                <textarea id="oic-reason" rows={2} value={oicReason} onChange={(e) => setOicReason(e.target.value)} required minLength={8} />
                <button type="submit" className="submit-button" disabled={submitting}>
                  Designate active OIC <Icon name="shield" />
                </button>
              </form>
            )}
          </article>
        </section>
      )}

      {tab === "admissions" && (
        <section className="bento-grid" id="admissions" aria-label="Phase 6C Command Admission Approvals">
          <article className="bento-panel bento-span-full">
            <div className="bento-panel-head">
              <div>
                <span className="form-kicker">PHASE 6C · COMMAND ADMISSION APPROVAL CENTER</span>
                <h3>OPAA-Endorsed Candidates Awaiting Command Decision</h3>
              </div>
              <span className="bento-section-count">{admissionsQueue.length} pending</span>
            </div>
            <p className="bento-empty-note">
              Final Officer Candidate admission approval is reserved strictly for the School Commandant (or active
              Deputy School Commandant OIC). Approved candidates automatically notify OPAA for Cadet Registration and
              receive an official Gmail decision notice.
            </p>
            {admissionsQueue.length === 0 ? (
              <p className="bento-empty-note">
                No Selection Board or OPAA-endorsed applications are currently waiting for Command approval.
              </p>
            ) : (
              <div className="bento-list-stack">
                {admissionsQueue.map((item) => {
                  const drawerOpen = admissionDrawer?.applicationId === item.id;
                  return (
                    <div key={item.id} className="s6-command-admission-card">
                      <div className="bento-record-row">
                        <div>
                          <strong>
                            {item.trackingCode} · {item.applicant.displayName}
                          </strong>
                          <small>
                            {item.course} — {item.program} · {item.currentRank} ({item.currentUnit})
                            {item.recruitmentCycleTitle ? ` · ${item.recruitmentCycleTitle}` : ""}
                          </small>
                        </div>
                        <div className="s6-badge-stack">
                          <span className="status-pill">{item.status.replaceAll("_", " ")}</span>
                          <span className="s6-verif-pill is-verified">
                            Checks {item.verificationSummary.completedCount}/{item.verificationSummary.totalCount}
                          </span>
                          {item.commandEndorsement?.status === "ENDORSED" && (
                            <span className="s6-verif-pill is-endorsed">
                              OPAA Endorsed: {item.commandEndorsement.recommendation}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="s6-mini-stats">
                        <div>
                          <small>WEIGHTED RUBRIC</small>
                          <strong>
                            {item.weightedScreeningScore !== null ? `${item.weightedScreeningScore}/100` : "—"}
                          </strong>
                        </div>
                        <div>
                          <small>ENTRANCE EXAM</small>
                          <strong>{item.examSummary ?? "Not recorded"}</strong>
                        </div>
                        <div>
                          <small>INTERVIEW</small>
                          <strong>{item.interviewSummary ?? "Not evaluated"}</strong>
                        </div>
                      </div>

                      {item.commandEndorsement && (
                        <div className="s6-command-box">
                          <strong>
                            OPAA Endorsement ({item.commandEndorsement.recommendation}) by{" "}
                            {item.commandEndorsement.endorsedByName}
                          </strong>
                          <p>{item.commandEndorsement.summary}</p>
                        </div>
                      )}

                      {canApproveAppt ? (
                        <div className="s6-command-actions">
                          <button
                            type="button"
                            className="bento-mini-btn is-approve"
                            onClick={() => {
                              setAdmissionDrawer({ applicationId: item.id, outcome: "ACCEPTED" });
                              setAdmissionRationale("");
                            }}
                          >
                            Approve Admission
                          </button>
                          <button
                            type="button"
                            className="bento-mini-btn"
                            onClick={() => {
                              setAdmissionDrawer({ applicationId: item.id, outcome: "WAITLISTED" });
                              setAdmissionRationale("");
                            }}
                          >
                            Waitlist
                          </button>
                          <button
                            type="button"
                            className="bento-mini-btn"
                            onClick={() => {
                              setAdmissionDrawer({ applicationId: item.id, outcome: "RETURN_TO_OPAA" });
                              setAdmissionRationale("");
                            }}
                          >
                            Return to OPAA
                          </button>
                          <button
                            type="button"
                            className="bento-mini-btn is-reject"
                            onClick={() => {
                              setAdmissionDrawer({ applicationId: item.id, outcome: "REJECTED" });
                              setAdmissionRationale("");
                            }}
                          >
                            Reject
                          </button>
                        </div>
                      ) : (
                        <p className="bento-empty-note">
                          View-only oversight — final admission approval requires School Commandant or active OIC authority.
                        </p>
                      )}

                      {drawerOpen && admissionDrawer && (
                        <div className="s6-confirm-inline">
                          <label htmlFor={`cmd-adm-rat-${item.id}`}>
                            OFFICIAL COMMAND RATIONALE FOR {admissionDrawer.outcome.replaceAll("_", " ")} (MIN 8 CHARS)
                          </label>
                          <textarea
                            id={`cmd-adm-rat-${item.id}`}
                            rows={2}
                            value={admissionRationale}
                            onChange={(e) => setAdmissionRationale(e.target.value)}
                            placeholder="Record official Command rationale for the audit log and applicant Gmail notice…"
                          />
                          <div className="inline-toolbar">
                            <button
                              type="button"
                              className="submit-button"
                              disabled={submitting}
                              onClick={() => void submitAdmissionDecision()}
                            >
                              {submitting ? "Recording…" : `Confirm ${admissionDrawer.outcome.replaceAll("_", " ")}`}
                            </button>
                            <button
                              type="button"
                              className="secondary-button"
                              onClick={() => setAdmissionDrawer(null)}
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </article>

          <article className="bento-panel bento-span-full">
            <div className="bento-panel-head">
              <div>
                <span className="form-kicker">DECISION REGISTER</span>
                <h3>Recent Command Admission Decisions</h3>
              </div>
              <Link className="bento-text-link" href="/staff/cadets">
                Open Cadet Registration <Icon name="out" />
              </Link>
            </div>
            {recentAdmissions.length === 0 ? (
              <p className="bento-empty-note">No recent Command admission decisions recorded yet.</p>
            ) : (
              <div className="bento-list-stack">
                {recentAdmissions.map((row) => (
                  <div key={row.id} className="bento-record-row">
                    <div>
                      <strong>
                        {row.trackingCode} · {row.applicant.displayName}
                      </strong>
                      <small>
                        {row.selectionDecision?.rationale ?? "Decision recorded"}
                        {row.commandDecision?.emailDeliveryStatus
                          ? ` · Gmail: ${row.commandDecision.emailDeliveryStatus}`
                          : ""}
                      </small>
                    </div>
                    <div className="s6-badge-stack">
                      <span className="status-pill">{row.status.replaceAll("_", " ")}</span>
                      {row.cadetRecord ? (
                        <span className="s6-verif-pill is-verified">
                          Enrolled ({row.cadetRecord.cadetNumber})
                        </span>
                      ) : row.status === "ACCEPTED" ? (
                        <span className="s6-verif-pill is-pending">Awaiting OPAA Cadet Reg</span>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </article>
        </section>
      )}

      {tab === "audit" && (
        <section className="bento-grid" id="audit" aria-label="Institution-wide audit log">
          <article className="bento-panel bento-span-full">
            <div className="bento-panel-head">
              <div>
                <span className="form-kicker">AUDIT & ACCOUNTABILITY</span>
                <h3>Recent Institutional Audit Events</h3>
              </div>
              <span className="bento-section-count">{auditRows.length} events</span>
            </div>
            {!canAudit ? (
              <p className="bento-empty-note">Institution-wide audit logs require School Commandant or audit.read authorization.</p>
            ) : auditRows.length === 0 ? (
              <p className="bento-empty-note">No audit entries loaded.</p>
            ) : (
              <div className="bento-list-stack">
                {auditRows.map((row) => (
                  <div key={row.id} className="bento-record-row">
                    <div>
                      <strong>{pretty(row.action)}</strong>
                      <small>
                        {row.actorName} · {row.targetType} ({row.targetId})
                      </small>
                    </div>
                    <small>{new Date(row.createdAt).toLocaleString()}</small>
                  </div>
                ))}
              </div>
            )}
          </article>
        </section>
      )}

      <footer>
        <span>PMC OCS MANAGEMENT SYSTEM</span>
        <span>SCHOOL COMMAND WORKSPACE</span>
        <span>© {new Date().getFullYear()} OCS</span>
      </footer>
    </main>
  );
}
