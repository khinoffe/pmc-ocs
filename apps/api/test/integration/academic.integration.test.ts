import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { JwtService } from "@nestjs/jwt";
import { PrismaClient } from "../../src/generated/prisma";

const enabled = process.env.RUN_ACADEMIC_INTEGRATION === "true" &&
  Boolean(process.env.API_BASE_URL) && Boolean(process.env.DATABASE_URL);

test("a grade reaches the transcript of an enrolled candidate only", { skip: !enabled }, async () => {
  if (process.env.NODE_ENV === "production") throw new Error("Academic integration tests must never run against production.");
  const prisma = new PrismaClient();
  const base = process.env.API_BASE_URL!.replace(/\/$/, "") + "/api/v1";
  const userIds: string[] = [];
  let programId = "";

  async function account(roleKey: string) {
    const suffix = randomUUID();
    const user = await prisma.user.create({ data: {
      email: `academic-${suffix}@example.test`, passwordHash: "!unset", displayName: `Academic ${roleKey}`, status: "ACTIVE",
      roles: { create: { role: { connect: { key: roleKey } } } },
    } });
    userIds.push(user.id);
    const session = await prisma.session.create({ data: { userId: user.id, tokenHash: randomUUID(), expiresAt: new Date(Date.now() + 900_000) } });
    const token = await new JwtService({ secret: process.env.JWT_ACCESS_SECRET ?? "" })
      .signAsync({ sub: user.id, sid: session.id, roles: [roleKey] }, { expiresIn: 900, issuer: "pmc-ocs-api", audience: "pmc-ocs-web" });
    return { id: user.id, headers: { Authorization: `Bearer ${token}` } };
  }
  async function call(path: string, headers: Record<string, string>, body?: unknown, method = body === undefined ? "GET" : "POST") {
    const form = body instanceof FormData;
    const response = await fetch(base + path, {
      method, headers: { origin: process.env.WEB_ORIGIN ?? "http://localhost:3000", ...headers, ...(form ? {} : { "Content-Type": "application/json" }) },
      body: body === undefined ? undefined : form ? body : JSON.stringify(body),
    });
    return { status: response.status, data: await response.json().catch(() => null) as any };
  }
  try {
    const candidate = await account("OFFICER_CANDIDATE");
    const outsider = await account("OFFICER_CANDIDATE");
    const officer = await account("TRAINING_OFFICER");
    const instructor = await account("INSTRUCTOR");
    const otherInstructor = await account("INSTRUCTOR");
    const program = await prisma.trainingProgram.create({ data: {
      code: `CI-${randomUUID().slice(0, 8)}`, name: "Disposable CI program",
      phases: { create: { code: "P1", name: "Phase 1", sequence: 1, subjects: { create: [
        { code: "CI-101", title: "CI subject", units: 3, instructorId: instructor.id },
        { code: "CI-102", title: "Other CI subject", units: 3, instructorId: otherInstructor.id },
      ] } } },
    }, include: { phases: { include: { subjects: true } } } });
    programId = program.id;
    const subjectId = program.phases[0]!.subjects.find((subject) => subject.code === "CI-101")!.id;
    const otherSubjectId = program.phases[0]!.subjects.find((subject) => subject.code === "CI-102")!.id;
    const degreeApplication = await prisma.degreeApplication.create({ data: { applicationNumber: `CI-${randomUUID()}`, userId: candidate.id, targetProgramId: program.id, status: "APPROVED" } });
    const enrollment = await prisma.academicEnrollment.create({ data: { enrollmentNumber: `CI-${randomUUID()}`, userId: candidate.id, programId: program.id, degreeLevel: "BACHELORS", degreeApplicationId: degreeApplication.id } });

    const assessment = await call(`/academics/subjects/${subjectId}/assessments`, instructor.headers, { title: "CI quiz", maxScore: 20 });
    assert.equal(assessment.status, 201, JSON.stringify(assessment.data));
    const otherAssessment = await call(`/academics/subjects/${otherSubjectId}/assessments`, otherInstructor.headers, { title: "Other CI quiz", maxScore: 20 });
    assert.equal(otherAssessment.status, 201, JSON.stringify(otherAssessment.data));

    const rosterPath = `/academics/assessments/${assessment.data.id}/roster`;
    const gradesPath = `/academics/assessments/${assessment.data.id}/grades`;
    const otherRosterPath = `/academics/assessments/${otherAssessment.data.id}/roster`;
    const otherGradesPath = `/academics/assessments/${otherAssessment.data.id}/grades`;

    assert.equal((await call(`/academics/subjects/${otherSubjectId}/assessments`, instructor.headers, { title: "Unauthorized quiz", maxScore: 20 })).status, 403);
    assert.equal((await call(rosterPath, candidate.headers)).status, 403);
    assert.equal((await call(rosterPath, otherInstructor.headers)).status, 403);
    const roster = (await call(rosterPath, instructor.headers)).data;
    assert.deepEqual(roster.map((row: { candidateId: string; score: number | null }) => [row.candidateId, row.score]), [[candidate.id, null]]);
    assert.equal((await call(otherRosterPath, instructor.headers)).status, 403);
    assert.equal((await call(rosterPath, officer.headers)).data.length, 1, "academic oversight can inspect every subject roster");

    assert.equal((await call(gradesPath, officer.headers, { candidateId: outsider.id, score: 10 })).status, 409, "not enrolled in this program");
    assert.equal((await call(gradesPath, officer.headers, { candidateId: candidate.id, score: 21 })).status, 400);
    assert.equal((await call(gradesPath, candidate.headers, { candidateId: candidate.id, score: 20 })).status, 403);
    assert.equal((await call(gradesPath, otherInstructor.headers, { candidateId: candidate.id, score: 12 })).status, 403);
    assert.equal((await call(gradesPath, instructor.headers, { candidateId: candidate.id, score: 15 })).status, 201);
    assert.equal((await call(otherGradesPath, otherInstructor.headers, { candidateId: candidate.id, score: 12 })).status, 201);
    assert.equal((await call(rosterPath, instructor.headers)).data[0].score, 15);

    assert.equal((await call(`/academics/candidates/${candidate.id}/grades`, candidate.headers)).status, 403, "candidates cannot use staff grade-read endpoints");
    const instructorGrades = await call(`/academics/candidates/${candidate.id}/grades`, instructor.headers);
    const otherInstructorGrades = await call(`/academics/candidates/${candidate.id}/grades`, otherInstructor.headers);
    const oversightGrades = await call(`/academics/candidates/${candidate.id}/grades`, officer.headers);
    assert.deepEqual(instructorGrades.data.grades.map((grade: any) => grade.assessment.subject.code), ["CI-101"]);
    assert.deepEqual(otherInstructorGrades.data.grades.map((grade: any) => grade.assessment.subject.code), ["CI-102"]);
    assert.equal(oversightGrades.data.grades.length, 2, "academic oversight can inspect the complete transcript");

    const transcript = await call(`/degree/enrollments/${enrollment.id}/transcript`, candidate.headers);
    assert.equal(transcript.status, 200, JSON.stringify(transcript.data));
    assert.equal(transcript.data.phases[0].subjects.find((subject: any) => subject.code === "CI-101").assessments[0].score, 15);
  } finally {
    if (programId) {
      await prisma.academicGrade.deleteMany({ where: { assessment: { subject: { phase: { programId } } } } });
      await prisma.academicEnrollment.deleteMany({ where: { programId } });
      await prisma.degreeApplication.deleteMany({ where: { targetProgramId: programId } });
      await prisma.trainingProgram.deleteMany({ where: { id: programId } });
    }
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await prisma.$disconnect();
  }
});

