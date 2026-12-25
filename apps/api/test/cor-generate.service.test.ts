import test from "node:test";
import assert from "node:assert/strict";
import { BadRequestException, ConflictException, NotFoundException } from "@nestjs/common";
import { CorService } from "../src/degree/cor.service";

const cadet = { cadetNumber: "26-00001", batch: { name: "OCS Class 2026-A" }, application: { declaredAge: 21, currentRank: "Officer Candidate", currentUnit: "Training Battalion", currentPosition: "Cadet", course: "BMS" } };
function make({ cor = null as any, record = cadet as any, subjects = [{ code: "SAMPLE-101", title: "Sample subject", units: 3 }] } = {}) {
  const writes: any[] = [];
  const audits: any[] = [];
  const prisma: any = {
    academicEnrollment: { findUnique: async () => ({ id: "e1", userId: "u1", status: "ACTIVE", programId: "p1", startedAt: new Date(), program: { code: "BMS" }, cor, student: { robloxUsername: "SampleCadet01", cadetRecord: record } }) },
    trainingPhase: { findFirst: async () => ({ code: "BMS-P01", name: "Phase 1", subjects }) },
    corRecord: { create: async (a: any) => { writes.push(["create", a.data]); return a.data; }, update: async (a: any) => { writes.push(["update", a.data]); return a.data; } },
    auditEvent: { create: async (a: any) => { audits.push(a.data); return {}; } },
    $transaction: async (run: any) => run(prisma),
  };
  return { service: new CorService(prisma), writes, audits };
}

test("generates a PDF from stored records using official YY-00000 Cadet ID", async () => {
  const { service, writes, audits } = make();
  await service.generate("staff", "e1", "ph1");
  assert.equal(writes[0][0], "create");
  assert.equal(Buffer.from(writes[0][1].pdfContent).subarray(0, 5).toString(), "%PDF-");
  assert.equal(audits[0]?.metadata?.cadetNumber, "26-00001");
});
test("preserves backward compatibility for existing legacy OCS-YYYY-NNNNN records without mutating them", async () => {
  const legacyCadet = { ...cadet, cadetNumber: "OCS-2026-00001" };
  const { service, writes, audits } = make({ record: legacyCadet });
  await service.generate("staff", "e1", "ph1");
  assert.equal(writes[0][0], "create");
  assert.equal(Buffer.from(writes[0][1].pdfContent).subarray(0, 5).toString(), "%PDF-");
  assert.equal(audits[0]?.metadata?.cadetNumber, "OCS-2026-00001");
});
test("refuses to invent missing data or accept malformed Cadet IDs", async () => {
  await assert.rejects(make({ record: null }).service.generate("staff", "e1", "ph1"), BadRequestException);
  await assert.rejects(make({ record: { ...cadet, cadetNumber: "INVALID-ID" } }).service.generate("staff", "e1", "ph1"), BadRequestException);
  await assert.rejects(make({ subjects: [] }).service.generate("staff", "e1", "ph1"), BadRequestException);
});
test("reissues only after revocation", async () => {
  await assert.rejects(make({ cor: { id: "c1", status: "ISSUED" } }).service.generate("staff", "e1", "ph1"), ConflictException);
  const { service, writes } = make({ cor: { id: "c1", status: "REVOKED" } });
  await service.generate("staff", "e1", "ph1");
  assert.equal(writes[0][0], "update");
});
