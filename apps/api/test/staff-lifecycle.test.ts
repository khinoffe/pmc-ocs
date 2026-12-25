import assert from "node:assert/strict";
import test from "node:test";
import * as sharedLifecycle from "../../../packages/shared/src/staff-lifecycle";
import {
  canApproveAppointment,
  canInitiateAppointment,
  OFFICIAL_POSITIONS,
  resolveEffectivePermissions,
  type AuthorizationSubject,
  type OicDelegation,
} from "../src/auth/security/institutional-rbac";
import {
  APPOINTMENT_CLASSIFICATIONS,
  APPOINTMENT_STATUSES,
  canGenerateInvitationForAppointment,
  evaluateExistingAccountLinking,
  generateSecureInvitationToken,
  getDefaultRoleForPosition,
  hasDuplicateActiveAppointment,
  hashInvitationToken,
  isPersonnelRestrictedStatus,
  isSensitivePersonnelStatusChange,
  isValidGmailAddress,
  mapLifecycleStatusToDbStatus,
  maskEmailAddress,
  mergePermissionsForReappointment,
  normalizeLegacyAppointmentStatus,
  parseStaffAppointmentRecords,
  PERSONNEL_LIFECYCLE_STATUSES,
  POSITION_TO_DEFAULT_ROLE,
  validateInvitationForOnboarding,
  validatePositionOfficeCompatibility,
  type StaffAppointmentRecord,
} from "../src/auth/security/staff-lifecycle";
import {
  isTransientDeliveryError,
  MailDeliveryCoordinator,
} from "../src/mail/email-delivery";

function makeSubject(overrides: Partial<AuthorizationSubject> = {}): AuthorizationSubject {
  return {
    userId: "user-1",
    status: "ACTIVE",
    roles: [],
    rolePermissions: [],
    positionCode: null,
    officeCode: null,
    oicDelegation: null,
    isCadet: false,
    isApplicant: false,
    isGraduate: false,
    permissionOverride: null,
    ...overrides,
  };
}

function makeActiveOic(delegateUserId: string): OicDelegation {
  return {
    id: "oic-1",
    delegateUserId,
    delegateDisplayName: "Deputy Commandant",
    delegatePositionCode: "DEPUTY_SCHOOL_COMMANDANT",
    designatedByUserId: "cmdt-1",
    designatedByName: "School Commandant",
    reason: "Commandant on official travel",
    startsAt: new Date(Date.now() - 60_000).toISOString(),
    expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
    revokedAt: null,
    revokedByUserId: null,
  };
}

function makeAppointment(overrides: Partial<StaffAppointmentRecord> = {}): StaffAppointmentRecord {
  const now = new Date().toISOString();
  return {
    id: "appt-1",
    recipientEmail: "candidate.instructor@gmail.com",
    recipientFullName: "Juan Dela Cruz",
    targetUserId: null,
    proposedPositionCode: "SENIOR_INSTRUCTOR",
    proposedOfficeCode: "OTAA",
    appointmentClassification: "INITIAL",
    proposedRoleKey: "INSTRUCTOR",
    proposedPermissions: ["academics.read", "academics.teach"],
    justification: "Experienced naval tactics instructor appointed to OTAA.",
    remarks: null,
    status: "PENDING_APPROVAL",
    initiatedByUserId: "cmd-1",
    initiatedByName: "Col. Santos",
    initiatedByPosition: "School Chief of Staff",
    approvedByUserId: null,
    approvedByName: null,
    approvedAt: null,
    approvalRemarks: null,
    rejectedByUserId: null,
    rejectedByName: null,
    rejectedAt: null,
    rejectionReason: null,
    revokedByUserId: null,
    revokedByName: null,
    revokedAt: null,
    revocationReason: null,
    cancelledByUserId: null,
    cancelledByName: null,
    cancelledAt: null,
    cancellationReason: null,
    invitationId: null,
    invitationSentAt: null,
    invitationExpiresAt: null,
    invitationAcceptedAt: null,
    emailVerifiedAt: null,
    accountLinkedAt: null,
    activatedAt: null,
    previousAppointmentId: null,
    deliveryStatus: "NOT_SENT",
    deliveryAttempts: 0,
    lastDeliveryError: null,
    lastDeliveryAt: null,
    createdAt: now,
    updatedAt: now,
    history: [],
    ...overrides,
  };
}

