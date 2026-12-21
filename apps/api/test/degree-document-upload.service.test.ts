import test from "node:test";
import assert from "node:assert/strict";
import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from "@nestjs/common";
import { DegreeProgressionService } from "../src/degree/degree-progression.service";

function makeService(options: { application?: any; requirement?: any } = {}) {
  const writes: any[] = [];
  const prisma: any = {
    degreeApplication: {
      findUnique: async () => options.application === undefined
        ? { id: "application-1", userId: "candidate-1", targetProgramId: "program-1", status: "DRAFT" }
        : options.application,
    },
    degreeAdmissionRequirement: {
      findFirst: async () => options.requirement === undefined
        ? { id: "requirement-1", targetProgramId: "program-1", isActive: true }
        : options.requirement,
    },
    degreeRequirementSubmission: {
      upsert: async (args: any) => {
        writes.push(args);
        return { id: "submission-1", ...args.create };
      },
    },
  };
  return { service: new DegreeProgressionService(prisma), writes };
}

const pdf = () => ({
  originalname: "identity.pdf",
  mimetype: "application/pdf",
  size: 15,
  buffer: Buffer.from("%PDF-1.7 sample"),
});

test("document upload rejects missing file", async () => {
  const { service } = makeService();
  await assert.rejects(
    service.submitDocument("candidate-1", "application-1", "requirement-1", undefined as any),
    (error: unknown) => error instanceof BadRequestException,
  );
});

test("document upload rejects oversized files", async () => {
  const { service } = makeService();
  await assert.rejects(
    service.submitDocument("candidate-1", "application-1", "requirement-1", { ...pdf(), size: 5 * 1024 * 1024 + 1 }),
    (error: unknown) => error instanceof BadRequestException,
  );
});

test("document upload rejects spoofed MIME types and invalid file signatures", async () => {
  const { service } = makeService();
  await assert.rejects(
    service.submitDocument("candidate-1", "application-1", "requirement-1", { ...pdf(), mimetype: "image/png" }),
    (error: unknown) => error instanceof BadRequestException,
  );
});

test("document upload rejects a valid PDF signature with a mismatched MIME type", async () => {
  const { service } = makeService();
  await assert.rejects(
    service.submitDocument("candidate-1", "application-1", "requirement-1", { ...pdf(), mimetype: "application/octet-stream" }),
    (error: unknown) => error instanceof BadRequestException,
  );
});

test("candidate cannot upload a document to another user's application", async () => {
  const { service } = makeService({ application: { id: "application-1", userId: "other-user", targetProgramId: "program-1", status: "DRAFT" } });
  await assert.rejects(
    service.submitDocument("candidate-1", "application-1", "requirement-1", pdf()),
    (error: unknown) => error instanceof ForbiddenException,
  );
});

test("document upload is blocked after application submission", async () => {
  const { service } = makeService({ application: { id: "application-1", userId: "candidate-1", targetProgramId: "program-1", status: "SUBMITTED" } });
  await assert.rejects(
    service.submitDocument("candidate-1", "application-1", "requirement-1", pdf()),
    (error: unknown) => error instanceof ConflictException,
  );
});

test("document upload requires an active requirement belonging to the target program", async () => {
  const { service } = makeService({ requirement: null });
  await assert.rejects(
    service.submitDocument("candidate-1", "application-1", "requirement-1", pdf()),
    (error: unknown) => error instanceof NotFoundException,
  );
});

test("valid document upload persists bytes and resets review state", async () => {
  const { service, writes } = makeService();
  await service.submitDocument("candidate-1", "application-1", "requirement-1", pdf());
  assert.equal(writes.length, 1);
  assert.equal(Buffer.from(writes[0].create.content).toString(), "%PDF-1.7 sample");
  assert.equal(writes[0].create.status, "PENDING");
  assert.equal(writes[0].update.status, "PENDING");
  assert.equal(writes[0].update.reviewedById, null);
  assert.equal(writes[0].create.sizeBytes, 15);
});

test("missing application is reported without writing a submission", async () => {
  const { service, writes } = makeService({ application: null });
  await assert.rejects(
    service.submitDocument("candidate-1", "missing", "requirement-1", pdf()),
    (error: unknown) => error instanceof NotFoundException,
  );
  assert.equal(writes.length, 0);
});
