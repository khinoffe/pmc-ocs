import test from "node:test";
import assert from "node:assert/strict";
import { ForbiddenException, NotFoundException } from "@nestjs/common";
import { DegreeProgressionService } from "../src/degree/degree-progression.service";

function makeService(record: any) {
  const prisma: any = {
    degreeRequirementSubmission: {
      findUnique: async () => record,
    },
  };
  return new DegreeProgressionService(prisma);
}

const stored = () => ({
  id: "submission-1",
  fileName: "passport scan.pdf",
  mimeType: "application/pdf",
  content: Buffer.from("%PDF-1.7 sample"),
  application: { userId: "candidate-1", applicationNumber: "DGA-2026-ABC12345" },
});

test("candidate can download a document from their own application", async () => {
  const service = makeService(stored());
  const result = await service.downloadRequirementDocument("submission-1", "candidate-1");
  assert.equal(result.fileName, "passport_scan.pdf");
  assert.equal(result.mimeType, "application/pdf");
  assert.equal(result.content.subarray(0, 5).toString(), "%PDF-");
});

test("candidate cannot download another user's admission document", async () => {
  const service = makeService(stored());
  await assert.rejects(
    service.downloadRequirementDocument("submission-1", "other-candidate"),
    (error: unknown) => error instanceof ForbiddenException,
  );
});

test("authorized registrar can download an applicant document", async () => {
  const service = makeService(stored());
  const result = await service.downloadRequirementDocument("submission-1", "registrar-1", true);
  assert.equal(result.applicationNumber, "DGA-2026-ABC12345");
});

test("missing document content is not downloadable", async () => {
  const service = makeService({ ...stored(), content: null });
  await assert.rejects(
    service.downloadRequirementDocument("submission-1", "candidate-1"),
    (error: unknown) => error instanceof NotFoundException,
  );
});

test("unknown document submission returns not found", async () => {
  const service = makeService(null);
  await assert.rejects(
    service.downloadRequirementDocument("missing", "candidate-1"),
    (error: unknown) => error instanceof NotFoundException,
  );
});
