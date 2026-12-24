import test from "node:test";
import assert from "node:assert/strict";
import { DegreeProgressionService } from "../src/degree/degree-progression.service";

test("registrar degree queue selects document metadata without binary content", async () => {
  let args: any;
  const prisma: any = {
    degreeApplication: {
      findMany: async (input: any) => { args = input; return []; },
    },
  };
  const service = new DegreeProgressionService(prisma);
  await service.registrarQueue();
  const submissionSelect = args.include.submissions.select;
  assert.equal(submissionSelect.content, undefined);
  assert.equal(submissionSelect.storageKey, undefined);
  assert.equal(submissionSelect.fileName, true);
  assert.equal(submissionSelect.requirement.select.title, true);
  assert.equal(args.include.targetProgram.include.admissionRequirements.where.isActive, true);
  assert.equal(args.take, 100);
});
