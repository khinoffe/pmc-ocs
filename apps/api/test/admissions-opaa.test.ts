import assert from "node:assert/strict";
import test from "node:test";
import * as sharedAdmissions from "../../../packages/shared/src/admissions";
import {
  ADMISSIONS_PROCESSING_SETTING_KEY,
  ADMISSION_STATUS_LABELS,
  canApproveAdmissionCommand,
  computeAdmissionsPipelineCounts,
  computeVerificationState,
  computeWeightedScreeningScore,
  createDefaultProcessingRecord,
  formatCadetNumber,
  isEligibleForCommandDecision,
  isEligibleForCommandEndorsement,
  parseAdmissionsProcessingMap,
  requiresStatusNotes,
  validateCadetEnrollmentEligibility,
  VERIFICATION_CHECK_KEYS,
  VERIFICATION_CHECK_LABELS,
  type AdmissionProcessingRecord,
} from "../src/applications/admissions-engine";
import { type AuthorizationSubject, type OicDelegation } from "../src/auth/security/institutional-rbac";
import { buildCommandExcelReport, buildCommandPdfReport } from "../src/command/report-export";

function makeSubject(overrides: Partial<AuthorizationSubject> = {}): AuthorizationSubject {
  return {
    userId: "user-1",
    status: "ACTIVE",
    roles: [],
    rolePermissions: [],
    positionCode: null,
    officeCode: null,
    oicDelegation: null,
    ...overrides,
  };
}

test("Phase 6 parity: packages/shared/src/admissions matches apps/api admissions-engine", () => {
  assert.equal(sharedAdmissions.ADMISSIONS_PROCESSING_SETTING_KEY, ADMISSIONS_PROCESSING_SETTING_KEY);
  assert.deepEqual(sharedAdmissions.VERIFICATION_CHECK_KEYS, VERIFICATION_CHECK_KEYS);
  assert.deepEqual(sharedAdmissions.VERIFICATION_CHECK_LABELS, VERIFICATION_CHECK_LABELS);
  assert.deepEqual(sharedAdmissions.ADMISSION_STATUS_LABELS, ADMISSION_STATUS_LABELS);

  assert.equal(sharedAdmissions.formatCadetNumber(2026, 7), formatCadetNumber(2026, 7));
  assert.equal(sharedAdmissions.requiresStatusNotes("FOR_CORRECTION"), requiresStatusNotes("FOR_CORRECTION"));
  assert.equal(sharedAdmissions.requiresStatusNotes("UNDER_REVIEW"), requiresStatusNotes("UNDER_REVIEW"));
  assert.equal(
    sharedAdmissions.isEligibleForCommandEndorsement("FOR_SELECTION_BOARD"),
    isEligibleForCommandEndorsement("FOR_SELECTION_BOARD"),
  );
  assert.equal(
    sharedAdmissions.isEligibleForCommandDecision("WAITLISTED"),
    isEligibleForCommandDecision("WAITLISTED"),
  );
});

test("Phase 6A: verification checklist computes PENDING, PARTIAL, and VERIFIED states accurately", () => {
  const empty = computeVerificationState(null);
  assert.equal(empty.state, "PENDING");
  assert.equal(empty.completedCount, 0);
  assert.equal(empty.totalCount, 5);
  assert.equal(empty.percent, 0);

  const record = createDefaultProcessingRecord("app-1");
  record.verificationChecks.IDENTITY_VERIFIED.checked = true;
  record.verificationChecks.AGE_ELIGIBILITY.checked = true;
  const partial = computeVerificationState(record);
  assert.equal(partial.state, "PARTIAL");
  assert.equal(partial.completedCount, 2);
  assert.equal(partial.percent, 40);

  for (const key of VERIFICATION_CHECK_KEYS) {
    record.verificationChecks[key].checked = true;
  }
  const verified = computeVerificationState(record);
  assert.equal(verified.state, "VERIFIED");
  assert.equal(verified.completedCount, 5);
  assert.equal(verified.percent, 100);
});

