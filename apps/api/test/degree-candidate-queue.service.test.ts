import test from "node:test";
import assert from "node:assert/strict";
import { DegreeProgressionService } from "../src/degree/degree-progression.service";

test("candidate application list excludes uploaded document and COR binary fields", async () => {
  let args: any;
  const prisma: any = {
    degreeApplication: {
      findMany: async (input: any) => { args = input; return []; },
    },
  };
  const service = new DegreeProgressionService(prisma);
  await service.myApplications("candidate-1");
  const submissions = args.include.submissions.select;
  assert.equal(submissions.content, undefined);
  assert.equal(submissions.storageKey, undefined);
  assert.equal(submissions.fileName, true);
  const cor = args.include.enrollment.include.cor.select;
  assert.equal(cor.pdfContent, undefined);
  assert.equal(cor.pdfStorageKey, undefined);
  assert.equal(cor.corNumber, true);
});