test("Shared and API staff-lifecycle constants remain in strict parity across all 22 official positions", () => {
  assert.deepEqual([...APPOINTMENT_STATUSES], [...sharedLifecycle.APPOINTMENT_STATUSES]);
  assert.equal(APPOINTMENT_STATUSES.length, 12);

  assert.deepEqual([...APPOINTMENT_CLASSIFICATIONS], [...sharedLifecycle.APPOINTMENT_CLASSIFICATIONS]);
  assert.equal(APPOINTMENT_CLASSIFICATIONS.length, 5);

  assert.deepEqual([...PERSONNEL_LIFECYCLE_STATUSES], [...sharedLifecycle.PERSONNEL_LIFECYCLE_STATUSES]);
  assert.equal(PERSONNEL_LIFECYCLE_STATUSES.length, 7);

  assert.equal(OFFICIAL_POSITIONS.length, 22);
  for (const pos of OFFICIAL_POSITIONS) {
    assert.equal(
      POSITION_TO_DEFAULT_ROLE[pos.code],
      sharedLifecycle.POSITION_TO_DEFAULT_ROLE[pos.code],
      `Role mapping mismatch for ${pos.code}`,
    );
    assert.ok(getDefaultRoleForPosition(pos.code).length > 0);
  }
});

test("Group 1 — Appointment Initiation: strictly 4 School Command positions, Gmail validation, office compatibility, duplicate prevention", () => {
  // Only the 4 School Command positions can initiate appointments
  const commandInitiators = [
    "SCHOOL_COMMANDANT",
    "DEPUTY_SCHOOL_COMMANDANT",
    "SCHOOL_CHIEF_OF_STAFF",
    "COMMANDANT_OF_CADETS",
  ] as const;
  for (const pos of commandInitiators) {
    assert.equal(
      canInitiateAppointment(makeSubject({ positionCode: pos, officeCode: "COMMAND" })),
      true,
      `${pos} must be allowed to initiate staff appointments`,
    );
  }

  // Non-command positions (OPAA, OTAA, ODPA, cadets, applicants) cannot initiate appointments
  for (const nonCmd of [
    "DIRECTOR_PERSONNEL_ADMIN",
    "DEAN_TRAINING_ACADEMIC",
    "GUIDANCE_COUNSELOR",
    "HEAD_INSTRUCTOR",
    "SENIOR_ADMIN_OFFICER",
  ] as const) {
    assert.equal(
      canInitiateAppointment(makeSubject({ positionCode: nonCmd })),
      false,
      `${nonCmd} must NOT be allowed to initiate staff appointments`,
    );
  }

  // Gmail validation
  assert.equal(isValidGmailAddress("officer.name@gmail.com"), true);
  assert.equal(isValidGmailAddress("OFFICER+ocs@GoogleMail.com"), true);
  assert.equal(isValidGmailAddress("officer@yahoo.com"), false);
  assert.equal(isValidGmailAddress("not-an-email"), false);
  assert.equal(maskEmailAddress("juan.delacruz@gmail.com"), "ju******@gmail.com");

  // Position-office compatibility
  assert.equal(validatePositionOfficeCompatibility("HEAD_INSTRUCTOR", "OTAA").valid, true);
  assert.equal(validatePositionOfficeCompatibility("HEAD_INSTRUCTOR", "OPAA").valid, false);
  assert.equal(validatePositionOfficeCompatibility("GUIDANCE_COUNSELOR", "ODPA").valid, true);
  assert.equal(validatePositionOfficeCompatibility("GUIDANCE_COUNSELOR", "OTAA").valid, false);
  assert.equal(validatePositionOfficeCompatibility("INVENTED_POSITION", "OPAA").valid, false);

  // Duplicate active appointment prevention
  const existing = [
    makeAppointment({ id: "a1", recipientEmail: "staff.one@gmail.com", proposedPositionCode: "SENIOR_INSTRUCTOR", status: "PENDING_APPROVAL" }),
    makeAppointment({ id: "a2", recipientEmail: "staff.two@gmail.com", proposedPositionCode: "SENIOR_INSTRUCTOR", status: "REJECTED" }),
  ];
  assert.ok(hasDuplicateActiveAppointment(existing, "STAFF.ONE@gmail.com", "SENIOR_INSTRUCTOR"));
  assert.equal(hasDuplicateActiveAppointment(existing, "staff.one@gmail.com", "HEAD_INSTRUCTOR"), null);
  assert.equal(hasDuplicateActiveAppointment(existing, "staff.two@gmail.com", "SENIOR_INSTRUCTOR"), null);
  assert.equal(hasDuplicateActiveAppointment(existing, "staff.one@gmail.com", "SENIOR_INSTRUCTOR", "a1"), null);
});

