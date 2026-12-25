/**
 * Phase 6 — CommonJS-safe Admissions Management & OPAA Administration engine.
 * Kept in strict 1-for-1 parity with `packages/shared/src/admissions.ts`
 * (verified by automated unit tests) so NestJS compiles cleanly for Render.
 */

import { isActingOic, isSchoolCommandant, type AuthorizationSubject } from "../auth/security/institutional-rbac";

export const ADMISSIONS_PROCESSING_SETTING_KEY = "admissions.processing_records" as const;

export const VERIFICATION_CHECK_KEYS = [
  "IDENTITY_VERIFIED",
  "AGE_ELIGIBILITY",
  "RANK_UNIT_CONFIRMED",
  "ROBLOX_ACCOUNT_VERIFIED",
  "GOOD_STANDING",
] as const;

export type VerificationCheckKey = (typeof VERIFICATION_CHECK_KEYS)[number];

export const VERIFICATION_CHECK_LABELS: Record<VerificationCheckKey, string> = {
  IDENTITY_VERIFIED: "Applicant identity & contact verified",
  AGE_ELIGIBILITY: "Declared age meets OCS intake requirement",
  RANK_UNIT_CONFIRMED: "Current rank, unit & position confirmed",
  ROBLOX_ACCOUNT_VERIFIED: "Roblox username & User ID validated",
  GOOD_STANDING: "No disqualifying administrative or conduct holds",
};

export type VerificationState = "PENDING" | "PARTIAL" | "VERIFIED";

export type CommandEndorsementRecommendation = "ACCEPT" | "WAITLIST" | "REJECT";
export type CommandAdmissionDecisionOutcome = "ACCEPTED" | "REJECTED" | "WAITLISTED" | "RETURN_TO_OPAA";

export interface VerificationCheckItem {
  key: VerificationCheckKey;
  checked: boolean;
  checkedById: string | null;
  checkedByName: string | null;
  checkedAt: string | null;
  notes: string | null;
}

export interface OpaaCommandEndorsement {
  status: "ENDORSED" | "DECIDED" | "RETURNED";
  recommendation: CommandEndorsementRecommendation;
  summary: string;
  weightedScreeningScore: number | null;
  examSummary: string | null;
  interviewSummary: string | null;
  endorsedById: string;
  endorsedByName: string;
  endorsedAt: string;
}

export interface CommandAdmissionDecisionRecord {
  outcome: CommandAdmissionDecisionOutcome;
  rationale: string;
  decidedById: string;
  decidedByName: string;
  decidedByPosition: string;
  viaOicDelegation: boolean;
  decidedAt: string;
  emailDeliveryStatus: string | null;
}

export interface AdmissionProcessingRecord {
  applicationId: string;
  assignedReviewerId: string | null;
  assignedReviewerName: string | null;
  verificationChecks: Record<VerificationCheckKey, VerificationCheckItem>;
  verificationNotes: string | null;
  audioCheckStatus: "NOT_CHECKED" | "VERIFIED" | "ISSUES_REPORTED";
  audioCheckedAt: string | null;
  commandEndorsement: OpaaCommandEndorsement | null;
  commandDecision: CommandAdmissionDecisionRecord | null;
  updatedAt: string;
}

export interface WeightedScreeningSummary {
  weightedAverage: number | null;
  totalWeightScored: number;
  totalConfiguredWeight: number;
  criteriaScoredCount: number;
  totalCriteriaCount: number;
  reviewerCount: number;
  completionPercent: number;
}

export interface AdmissionsPipelineCounts {
  total: number;
  submitted: number;
  underReview: number;
  forCorrection: number;
  forExamination: number;
  examinationCompleted: number;
  passed: number;
  failed: number;
  finalApplication: number;
  forInterview: number;
  forSelectionBoard: number;
  awaitingCommandApproval: number;
  accepted: number;
  acceptedAwaitingRegistration: number;
  registeredCadets: number;
  waitlisted: number;
  rejected: number;
}

export const ADMISSION_STATUS_LABELS: Record<string, string> = {
  DRAFT: "Draft",
  SUBMITTED: "Submitted",
  UNDER_REVIEW: "Under OPAA Review",
  FOR_CORRECTION: "Returned for Correction",
  FOR_EXAMINATION: "Cleared for Entrance Exam",
  EXAMINATION_COMPLETED: "Exam Completed (Pending Release)",
  PASSED: "Entrance Exam Passed",
  FAILED: "Entrance Exam Failed",
  FINAL_APPLICATION: "Final Application",
  FOR_INTERVIEW: "Cleared for Interview",
  FOR_SELECTION_BOARD: "Selection Board & Command Review",
  ACCEPTED: "Command Approved (Accepted)",
  REJECTED: "Rejected",
  WAITLISTED: "Waitlisted",
};

