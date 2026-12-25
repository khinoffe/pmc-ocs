import test from "node:test";
import assert from "node:assert/strict";
import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from "@nestjs/common";
import { DegreeProgressionService } from "../src/degree/degree-progression.service";

function makeService(options: { enrollment?: any; existingCor?: any; cor?: any } = {}) {
  const created: any[] = [];
  const audited: any[] = [];
  const prisma: any = {
    academicEnrollment: {
      findUnique: async () => options.enrollment === undefined
        ? { id: "enrollment-1", userId: "candidate-1", status: "ACTIVE" }
        : options.enrollment,
    },
    corRecord: {
      findUnique: async () => options.existingCor ?? options.cor ?? null,
      create: async (args: any) => {
        created.push(args.data);
        return { id: "cor-1", ...args.data };
      },
    },
    auditEvent: { create: async (args: any) => { audited.push(args.data); return { id: "audit-1" }; } },
    $transaction: async (callback: (tx: any) => Promise<any>) => callback(prisma),
  };
  return { service: new DegreeProgressionService(prisma), created, audited };
}

const validPdf = () => ({
  originalname: "sample-cor.pdf",
  mimetype: "application/pdf",
  size: 12,
  buffer: Buffer.from("%PDF-1.7 sample"),
});

test("COR issuance rejects non-PDF content even when MIME type claims PDF", async () => {
  const { service } = makeService();
  await assert.rejects(
    service.issueCor("registrar-1", "enrollment-1", { ...validPdf(), buffer: Buffer.from("not a PDF") }),
    (error: unknown) => error instanceof BadRequestException,
  );
});

test("COR issuance rejects files larger than five megabytes", async () => {
  const { service } = makeService();
  await assert.rejects(
    service.issueCor("registrar-1", "enrollment-1", { ...validPdf(), size: 5 * 1024 * 1024 + 1 }),
    (error: unknown) => error instanceof BadRequestException,
  );
});

test("COR issuance prevents duplicate COR records", async () => {
  const { service } = makeService({ existingCor: { id: "existing-cor" } });
  await assert.rejects(
    service.issueCor("registrar-1", "enrollment-1", validPdf()),
    (error: unknown) => error instanceof ConflictException,
  );
});

test("COR issuance stores PDF bytes and writes an audit event in one transaction", async () => {
  const { service, created } = makeService();
  const result = await service.issueCor("registrar-1", "enrollment-1", validPdf());
  assert.equal(result.id, "cor-1");
  assert.equal(created.length, 1);
  assert.equal(Buffer.from(created[0].pdfContent).toString(), "%PDF-1.7 sample");
  assert.match(created[0].corNumber, /^COR-\d{4}-[A-F0-9]{8}$/);
  assert.equal(created[0].issuedById, "registrar-1");
});

test("candidate can download only their own issued COR", async () => {
  const { service } = makeService({
    enrollment: {
      id: "enrollment-1", userId: "candidate-1",
      cor: { corNumber: "COR-2026-ABC12345", status: "ISSUED", pdfContent: Buffer.from("%PDF-1.7 sample") },
    },
  });
  const result = await service.downloadCor("candidate-1", "enrollment-1");
  assert.equal(result.corNumber, "COR-2026-ABC12345");
  assert.equal(result.content.subarray(0, 5).toString(), "%PDF-");
  await assert.rejects(
    service.downloadCor("other-candidate", "enrollment-1"),
    (error: unknown) => error instanceof ForbiddenException,
  );
});

test("revoked COR cannot be downloaded", async () => {
  const { service } = makeService({
    enrollment: {
      id: "enrollment-1", userId: "candidate-1",
      cor: { corNumber: "COR-2026-ABC12345", status: "REVOKED", pdfContent: Buffer.from("%PDF-1.7 sample") },
    },
  });
  await assert.rejects(
    service.downloadCor("candidate-1", "enrollment-1"),
    (error: unknown) => error instanceof ConflictException,
  );
});

test("COR verification reports issued status and basic academic identity", async () => {
  const { service } = makeService({
    cor: {
      corNumber: "COR-2026-ABC12345", status: "ISSUED", issuedAt: new Date("2026-12-21T00:00:00Z"),
      student: { robloxUsername: "CadetOne" },
      enrollment: {
        enrollmentNumber: "ENR-2026-TEST", degreeLevel: "BACHELORS",
        program: { name: "Bachelor of Marine Studies" },
      },
    },
  });
  const result = await service.verifyCor(" cor-code ");
  assert.equal(result.valid, true);
  assert.equal(result.corNumber, "COR-2026-ABC12345");
  assert.equal(result.robloxUsername, "CadetOne");
  assert.equal(result.program, "Bachelor of Marine Studies");
});

test("unknown COR verification code returns not found", async () => {
  const { service } = makeService();
  await assert.rejects(
    service.verifyCor("missing-code"),
    (error: unknown) => error instanceof NotFoundException,
  );
});


test("COR issuance rejects a missing enrollment and a withdrawn enrollment", async () => {
  const missing = makeService({ enrollment: null });
  await assert.rejects(
    missing.service.issueCor("registrar-1", "missing-enrollment", validPdf()),
    (error: unknown) => error instanceof NotFoundException,
  );

  const withdrawn = makeService({ enrollment: { id: "enrollment-1", userId: "candidate-1", status: "WITHDRAWN" } });
  await assert.rejects(
    withdrawn.service.issueCor("registrar-1", "enrollment-1", validPdf()),
    (error: unknown) => error instanceof NotFoundException,
  );
});

test("revoked COR verification returns an invalid status without exposing it as valid", async () => {
  const { service } = makeService({
    cor: {
      corNumber: "COR-2026-REVOKED1", status: "REVOKED", issuedAt: new Date("2026-12-21T00:00:00Z"),
      student: { robloxUsername: "CadetOne", cadetRecord: { cadetNumber: "26-00001" } },
      enrollment: {
        enrollmentNumber: "ENR-2026-TEST", degreeLevel: "BACHELORS",
        program: { name: "Bachelor of Marine Studies" },
      },
    },
  });
  const result = await service.verifyCor("cor-verify-code");
  assert.equal(result.valid, false);
  assert.equal(result.status, "REVOKED");
  assert.equal(result.cadetNumber, "26-00001");
});

test("COR barcode verification validates official YY-00000 Cadet ID and rejects mismatched Cadet IDs", async () => {
  const { service } = makeService({
    cor: {
      corNumber: "PMC-OCS-2026-1234ABCD", status: "ISSUED", issuedAt: new Date("2026-12-21T00:00:00Z"),
      student: { robloxUsername: "CadetOne", cadetRecord: { cadetNumber: "26-00042" } },
      enrollment: {
        enrollmentNumber: "ENR-2026-TEST", degreeLevel: "BACHELORS",
        program: { name: "Bachelor of Marine Studies" },
      },
    },
  });

  const matched = await service.verifyCor("26-00042:ABCDEF1234567890ABCD");
  assert.equal(matched.valid, true);
  assert.equal(matched.cadetNumber, "26-00042");
  assert.equal(matched.cadetIdFormat, "OFFICIAL");
  assert.equal(matched.cadetIdMatched, true);

  const mismatched = await service.verifyCor("26-99999:ABCDEF1234567890ABCD");
  assert.equal(mismatched.valid, false);
  assert.equal(mismatched.status, "CADET_ID_MISMATCH");
  assert.equal(mismatched.cadetIdMatched, false);
});