test("Group 2 — School Commandant Approval: Commandant & active OIC only; invitation blocked before approval", () => {
  // Commandant approves
  assert.equal(
    canApproveAppointment(makeSubject({ positionCode: "SCHOOL_COMMANDANT", officeCode: "COMMAND" })),
    true,
  );
  // Active OIC Deputy approves
  assert.equal(
    canApproveAppointment(
      makeSubject({
        userId: "deputy-1",
        positionCode: "DEPUTY_SCHOOL_COMMANDANT",
        officeCode: "COMMAND",
        oicDelegation: makeActiveOic("deputy-1"),
      }),
    ),
    true,
  );
  // Deputy WITHOUT active OIC, Chief of Staff, Commandant of Cadets cannot approve
  assert.equal(
    canApproveAppointment(
      makeSubject({ positionCode: "DEPUTY_SCHOOL_COMMANDANT", officeCode: "COMMAND", oicDelegation: null }),
    ),
    false,
  );
  assert.equal(
    canApproveAppointment(makeSubject({ positionCode: "SCHOOL_CHIEF_OF_STAFF", officeCode: "COMMAND" })),
    false,
  );
  assert.equal(
    canApproveAppointment(makeSubject({ positionCode: "COMMANDANT_OF_CADETS", officeCode: "COMMAND" })),
    false,
  );

  // Invitation generation blocked until Commandant approval
  assert.equal(
    canGenerateInvitationForAppointment({ status: "DRAFT", approvedAt: null, approvedByUserId: null }).allowed,
    false,
  );
  assert.equal(
    canGenerateInvitationForAppointment({ status: "PENDING_APPROVAL", approvedAt: null, approvedByUserId: null }).allowed,
    false,
  );
  assert.equal(
    canGenerateInvitationForAppointment({ status: "REJECTED", approvedAt: null, approvedByUserId: null }).allowed,
    false,
  );
  // Even if status says APPROVED, missing approver metadata is blocked
  assert.equal(
    canGenerateInvitationForAppointment({ status: "APPROVED", approvedAt: null, approvedByUserId: null }).allowed,
    false,
  );
  // Approved with Commandant metadata is allowed
  assert.equal(
    canGenerateInvitationForAppointment({
      status: "APPROVED",
      approvedAt: new Date().toISOString(),
      approvedByUserId: "cmdt-1",
    }).allowed,
    true,
  );
  // Resend allowed only when allowResend=true for INVITATION_SENT or EXPIRED
  assert.equal(
    canGenerateInvitationForAppointment(
      { status: "INVITATION_SENT", approvedAt: new Date().toISOString(), approvedByUserId: "cmdt-1" },
      false,
    ).allowed,
    false,
  );
  assert.equal(
    canGenerateInvitationForAppointment(
      { status: "INVITATION_SENT", approvedAt: new Date().toISOString(), approvedByUserId: "cmdt-1" },
      true,
    ).allowed,
    true,
  );
  assert.equal(
    canGenerateInvitationForAppointment(
      { status: "EXPIRED", approvedAt: new Date().toISOString(), approvedByUserId: "cmdt-1" },
      true,
    ).allowed,
    true,
  );
});