export const STATUSES_REQUIRING_NOTES = ["FOR_CORRECTION", "REJECTED"] as const;

export function createDefaultVerificationChecks(): Record<VerificationCheckKey, VerificationCheckItem> {
  return {
    IDENTITY_VERIFIED: {
      key: "IDENTITY_VERIFIED",
      checked: false,
      checkedById: null,
      checkedByName: null,
      checkedAt: null,
      notes: null,
    },
    AGE_ELIGIBILITY: {
      key: "AGE_ELIGIBILITY",
      checked: false,
      checkedById: null,
      checkedByName: null,
      checkedAt: null,
      notes: null,
    },
    RANK_UNIT_CONFIRMED: {
      key: "RANK_UNIT_CONFIRMED",
      checked: false,
      checkedById: null,
      checkedByName: null,
      checkedAt: null,
      notes: null,
    },
    ROBLOX_ACCOUNT_VERIFIED: {
      key: "ROBLOX_ACCOUNT_VERIFIED",
      checked: false,
      checkedById: null,
      checkedByName: null,
      checkedAt: null,
      notes: null,
    },
    GOOD_STANDING: {
      key: "GOOD_STANDING",
      checked: false,
      checkedById: null,
      checkedByName: null,
      checkedAt: null,
      notes: null,
    },
  };
}

export function createDefaultProcessingRecord(applicationId: string): AdmissionProcessingRecord {
  return {
    applicationId,
    assignedReviewerId: null,
    assignedReviewerName: null,
    verificationChecks: createDefaultVerificationChecks(),
    verificationNotes: null,
    audioCheckStatus: "NOT_CHECKED",
    audioCheckedAt: null,
    commandEndorsement: null,
    commandDecision: null,
    updatedAt: new Date().toISOString(),
  };
}

export function parseAdmissionsProcessingMap(raw: unknown): Record<string, AdmissionProcessingRecord> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return {};
  }
  const source = raw as Record<string, unknown>;
  const result: Record<string, AdmissionProcessingRecord> = {};
  for (const [appId, entry] of Object.entries(source)) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) continue;
    const obj = entry as Partial<AdmissionProcessingRecord>;
    const defaults = createDefaultVerificationChecks();
    const rawChecks = (obj.verificationChecks ?? {}) as Partial<Record<VerificationCheckKey, Partial<VerificationCheckItem>>>;
    for (const key of VERIFICATION_CHECK_KEYS) {
      const item = rawChecks[key];
      if (item && typeof item === "object") {
        defaults[key] = {
          key,
          checked: Boolean(item.checked),
          checkedById: typeof item.checkedById === "string" ? item.checkedById : null,
          checkedByName: typeof item.checkedByName === "string" ? item.checkedByName : null,
          checkedAt: typeof item.checkedAt === "string" ? item.checkedAt : null,
          notes: typeof item.notes === "string" ? item.notes : null,
        };
      }
    }
    result[appId] = {
      applicationId: typeof obj.applicationId === "string" ? obj.applicationId : appId,
      assignedReviewerId: typeof obj.assignedReviewerId === "string" ? obj.assignedReviewerId : null,
      assignedReviewerName: typeof obj.assignedReviewerName === "string" ? obj.assignedReviewerName : null,
      verificationChecks: defaults,
      verificationNotes: typeof obj.verificationNotes === "string" ? obj.verificationNotes : null,
      audioCheckStatus:
        obj.audioCheckStatus === "VERIFIED" || obj.audioCheckStatus === "ISSUES_REPORTED"
          ? obj.audioCheckStatus
          : "NOT_CHECKED",
      audioCheckedAt: typeof obj.audioCheckedAt === "string" ? obj.audioCheckedAt : null,
      commandEndorsement: obj.commandEndorsement && typeof obj.commandEndorsement === "object"
        ? (obj.commandEndorsement as OpaaCommandEndorsement)
        : null,
      commandDecision: obj.commandDecision && typeof obj.commandDecision === "object"
        ? (obj.commandDecision as CommandAdmissionDecisionRecord)
        : null,
      updatedAt: typeof obj.updatedAt === "string" ? obj.updatedAt : new Date().toISOString(),
    };
  }
  return result;
}

