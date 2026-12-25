import test from "node:test";
import assert from "node:assert/strict";
import {
  OFFICIAL_POSITIONS as SHARED_POSITIONS,
  DASHBOARD_IDS as SHARED_DASHBOARDS,
} from "../../../packages/shared/src/institutional";
import {
  assertCadetRecordIsolation,
  canAccessConfidentialDiscipline,
  canApproveAppointment,
  canDesignateOic,
  canInitiateAppointment,
  canInitiateDirective,
  canModifyCurriculum,
  COMMAND_POSITION_CODES,
  DASHBOARD_IDS,
  evaluateGuardRequirements,
  getApplicantStageCapabilities,
  isOfficialPositionCode,
  OFFICIAL_POSITIONS,
  resolveAuthorizedDashboards,
  resolveDefaultDashboard,
  type AuthorizationSubject,
  type OicDelegation,
} from "../src/auth/security/institutional-rbac";
import {
  buildCommandExcelReport,
  buildCommandPdfReport,
} from "../src/command/report-export";

const activeOicForDeputy = (now: Date): OicDelegation => ({
  id: "oic-1",
  delegateUserId: "u-deputy",
  delegateDisplayName: "COL Reyes",
  delegatePositionCode: "DEPUTY_SCHOOL_COMMANDANT",
  designatedByUserId: "u-cmdt",
  designatedByName: "BGEN Santos",
  reason: "Official absence of School Commandant",
  startsAt: new Date(now.getTime() - 60_000).toISOString(),
  expiresAt: new Date(now.getTime() + 3_600_000).toISOString(),
  revokedAt: null,
});

test("defines exact 22 official positions (4 Command, 6 OPAA, 6 OTAA, 6 ODPA) with strict API/shared parity", () => {
  assert.equal(OFFICIAL_POSITIONS.length, 22);
  assert.equal(OFFICIAL_POSITIONS.filter((p) => p.officeCode === "COMMAND").length, 4);
  assert.equal(OFFICIAL_POSITIONS.filter((p) => p.officeCode === "OPAA").length, 6);
  assert.equal(OFFICIAL_POSITIONS.filter((p) => p.officeCode === "OTAA").length, 6);
  assert.equal(OFFICIAL_POSITIONS.filter((p) => p.officeCode === "ODPA").length, 6);
  assert.deepEqual(
    OFFICIAL_POSITIONS.map((p) => p.code),
    SHARED_POSITIONS.map((p) => p.code),
  );
  assert.equal(isOfficialPositionCode("SCHOOL_COMMANDANT"), true);
  assert.equal(isOfficialPositionCode("JUNIOR_DISCIPLINARIAN"), true);
  assert.equal(isOfficialPositionCode("UNOFFICIAL_ASSISTANT"), false);
});

test("defines exact 7 standardized dashboards with strict API/shared parity (Staff/Faculty is not an 8th dashboard)", () => {
  assert.deepEqual([...DASHBOARD_IDS], ["command", "opaa", "otaa", "odpa", "applicant", "cadet", "graduate"]);
  assert.deepEqual([...DASHBOARD_IDS], [...SHARED_DASHBOARDS]);
});

test("all 4 Command positions can initiate directives/appointments, while ONLY School Commandant approves appointments", () => {
  for (const pos of COMMAND_POSITION_CODES) {
    const subject: AuthorizationSubject = {
      userId: `u-${pos}`,
      status: "ACTIVE",
      roles: ["OCS_SUPERINTENDENT"],
      rolePermissions: [],
      positionCode: pos,
      officeCode: "COMMAND",
    };
    assert.equal(canInitiateDirective(subject), true);
    assert.equal(canInitiateAppointment(subject), true);

    if (pos === "SCHOOL_COMMANDANT") {
      assert.equal(canApproveAppointment(subject), true);
      assert.equal(canDesignateOic(subject), true);
      assert.deepEqual(resolveAuthorizedDashboards(subject), ["command", "opaa", "otaa", "odpa"]);
    } else {
      assert.equal(canApproveAppointment(subject), false);
      assert.equal(canDesignateOic(subject), false);
    }
  }
});

