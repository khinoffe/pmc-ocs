import test from "node:test";
import assert from "node:assert/strict";
import { BadRequestException, ConflictException } from "@nestjs/common";
import { GraduationService } from "../src/graduation/graduation.service";

const clearanceAreas = ["ACADEMIC", "ATTENDANCE", "DISCIPLINE", "LOGISTICS", "ADMINISTRATIVE"];
function makeService(options: { cadet?: any; existingGraduation?: any; existingCommission?: any } = {}) {
  const calls: Array<{ model: string; args: any }> = [];
  const cadet = options.cadet ?? {
    id: "cadet-1", userId: "candidate-1", status: "ACTIVE",
    application: { course: "BMS", program: "BMS" }, batch: { name: "Class 2026" },
    user: { id: "candidate-1" },
    completionClearances: clearanceAreas.map(area => ({ area, status: "CLEARED" })),
    graduationRecord: null,
  };
  const prisma: any = {
    cadetRecord: {
      findUnique: async () => cadet,
      update: async (args: any) => { calls.push({ model: "cadetRecord.update", args }); return { ...cadet, ...args.data }; },
    },
    graduationRecord: {
      findUnique: async () => options.existingGraduation ?? null,
      create: async (args: any) => { calls.push({ model: "graduationRecord.create", args }); return { id: "graduation-1", ...args.data, status: "ISSUED" }; },
    },
    commissioningRecord: {
      findUnique: async () => options.existingCommission ?? null,
      create: async (args: any) => { calls.push({ model: "commissioningRecord.create", args }); return { id: "commission-1", ...args.data }; },
    },
    auditEvent: {
      create: async (args: any) => { calls.push({ model: "auditEvent.create", args }); return args.data; },
    },
    $transaction: async (callback: (tx: any) => Promise<unknown>) => callback(prisma),
  };
  const notifications: any = { notify: async (payload: any) => { calls.push({ model: "notification", args: payload }); } };
  return { service: new GraduationService(prisma, notifications), calls };
}

test("graduation is blocked until all five completion clearances are explicitly cleared", async () => {
  const cadet = {
    id: "cadet-1", status: "ACTIVE", application: { course: "BMS", program: "BMS" },
    batch: { name: "Class 2026" }, user: { id: "candidate-1" },
    completionClearances: clearanceAreas.slice(0, 4).map(area => ({ area, status: "CLEARED" })),
  };
  const { service, calls } = makeService({ cadet });
  await assert.rejects(
    service.issueGraduation("cadet-1", { graduationDate: "2026-12-21" }, "registrar-1"),
    (error: unknown) => error instanceof ConflictException && /ADMINISTRATIVE/.test(error.message),
  );
  assert.equal(calls.length, 0);
});

test("a NOT_CLEARED area blocks graduation even when the other areas are cleared", async () => {
  const cadet = {
    id: "cadet-1", status: "ACTIVE", application: { course: "BMS", program: "BMS" },
    batch: null, user: { id: "candidate-1" },
    completionClearances: clearanceAreas.map(area => ({ area, status: area === "LOGISTICS" ? "NOT_CLEARED" : "CLEARED" })),
  };
  const { service } = makeService({ cadet });
  await assert.rejects(
    service.issueGraduation("cadet-1", { graduationDate: "2026-12-21" }, "registrar-1"),
    (error: unknown) => error instanceof ConflictException && /LOGISTICS/.test(error.message),
  );
});

test("graduation rejects an invalid date before creating records", async () => {
  const { service, calls } = makeService();
  await assert.rejects(
    service.issueGraduation("cadet-1", { graduationDate: "not-a-date" }, "registrar-1"),
    (error: unknown) => error instanceof BadRequestException,
  );
  assert.equal(calls.length, 0);
});

test("graduation creates the record, changes cadet status and audits within one transaction", async () => {
  const { service, calls } = makeService();
  const result = await service.issueGraduation("cadet-1", { graduationDate: "2026-12-21", honors: "With Distinction" }, "registrar-1");
  assert.equal(result.id, "graduation-1");
  assert.ok(calls.some(call => call.model === "graduationRecord.create" && call.args.data.courseCode === "BMS"));
  assert.ok(calls.some(call => call.model === "cadetRecord.update" && call.args.data.status === "GRADUATED"));
  assert.ok(calls.some(call => call.model === "auditEvent.create" && call.args.data.action === "CADET_GRADUATION_ISSUED"));
  assert.ok(calls.some(call => call.model === "notification" && call.args.userId === "candidate-1"));
});

test("commissioning is blocked unless the cadet has an issued graduation record", async () => {
  const cadet = {
    id: "cadet-1", status: "ACTIVE", user: { id: "candidate-1" },
    graduationRecord: null,
  };
  const { service, calls } = makeService({ cadet });
  await assert.rejects(
    service.commission("cadet-1", { rankName: "Second Lieutenant", unitName: "Training Unit", positionName: "Platoon Leader", commissionedAt: "2026-12-21" }, "command-1"),
    (error: unknown) => error instanceof ConflictException,
  );
  assert.equal(calls.length, 0);
});

test("commissioning requires rank, unit and position", async () => {
  const cadet = {
    id: "cadet-1", status: "GRADUATED", user: { id: "candidate-1" },
    graduationRecord: { id: "graduation-1", status: "ISSUED", graduationNo: "PMC-OCS-GRAD-2026-TEST" },
  };
  const { service, calls } = makeService({ cadet });
  await assert.rejects(
    service.commission("cadet-1", { rankName: " ", unitName: "Training Unit", positionName: "Platoon Leader", commissionedAt: "2026-12-21" }, "command-1"),
    (error: unknown) => error instanceof BadRequestException,
  );
  assert.equal(calls.length, 0);
});

test("a cadet without an issued graduation cannot open graduation records", async () => {
  const { service } = makeService({ cadet: { id: "cadet-1", graduationRecord: null } });
  await assert.rejects(service.mine("candidate-1"), /officially recorded/);
});
