/**
 * Self-contained server-side institutional RBAC module for @pmc-ocs/api (CommonJS-safe).
 * Parity with packages/shared/src/institutional.ts is verified by unit tests.
 */

export type OfficeCode = "OPAA" | "OTAA" | "ODPA";
export type InstitutionalOfficeCode = "COMMAND" | OfficeCode;
export type PositionTier = "HIGH_COMMAND" | "HIGH_RANK" | "LOW_RANK";

export const INSTITUTIONAL_OFFICE_LABELS: Readonly<Record<InstitutionalOfficeCode, string>> = {
  COMMAND: "School Command",
  OPAA: "Office of Personnel and Administrative Affairs (OPAA)",
  OTAA: "Office of Training and Academic Affairs (OTAA)",
  ODPA: "Office of Discipline and Personnel Accountability (ODPA)",
};

export const OFFICIAL_POSITIONS = [
  // School Command (4)
  { code: "SCHOOL_COMMANDANT", officialTitle: "School Commandant", officeTitle: "Office of the School Commandant", officeCode: "COMMAND", tier: "HIGH_COMMAND", order: 1 },
  { code: "DEPUTY_SCHOOL_COMMANDANT", officialTitle: "Deputy School Commandant", officeTitle: "Office of the Deputy School Commandant", officeCode: "COMMAND", tier: "HIGH_COMMAND", order: 2 },
  { code: "SCHOOL_CHIEF_OF_STAFF", officialTitle: "School Chief of Staff", officeTitle: "Office of the School Chief of Staff", officeCode: "COMMAND", tier: "HIGH_COMMAND", order: 3 },
  { code: "COMMANDANT_OF_CADETS", officialTitle: "Commandant of Cadets", officeTitle: "Office of the Commandant of Cadets", officeCode: "COMMAND", tier: "HIGH_COMMAND", order: 4 },
  // OPAA (6)
  { code: "DIRECTOR_PERSONNEL_ADMIN", officialTitle: "Director for Personnel and Administrative Affairs", officeTitle: "Office of the Director for Personnel and Administrative Affairs", officeCode: "OPAA", tier: "HIGH_RANK", order: 5 },
  { code: "DEPUTY_DIRECTOR_PERSONNEL_ADMIN", officialTitle: "Deputy Director for Personnel and Administrative Affairs", officeTitle: "Office of the Deputy Director for Personnel and Administrative Affairs", officeCode: "OPAA", tier: "HIGH_RANK", order: 6 },
  { code: "CHIEF_OF_STAFF_PERSONNEL_ADMIN", officialTitle: "Chief of Staff for Personnel and Administrative Affairs", officeTitle: "Office of the Chief of Staff for Personnel and Administrative Affairs", officeCode: "OPAA", tier: "HIGH_RANK", order: 7 },
  { code: "HEAD_ADMIN_OFFICER", officialTitle: "Head Administrative Officer", officeTitle: "Head Administrative Officer", officeCode: "OPAA", tier: "LOW_RANK", order: 8 },
  { code: "SENIOR_ADMIN_OFFICER", officialTitle: "Senior Administrative Officer", officeTitle: "Senior Administrative Officer", officeCode: "OPAA", tier: "LOW_RANK", order: 9 },
  { code: "JUNIOR_ADMIN_OFFICER", officialTitle: "Junior Administrative Officer", officeTitle: "Junior Administrative Officer", officeCode: "OPAA", tier: "LOW_RANK", order: 10 },
  // OTAA (6)
  { code: "DEAN_TRAINING_ACADEMIC", officialTitle: "Dean of Training and Academic Affairs", officeTitle: "Office of the Dean of Training and Academic Affairs", officeCode: "OTAA", tier: "HIGH_RANK", order: 11 },
  { code: "ASSOCIATE_DEAN_TRAINING_ACADEMIC", officialTitle: "Associate Dean of Training and Academic Affairs", officeTitle: "Office of the Associate Dean of Training and Academic Affairs", officeCode: "OTAA", tier: "HIGH_RANK", order: 12 },
  { code: "CHIEF_OF_STAFF_TRAINING_ACADEMIC", officialTitle: "Chief of Staff for Training and Academic Affairs", officeTitle: "Office of the Chief of Staff for Training and Academic Affairs", officeCode: "OTAA", tier: "HIGH_RANK", order: 13 },
  { code: "HEAD_INSTRUCTOR", officialTitle: "Head Instructor", officeTitle: "Head Instructor", officeCode: "OTAA", tier: "LOW_RANK", order: 14 },
  { code: "SENIOR_INSTRUCTOR", officialTitle: "Senior Instructor", officeTitle: "Senior Instructor", officeCode: "OTAA", tier: "LOW_RANK", order: 15 },
  { code: "JUNIOR_INSTRUCTOR", officialTitle: "Junior Instructor", officeTitle: "Junior Instructor", officeCode: "OTAA", tier: "LOW_RANK", order: 16 },
  // ODPA (6)
  { code: "GUIDANCE_COUNSELOR", officialTitle: "Guidance Counselor", officeTitle: "Office of the Guidance Counselor", officeCode: "ODPA", tier: "HIGH_RANK", order: 17 },
  { code: "DEPUTY_GUIDANCE_COUNSELOR", officialTitle: "Deputy Guidance Counselor", officeTitle: "Office of the Deputy Guidance Counselor", officeCode: "ODPA", tier: "HIGH_RANK", order: 18 },
  { code: "CHIEF_OF_STAFF_DISCIPLINE", officialTitle: "Chief of Staff for Discipline and Personnel Accountability", officeTitle: "Office of the Chief of Staff for Discipline and Personnel Accountability", officeCode: "ODPA", tier: "HIGH_RANK", order: 19 },
  { code: "HEAD_DISCIPLINARIAN", officialTitle: "Head Disciplinarian Officer", officeTitle: "Head Disciplinarian Officer", officeCode: "ODPA", tier: "LOW_RANK", order: 20 },
  { code: "SENIOR_DISCIPLINARIAN", officialTitle: "Senior Disciplinarian Officer", officeTitle: "Senior Disciplinarian Officer", officeCode: "ODPA", tier: "LOW_RANK", order: 21 },
  { code: "JUNIOR_DISCIPLINARIAN", officialTitle: "Junior Disciplinarian Officer", officeTitle: "Junior Disciplinarian Officer", officeCode: "ODPA", tier: "LOW_RANK", order: 22 },
] as const;

