import test from "node:test";
import assert from "node:assert/strict";
import { ForbiddenException } from "@nestjs/common";
import { DegreeProgressionService } from "../src/degree/degree-progression.service";

function makeService(options: { code?: string; prior?: any; existing?: any; userStatus?: string } = {}) {
  const calls: Array<{ model: string; args: any }> = [];
  const prisma: any = {
    user: { findUnique: async () => ({ id: "candidate-1", status: options.userStatus ?? "ACTIVE" }) },
    trainingProgram: { findUnique: async () => ({ id: "program-1", code: options.code ?? "BMS", isActive: true }) },
    degreeApplication: {
      findFirst: async () => options.existing ?? null,
      create: async (args: any) => { calls.push({ model: "degreeApplication.create", args }); return { id: "application-1", ...args.data }; },
    },
    academicEnrollment: { findFirst: async () => options.prior ?? null },
  };
  return { service: new DegreeProgressionService(prisma), calls };
}

test("Bachelor's application can be created without a previous degree enrollment", async () => {
  const { service, calls } = makeService({ code: "BMS" });
  const result = await service.createApplication("candidate-1", "program-1");
  assert.equal(result.id, "application-1");
  assert.equal(calls[0].args.data.previousEnrollmentId, null);
});

test("Master's application requires a completed Bachelor's enrollment", async () => {
  const { service } = makeService({ code: "MMS" });
  await assert.rejects(
    service.createApplication("candidate-1", "program-1"),
    (error: unknown) => error instanceof ForbiddenException && /completed Bachelor's/.test(error.message),
  );
});

test("Doctorate application requires a completed Master's enrollment", async () => {
  const { service } = makeService({ code: "DMS", prior: null });
  await assert.rejects(
    service.createApplication("candidate-1", "program-1"),
    (error: unknown) => error instanceof ForbiddenException && /completed Master's/.test(error.message),
  );
});

test("higher-degree application links the most recent completed prerequisite enrollment", async () => {
  const prior = { id: "masters-completed-1", degreeLevel: "MASTERS" };
  const { service, calls } = makeService({ code: "DML", prior });
  await service.createApplication("candidate-1", "program-1");
  assert.equal(calls[0].args.data.previousEnrollmentId, prior.id);
});

test("an inactive account cannot start a degree application", async () => {
  const { service } = makeService({ code: "BNS", userStatus: "DISABLED" });
  await assert.rejects(
    service.createApplication("candidate-1", "program-1"),
    (error: unknown) => error instanceof ForbiddenException,
  );
});

test("a candidate with an open application cannot create another degree application", async () => {
  const { service } = makeService({ code: "BMS", existing: { id: "open-application" } });
  await assert.rejects(
    service.createApplication("candidate-1", "program-1"),
    (error: unknown) => error instanceof Error && /open or approved degree application/.test(error.message),
  );
});
