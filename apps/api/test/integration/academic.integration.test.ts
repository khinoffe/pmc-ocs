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
      method, headers: { ...headers, ...(form ? {} : { "Content-Type": "application/json" }) },
      body: body === undefined ? undefined : form ? body : JSON.stringify(body),
    });
    return { status: response.status, data: await response.json().catch(() => null) as any };
  }
  try {
    const candidate = await account("OFFICER_CANDIDATE");
    const outsider = await account("OFFICER_CANDIDATE");
    const officer = await account("TRAINING_OFFICER");
    const program = await prisma.trainingProgram.create({ data: {
      code: `CI-${randomUUID().slice(0, 8)}`, name: "Disposable CI program",
      phases: { create: { code: "P1", name: "Phase 1", sequence: 1, subjects: { create: { code: "CI-101", title: "CI subject", units: 3 } } } },
    }, include: { phases: { include: { subjects: true } } } });
    programId = program.id;
    const subjectId = program.phases[0]!.subjects[0]!.id;
    const degreeApplication = await prisma.degreeApplication.create({ data: { applicationNumber: `CI-${randomUUID()}`, userId: candidate.id, targetProgramId: program.id, status: "APPROVED" } });
    const enrollment = await prisma.academicEnrollment.create({ data: { enrollmentNumber: `CI-${randomUUID()}`, userId: candidate.id, programId: program.id, degreeLevel: "BACHELORS", degreeApplicationId: degreeApplication.id } });

    const assessment = await call(`/academics/subjects/${subjectId}/assessments`, officer.headers, { title: "CI quiz", maxScore: 20 });
    assert.equal(assessment.status, 201, JSON.stringify(assessment.data));
    const rosterPath = `/academics/assessments/${assessment.data.id}/roster`;
    const gradesPath = `/academics/assessments/${assessment.data.id}/grades`;
    assert.equal((await call(rosterPath, candidate.headers)).status, 403);
    const roster = (await call(rosterPath, officer.headers)).data;
    assert.deepEqual(roster.map((row: { candidateId: string; score: number | null }) => [row.candidateId, row.score]), [[candidate.id, null]]);

    assert.equal((await call(gradesPath, officer.headers, { candidateId: outsider.id, score: 10 })).status, 409, "not enrolled in this program");
    assert.equal((await call(gradesPath, officer.headers, { candidateId: candidate.id, score: 21 })).status, 400);
    assert.equal((await call(gradesPath, candidate.headers, { candidateId: candidate.id, score: 20 })).status, 403);
    assert.equal((await call(gradesPath, officer.headers, { candidateId: candidate.id, score: 15 })).status, 201);
    assert.equal((await call(rosterPath, officer.headers)).data[0].score, 15);

    const transcript = await call(`/degree/enrollments/${enrollment.id}/transcript`, candidate.headers);
    assert.equal(transcript.status, 200, JSON.stringify(transcript.data));
    assert.equal(transcript.data.phases[0].subjects[0].assessments[0].score, 15);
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