export type OfficialPositionCode = (typeof OFFICIAL_POSITIONS)[number]["code"];
export interface OfficialPositionDefinition {
  readonly code: OfficialPositionCode;
  readonly officialTitle: string;
  readonly officeTitle: string;
  readonly officeCode: InstitutionalOfficeCode;
  readonly tier: PositionTier;
  readonly order: number;
}

export const OFFICIAL_POSITION_MAP: Readonly<Record<OfficialPositionCode, OfficialPositionDefinition>> =
  OFFICIAL_POSITIONS.reduce((acc, item) => {
    acc[item.code] = item;
    return acc;
  }, {} as Record<OfficialPositionCode, OfficialPositionDefinition>);

export const COMMAND_POSITION_CODES: readonly OfficialPositionCode[] = [
  "SCHOOL_COMMANDANT",
  "DEPUTY_SCHOOL_COMMANDANT",
  "SCHOOL_CHIEF_OF_STAFF",
  "COMMANDANT_OF_CADETS",
];

export const DASHBOARD_IDS = ["command", "opaa", "otaa", "odpa", "applicant", "cadet", "graduate"] as const;
export type DashboardId = (typeof DASHBOARD_IDS)[number];

export interface InstitutionalPositionSummary {
  code: OfficialPositionCode | string;
  officialTitle: string;
  officeTitle: string;
  officeCode: InstitutionalOfficeCode | null;
  tier: PositionTier | string | null;
}

export interface OicDelegation {
  id: string;
  delegateUserId: string;
  delegateDisplayName: string;
  delegatePositionCode: OfficialPositionCode;
  designatedByUserId: string;
  designatedByName: string;
  reason: string;
  startsAt: string;
  expiresAt: string;
  revokedAt?: string | null;
  revokedByUserId?: string | null;
}

export interface UserPermissionOverride {
  userId: string;
  grantedPermissions: string[];
  deniedPermissions: string[];
  confidentialDisciplineAccess?: boolean;
  curriculumApprovalAccess?: boolean;
  notes?: string | null;
  updatedByUserId?: string;
  updatedAt?: string;
}

export interface CommandDirective {
  id: string;
  title: string;
  body: string;
  targetOffice: "ALL" | OfficeCode;
  priority: "ROUTINE" | "PRIORITY" | "IMMEDIATE";
  status: "ACTIVE" | "ACKNOWLEDGED" | "COMPLETED" | "RESCINDED";
  issuedByUserId: string;
  issuedByName: string;
  issuedByPosition: string;
  createdAt: string;
  updatedAt: string;
}