export function computeVerificationState(
  record: AdmissionProcessingRecord | null | undefined,
): { state: VerificationState; completedCount: number; totalCount: number; percent: number } {
  const totalCount = VERIFICATION_CHECK_KEYS.length;
  if (!record) {
    return { state: "PENDING", completedCount: 0, totalCount, percent: 0 };
  }
  const completedCount = VERIFICATION_CHECK_KEYS.filter(
    (key) => Boolean(record.verificationChecks?.[key]?.checked),
  ).length;
  const percent = Math.round((completedCount / totalCount) * 100);
  const state: VerificationState =
    completedCount === 0 ? "PENDING" : completedCount === totalCount ? "VERIFIED" : "PARTIAL";
  return { state, completedCount, totalCount, percent };
}

export function computeWeightedScreeningScore(
  criteria: { id: string; weight: number }[],
  scores: { criterionId: string; reviewerId: string; score: number }[],
): WeightedScreeningSummary {
  const activeCriteria = criteria.filter((c) => Number.isFinite(c.weight) && c.weight > 0);
  const totalConfiguredWeight = activeCriteria.reduce((sum, c) => sum + c.weight, 0);
  const byCriterion = new Map<string, number[]>();
  const reviewers = new Set<string>();

  for (const s of scores) {
    if (!Number.isFinite(s.score)) continue;
    reviewers.add(s.reviewerId);
    const list = byCriterion.get(s.criterionId) ?? [];
    list.push(s.score);
    byCriterion.set(s.criterionId, list);
  }

  let weightedSum = 0;
  let totalWeightScored = 0;
  let criteriaScoredCount = 0;

  for (const criterion of activeCriteria) {
    const vals = byCriterion.get(criterion.id);
    if (!vals || vals.length === 0) continue;
    const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
    weightedSum += avg * criterion.weight;
    totalWeightScored += criterion.weight;
    criteriaScoredCount += 1;
  }

  const weightedAverage =
    totalWeightScored > 0 ? Math.round((weightedSum / totalWeightScored) * 100) / 100 : null;
  const completionPercent =
    activeCriteria.length > 0 ? Math.round((criteriaScoredCount / activeCriteria.length) * 100) : 0;

  return {
    weightedAverage,
    totalWeightScored: Math.round(totalWeightScored * 100) / 100,
    totalConfiguredWeight: Math.round(totalConfiguredWeight * 100) / 100,
    criteriaScoredCount,
    totalCriteriaCount: activeCriteria.length,
    reviewerCount: reviewers.size,
    completionPercent,
  };
}

export function requiresStatusNotes(targetStatus: string): boolean {
  return (STATUSES_REQUIRING_NOTES as readonly string[]).includes(targetStatus);
}

export function isEligibleForCommandEndorsement(status: string): boolean {
  return status === "FOR_SELECTION_BOARD" || status === "WAITLISTED";
}

export function isEligibleForCommandDecision(status: string): boolean {
  return status === "FOR_SELECTION_BOARD" || status === "WAITLISTED";
}

/**
 * Only School Commandant or an active Deputy School Commandant acting as OIC
 * may issue final Command Approval (`ACCEPTED`) on an Officer Candidate application.
 */
export function canApproveAdmissionCommand(subject: AuthorizationSubject, now = new Date()): boolean {
  if (subject.status && subject.status !== "ACTIVE") return false;
  return isSchoolCommandant(subject) || isActingOic(subject, now);
}

/**
 * Computes institutional OPAA admissions pipeline counts from raw application & processing records.
 */
export function computeAdmissionsPipelineCounts(
  applications: { id: string; status: string; hasCadetRecord?: boolean }[],
  processingMap: Record<string, AdmissionProcessingRecord>,
): AdmissionsPipelineCounts {
  const counts: AdmissionsPipelineCounts = {
    total: applications.length,
    submitted: 0,
    underReview: 0,
    forCorrection: 0,
    forExamination: 0,
    examinationCompleted: 0,
    passed: 0,
    failed: 0,
    finalApplication: 0,
    forInterview: 0,
    forSelectionBoard: 0,
    awaitingCommandApproval: 0,
    accepted: 0,
    acceptedAwaitingRegistration: 0,
    registeredCadets: 0,
    waitlisted: 0,
    rejected: 0,
  };

  for (const app of applications) {
    const proc = processingMap[app.id];
    switch (app.status) {
      case "SUBMITTED":
        counts.submitted += 1;
        break;
      case "UNDER_REVIEW":
        counts.underReview += 1;
        break;
      case "FOR_CORRECTION":
        counts.forCorrection += 1;
        break;
      case "FOR_EXAMINATION":
        counts.forExamination += 1;
        break;
      case "EXAMINATION_COMPLETED":
        counts.examinationCompleted += 1;
        break;
      case "PASSED":
        counts.passed += 1;
        break;
      case "FAILED":
        counts.failed += 1;
        break;
      case "FINAL_APPLICATION":
        counts.finalApplication += 1;
        break;
      case "FOR_INTERVIEW":
        counts.forInterview += 1;
        break;
      case "FOR_SELECTION_BOARD":
        counts.forSelectionBoard += 1;
        if (proc?.commandEndorsement?.status === "ENDORSED") {
          counts.awaitingCommandApproval += 1;
        }
        break;
      case "ACCEPTED":
        counts.accepted += 1;
        if (app.hasCadetRecord) {
          counts.registeredCadets += 1;
        } else {
          counts.acceptedAwaitingRegistration += 1;
        }
        break;
      case "WAITLISTED":
        counts.waitlisted += 1;
        if (proc?.commandEndorsement?.status === "ENDORSED") {
          counts.awaitingCommandApproval += 1;
        }
        break;
      case "REJECTED":
        counts.rejected += 1;
        break;
      default:
        break;
    }
  }

  return counts;
}