test("an accepted applicant becomes a cadet, and graduation cannot be set by hand", { skip: !enabled }, async () => {
  if (process.env.NODE_ENV === "production") throw new Error("Academic integration tests must never run against production.");
  const prisma = new PrismaClient();
  const base = process.env.API_BASE_URL!.replace(/\/$/, "") + "/api/v1";
  const userIds: string[] = [];
  let batchId = "";
  async function account(roleKey: string) {
    const suffix = randomUUID();
    const user = await prisma.user.create({ data: { email: `cadet-${suffix}@example.test`, passwordHash: "!unset", displayName: `Cadet ${roleKey}`, status: "ACTIVE", roles: { create: { role: { connect: { key: roleKey } } } } } });
    userIds.push(user.id);
    const session = await prisma.session.create({ data: { userId: user.id, tokenHash: randomUUID(), expiresAt: new Date(Date.now() + 900_000) } });
    const token = await new JwtService({ secret: process.env.JWT_ACCESS_SECRET ?? "" }).signAsync({ sub: user.id, sid: session.id, roles: [roleKey] }, { expiresIn: 900, issuer: "pmc-ocs-api", audience: "pmc-ocs-web" });
    return { id: user.id, headers: { Authorization: `Bearer ${token}` } };
  }
  async function call(path: string, headers: Record<string, string>, body?: unknown, method = body === undefined ? "GET" : "POST") {
    const response = await fetch(base + path, { method, headers: { origin: process.env.WEB_ORIGIN ?? "http://localhost:3000", ...headers, "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: response.status, data: await response.json().catch(() => null) as any };
  }
  try {
    const applicant = await account("OFFICER_CANDIDATE");
    const staff = await account("SUPER_ADMIN");
    const application = await prisma.application.create({ data: { trackingCode: `CI-${randomUUID().toUpperCase()}`, applicantId: applicant.id, declaredAge: 18, currentRank: "Private", currentUnit: "CI", currentPosition: "Member", course: "CI", program: "CI", status: "ACCEPTED" } });
    const batch = await call("/cadets/batches", staff.headers, { code: `CI-${randomUUID().slice(0, 8)}`, name: "Disposable CI batch" });
    assert.equal(batch.status, 201, JSON.stringify(batch.data));
    batchId = batch.data.id;
    assert.equal((await call("/cadets/enroll", applicant.headers, { applicationId: application.id })).status, 403);
    const cadet = await call("/cadets/enroll", staff.headers, { applicationId: application.id, batchId });
    assert.equal(cadet.status, 201, JSON.stringify(cadet.data));
    assert.equal((await call("/cadets/enroll", staff.headers, { applicationId: application.id })).status, 409);
    const statusPath = `/cadets/${cadet.data.id}/status`;
    assert.equal((await call(statusPath, staff.headers, { status: "GRADUATED" }, "PATCH")).status, 409);
    assert.equal((await call(statusPath, staff.headers, { status: "ON_LEAVE" }, "PATCH")).status, 200);
    assert.equal((await call("/cadets", staff.headers)).data.find((row: { id: string }) => row.id === cadet.data.id).status, "ON_LEAVE");
  } finally {
    await prisma.cadetRecord.deleteMany({ where: { userId: { in: userIds } } });
    if (batchId) await prisma.cadetBatch.deleteMany({ where: { id: batchId } });
    await prisma.application.deleteMany({ where: { applicantId: { in: userIds } } });
    await prisma.userRole.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await prisma.$disconnect();
  }
});