export interface StaffAppointmentRequest {
  id: string;
  targetUserId: string;
  targetDisplayName: string;
  proposedPositionCode: OfficialPositionCode;
  proposedOfficeCode: InstitutionalOfficeCode;
  rationale: string;
  requestedByUserId: string;
  requestedByName: string;
  requestedByPosition: string;
  status: "PENDING_COMMANDANT" | "APPROVED" | "REJECTED" | "WITHDRAWN";
  decidedByUserId?: string | null;
  decidedByName?: string | null;
  decisionNotes?: string | null;
  createdAt: string;
  decidedAt?: string | null;
}

export interface AuthorizationSubject {
  userId: string;
  status?: string;
  roles: readonly string[];
  rolePermissions: readonly string[];
  positionCode?: string | null;
  officeCode?: InstitutionalOfficeCode | null;
  permissionOverride?: Pick<
    UserPermissionOverride,
    "grantedPermissions" | "deniedPermissions" | "confidentialDisciplineAccess" | "curriculumApprovalAccess"
  > | null;
  oicDelegation?: OicDelegation | null;
  isCadet?: boolean;
  isApplicant?: boolean;
  isGraduate?: boolean;
  applicantStage?: string | null;
}

export const GOVERNANCE_SETTING_KEYS = {
  OIC_DELEGATION: "institutional.oic_delegation",
  PERMISSION_OVERRIDES: "institutional.permission_overrides",
  COMMAND_DIRECTIVES: "institutional.command_directives",
  STAFF_APPOINTMENTS: "institutional.staff_appointments",
} as const;

export function isOfficialPositionCode(code: string | null | undefined): code is OfficialPositionCode {
  return typeof code === "string" && code in OFFICIAL_POSITION_MAP;
}

export function getOfficialPosition(code: string | null | undefined): OfficialPositionDefinition | null {
  return isOfficialPositionCode(code) ? OFFICIAL_POSITION_MAP[code] : null;
}

const NON_STAFF_ROLES = new Set(["OFFICER_CANDIDATE", "APPLICANT", "CADET"]);
const OPAA_PERMISSIONS = [
  "applications.read", "applications.review", "screening.manage", "recruitment.manage",
  "registration.manage", "cor.manage", "personnel.read", "personnel.manage",
  "cadets.read", "cadets.manage", "logistics.read", "announcements.manage",
] as const;
const OTAA_PERMISSIONS = [
  "training.manage", "assessments.manage", "grades.read", "grades.manage", "attendance.read", "attendance.manage",
] as const;
const ODPA_PERMISSIONS = [
  "discipline.read", "discipline.assign", "discipline.investigate", "discipline.decide", "discipline.oversight", "discipline.close",
] as const;
const COMMAND_FULL_PERMISSIONS = [
  ...OPAA_PERMISSIONS, ...OTAA_PERMISSIONS, ...ODPA_PERMISSIONS,
  "discipline.report", "discipline.command.review", "discipline.command.decide", "discipline.appeal.review",
  "discipline.confidential.read", "curriculum.approve", "command.directives.manage",
  "command.appointments.request", "command.appointments.approve", "command.oic.manage",
  "reports.read", "reports.export", "audit.read", "organization.manage", "roles.read", "settings.manage",
] as const;