test("delegated OIC authority grants acting Commandant approval to Deputy ONLY while active and non-revoked", () => {
  const now = new Date();
  const deputyBase: AuthorizationSubject = {
    userId: "u-deputy",
    status: "ACTIVE",
    roles: ["OCS_SUPERINTENDENT"],
    rolePermissions: [],
    positionCode: "DEPUTY_SCHOOL_COMMANDANT",
    officeCode: "COMMAND",
  };

  assert.equal(canApproveAppointment(deputyBase, now), false);

  const activeDeputy: AuthorizationSubject = { ...deputyBase, oicDelegation: activeOicForDeputy(now) };
  assert.equal(canApproveAppointment(activeDeputy, now), true);
  assert.deepEqual(resolveAuthorizedDashboards(activeDeputy, now), ["command", "opaa", "otaa", "odpa"]);
  assert.equal(canDesignateOic(activeDeputy), false);

  const expiredDeputy: AuthorizationSubject = {
    ...deputyBase,
    oicDelegation: { ...activeOicForDeputy(now), expiresAt: new Date(now.getTime() - 1_000).toISOString() },
  };
  assert.equal(canApproveAppointment(expiredDeputy, now), false);

  const revokedDeputy: AuthorizationSubject = {
    ...deputyBase,
    oicDelegation: { ...activeOicForDeputy(now), revokedAt: new Date(now.getTime() - 500).toISOString() },
  };
  assert.equal(canApproveAppointment(revokedDeputy, now), false);
});

test("OTAA staff cannot modify official curriculum definitions without authorized approval", () => {
  const instructor: AuthorizationSubject = {
    userId: "u-inst",
    status: "ACTIVE",
    roles: ["INSTRUCTOR"],
    rolePermissions: ["training.manage", "grades.manage", "attendance.manage"],
    positionCode: "SENIOR_INSTRUCTOR",
    officeCode: "OTAA",
  };
  assert.equal(resolveDefaultDashboard(instructor), "otaa");
  assert.equal(canModifyCurriculum(instructor), false);
  assert.equal(evaluateGuardRequirements(instructor, { permissions: ["training.manage"], requireCurriculumApproval: true }).allowed, false);

  const dean: AuthorizationSubject = { ...instructor, userId: "u-dean", positionCode: "DEAN_TRAINING_ACADEMIC" };
  assert.equal(canModifyCurriculum(dean), true);
  assert.equal(evaluateGuardRequirements(dean, { permissions: ["training.manage"], requireCurriculumApproval: true }).allowed, true);

  const delegatedInstructor: AuthorizationSubject = {
    ...instructor,
    permissionOverride: { grantedPermissions: [], deniedPermissions: [], curriculumApprovalAccess: true },
  };
  assert.equal(canModifyCurriculum(delegatedInstructor), true);
});

test("ODPA confidential evidence and cross-office direct URLs enforce individual permission controls and revocations", () => {
  const juniorDisc: AuthorizationSubject = {
    userId: "u-disc",
    status: "ACTIVE",
    roles: ["DISCIPLINARY_OFFICER"],
    rolePermissions: ["discipline.read", "discipline.investigate"],
    positionCode: "JUNIOR_DISCIPLINARIAN",
    officeCode: "ODPA",
  };
  assert.equal(canAccessConfidentialDiscipline(juniorDisc), false);
  assert.equal(evaluateGuardRequirements(juniorDisc, { permissions: ["discipline.read"], requireConfidentialDiscipline: true }).allowed, false);
  assert.equal(evaluateGuardRequirements(juniorDisc, { dashboard: "opaa" }).allowed, false);
  assert.equal(evaluateGuardRequirements(juniorDisc, { dashboard: "command" }).allowed, false);
  assert.equal(evaluateGuardRequirements(juniorDisc, { dashboard: "odpa" }).allowed, true);

  const clearedDisc: AuthorizationSubject = {
    ...juniorDisc,
    permissionOverride: { grantedPermissions: [], deniedPermissions: [], confidentialDisciplineAccess: true },
  };
  assert.equal(canAccessConfidentialDiscipline(clearedDisc), true);

  const revokedCounselor: AuthorizationSubject = {
    userId: "u-gc",
    status: "ACTIVE",
    roles: ["DISCIPLINARY_OFFICER"],
    rolePermissions: ["discipline.read"],
    positionCode: "GUIDANCE_COUNSELOR",
    officeCode: "ODPA",
    permissionOverride: { grantedPermissions: [], deniedPermissions: ["discipline.confidential.read"], confidentialDisciplineAccess: false },
  };
  assert.equal(canAccessConfidentialDiscipline(revokedCounselor), false);
});