test("Phase 6A: parseAdmissionsProcessingMap safely normalizes malformed and valid JSON", () => {
  assert.deepEqual(parseAdmissionsProcessingMap(null), {});
  assert.deepEqual(parseAdmissionsProcessingMap(["invalid"]), {});

  const parsed = parseAdmissionsProcessingMap({
    "app-42": {
      applicationId: "app-42",
      assignedReviewerId: "rev-1",
      assignedReviewerName: "OPAA Officer",
      audioCheckStatus: "VERIFIED",
      verificationChecks: {
        IDENTITY_VERIFIED: { checked: true, checkedById: "rev-1", checkedByName: "OPAA Officer", checkedAt: "2026-01-01T00:00:00Z", notes: "Matched ID" },
      },
    },
    broken: "not-an-object",
  });

  assert.equal(Object.keys(parsed).length, 1);
  assert.equal(parsed["app-42"].verificationChecks.IDENTITY_VERIFIED.checked, true);
  assert.equal(parsed["app-42"].verificationChecks.GOOD_STANDING.checked, false);
  assert.equal(parsed["app-42"].audioCheckStatus, "VERIFIED");
  assert.equal(parsed["app-42"].assignedReviewerName, "OPAA Officer");
});

test("Phase 6A: mandatory notes enforced on FOR_CORRECTION and REJECTED transitions", () => {
  assert.equal(requiresStatusNotes("FOR_CORRECTION"), true);
  assert.equal(requiresStatusNotes("REJECTED"), true);
  assert.equal(requiresStatusNotes("UNDER_REVIEW"), false);
  assert.equal(requiresStatusNotes("FOR_EXAMINATION"), false);
  assert.equal(requiresStatusNotes("FOR_SELECTION_BOARD"), false);
});

test("Phase 6B: weighted screening rubric averages multi-reviewer scores and tracks completion", () => {
  const criteria = [
    { id: "c-acad", weight: 2 },
    { id: "c-lead", weight: 3 },
    { id: "c-disc", weight: 5 },
  ];
  const scores = [
    { criterionId: "c-acad", reviewerId: "r1", score: 80 },
    { criterionId: "c-acad", reviewerId: "r2", score: 90 }, // avg 85 * weight 2 = 170
    { criterionId: "c-lead", reviewerId: "r1", score: 90 }, // avg 90 * weight 3 = 270
  ];
  // total weighted sum = 440, scored weight = 5 -> weighted average = 88.00
  const summary = computeWeightedScreeningScore(criteria, scores);
  assert.equal(summary.weightedAverage, 88);
  assert.equal(summary.totalWeightScored, 5);
  assert.equal(summary.totalConfiguredWeight, 10);
  assert.equal(summary.criteriaScoredCount, 2);
  assert.equal(summary.totalCriteriaCount, 3);
  assert.equal(summary.reviewerCount, 2);
  assert.equal(summary.completionPercent, 67);

  const empty = computeWeightedScreeningScore(criteria, []);
  assert.equal(empty.weightedAverage, null);
  assert.equal(empty.completionPercent, 0);
});

test("Phase 6B/6C: endorsement and Command decision stage eligibility rules", () => {
  assert.equal(isEligibleForCommandEndorsement("FOR_SELECTION_BOARD"), true);
  assert.equal(isEligibleForCommandEndorsement("WAITLISTED"), true);
  assert.equal(isEligibleForCommandEndorsement("UNDER_REVIEW"), false);
  assert.equal(isEligibleForCommandEndorsement("ACCEPTED"), false);

  assert.equal(isEligibleForCommandDecision("FOR_SELECTION_BOARD"), true);
  assert.equal(isEligibleForCommandDecision("WAITLISTED"), true);
  assert.equal(isEligibleForCommandDecision("SUBMITTED"), false);
  assert.equal(isEligibleForCommandDecision("REJECTED"), false);
});