export const POSITION_DERIVED_PERMISSIONS: Readonly<Partial<Record<OfficialPositionCode, readonly string[]>>> = {
  SCHOOL_COMMANDANT: COMMAND_FULL_PERMISSIONS,
  DEPUTY_SCHOOL_COMMANDANT: [
    "applications.read", "personnel.read", "cadets.read", "training.manage", "grades.read", "attendance.read",
    "discipline.read", "discipline.command.review", "discipline.oversight",
    "command.directives.manage", "command.appointments.request", "reports.read", "reports.export",
  ],
  SCHOOL_CHIEF_OF_STAFF: [
    "applications.read", "personnel.read", "cadets.read", "grades.read", "attendance.read",
    "discipline.read", "discipline.command.review", "discipline.oversight",
    "command.directives.manage", "command.appointments.request", "reports.read", "reports.export",
  ],
  COMMANDANT_OF_CADETS: [
    "cadets.read", "cadets.manage", "attendance.read", "discipline.read", "discipline.report",
    "discipline.command.review", "discipline.oversight",
    "command.directives.manage", "command.appointments.request", "reports.read",
  ],
  DIRECTOR_PERSONNEL_ADMIN: [...OPAA_PERMISSIONS, "organization.manage", "reports.read", "reports.export"],
  DEPUTY_DIRECTOR_PERSONNEL_ADMIN: [...OPAA_PERMISSIONS, "reports.read"],
  CHIEF_OF_STAFF_PERSONNEL_ADMIN: ["applications.read", "applications.review", "personnel.read", "cadets.read", "cor.manage", "reports.read"],
  HEAD_ADMIN_OFFICER: ["applications.read", "applications.review", "personnel.read", "cadets.read", "cor.manage", "registration.manage"],
  SENIOR_ADMIN_OFFICER: ["applications.read", "applications.review", "personnel.read", "cadets.read"],
  JUNIOR_ADMIN_OFFICER: ["applications.read", "personnel.read", "cadets.read"],
  DEAN_TRAINING_ACADEMIC: [...OTAA_PERMISSIONS, "curriculum.approve", "reports.read", "reports.export"],
  ASSOCIATE_DEAN_TRAINING_ACADEMIC: [...OTAA_PERMISSIONS, "curriculum.approve", "reports.read"],
  CHIEF_OF_STAFF_TRAINING_ACADEMIC: ["training.manage", "grades.read", "attendance.read", "reports.read"],
  HEAD_INSTRUCTOR: ["training.manage", "assessments.manage", "grades.read", "grades.manage", "attendance.read", "attendance.manage"],
  SENIOR_INSTRUCTOR: ["assessments.manage", "grades.read", "grades.manage", "attendance.read", "attendance.manage"],
  JUNIOR_INSTRUCTOR: ["assessments.manage", "grades.read", "attendance.read", "attendance.manage"],
  GUIDANCE_COUNSELOR: [...ODPA_PERMISSIONS, "discipline.report", "discipline.confidential.read", "reports.read", "reports.export"],
  DEPUTY_GUIDANCE_COUNSELOR: [...ODPA_PERMISSIONS, "discipline.report", "discipline.confidential.read", "reports.read"],
  CHIEF_OF_STAFF_DISCIPLINE: ["discipline.read", "discipline.assign", "discipline.oversight", "discipline.report", "reports.read"],
  HEAD_DISCIPLINARIAN: ["discipline.read", "discipline.assign", "discipline.investigate", "discipline.decide", "discipline.report"],
  SENIOR_DISCIPLINARIAN: ["discipline.read", "discipline.investigate", "discipline.report"],
  JUNIOR_DISCIPLINARIAN: ["discipline.read", "discipline.investigate", "discipline.report"],
};

export function isOicDelegationActive(
  delegation: OicDelegation | null | undefined,
  userId: string,
  positionCode?: string | null,
  now: Date = new Date(),
): boolean {
  if (!delegation || delegation.revokedAt) return false;
  if (delegation.delegateUserId !== userId) return false;
  if (positionCode && positionCode !== "DEPUTY_SCHOOL_COMMANDANT") return false;
  const starts = new Date(delegation.startsAt).getTime();
  const expires = new Date(delegation.expiresAt).getTime();
  const current = now.getTime();
  return !Number.isNaN(starts) && !Number.isNaN(expires) && current >= starts && current < expires;
}

export function isSchoolCommandant(subject: AuthorizationSubject): boolean {
  return subject.positionCode === "SCHOOL_COMMANDANT";
}

export function isActingOic(subject: AuthorizationSubject, now: Date = new Date()): boolean {
  return isOicDelegationActive(subject.oicDelegation, subject.userId, subject.positionCode, now);
}

export function hasCommandPosition(subject: AuthorizationSubject): boolean {
  return isOfficialPositionCode(subject.positionCode) && OFFICIAL_POSITION_MAP[subject.positionCode].officeCode === "COMMAND";
}