test("Applicant stage filtering shows only stage-relevant admission functions", () => {
  const draft = getApplicantStageCapabilities("DRAFT");
  assert.equal(draft.showApplicationForm, true);
  assert.equal(draft.showEntranceExam, false);
  assert.equal(draft.showExamResults, false);
  assert.equal(draft.showMicrophoneCheck, false);
  assert.equal(draft.showFinalApplication, false);

  const exam = getApplicantStageCapabilities("FOR_EXAMINATION");
  assert.equal(exam.showEntranceExam, true);
  assert.equal(exam.showMicrophoneCheck, true);
  assert.equal(exam.showFinalApplication, false);

  const passed = getApplicantStageCapabilities("PASSED");
  assert.equal(passed.showExamResults, true);
  assert.equal(passed.showFinalApplication, true);
});

test("Cadet isolation blocks other cadets and Graduate dashboard requires verified graduation (staff never auto-qualify)", () => {
  const cadet: AuthorizationSubject = {
    userId: "u-cadet-1",
    status: "ACTIVE",
    roles: ["OFFICER_CANDIDATE"],
    rolePermissions: [],
    isCadet: true,
    isGraduate: false,
  };
  assert.equal(resolveDefaultDashboard(cadet), "cadet");
  assert.equal(assertCadetRecordIsolation("u-cadet-1", "u-cadet-1", cadet).allowed, true);
  assert.equal(assertCadetRecordIsolation("u-cadet-1", "u-cadet-2", cadet).allowed, false);
  assert.equal(evaluateGuardRequirements(cadet, { dashboard: "graduate", requireVerifiedGraduate: true }).allowed, false);

  const nonGradStaff: AuthorizationSubject = {
    userId: "u-staff-1",
    status: "ACTIVE",
    roles: ["INSTRUCTOR"],
    rolePermissions: ["training.manage"],
    positionCode: "HEAD_INSTRUCTOR",
    officeCode: "OTAA",
    isGraduate: false,
  };
  assert.equal(resolveAuthorizedDashboards(nonGradStaff).includes("graduate"), false);
  assert.equal(evaluateGuardRequirements(nonGradStaff, { dashboard: "graduate", requireVerifiedGraduate: true }).allowed, false);

  const graduate: AuthorizationSubject = {
    userId: "u-grad-1",
    status: "ACTIVE",
    roles: ["OFFICER_CANDIDATE"],
    rolePermissions: [],
    isCadet: false,
    isGraduate: true,
  };
  assert.equal(resolveDefaultDashboard(graduate), "graduate");
  assert.equal(evaluateGuardRequirements(graduate, { dashboard: "graduate", requireVerifiedGraduate: true }).allowed, true);
});

test("Command PDF 1.4 and Excel SpreadsheetML exporters output valid files with formula-injection neutralization", () => {
  const payload = {
    title: "School Command Institutional Status Report",
    generatedAt: "2026-12-25T00:00:00.000Z",
    generatedBy: "BGEN Santos (School Commandant)",
    sections: [
      {
        heading: "Admissions (OPAA)",
        rows: [
          { label: "Submitted", value: 12 },
          { label: '=HYPERLINK("http://evil","Injected")', value: 1 },
        ],
      },
    ],
  };

  const pdfText = buildCommandPdfReport(payload).toString("utf8");
  assert.equal(pdfText.startsWith("%PDF-1.4\n"), true);
  assert.equal(pdfText.includes("PMC | OFFICER CANDIDATE SCHOOL"), true);
  assert.equal(pdfText.trimEnd().endsWith("%%EOF"), true);

  const xmlText = buildCommandExcelReport(payload).toString("utf8");
  assert.equal(xmlText.includes("<Workbook"), true);
  assert.equal(xmlText.includes('ss:Type="Number">12<'), true);
  assert.equal(xmlText.includes("&apos;=HYPERLINK") || xmlText.includes("'=HYPERLINK"), true);
  assert.equal(xmlText.includes(">="), false);
});