test("Phase 6C: Command admission approval strictly enforces School Commandant or active Deputy OIC authority", () => {
  const now = new Date("2026-06-15T12:00:00.000Z");

  const commandant = makeSubject({
    positionCode: "SCHOOL_COMMANDANT",
    officeCode: "COMMAND",
  });
  assert.equal(canApproveAdmissionCommand(commandant, now), true);

  const activeOic: OicDelegation = {
    id: "oic-1",
    delegateUserId: "deputy-1",
    delegateDisplayName: "Deputy Commandant",
    delegatePositionCode: "DEPUTY_SCHOOL_COMMANDANT",
    designatedByUserId: "cmd-1",
    designatedByName: "School Commandant",
    startsAt: "2026-06-01T00:00:00.000Z",
    expiresAt: "2026-06-30T23:59:59.000Z",
    reason: "Commandant official travel",
    revokedAt: null,
  };
  const deputyActingOic = makeSubject({
    userId: "deputy-1",
    positionCode: "DEPUTY_SCHOOL_COMMANDANT",
    officeCode: "COMMAND",
    oicDelegation: activeOic,
  });
  assert.equal(canApproveAdmissionCommand(deputyActingOic, now), true);

  const deputyWithoutOic = makeSubject({
    userId: "deputy-1",
    positionCode: "DEPUTY_SCHOOL_COMMANDANT",
    officeCode: "COMMAND",
    oicDelegation: null,
  });
  assert.equal(canApproveAdmissionCommand(deputyWithoutOic, now), false);

  const expiredOic = makeSubject({
    userId: "deputy-1",
    positionCode: "DEPUTY_SCHOOL_COMMANDANT",
    officeCode: "COMMAND",
    oicDelegation: { ...activeOic, expiresAt: "2026-06-10T00:00:00.000Z" },
  });
  assert.equal(canApproveAdmissionCommand(expiredOic, now), false);

  const revokedOic = makeSubject({
    userId: "deputy-1",
    positionCode: "DEPUTY_SCHOOL_COMMANDANT",
    officeCode: "COMMAND",
    oicDelegation: { ...activeOic, revokedAt: "2026-06-12T00:00:00.000Z" },
  });
  assert.equal(canApproveAdmissionCommand(revokedOic, now), false);

  const opaaDirector = makeSubject({
    positionCode: "DIRECTOR_PERSONNEL_ADMIN",
    officeCode: "OPAA",
    rolePermissions: ["applications.review", "screening.manage", "registration.manage"],
  });
  assert.equal(canApproveAdmissionCommand(opaaDirector, now), false);

  const schoolCos = makeSubject({
    positionCode: "SCHOOL_CHIEF_OF_STAFF",
    officeCode: "COMMAND",
  });
  assert.equal(canApproveAdmissionCommand(schoolCos, now), false);
});

test("Phase 6D: cadet registration eligibility and official YY-00000 cadet ID formatting", () => {
  assert.equal(formatCadetNumber(2026, 1), "26-00001");
  assert.equal(formatCadetNumber(2026, 128), "26-00128");
  assert.equal(formatCadetNumber(2026, 0), "26-00001");
  assert.equal(formatCadetNumber(2026, 1).startsWith("OCS-"), false);

  const ok = validateCadetEnrollmentEligibility({
    applicationStatus: "ACCEPTED",
    alreadyHasCadetRecord: false,
    userAlreadyCadet: false,
  });
  assert.equal(ok.ok, true);

  const notApproved = validateCadetEnrollmentEligibility({
    applicationStatus: "FOR_SELECTION_BOARD",
    alreadyHasCadetRecord: false,
    userAlreadyCadet: false,
  });
  assert.equal(notApproved.ok, false);
  assert.match(notApproved.reason ?? "", /Command-approved/i);

  const dupApp = validateCadetEnrollmentEligibility({
    applicationStatus: "ACCEPTED",
    alreadyHasCadetRecord: true,
    userAlreadyCadet: false,
  });
  assert.equal(dupApp.ok, false);

  const dupUser = validateCadetEnrollmentEligibility({
    applicationStatus: "ACCEPTED",
    alreadyHasCadetRecord: false,
    userAlreadyCadet: true,
  });
  assert.equal(dupUser.ok, false);
});