export function resolveEffectivePermissions(subject: AuthorizationSubject, now: Date = new Date()): string[] {
  if (subject.status && subject.status !== "ACTIVE") return [];
  const granted = new Set<string>(subject.rolePermissions);

  if (isOfficialPositionCode(subject.positionCode)) {
    for (const perm of POSITION_DERIVED_PERMISSIONS[subject.positionCode] ?? []) granted.add(perm);
  }
  if (isActingOic(subject, now)) {
    for (const perm of COMMAND_FULL_PERMISSIONS) {
      if (perm !== "command.oic.manage") granted.add(perm);
    }
  }
  if (subject.roles.includes("SUPER_ADMIN")) {
    for (const perm of COMMAND_FULL_PERMISSIONS) granted.add(perm);
  } else if (subject.roles.includes("OCS_SUPERINTENDENT")) {
    granted.add("command.directives.manage");
    granted.add("command.appointments.request");
    granted.add("reports.export");
  }

  if (subject.permissionOverride) {
    for (const perm of subject.permissionOverride.grantedPermissions) granted.add(perm);
    if (subject.permissionOverride.confidentialDisciplineAccess === true) granted.add("discipline.confidential.read");
    if (subject.permissionOverride.curriculumApprovalAccess === true) granted.add("curriculum.approve");
    for (const denied of subject.permissionOverride.deniedPermissions) granted.delete(denied);
    if (subject.permissionOverride.confidentialDisciplineAccess === false) granted.delete("discipline.confidential.read");
    if (subject.permissionOverride.curriculumApprovalAccess === false) granted.delete("curriculum.approve");
  }

  return [...granted].sort();
}

export function resolveAuthorizedDashboards(subject: AuthorizationSubject, now: Date = new Date()): DashboardId[] {
  if (subject.status && subject.status !== "ACTIVE") return [];
  const effective = new Set(resolveEffectivePermissions(subject, now));
  const denied = new Set(subject.permissionOverride?.deniedPermissions ?? []);
  const position = getOfficialPosition(subject.positionCode);
  const assignedOffice = position?.officeCode ?? subject.officeCode ?? null;
  const dashboards = new Set<DashboardId>();
  const staff = subject.roles.some((role) => !NON_STAFF_ROLES.has(role)) || isOfficialPositionCode(subject.positionCode);

  if (staff) {
    const commandEligible =
      hasCommandPosition(subject) ||
      isActingOic(subject, now) ||
      subject.roles.includes("SUPER_ADMIN") ||
      subject.roles.includes("OCS_SUPERINTENDENT") ||
      effective.has("discipline.command.review");
    if (commandEligible && !denied.has("dashboard.command")) dashboards.add("command");

    const fullCrossOffice =
      isSchoolCommandant(subject) ||
      isActingOic(subject, now) ||
      subject.roles.includes("SUPER_ADMIN") ||
      subject.roles.includes("SYSTEM_ADMIN") ||
      subject.roles.includes("OCS_SUPERINTENDENT");

    if ((fullCrossOffice || assignedOffice === "OPAA" || subject.positionCode === "SCHOOL_CHIEF_OF_STAFF" || OPAA_PERMISSIONS.some((p) => effective.has(p))) && !denied.has("dashboard.opaa")) {
      dashboards.add("opaa");
    }
    if ((fullCrossOffice || assignedOffice === "OTAA" || subject.positionCode === "SCHOOL_CHIEF_OF_STAFF" || OTAA_PERMISSIONS.some((p) => effective.has(p))) && !denied.has("dashboard.otaa")) {
      dashboards.add("otaa");
    }
    if ((fullCrossOffice || assignedOffice === "ODPA" || subject.positionCode === "SCHOOL_CHIEF_OF_STAFF" || subject.positionCode === "COMMANDANT_OF_CADETS" || ODPA_PERMISSIONS.some((p) => effective.has(p))) && !denied.has("dashboard.odpa")) {
      dashboards.add("odpa");
    }
  }

  const candidateRole = subject.roles.some((role) => NON_STAFF_ROLES.has(role));
  if (subject.isGraduate === true && !denied.has("dashboard.graduate")) dashboards.add("graduate");
  if (subject.isCadet === true && !denied.has("dashboard.cadet")) dashboards.add("cadet");
  if ((subject.isApplicant === true || (candidateRole && !subject.isCadet && !subject.isGraduate)) && !denied.has("dashboard.applicant")) {
    dashboards.add("applicant");
  }

  return DASHBOARD_IDS.filter((id) => dashboards.has(id));
}

