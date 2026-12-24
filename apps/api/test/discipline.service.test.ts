import test from "node:test";
import assert from "node:assert/strict";
import { ForbiddenException } from "@nestjs/common";
import { DisciplineService } from "../src/discipline/discipline.service";

function makeCase(overrides: Record<string, unknown> = {}) {
  return {
    id: "case-1",
    caseNumber: "ODPA-2026-TEST0001",
    subjectId: "subject-1",
    reporterId: "reporter-1",
    assignedToId: "investigator-1",
    subjectType: "CADET",
    severity: "MINOR",
    category: "Conduct",
    description: "Test incident description",
    incidentAt: new Date("2026-12-01T00:00:00.000Z"),
    status: "INVESTIGATION",
    decisionOutcome: null,
    decisionRationale: null,
    decidedById: null,
    decidedAt: null,
    resolvedAt: null,
    closedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    subject: { id: "subject-1", robloxUsername: "CadetOne", displayName: "Cadet One" },
    reporter: { id: "reporter-1", robloxUsername: "ReporterOne", displayName: "Reporter One" },
    assignee: { id: "investigator-1", robloxUsername: "Investigator", displayName: "Investigator" },
    events: [{ id: "event-1", action: "INVESTIGATION_NOTE_ADDED", notes: "Confidential internal note" }],
    evidence: [{ id: "evidence-1", label: "Private attachment", storageKey: "private/key" }],
    decision: null,
    appeals: [],
    ...overrides,
  };
}

function makeService(options: { permissions?: string[]; record?: Record<string, unknown> } = {}) {
  const record = makeCase(options.record);
  const calls: Array<{ model: string; args: any }> = [];
  const prisma: any = {
    userRole: {
      findMany: async () => [{
        role: { permissions: (options.permissions ?? []).map((key) => ({ permission: { key } })) },
      }],
    },
    disciplineCase: {
      findUnique: async () => record,
      findMany: async (args: any) => { calls.push({ model: "disciplineCase.findMany", args }); return []; },
      update: async (args: any) => { calls.push({ model: "disciplineCase.update", args }); return { id: "case-1", ...args.data }; },
    },
    disciplineEvidence: {
      create: async (args: any) => { calls.push({ model: "disciplineEvidence.create", args }); return { id: "evidence-2", ...args.data, content: undefined }; },
      findFirst: async (args: any) => { calls.push({ model: "disciplineEvidence.findFirst", args }); return { id: "evidence-1", label: "Private attachment.pdf", mimeType: "application/pdf", sizeBytes: 12, content: Buffer.from("%PDF-private") }; },
    },
    disciplineCaseEvent: {
      create: async (args: any) => { calls.push({ model: "disciplineCaseEvent.create", args }); return args.data; },
    },
    disciplineDecision: {
      create: async (args: any) => { calls.push({ model: "disciplineDecision.create", args }); return { id: "decision-1", ...args.data }; },
    },
    disciplineAppeal: {
      findUnique: async () => ({ id: "appeal-1", caseId: "case-1", submittedById: "subject-1", status: "SUBMITTED", case: record }),
      create: async (args: any) => { calls.push({ model: "disciplineAppeal.create", args }); return { id: "appeal-1", ...args.data }; },
      update: async (args: any) => { calls.push({ model: "disciplineAppeal.update", args }); return { id: "appeal-1", ...args.data }; },
    },
    auditEvent: {
      create: async (args: any) => { calls.push({ model: "auditEvent.create", args }); return args.data; },
    },
    $transaction: async (callback: (tx: any) => Promise<unknown>) => callback(prisma),
  };
  return { service: new DisciplineService(prisma), calls };
}

test("major and critical dismissals require School Command authority", async () => {
  const { service } = makeService({ permissions: ["discipline.assign"], record: makeCase({ severity: "MAJOR" }) });
  await assert.rejects(
    service.dismiss("case-1", "Evidence does not support the allegation.", "decision-maker"),
    (error: unknown) => error instanceof ForbiddenException,
  );
});

test("an assigned investigator cannot dismiss their own case", async () => {
  const { service } = makeService({ permissions: ["discipline.decide"] });
  await assert.rejects(
    service.dismiss("case-1", "Evidence does not support the allegation.", "investigator-1"),
    (error: unknown) => error instanceof ForbiddenException,
  );
});