export const OFFICIAL_CADET_ID_REGEX = /^\d{2}-\d{5}$/;
export const LEGACY_CADET_ID_REGEX = /^OCS-\d{4}-\d{5}$/;
export const CADET_ID_SEQUENCE_SETTING_KEY = "cadets.id_sequence";
export const MAX_CADET_ID_SEQUENCE = 99999;

export type CadetIdFormat = "OFFICIAL" | "LEGACY" | "UNKNOWN";

export interface ParsedCadetId {
  raw: string;
  format: "OFFICIAL" | "LEGACY";
  yearTwoDigit: number;
  fullYear: number | null;
  sequence: number;
}

export interface CadetIdAuditReport {
  totalRecords: number;
  officialCount: number;
  legacyCount: number;
  unknownCount: number;
  legacyRecords: Array<{ id: string; cadetNumber: string }>;
  unknownRecords: Array<{ id: string; cadetNumber: string }>;
}

export function normalizeRegistrationYearTwoDigit(year: number): string {
  if (!Number.isFinite(year) || year < 0) {
    throw new RangeError("Registration year must be a non-negative finite number.");
  }
  const twoDigit = Math.trunc(year) % 100;
  return String(twoDigit).padStart(2, "0");
}

/**
 * Formats an official PMC | Officer Candidate School Cadet ID using the authoritative
 * YY-00000 standard (2-digit registration year + hyphen + 5-digit zero-padded sequence).
 * The legacy OCS-YYYY-NNNNN format must never be generated for new registrations.
 */
export function formatCadetNumber(year: number, sequence: number): string {
  if (!Number.isFinite(sequence)) {
    throw new RangeError("Cadet ID sequence must be a finite number.");
  }
  const safeSeq = Math.max(1, Math.floor(sequence));
  if (safeSeq > MAX_CADET_ID_SEQUENCE) {
    throw new RangeError(
      `Cadet ID sequence ${safeSeq} exceeds the maximum 5-digit institutional capacity (${MAX_CADET_ID_SEQUENCE}).`,
    );
  }
  const yy = normalizeRegistrationYearTwoDigit(year);
  return `${yy}-${String(safeSeq).padStart(5, "0")}`;
}

export function isOfficialCadetNumber(value: string): boolean {
  if (!OFFICIAL_CADET_ID_REGEX.test(value)) return false;
  const seq = Number(value.slice(3));
  return Number.isInteger(seq) && seq >= 1 && seq <= MAX_CADET_ID_SEQUENCE;
}

export function isLegacyCadetNumber(value: string): boolean {
  if (!LEGACY_CADET_ID_REGEX.test(value)) return false;
  const seq = Number(value.slice(9));
  return Number.isInteger(seq) && seq >= 1 && seq <= MAX_CADET_ID_SEQUENCE;
}

export function isAcceptedExistingCadetNumber(value: string): boolean {
  return isOfficialCadetNumber(value) || isLegacyCadetNumber(value);
}

export function classifyCadetNumber(value: string): CadetIdFormat {
  if (isOfficialCadetNumber(value)) return "OFFICIAL";
  if (isLegacyCadetNumber(value)) return "LEGACY";
  return "UNKNOWN";
}