export function resolveDefaultDashboard(subject: AuthorizationSubject, now: Date = new Date()): DashboardId | null {
  const authorized = resolveAuthorizedDashboards(subject, now);
  if (authorized.length === 0) return null;
  const position = getOfficialPosition(subject.positionCode);
  if (position) {
    if (position.officeCode === "COMMAND" && authorized.includes("command")) return "command";
    if (position.officeCode === "OPAA" && authorized.includes("opaa")) return "opaa";
    if (position.officeCode === "OTAA" && authorized.includes("otaa")) return "otaa";
    if (position.officeCode === "ODPA" && authorized.includes("odpa")) return "odpa";
  }
  for (const id of ["command", "opaa", "otaa", "odpa", "graduate", "cadet", "applicant"] as const) {
    if (authorized.includes(id)) return id;
  }
  return authorized[0] ?? null;
}

export function canAccessDashboard(subject: AuthorizationSubject, dashboard: DashboardId, now: Date = new Date()): boolean {
  return resolveAuthorizedDashboards(subject, now).includes(dashboard);
}

export function canInitiateDirective(subject: AuthorizationSubject, now: Date = new Date()): boolean {
  const effective = new Set(resolveEffectivePermissions(subject, now));
  return effective.has("command.directives.manage") &&
    (hasCommandPosition(subject) || subject.roles.includes("SUPER_ADMIN") || subject.roles.includes("OCS_SUPERINTENDENT"));
}

export function canInitiateAppointment(subject: AuthorizationSubject, now: Date = new Date()): boolean {
  const effective = new Set(resolveEffectivePermissions(subject, now));
  return effective.has("command.appointments.request") &&
    (hasCommandPosition(subject) || subject.roles.includes("SUPER_ADMIN") || subject.roles.includes("OCS_SUPERINTENDENT"));
}

export function canApproveAppointment(subject: AuthorizationSubject, now: Date = new Date()): boolean {
  const effective = new Set(resolveEffectivePermissions(subject, now));
  return effective.has("command.appointments.approve") &&
    (isSchoolCommandant(subject) || isActingOic(subject, now) || subject.roles.includes("SUPER_ADMIN"));
}

export function canDesignateOic(subject: AuthorizationSubject): boolean {
  const denied = new Set(subject.permissionOverride?.deniedPermissions ?? []);
  if (denied.has("command.oic.manage")) return false;
  return isSchoolCommandant(subject) || subject.roles.includes("SUPER_ADMIN");
}

export function canModifyCurriculum(subject: AuthorizationSubject, now: Date = new Date()): boolean {
  return new Set(resolveEffectivePermissions(subject, now)).has("curriculum.approve");
}

export function canAccessConfidentialDiscipline(subject: AuthorizationSubject, now: Date = new Date()): boolean {
  return new Set(resolveEffectivePermissions(subject, now)).has("discipline.confidential.read");
}

