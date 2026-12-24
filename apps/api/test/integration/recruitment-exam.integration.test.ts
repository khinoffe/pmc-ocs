import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { JwtService } from "@nestjs/jwt";
import { PrismaClient } from "../../src/generated/prisma";

const enabled = process.env.RUN_EXAM_INTEGRATION === "true" &&
  Boolean(process.env.API_BASE_URL) && Boolean(process.env.DATABASE_URL);

test("an applicant can follow an application and resume the entrance exam", { skip: !enabled }, async () => {
  if (process.env.NODE_ENV === "production") throw new Error("Exam integration tests must never run against production.");
  const prisma = new PrismaClient();
  const base = process.env.API_BASE_URL!.replace(/\/$/, "") + "/api/v1";
  const userIds: string[] = [];
  let cycleId = "";

  async function account(roleKey: string) {
    const suffix = randomUUID();
    const user = await prisma.user.create({ data: {
      email: `exam-${suffix}@example.test`, passwordHash: "!unset", displayName: `Exam ${roleKey}`, status: "ACTIVE",
      roles: { create: { role: { connect: { key: roleKey } } } },
    } });
    userIds.push(user.id);
    const session = await prisma.session.create({ data: { userId: user.id, tokenHash: randomUUID(), expiresAt: new Date(Date.now() + 900_000) } });
    const token = await new JwtService({ secret: process.env.JWT_ACCESS_SECRET ?? "" })
      .signAsync({ sub: user.id, sid: session.id, roles: [roleKey] }, { expiresIn: 900, issuer: "pmc-ocs-api", audience: "pmc-ocs-web" });
    return { Authorization: `Bearer ${token}` };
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
    const staff = await account("SUPER_ADMIN");
    const cycle = await prisma.recruitmentCycle.create({ data: { slug: `ci-${randomUUID()}`, title: "Disposable CI cycle", status: "OPEN" } });
    cycleId = cycle.id;

    const submitted = await call("/applications", candidate, { declaredAge: 18, currentRank: "Private", currentUnit: "CI Unit", currentPosition: "Member", course: "CI course", program: "CI program" });
    assert.equal(submitted.status, 201, JSON.stringify(submitted.data));
    const code = submitted.data.trackingCode;
    const mine = async () => (await call("/applications/mine", candidate)).data.find((row: { trackingCode: string }) => row.trackingCode === code);
    assert.equal((await mine()).status, "SUBMITTED");

    const queued = (await call(`/applications?search=${code}`, staff)).data.data[0];
    assert.ok(queued, "staff find the application");
    const corrected = { declaredAge: 19, currentRank: "Private", currentUnit: "CI Unit 2", currentPosition: "Member", course: "CI course", program: "CI program" };
    const editPath = `/applications/mine/${code}`;
    assert.equal((await call(editPath, candidate, corrected, "PATCH")).status, 409, "no edit unless returned");
    assert.equal((await call(`/applications/${queued.id}/status`, staff, { status: "FOR_CORRECTION", notes: "Fix the unit" }, "PATCH")).status, 200);
    assert.equal((await mine()).correctionNote, "Fix the unit");
    assert.equal((await call(editPath, staff, corrected, "PATCH")).status, 404, "only the owner can edit");
    assert.equal((await call(editPath, candidate, corrected, "PATCH")).status, 200);
    const again = await mine();
    assert.deepEqual([again.status, again.currentUnit, again.correctionNote], ["SUBMITTED", "CI Unit 2", null]);
    for (const status of ["UNDER_REVIEW", "FOR_EXAMINATION"]) {
      assert.equal((await call(`/applications/${queued.id}/status`, staff, { status }, "PATCH")).status, 200);
    }

    const exam = await call("/screening/exams", staff, { cycleId, title: "CI exam", durationMinutes: 30, totalPoints: 2, passingPoints: 1 });
    assert.equal(exam.status, 201, JSON.stringify(exam.data));
    assert.equal((await call(`/screening/exams/${exam.data.id}/questions`, staff, { prompt: "Disposable question", options: ["a", "b"], correctOptionIndex: 1, points: 2, position: 0 })).status, 201);
    assert.equal((await call(`/screening/exams/${exam.data.id}/publish`, staff, undefined, "POST")).status, 201);

    const startPath = `/screening/exams/${exam.data.id}/applications/${queued.id}/start`;
    const first = await call(startPath, candidate, undefined, "POST");
    assert.equal(first.status, 201, JSON.stringify(first.data));
    const questionId = first.data.questions[0].id;
    assert.equal(first.data.questions[0].correctOptionIndex, undefined, "the answer key is not sent");
    const answersPath = `/screening/attempts/${first.data.id}/answers`;
    assert.equal((await call(answersPath, candidate, { answers: { [questionId]: 9 } })).status, 400);
    assert.equal((await call(answersPath, staff, { answers: { [questionId]: 1 } })).status, 404, "only the owner can save");
    assert.equal((await call(answersPath, candidate, { answers: { [questionId]: 1 } })).status, 201);

    const listed = (await call("/screening/candidate/exams", candidate)).data;
    assert.equal(listed[0]?.inProgress, true, "a running attempt stays listed");
    const resumed = await call(startPath, candidate, undefined, "POST");
    assert.equal(resumed.data.id, first.data.id);
    assert.equal(resumed.data.expiresAt, first.data.expiresAt, "resuming does not extend the deadline");
    assert.deepEqual(resumed.data.answers, { [questionId]: 1 });

    const result = await call(`/screening/attempts/${first.data.id}/submit`, candidate, { answers: resumed.data.answers });
    assert.equal(result.status, 201, JSON.stringify(result.data));
    assert.equal(result.data.score, 2);
    assert.equal((await mine()).status, "PASSED");
    assert.equal((await call(startPath, candidate, undefined, "POST")).status, 404);
    assert.equal((await call(answersPath, candidate, { answers: { [questionId]: 0 } })).status, 409);
    assert.equal((await call(`/applications?status=PASSED&search=${code}`, staff)).data.data.length, 1);

    // A held exam that runs out of time: saved answers are graded, and nothing shows until release.
    const late = await account("OFFICER_CANDIDATE");
    const second = await call("/applications", late, { declaredAge: 18, currentRank: "Private", currentUnit: "CI Unit", currentPosition: "Member", course: "CI course", program: "CI program" });
    assert.equal(second.status, 201, JSON.stringify(second.data));
    const lateRow = (await call(`/applications?search=${second.data.trackingCode}`, staff)).data.data[0];
    for (const status of ["UNDER_REVIEW", "FOR_EXAMINATION"]) await call(`/applications/${lateRow.id}/status`, staff, { status }, "PATCH");
    const held = await call("/screening/exams", staff, { cycleId, title: "CI held exam", durationMinutes: 30, totalPoints: 2, passingPoints: 1, holdResults: true });
    assert.equal(held.status, 201, JSON.stringify(held.data));
    await call(`/screening/exams/${held.data.id}/questions`, staff, { prompt: "Disposable question", options: ["a", "b"], correctOptionIndex: 1, points: 2, position: 0 });
    await call(`/screening/exams/${held.data.id}/publish`, staff, undefined, "POST");
    const running = await call(`/screening/exams/${held.data.id}/applications/${lateRow.id}/start`, late, undefined, "POST");
    assert.equal(running.status, 201, JSON.stringify(running.data));
    const lateQuestion = running.data.questions[0].id;
    assert.equal((await call(`/screening/attempts/${running.data.id}/answers`, late, { answers: { [lateQuestion]: 1 } })).status, 201);
    await prisma.examAttempt.update({ where: { id: running.data.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    const timedOut = await call(`/screening/attempts/${running.data.id}/submit`, late, { answers: { [lateQuestion]: 0 } });
    assert.deepEqual([timedOut.status, timedOut.data.status, timedOut.data.held, timedOut.data.score], [201, "EXPIRED", true, undefined]);
    const hidden = (await call("/screening/candidate/results", late)).data[0];
    assert.deepEqual([hidden.held, hidden.score, hidden.passed], [true, null, null]);
    assert.equal((await call(`/screening/exams/${held.data.id}/release`, late, undefined, "POST")).status, 403);
    assert.equal((await call(`/screening/exams/${held.data.id}/release`, staff, undefined, "POST")).data.released, 1);
    assert.equal((await call(`/screening/exams/${held.data.id}/release`, staff, undefined, "POST")).data.released, 0);
    const shown = (await call("/screening/candidate/results", late)).data[0];
    assert.deepEqual([shown.held, shown.score, shown.passed], [false, 2, true], "the answer saved in time counts");
    assert.equal((await call("/applications/mine", late)).data[0].status, "PASSED");
  } finally {
    if (cycleId) {
      await prisma.examAttempt.deleteMany({ where: { exam: { cycleId } } });
      await prisma.application.deleteMany({ where: { recruitmentCycleId: cycleId } });
      await prisma.recruitmentCycle.deleteMany({ where: { id: cycleId } });
    }
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await prisma.$disconnect();
  }
});