export function parseCadetNumber(value: string): ParsedCadetId | null {
  if (isOfficialCadetNumber(value)) {
    return {
      raw: value,
      format: "OFFICIAL",
      yearTwoDigit: Number(value.slice(0, 2)),
      fullYear: null,
      sequence: Number(value.slice(3)),
    };
  }
  if (isLegacyCadetNumber(value)) {
    const fullYear = Number(value.slice(4, 8));
    return {
      raw: value,
      format: "LEGACY",
      yearTwoDigit: fullYear % 100,
      fullYear,
      sequence: Number(value.slice(9)),
    };
  }
  return null;
}

/**
 * Computes the next strictly monotonic, non-reused 5-digit sequence for a registration year.
 * Considers both currently stored YY-00000 records for that year and the persisted high-water
 * sequence ledger so previously issued identifiers are never reused even if records are removed.
 */
export function computeNextCadetSequence(
  year: number,
  existingCadetNumbers: readonly string[],
  persistedHighWaterMark = 0,
): number {
  const targetTwoDigit = Number(normalizeRegistrationYearTwoDigit(year));
  let highest = Number.isFinite(persistedHighWaterMark)
    ? Math.max(0, Math.floor(persistedHighWaterMark))
    : 0;

  for (const id of existingCadetNumbers) {
    if (!isOfficialCadetNumber(id)) continue;
    const parsed = parseCadetNumber(id);
    if (parsed && parsed.format === "OFFICIAL" && parsed.yearTwoDigit === targetTwoDigit) {
      if (parsed.sequence > highest) highest = parsed.sequence;
    }
  }

  const next = highest + 1;
  if (next > MAX_CADET_ID_SEQUENCE) {
    throw new RangeError(
      `Cadet ID sequence for registration year ${String(targetTwoDigit).padStart(2, "0")} has reached capacity (${MAX_CADET_ID_SEQUENCE}).`,
    );
  }
  return next;
}

/**
 * Non-destructive audit helper that classifies existing cadet records without mutating them.
 */
export function identifyLegacyCadetIds(
  records: ReadonlyArray<{ id: string; cadetNumber: string }>,
): CadetIdAuditReport {
  let officialCount = 0;
  const legacyRecords: Array<{ id: string; cadetNumber: string }> = [];
  const unknownRecords: Array<{ id: string; cadetNumber: string }> = [];

  for (const record of records) {
    const format = classifyCadetNumber(record.cadetNumber);
    if (format === "OFFICIAL") {
      officialCount += 1;
    } else if (format === "LEGACY") {
      legacyRecords.push({ id: record.id, cadetNumber: record.cadetNumber });
    } else {
      unknownRecords.push({ id: record.id, cadetNumber: record.cadetNumber });
    }
  }

  return {
    totalRecords: records.length,
    officialCount,
    legacyCount: legacyRecords.length,
    unknownCount: unknownRecords.length,
    legacyRecords,
    unknownRecords,
  };
}

/**
 * Builds the Code 128B barcode payload embedded on Certificates of Registration (COR),
 * binding the official Cadet ID to the certificate's verification code.
 */
export function buildCorBarcodeValue(cadetNumber: string, verificationCode: string): string {
  const cleanCadet = cadetNumber.trim().toUpperCase();
  const cleanCode = verificationCode.trim().toUpperCase();
  if (!cleanCadet) return cleanCode;
  return `${cleanCadet}:${cleanCode}`;
}

/**
 * Parses either a raw COR verification code (backward compatible with previously issued CORs)
 * or a scanned barcode payload formatted as `<CADET_ID>:<VERIFICATION_CODE>`.
 */
export function parseCorVerificationInput(raw: string): {
  verificationCode: string;
  claimedCadetNumber: string | null;
} {
  const normalized = raw.trim().toUpperCase();
  const separatorIndex = normalized.lastIndexOf(":");
  if (separatorIndex > 0 && separatorIndex < normalized.length - 1) {
    const left = normalized.slice(0, separatorIndex).trim();
    const right = normalized.slice(separatorIndex + 1).trim();
    if (left && right) {
      return {
        verificationCode: right,
        claimedCadetNumber: left,
      };
    }
  }
  return {
    verificationCode: normalized,
    claimedCadetNumber: null,
  };
}

export function validateCadetEnrollmentEligibility(input: {
  applicationStatus: string;
  alreadyHasCadetRecord: boolean;
  userAlreadyCadet: boolean;
}): { ok: boolean; reason?: string } {
  if (input.applicationStatus !== "ACCEPTED") {
    return {
      ok: false,
      reason: "Only Command-approved (ACCEPTED) applicants can be registered as cadets.",
    };
  }
  if (input.alreadyHasCadetRecord || input.userAlreadyCadet) {
    return {
      ok: false,
      reason: "This applicant is already registered as a cadet.",
    };
  }
  return { ok: true };
}