export function getApplicantStageCapabilities(rawStage?: string | null) {
  const stage = (rawStage ?? "DRAFT").toUpperCase();
  const totalSteps = 5;
  switch (stage) {
    case "DRAFT":
    case "FOR_CORRECTION":
      return { stage, stageLabel: stage === "FOR_CORRECTION" ? "Corrections Requested" : "Application Draft", stepIndex: 1, totalSteps, showApplicationForm: true, showRequirements: true, showEntranceExam: false, showExamResults: false, showMicrophoneCheck: false, showFinalApplication: false, nextActionLabel: stage === "FOR_CORRECTION" ? "Revise & resubmit application" : "Complete application", nextActionHref: "/apply" };
    case "SUBMITTED":
    case "UNDER_REVIEW":
      return { stage, stageLabel: stage === "UNDER_REVIEW" ? "Under OPAA Review" : "Application Submitted", stepIndex: 2, totalSteps, showApplicationForm: true, showRequirements: true, showEntranceExam: false, showExamResults: false, showMicrophoneCheck: false, showFinalApplication: false, nextActionLabel: "Track verification progress", nextActionHref: "/track" };
    case "FOR_EXAMINATION":
      return { stage, stageLabel: "Entrance Examination", stepIndex: 3, totalSteps, showApplicationForm: true, showRequirements: true, showEntranceExam: true, showExamResults: false, showMicrophoneCheck: true, showFinalApplication: false, nextActionLabel: "Open entrance examination", nextActionHref: "/candidate/exams" };
    case "EXAMINATION_COMPLETED":
    case "PASSED":
    case "FAILED":
      return { stage, stageLabel: stage === "PASSED" ? "Examination Passed" : stage === "FAILED" ? "Examination Not Passed" : "Examination Completed", stepIndex: 4, totalSteps, showApplicationForm: true, showRequirements: true, showEntranceExam: false, showExamResults: true, showMicrophoneCheck: stage === "PASSED", showFinalApplication: stage === "PASSED", nextActionLabel: stage === "PASSED" ? "Prepare final application" : "Review examination results", nextActionHref: stage === "PASSED" ? "/candidate/degree-applications" : "/candidate/exams" };
    case "FINAL_APPLICATION":
    case "FOR_INTERVIEW":
    case "FOR_SELECTION_BOARD":
      return { stage, stageLabel: stage === "FOR_INTERVIEW" ? "Selection Interview" : stage === "FOR_SELECTION_BOARD" ? "Selection Board Review" : "Final Application", stepIndex: 5, totalSteps, showApplicationForm: true, showRequirements: true, showEntranceExam: false, showExamResults: true, showMicrophoneCheck: true, showFinalApplication: true, nextActionLabel: "Review final application & readiness", nextActionHref: "/candidate/degree-applications" };
    case "ACCEPTED":
    case "REJECTED":
    case "WAITLISTED":
      return { stage, stageLabel: stage === "ACCEPTED" ? "Accepted to OCS" : stage === "WAITLISTED" ? "Waitlisted" : "Application Concluded", stepIndex: 5, totalSteps, showApplicationForm: true, showRequirements: true, showEntranceExam: false, showExamResults: true, showMicrophoneCheck: false, showFinalApplication: stage === "ACCEPTED", nextActionLabel: stage === "ACCEPTED" ? "Proceed to onboarding & COR" : "View admission decision", nextActionHref: stage === "ACCEPTED" ? "/candidate/cor" : "/track" };
    default:
      return { stage: "DRAFT", stageLabel: "Getting Started", stepIndex: 1, totalSteps, showApplicationForm: true, showRequirements: true, showEntranceExam: false, showExamResults: false, showMicrophoneCheck: false, showFinalApplication: false, nextActionLabel: "Start your OCS application", nextActionHref: "/apply" };
  }
}

export interface GuardRequirementSet {
  permissions?: readonly string[];
  dashboard?: DashboardId;
  positions?: readonly OfficialPositionCode[];
  offices?: readonly InstitutionalOfficeCode[];
  requireCurriculumApproval?: boolean;
  requireConfidentialDiscipline?: boolean;
  requireVerifiedGraduate?: boolean;
}

export interface AccessEvaluationResult {
  allowed: boolean;
  reason?: string;
}

export function evaluateGuardRequirements(
  subject: AuthorizationSubject,
  requirements: GuardRequirementSet,
  now: Date = new Date(),
): AccessEvaluationResult {
  if (subject.status && subject.status !== "ACTIVE") {
    return { allowed: false, reason: "Account is not active." };
  }
  const effective = new Set(resolveEffectivePermissions(subject, now));
  if (requirements.permissions && requirements.permissions.length > 0) {
    if (!requirements.permissions.every((perm) => effective.has(perm))) {
      return { allowed: false, reason: "Missing required permission." };
    }
  }
  if (requirements.dashboard && !canAccessDashboard(subject, requirements.dashboard, now)) {
    return { allowed: false, reason: `Access denied to ${requirements.dashboard} dashboard.` };
  }
  if (requirements.positions && requirements.positions.length > 0) {
    const allowedPos =
      (isOfficialPositionCode(subject.positionCode) && requirements.positions.includes(subject.positionCode)) ||
      subject.roles.includes("SUPER_ADMIN") ||
      (requirements.positions.includes("SCHOOL_COMMANDANT") && canApproveAppointment(subject, now));
    if (!allowedPos) {
      return { allowed: false, reason: "Official organizational position does not authorize this action." };
    }
  }
  if (requirements.offices && requirements.offices.length > 0) {
    const posOffice = isOfficialPositionCode(subject.positionCode) ? OFFICIAL_POSITION_MAP[subject.positionCode].officeCode : null;
    const subjectOffice = posOffice ?? subject.officeCode ?? null;
    const crossOffice =
      isSchoolCommandant(subject) ||
      canApproveAppointment(subject, now) ||
      subject.roles.includes("SUPER_ADMIN") ||
      subject.roles.includes("SYSTEM_ADMIN") ||
      subject.roles.includes("OCS_SUPERINTENDENT");
    if (!crossOffice && (!subjectOffice || !requirements.offices.includes(subjectOffice))) {
      return { allowed: false, reason: "Office assignment does not permit access to this workspace." };
    }
  }
  if (requirements.requireCurriculumApproval && !canModifyCurriculum(subject, now)) {
    return { allowed: false, reason: "Official curriculum definitions cannot be modified without authorized OTAA or Command approval." };
  }
  if (requirements.requireConfidentialDiscipline && !canAccessConfidentialDiscipline(subject, now)) {
    return { allowed: false, reason: "Confidential disciplinary records require individual authorization." };
  }
  if (requirements.requireVerifiedGraduate && subject.isGraduate !== true) {
    return { allowed: false, reason: "Graduate and alumni access requires an officially issued graduation record." };
  }
  return { allowed: true };
}

