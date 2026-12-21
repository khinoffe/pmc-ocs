import test from "node:test";
import assert from "node:assert/strict";
import { DegreeProgressionService } from "../src/degree/degree-progression.service";

test("registrar enrollment index selects safe candidate and program fields only", async () => {
  let args: any;
  const prisma: any = {
    academicEnrollment: {
      findMany: async (input: any) => { args = input; return []; },
    },
  };
  const service = new DegreeProgressionService(prisma);
  assert.deepEqual(await service.registrarEnrollments(), []);
  assert.equal(args.take, 200);
  assert.equal(args.orderBy.startedAt, "desc");
  assert.equal(args.select.student.select.robloxUsername, true);
  assert.equal(args.select.program.select.code, true);
  assert.equal("cor" in args.select, false);
  assert.equal("pdfContent" in args.select, false);
});