test("Group 3 — Invitation Tokens: cryptographic randomness, SHA-256 hashing, expiry, revocation, single-use, email mismatch", () => {
  const first = generateSecureInvitationToken(48);
  const second = generateSecureInvitationToken(48);
  assert.notEqual(first.rawToken, second.rawToken);
  assert.ok(first.rawToken.length >= 60);
  assert.equal(first.tokenHash, hashInvitationToken(first.rawToken));
  assert.equal(first.tokenHash.length, 64);
  assert.equal(first.expiryHours, 48);

  const now = new Date("2026-12-25T12:00:00Z");
  const future = new Date("2026-12-27T12:00:00Z");
  const past = new Date("2026-12-24T12:00:00Z");
  const approvedAppt = makeAppointment({
    status: "INVITATION_SENT",
    recipientEmail: "appointed.officer@gmail.com",
    approvedAt: "2026-12-25T10:00:00Z",
    approvedByUserId: "cmdt-1",
  });

  // Valid
  assert.equal(
    validateInvitationForOnboarding({
      invitation: { id: "inv-1", email: "appointed.officer@gmail.com", expiresAt: future, acceptedAt: null, revokedAt: null },
      appointment: approvedAppt,
      confirmedEmail: "APPOINTED.OFFICER@gmail.com",
      now,
    }).valid,
    true,
  );

  // Invalid / missing token
  assert.equal(validateInvitationForOnboarding({ invitation: null, now }).code, "INVALID");

  // Expired token
  assert.equal(
    validateInvitationForOnboarding({
      invitation: { id: "inv-1", email: "appointed.officer@gmail.com", expiresAt: past, acceptedAt: null, revokedAt: null },
      appointment: approvedAppt,
      now,
    }).code,
    "EXPIRED",
  );

  // Revoked token
  assert.equal(
    validateInvitationForOnboarding({
      invitation: { id: "inv-1", email: "appointed.officer@gmail.com", expiresAt: future, acceptedAt: null, revokedAt: past },
      appointment: approvedAppt,
      now,
    }).code,
    "REVOKED",
  );

  // Already consumed (single-use)
  assert.equal(
    validateInvitationForOnboarding({
      invitation: { id: "inv-1", email: "appointed.officer@gmail.com", expiresAt: future, acceptedAt: past, revokedAt: null },
      appointment: approvedAppt,
      now,
    }).code,
    "CONSUMED",
  );

  // Email mismatch
  assert.equal(
    validateInvitationForOnboarding({
      invitation: { id: "inv-1", email: "appointed.officer@gmail.com", expiresAt: future, acceptedAt: null, revokedAt: null },
      appointment: approvedAppt,
      confirmedEmail: "intruder@gmail.com",
      now,
    }).code,
    "EMAIL_MISMATCH",
  );

  // Revoked appointment blocks onboarding even if token row wasn't updated yet
  assert.equal(
    validateInvitationForOnboarding({
      invitation: { id: "inv-1", email: "appointed.officer@gmail.com", expiresAt: future, acceptedAt: null, revokedAt: null },
      appointment: { ...approvedAppt, status: "REVOKED" },
      now,
    }).code,
    "REVOKED",
  );
});