test("authorized ODPA dismissal records a decision, status transition, and audit event", async () => {
  const { service, calls } = makeService({ permissions: ["discipline.assign", "discipline.decide"], record: { status: "FOR_DECISION" } });
  await service.dismiss("case-1", "Evidence does not support the allegation.", "odpa-decider");
  assert.ok(calls.some((call) => call.model === "disciplineDecision.create" && call.args.data.outcome === "DISMISSED"));
  assert.ok(calls.some((call) => call.model === "disciplineCase.update" && call.args.data.status === "DISMISSED"));
  assert.ok(calls.some((call) => call.model === "auditEvent.create" && call.args.data.action === "DISCIPLINE_CASE_DISMISSED"));
});

test("subject-facing case detail omits internal investigation and evidence records", async () => {
  const { service } = makeService({ record: makeCase({ status: "DECIDED", decidedAt: new Date() }) });
  const detail = await service.detail("case-1", "subject-1") as Record<string, unknown>;
  assert.equal("events" in detail, false);
  assert.equal("evidence" in detail, false);
  assert.equal("reporter" in detail, false);
  assert.equal("assignee" in detail, false);
});

test("only assigned investigators can upload bounded private evidence", async () => {
  const { service, calls } = makeService({ permissions: ["discipline.investigate"] });
  const file = { originalname: "evidence.pdf", mimetype: "application/pdf", size: 12, buffer: Buffer.from("%PDF-private") };
  const saved = await service.uploadEvidence("case-1", file, "Relevant document", "investigator-1");
  assert.equal(saved.id, "evidence-2");
  assert.ok(calls.some((call) => call.model === "disciplineEvidence.create" && Buffer.from(call.args.data.content).equals(file.buffer)));
  await assert.rejects(
    service.uploadEvidence("case-1", { ...file, size: 6 * 1024 * 1024 }, undefined, "investigator-1"),
    /5 MB or smaller/,
  );
  await assert.rejects(
    service.uploadEvidence("case-1", { ...file, buffer: Buffer.from("not-a-pdf") }, undefined, "investigator-1"),
    /valid PDF, JPEG, or PNG/,
  );
});

test("evidence download is denied to the case subject", async () => {
  const { service } = makeService();
  await assert.rejects(
    service.downloadEvidence("case-1", "evidence-1", "subject-1"),
    (error: unknown) => error instanceof ForbiddenException,
  );
});

test("assigned investigator can retrieve private evidence bytes", async () => {
  const { service } = makeService({ permissions: ["discipline.investigate"] });
  const evidence = await service.downloadEvidence("case-1", "evidence-1", "investigator-1");
  assert.equal(evidence.content.toString(), "%PDF-private");
});


test("only the assigned investigator can add investigation notes", async () => {
  const { service, calls } = makeService({ permissions: ["discipline.investigate"], record: makeCase({ status: "UNDER_REVIEW" }) });
  await service.addInvestigationNote("case-1", "Interview completed and recorded.", "investigator-1");
  assert.ok(calls.some((call) => call.model === "disciplineCase.update" && call.args.data.status === "INVESTIGATION"));
});

test("an assigned investigator cannot issue the case decision", async () => {
  const { service } = makeService({ permissions: ["discipline.assign", "discipline.decide"] });
  await assert.rejects(
    service.decide("case-1", { outcome: "Warning", rationale: "The finding is supported by the evidence." }, "investigator-1"),
    (error: unknown) => error instanceof ForbiddenException,
  );
});

test("a separate authorized officer can issue a decision after investigation", async () => {
  const { service, calls } = makeService({ permissions: ["discipline.assign", "discipline.decide"], record: { status: "FOR_DECISION" } });
  await service.decide("case-1", { outcome: "Written warning", rationale: "The finding is supported by the evidence." }, "odpa-decider");
  assert.ok(calls.some((call) => call.model === "disciplineDecision.create"));
  assert.ok(calls.some((call) => call.model === "auditEvent.create" && call.args.data.action === "DISCIPLINE_DECISION_ISSUED"));
});

test("only the subject may submit an appeal after a decision", async () => {
  const { service, calls } = makeService({ record: makeCase({ status: "DECIDED" }) });
  await service.appeal("case-1", "I request a review of the recorded decision.", "subject-1");
  assert.ok(calls.some((call) => call.model === "disciplineAppeal.create"));
  await assert.rejects(
    service.appeal("case-1", "I request a review of the recorded decision.", "reporter-1"),
    (error: unknown) => error instanceof ForbiddenException,
  );
});