test("Phase 6E: OPAA admissions pipeline counts aggregate all stages accurately", () => {
  const endorsedRecord: AdmissionProcessingRecord = {
    ...createDefaultProcessingRecord("app-board-1"),
    commandEndorsement: {
      status: "ENDORSED",
      recommendation: "ACCEPT",
      summary: "Strong rubric & interview score",
      weightedScreeningScore: 91.5,
      examSummary: "Passed (90/100)",
      interviewSummary: "94/100",
      endorsedById: "opaa-1",
      endorsedByName: "OPAA Director",
      endorsedAt: "2026-06-14T00:00:00.000Z",
    },
  };

  const counts = computeAdmissionsPipelineCounts(
    [
      { id: "a1", status: "SUBMITTED" },
      { id: "a2", status: "UNDER_REVIEW" },
      { id: "a3", status: "FOR_CORRECTION" },
      { id: "a4", status: "FOR_EXAMINATION" },
      { id: "a5", status: "EXAMINATION_COMPLETED" },
      { id: "a6", status: "FOR_INTERVIEW" },
      { id: "app-board-1", status: "FOR_SELECTION_BOARD" },
      { id: "app-board-2", status: "FOR_SELECTION_BOARD" },
      { id: "a7", status: "ACCEPTED", hasCadetRecord: false },
      { id: "a8", status: "ACCEPTED", hasCadetRecord: true },
      { id: "a9", status: "WAITLISTED" },
      { id: "a10", status: "REJECTED" },
    ],
    { "app-board-1": endorsedRecord },
  );

  assert.equal(counts.total, 12);
  assert.equal(counts.submitted, 1);
  assert.equal(counts.underReview, 1);
  assert.equal(counts.forCorrection, 1);
  assert.equal(counts.forExamination, 1);
  assert.equal(counts.examinationCompleted, 1);
  assert.equal(counts.forInterview, 1);
  assert.equal(counts.forSelectionBoard, 2);
  assert.equal(counts.awaitingCommandApproval, 1);
  assert.equal(counts.accepted, 2);
  assert.equal(counts.acceptedAwaitingRegistration, 1);
  assert.equal(counts.registeredCadets, 1);
  assert.equal(counts.waitlisted, 1);
  assert.equal(counts.rejected, 1);
});

test("Phase 6E: OPAA Admissions & Cadet Roster PDF/Excel exporters produce valid safe files", () => {
  const payload = {
    title: "OPAA Admissions & Cadet Report",
    generatedAt: "2026-06-15T12:00:00.000Z",
    generatedBy: "OPAA Director",
    sections: [
      {
        heading: "Admissions Summary",
        rows: [
          { label: "=HYPERLINK(\"http://evil\")", value: 12 },
          { label: "Registered Cadets", value: "+CMD|'/C calc'!A0" },
        ],
      },
    ],
  };

  const pdf = buildCommandPdfReport(payload);
  assert.equal(pdf.subarray(0, 8).toString("utf8"), "%PDF-1.4");
  assert.ok(pdf.toString("utf8").includes("%%EOF"));

  const excel = buildCommandExcelReport(payload).toString("utf8");
  assert.ok(excel.includes("<?xml"));
  // Verify formula injection neutralization (leading single quote on dangerous formula cells)
  assert.ok(excel.includes("'=HYPERLINK") || !excel.includes(">="));
  assert.ok(excel.includes("'+CMD") || !excel.includes(">+CMD"));
});