test("Group 4 — Onboarding & Existing Account Linking: prevents account takeover and enforces password/session verification", () => {
  // New account creation succeeds when no existing account
  assert.equal(
    evaluateExistingAccountLinking({
      appointmentEmail: "new.staff@gmail.com",
      existingAccount: null,
      mode: "CREATE_ACCOUNT",
      existingPasswordVerified: false,
    }).allowed,
    true,
  );

  // New account creation blocked if account already exists for that Gmail
  assert.equal(
    evaluateExistingAccountLinking({
      appointmentEmail: "existing.staff@gmail.com",
      existingAccount: { id: "u-1", email: "existing.staff@gmail.com", status: "ACTIVE" },
      mode: "CREATE_ACCOUNT",
      existingPasswordVerified: false,
    }).allowed,
    false,
  );

  // Existing account linking BLOCKED without password verification or matching authenticated session (anti-takeover)
  assert.equal(
    evaluateExistingAccountLinking({
      appointmentEmail: "existing.staff@gmail.com",
      existingAccount: { id: "u-1", email: "existing.staff@gmail.com", status: "ACTIVE" },
      mode: "LINK_EXISTING",
      existingPasswordVerified: false,
      authenticatedUserId: "other-user",
    }).allowed,
    false,
  );

  // Existing account linking SUCCEEDS with verified password
  assert.equal(
    evaluateExistingAccountLinking({
      appointmentEmail: "existing.staff@gmail.com",
      existingAccount: { id: "u-1", email: "existing.staff@gmail.com", status: "ACTIVE" },
      mode: "LINK_EXISTING",
      existingPasswordVerified: true,
    }).allowed,
    true,
  );

  // Existing account linking BLOCKED if email doesn't match appointment email
  assert.equal(
    evaluateExistingAccountLinking({
      appointmentEmail: "existing.staff@gmail.com",
      existingAccount: { id: "u-1", email: "someone.else@gmail.com", status: "ACTIVE" },
      mode: "LINK_EXISTING",
      existingPasswordVerified: true,
    }).allowed,
    false,
  );

  // Existing account linking BLOCKED if existing account is suspended/inactive
  assert.equal(
    evaluateExistingAccountLinking({
      appointmentEmail: "existing.staff@gmail.com",
      existingAccount: { id: "u-1", email: "existing.staff@gmail.com", status: "SUSPENDED" },
      mode: "LINK_EXISTING",
      existingPasswordVerified: true,
    }).allowed,
    false,
  );
});

test("Group 5 — Personnel Lifecycle & Reappointment: sensitive change reasons, immediate restriction, and revoked permissions preserved", () => {
  // Sensitive statuses require documented reason
  assert.equal(isSensitivePersonnelStatusChange("ACTIVE", "SUSPENDED"), true);
  assert.equal(isSensitivePersonnelStatusChange("ACTIVE", "REVOKED"), true);
  assert.equal(isSensitivePersonnelStatusChange("ACTIVE", "RESIGNED"), true);
  assert.equal(isSensitivePersonnelStatusChange("ACTIVE", "RETIRED"), true);
  assert.equal(isSensitivePersonnelStatusChange("ACTIVE", "INACTIVE"), true);
  assert.equal(isSensitivePersonnelStatusChange("ACTIVE", "ON_LEAVE"), false);
  assert.equal(isSensitivePersonnelStatusChange("SUSPENDED", "ACTIVE"), false);

  // Non-ACTIVE personnel statuses immediately trigger restricted state
  assert.equal(isPersonnelRestrictedStatus("ACTIVE"), false);
  for (const restricted of ["INACTIVE", "SUSPENDED", "ON_LEAVE", "RESIGNED", "RETIRED", "REVOKED"] as const) {
    assert.equal(isPersonnelRestrictedStatus(restricted), true);
  }

  // DB enum mapping preserves no-deletion lifecycle
  assert.equal(mapLifecycleStatusToDbStatus("ACTIVE"), "ACTIVE");
  assert.equal(mapLifecycleStatusToDbStatus("SUSPENDED"), "SUSPENDED");
  assert.equal(mapLifecycleStatusToDbStatus("ON_LEAVE"), "INACTIVE");
  assert.equal(mapLifecycleStatusToDbStatus("RESIGNED"), "DISCHARGED");
  assert.equal(mapLifecycleStatusToDbStatus("RETIRED"), "DISCHARGED");
  assert.equal(mapLifecycleStatusToDbStatus("REVOKED"), "DISCHARGED");

  // Reappointment NEVER silently restores previously revoked/denied permissions
  const merged = mergePermissionsForReappointment(
    {
      userId: "u-1",
      grantedPermissions: ["academics.read"],
      deniedPermissions: ["discipline.cases.decide", "academics.curriculum.approve"],
    },
    ["academics.read", "academics.teach", "academics.curriculum.approve", "discipline.cases.decide"],
  );
  assert.deepEqual(merged.deniedPermissions, ["academics.curriculum.approve", "discipline.cases.decide"]);
  assert.deepEqual(merged.grantedPermissions, ["academics.read", "academics.teach"]);
  assert.deepEqual(merged.preservedRevocations, ["academics.curriculum.approve", "discipline.cases.decide"]);

  // Verify RBAC engine still denies those revoked permissions
  const effective = new Set(
    resolveEffectivePermissions(
      makeSubject({
        positionCode: "DEAN_TRAINING_ACADEMIC",
        officeCode: "OTAA",
        permissionOverride: {
          grantedPermissions: merged.grantedPermissions,
          deniedPermissions: merged.deniedPermissions,
        },
      }),
    ),
  );
  assert.equal(effective.has("academics.curriculum.approve"), false);
  assert.equal(effective.has("discipline.cases.decide"), false);

  // Legacy Stage 4 PENDING_COMMANDANT record migrates cleanly to PENDING_APPROVAL
  assert.equal(normalizeLegacyAppointmentStatus("PENDING_COMMANDANT"), "PENDING_APPROVAL");
  const parsed = parseStaffAppointmentRecords([
    {
      id: "legacy-1",
      targetUserId: "u-9",
      targetDisplayName: "Legacy Nominee",
      proposedPositionCode: "HEAD_INSTRUCTOR",
      proposedOfficeCode: "OTAA",
      rationale: "Migrated from Stage 4",
      requestedByUserId: "cmd-1",
      requestedByName: "Cmdt",
      requestedByPosition: "School Commandant",
      status: "PENDING_COMMANDANT",
      createdAt: "2026-12-20T00:00:00Z",
    },
  ]);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0]!.status, "PENDING_APPROVAL");
  assert.equal(parsed[0]!.recipientFullName, "Legacy Nominee");
});

