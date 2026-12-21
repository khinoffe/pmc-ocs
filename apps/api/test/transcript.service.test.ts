import test from "node:test";
import assert from "node:assert/strict";
import { ForbiddenException } from "@nestjs/common";
import { DegreeProgressionService } from "../src/degree/degree-progression.service";

function makeService() {
  const prisma: any = {
    academicEnrollment: {
      findUnique: async () => ({
        id: "enrollment-1", userId: "candidate-1", programId: "program-1",
        enrollmentNumber: "ENR-2026-TEST", status: "ACTIVE", degreeLevel: "BACHELORS",
        startedAt: new Date("2026-01-01T00:00:00Z"), completedAt: null,
        student: { id: "candidate-1", displayName: "Candidate One", robloxUsername: "CadetOne" },
        program: { id: "program-1", code: "BMS", name: "Bachelor of Marine Studies" },
      }),
    },
    trainingPhase: {
      findMany: async () => [
        {
          id: "phase-1", code: "BMS-P1", name: "Phase 1", sequence: 1,
          subjects: [
            {
              id: "subject-1", code: "NAV101", title: "Navigation", units: 3,
              assessments: [
                { id: "assessment-1", title: "Quiz", maxScore: 20, grades: [{ id: "grade-1", score: 18, remarks: "Good", updatedAt: new Date("2026-02-01T00:00:00Z") }] },
                { id: "assessment-2", title: "Exam", maxScore: 80, grades: [{ id: "grade-2", score: 60, remarks: null, updatedAt: new Date("2026-03-01T00:00:00Z") }] },
                { id: "assessment-3", title: "Practical", maxScore: 50, grades: [] },
              ],
            },
            {
              id: "subject-2", code: "LEAD101", title: "Leadership", units: 2,
              assessments: [
                { id: "assessment-4", title: "Exercise", maxScore: 40, grades: [{ id: "grade-4", score: 30, remarks: null, updatedAt: new Date("2026-03-05T00:00:00Z") }] },
              ],
            },
          ],
        },
      ],
    },
  };
  return new DegreeProgressionService(prisma);
}

test("candidate transcript returns phase and subject scores with descriptive totals", async () => {
  const service = makeService();
  const transcript = await service.transcript("enrollment-1", "candidate-1");
  assert.equal(transcript.student.robloxUsername, "CadetOne");
  assert.equal(transcript.phases.length, 1);
  assert.equal(transcript.phases[0].subjects[0].assessments[0].percentage, 90);
  assert.equal(transcript.phases[0].subjects[0].percentage, 78);
  assert.equal(transcript.summary.percentage, 108 / 140 * 100);
  assert.equal(transcript.summary.gradedAssessmentCount, 3);
  assert.match(transcript.summary.gradingNote, /No pass\/fail decision or GPA/);
});

test("candidate cannot view another user's transcript", async () => {
  const service = makeService();
  await assert.rejects(
    service.transcript("enrollment-1", "different-candidate"),
    (error: unknown) => error instanceof ForbiddenException,
  );
});

test("authorized registrar transcript access can read another candidate's transcript", async () => {
  const service = makeService();
  const transcript = await service.transcript("enrollment-1", "registrar-1", true);
  assert.equal(transcript.enrollment.id, "enrollment-1");
  assert.equal(transcript.summary.subjectCount, 2);
});