test("appeal review rejects the original decision maker", async () => {
  const { service } = makeService({ permissions: ["discipline.appeal.review"], record: makeCase({ decidedById: "reviewer-1" }) });
  await assert.rejects(
    service.reviewAppeal("appeal-1", { status: "UPHELD", reviewNotes: "Independent review completed." }, "reviewer-1"),
    (error: unknown) => error instanceof ForbiddenException,
  );
});

test("appeal review by an independent officer records review and resolves the case", async () => {
  const { service, calls } = makeService({ permissions: ["discipline.appeal.review"] });
  await service.reviewAppeal("appeal-1", { status: "UPHELD", reviewNotes: "Independent review completed." }, "independent-reviewer");
  assert.ok(calls.some((call) => call.model === "disciplineAppeal.update" && call.args.data.reviewerId === "independent-reviewer"));
  assert.ok(calls.some((call) => call.model === "disciplineCase.update" && call.args.data.status === "RESOLVED"));
});

test("case closure requires an authorized closer and a resolved decision", async () => {
  const { service, calls } = makeService({ permissions: ["discipline.assign", "discipline.close"], record: makeCase({ status: "RESOLVED" }) });
  await service.close("case-1", "Required actions have been completed.", "closer");
  assert.ok(calls.some((call) => call.model === "disciplineCase.update" && call.args.data.status === "CLOSED"));
});


test("the reporting party cannot issue a decision even with decision permissions", async () => {
  const { service } = makeService({ permissions: ["discipline.assign", "discipline.decide"] });
  await assert.rejects(
    service.decide("case-1", { outcome: "Written warning", rationale: "The finding is supported by the evidence." }, "reporter-1"),
    (error: unknown) => error instanceof ForbiddenException,
  );
});



test("a subject with broad assignment permissions still receives a redacted case detail", async () => {
  const { service } = makeService({
    permissions: ["discipline.read", "discipline.assign"],
    record: makeCase({ status: "DECIDED", decidedAt: new Date() }),
  });
  const detail = await service.detail("case-1", "subject-1") as Record<string, unknown>;
  assert.equal("events" in detail, false);
  assert.equal("evidence" in detail, false);
  assert.equal("reporter" in detail, false);
  assert.equal("assignee" in detail, false);
  assert.equal("decision" in detail, false);
});

test("a reporting party with broad assignment permissions still receives a redacted case detail", async () => {
  const { service } = makeService({
    permissions: ["discipline.read", "discipline.assign"],
    record: makeCase({ status: "DECIDED", decidedAt: new Date() }),
  });
  const detail = await service.detail("case-1", "reporter-1") as Record<string, unknown>;
  assert.equal("events" in detail, false);
  assert.equal("evidence" in detail, false);
  assert.equal("reporter" in detail, false);
  assert.equal("assignee" in detail, false);
  assert.equal("decision" in detail, false);
});

test("case list scopes an ordinary user to cases they report, are subject to, or are assigned", async () => {
  const { service, calls } = makeService({ permissions: ["discipline.read"] });
  await service.list("candidate-1");
  const where = calls.find((call) => call.model === "disciplineCase.findMany")?.args.where;
  assert.deepEqual(where.OR, [
    { reporterId: "candidate-1" },
    { subjectId: "candidate-1" },
    { assignedToId: "candidate-1" },
  ]);
});

test("evidence retrieval is constrained to both the case and evidence identifiers", async () => {
  const { service, calls } = makeService({ permissions: ["discipline.investigate"] });
  await service.downloadEvidence("case-1", "evidence-1", "investigator-1");
  const lookup = calls.find((call) => call.model === "disciplineEvidence.findFirst");
  assert.deepEqual(lookup?.args.where, { id: "evidence-1", caseId: "case-1" });
});

test("an officer cannot open a case assigned to someone else before it reaches decision", async () => {
  const { service } = makeService({ permissions: ["discipline.assign", "discipline.decide", "discipline.close"] });
  await assert.rejects(service.detail("case-1", "other-officer"), ForbiddenException);
});

test("a subject with oversight or command permission still sees only the notice", async () => {
  const { service } = makeService({ permissions: ["discipline.oversight", "discipline.command.review"], record: { severity: "MAJOR" } });
  const detail = await service.detail("case-1", "subject-1") as Record<string, unknown>;
  assert.equal("events" in detail, false);
  assert.equal("reporter" in detail, false);
  await assert.rejects(service.downloadEvidence("case-1", "evidence-1", "subject-1"), ForbiddenException);
});