export function assertCadetRecordIsolation(
  requesterUserId: string,
  targetOwnerUserId: string,
  subject: AuthorizationSubject,
  now: Date = new Date(),
): AccessEvaluationResult {
  if (requesterUserId === targetOwnerUserId) return { allowed: true };
  const effective = new Set(resolveEffectivePermissions(subject, now));
  if (effective.has("cadets.read") || effective.has("cadets.manage") || subject.roles.includes("SUPER_ADMIN")) {
    return { allowed: true };
  }
  return { allowed: false, reason: "Cadets may only access their own authorized records." };
}

export function parseOicDelegation(raw: unknown): OicDelegation | null {
  if (!raw || typeof raw !== "object") return null;
  const candidate = raw as Partial<OicDelegation>;
  if (typeof candidate.id !== "string" || typeof candidate.delegateUserId !== "string" || typeof candidate.startsAt !== "string" || typeof candidate.expiresAt !== "string") {
    return null;
  }
  return {
    id: candidate.id,
    delegateUserId: candidate.delegateUserId,
    delegateDisplayName: typeof candidate.delegateDisplayName === "string" ? candidate.delegateDisplayName : "",
    delegatePositionCode: isOfficialPositionCode(candidate.delegatePositionCode) ? candidate.delegatePositionCode : "DEPUTY_SCHOOL_COMMANDANT",
    designatedByUserId: typeof candidate.designatedByUserId === "string" ? candidate.designatedByUserId : "",
    designatedByName: typeof candidate.designatedByName === "string" ? candidate.designatedByName : "",
    reason: typeof candidate.reason === "string" ? candidate.reason : "",
    startsAt: candidate.startsAt,
    expiresAt: candidate.expiresAt,
    revokedAt: typeof candidate.revokedAt === "string" ? candidate.revokedAt : null,
    revokedByUserId: typeof candidate.revokedByUserId === "string" ? candidate.revokedByUserId : null,
  };
}

export function parsePermissionOverridesMap(raw: unknown): Record<string, UserPermissionOverride> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const result: Record<string, UserPermissionOverride> = {};
  for (const [userId, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!value || typeof value !== "object") continue;
    const item = value as Partial<UserPermissionOverride>;
    result[userId] = {
      userId,
      grantedPermissions: Array.isArray(item.grantedPermissions) ? item.grantedPermissions.filter((entry): entry is string => typeof entry === "string") : [],
      deniedPermissions: Array.isArray(item.deniedPermissions) ? item.deniedPermissions.filter((entry): entry is string => typeof entry === "string") : [],
      ...(typeof item.confidentialDisciplineAccess === "boolean"
        ? { confidentialDisciplineAccess: item.confidentialDisciplineAccess }
        : {}),
      ...(typeof item.curriculumApprovalAccess === "boolean"
        ? { curriculumApprovalAccess: item.curriculumApprovalAccess }
        : {}),
      notes: typeof item.notes === "string" ? item.notes : null,
      ...(typeof item.updatedByUserId === "string" ? { updatedByUserId: item.updatedByUserId } : {}),
      ...(typeof item.updatedAt === "string" ? { updatedAt: item.updatedAt } : {}),
    };
  }
  return result;
}

export function parseCommandDirectives(raw: unknown): CommandDirective[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((item): item is CommandDirective => Boolean(item) && typeof item === "object" && typeof (item as CommandDirective).id === "string" && typeof (item as CommandDirective).title === "string");
}

export function parseStaffAppointments(raw: unknown): StaffAppointmentRequest[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((item): item is StaffAppointmentRequest => Boolean(item) && typeof item === "object" && typeof (item as StaffAppointmentRequest).id === "string" && typeof (item as StaffAppointmentRequest).targetUserId === "string" && isOfficialPositionCode((item as StaffAppointmentRequest).proposedPositionCode));
}