test("Group 6 — Email Delivery Queue, Bounded Retry, Duplicate-Send Suppression & Truthful Status", async () => {
  // Transient vs permanent error classification
  assert.equal(isTransientDeliveryError(new Error("Gmail API message delivery failed (429 rateLimitExceeded)")), true);
  assert.equal(isTransientDeliveryError(new Error("Gmail API message delivery failed (503 backendError)")), true);
  assert.equal(isTransientDeliveryError(new Error("fetch failed: ETIMEDOUT")), true);
  assert.equal(isTransientDeliveryError(new Error("Gmail API message delivery failed (403 insufficientPermissions)")), false);
  assert.equal(isTransientDeliveryError(new Error("Gmail OAuth token refresh failed (401)")), false);

  const coordinator = new MailDeliveryCoordinator({
    maxAttempts: 3,
    baseDelayMs: 1,
    dedupWindowMs: 60_000,
  });

  // Unconfigured Gmail reports DEVELOPMENT_PREVIEW truthfully (never ACCEPTED_BY_GMAIL)
  const devResult = await coordinator.execute({
    isConfigured: false,
    deliver: async () => {
      throw new Error("should not be called");
    },
  });
  assert.equal(devResult.status, "DEVELOPMENT_PREVIEW");
  assert.equal(devResult.attempts, 0);

  // Transient error retries and succeeds on 3rd attempt
  let transientCalls = 0;
  const retryResult = await coordinator.execute({
    dedupKey: "appt-retry-1",
    isConfigured: true,
    deliver: async () => {
      transientCalls += 1;
      if (transientCalls < 3) {
        throw new Error("Gmail API message delivery failed (503 backendError)");
      }
    },
  });
  assert.equal(retryResult.status, "ACCEPTED_BY_GMAIL");
  assert.equal(retryResult.attempts, 3);

  // Duplicate send within cooldown is suppressed
  const dupResult = await coordinator.execute({
    dedupKey: "appt-retry-1",
    isConfigured: true,
    deliver: async () => {
      throw new Error("should not fire duplicate send");
    },
  });
  assert.equal(dupResult.status, "DUPLICATE_SUPPRESSED");
  assert.equal(dupResult.attempts, 0);

  // Permanent error does NOT retry endlessly
  let permanentCalls = 0;
  const failResult = await coordinator.execute({
    dedupKey: "appt-perm-fail-1",
    isConfigured: true,
    deliver: async () => {
      permanentCalls += 1;
      throw new Error("Gmail API message delivery failed (403 forbidden)");
    },
  });
  assert.equal(failResult.status, "FAILED");
  assert.equal(failResult.attempts, 1);
  assert.equal(permanentCalls, 1);
});
