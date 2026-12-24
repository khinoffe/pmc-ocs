import test from "node:test";
import assert from "node:assert/strict";
import { ConflictException } from "@nestjs/common";
import { DegreeProgressionService } from "../src/degree/degree-progression.service";

function setup(options: { submissions?: any[]; required?: any[] } = {}) {
  const calls: any[] = [];
  const application = {
    id: "application-1", userId: "candidate-1", targetProgramId: "program-1",
    status: "UNDER_REVIEW", previousEnrollmentId: null,
    targetProgram: { id: "program-1", code: "BMS", name: "Bachelor of Marine Studies" },
    submissions: options.submissions ?? [],
  };
  const tx: any = {
    degreeApplication: {
      update: async (args: any) => { calls.push({ model: "degreeApplication.update", args }); return { id: application.id, ...args.data }; },
    },
    auditEvent: { create: async (args: any) => { calls.push({ model: "auditEvent.create", args }); return args.data; } },
  };
  const prisma: any = {
    degreeApplication: { findUnique: async () => application },
    degreeAdmissionRequirement: { findMany: async () => options.required ?? [] },
    $transaction: async (callback: (client: any) => Promise<any>) => callback(tx),
  };
  return { service: new DegreeProgressionService(prisma), calls };
}

test("registrar cannot approve an application until every required document is accepted", async () => {
  const { service, calls } = setup({
    required: [{ id: "req-1" }, { id: "req-2" }],
    submissions: [{ requirementId: "req-1", status: "ACCEPTED", content: Buffer.from("pdf") }],
  });
  await assert.rejects(
    service.decideApplication("registrar-1", "application-1", "APPROVED"),
    (error: unknown) => error instanceof ConflictException && /All required documents/.test(error.message),
  );
  assert.equal(calls.length, 0);
});

test("approval creates an enrollment and audit event in one transaction after required documents pass", async () => {
  const { service, calls } = setup({
    required: [{ id: "req-1" }],
    submissions: [{ requirementId: "req-1", status: "ACCEPTED", content: Buffer.from("%PDF-") }],
  });
  const result = await service.decideApplication("registrar-1", "application-1", "APPROVED");
  const update = calls.find((call) => call.model === "degreeApplication.update");
  const audit = calls.find((call) => call.model === "auditEvent.create");
  assert.equal(result.status, "APPROVED");
  assert.equal(update.args.data.enrollment.create.degreeLevel, "BACHELORS");
  assert.equal(update.args.data.enrollment.create.userId, "candidate-1");
  assert.equal(audit.args.data.action, "DEGREE_APPLICATION_APPROVED");
});
