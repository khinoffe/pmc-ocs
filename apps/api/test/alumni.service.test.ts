import test from "node:test";
import assert from "node:assert/strict";
import { BadRequestException, ConflictException } from "@nestjs/common";
import { AlumniService } from "../src/alumni/alumni.service";

function makeService(options: { cadet?: any; existing?: any } = {}) {
  const calls: Array<{ model: string; args: any }> = [];
  const cadet = options.cadet ?? {
    id: "cadet-1", status: "GRADUATED",
    graduationRecord: { status: "ISSUED", graduationDate: new Date("2026-12-21T00:00:00.000Z") },
    commissioningRecord: { rankName: "Second Lieutenant", unitName: "Training Unit", positionName: "Platoon Leader" },
  };
  const prisma: any = {
    cadetRecord: { findUnique: async () => cadet },
    alumniRecord: {
      findUnique: async () => options.existing ?? null,
      create: async (args: any) => { calls.push({ model: "alumniRecord.create", args }); return { id: "alumni-1", ...args.data }; },
      update: async (args: any) => { calls.push({ model: "alumniRecord.update", args }); return { id: "alumni-1", ...args.data }; },
    },
    auditEvent: { create: async (args: any) => { calls.push({ model: "auditEvent.create", args }); return args.data; } },
    $transaction: async (callback: (tx: any) => Promise<unknown>) => callback(prisma),
  };
  return { service: new AlumniService(prisma), calls };
}

test("alumni activation is rejected for a cadet without an issued graduation record", async () => {
  const { service, calls } = makeService({ cadet: {
    id: "cadet-1", status: "ACTIVE", graduationRecord: null, commissioningRecord: null,
  } });
  await assert.rejects(
    service.activate("cadet-1", "staff-1"),
    (error: unknown) => error instanceof ConflictException,
  );
  assert.equal(calls.length, 0);
});

test("alumni activation rejects duplicate records", async () => {
  const { service, calls } = makeService({ existing: { id: "existing-alumni" } });
  await assert.rejects(
    service.activate("cadet-1", "staff-1"),
    (error: unknown) => error instanceof ConflictException,
  );
  assert.equal(calls.length, 0);
});

test("alumni activation snapshots commissioning details and creates an audit event", async () => {
  const { service, calls } = makeService();
  const result = await service.activate("cadet-1", "staff-1");
  assert.equal(result.id, "alumni-1");
  const create = calls.find(call => call.model === "alumniRecord.create");
  assert.equal(create.args.data.currentRank, "Second Lieutenant");
  assert.equal(create.args.data.currentUnit, "Training Unit");
  assert.equal(create.args.data.currentPosition, "Platoon Leader");
  assert.match(create.args.data.alumniNumber, /^PMC-OCS-ALUM-2026-/);
  assert.ok(calls.some(call => call.model === "auditEvent.create" && call.args.data.action === "ALUMNI_RECORD_ACTIVATED"));
});

test("alumni reactivation requires a still-issued graduation record", async () => {
  const existing = {
    id: "alumni-1", status: "INACTIVE",
    cadet: { status: "GRADUATED", graduationRecord: { status: "REVOKED" } },
  };
  const { service, calls } = makeService({ existing });
  await assert.rejects(
    service.update("alumni-1", { status: "ACTIVE" }, "staff-1"),
    (error: unknown) => error instanceof ConflictException,
  );
  assert.equal(calls.length, 0);
});

test("alumni update rejects empty updates and invalid status filters", async () => {
  const { service } = makeService({ existing: {
    id: "alumni-1", status: "ACTIVE",
    cadet: { status: "GRADUATED", graduationRecord: { status: "ISSUED" } },
  } });
  await assert.rejects(
    service.update("alumni-1", {}, "staff-1"),
    (error: unknown) => error instanceof BadRequestException,
  );
  await assert.rejects(
    service.list("", "PENDING" as any),
    (error: unknown) => error instanceof BadRequestException,
  );
});
