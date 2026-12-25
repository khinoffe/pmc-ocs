import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { JwtService } from "@nestjs/jwt";
import { PrismaClient } from "../../src/generated/prisma";

const enabled = process.env.RUN_DEGREE_INTEGRATION === "true" &&
  Boolean(process.env.API_BASE_URL) && Boolean(process.env.DATABASE_URL);

test("a degree application stays findable from draft to decision", { skip: !enabled }, async () => {
  if (process.env.NODE_ENV === "production") throw new Error("Degree integration tests must never run against production.");
  const prisma = new PrismaClient();
  const base = process.env.API_BASE_URL!.replace(/\/$/, "") + "/api/v1";
  const userIds: string[] = [];
  let applicationId = "";
  let requirementId = "";

  async function account(roleKey: string) {
    const suffix = randomUUID();
    const user = await prisma.user.create({ data: {
      email: `degree-${suffix}@example.test`, passwordHash: "!unset", displayName: `Degree ${roleKey}`, status: "ACTIVE",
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
      method, headers: { origin: process.env.WEB_ORIGIN ?? "http://localhost:3000", ...headers, ...(form ? {} : { "Content-Type": "application/json" }) },
      body: body === undefined ? undefined : form ? body : JSON.stringify(body),
    });
    return { status: response.status, data: await response.json().catch(() => null) as any };
  }
  const ids = (rows: { id: string }[]) => rows.map((row) => row.id);

  try {
    const candidate = await account("OFFICER_CANDIDATE");
    const registrar = await account("REGISTRAR");
    const program = await prisma.trainingProgram.findUniqueOrThrow({ where: { code: "BMS" } });

    const requirement = await call(`/degree/registrar/programs/${program.id}/requirements`, registrar, { code: `CI-${randomUUID().slice(0, 8)}`, title: "Disposable CI document" });
    assert.equal(requirement.status, 201, JSON.stringify(requirement.data));
    requirementId = requirement.data.id;

    const draft = await call("/degree/applications", candidate, { targetProgramId: program.id });
    assert.equal(draft.status, 201, JSON.stringify(draft.data));
    applicationId = draft.data.id;
    assert.ok(ids((await call("/degree/applications/mine", candidate)).data).includes(applicationId), "applicant sees the draft");
    assert.ok(!ids((await call("/degree/registrar/applications", registrar)).data).includes(applicationId), "staff do not see drafts");

    assert.equal((await call(`/degree/applications/${applicationId}/submit`, candidate, undefined, "POST")).status, 400, "required document blocks submission");
    const form = new FormData();
    form.set("requirementId", requirementId);
    form.set("file", new Blob(["%PDF-1.4 ci"], { type: "application/pdf" }), "ci.pdf");
    const upload = await call(`/degree/applications/${applicationId}/documents`, candidate, form);
    assert.equal(upload.status, 201, JSON.stringify(upload.data));
    assert.equal((await call(`/degree/applications/${applicationId}/submit`, candidate, undefined, "POST")).status, 201);

    const queued = (await call("/degree/registrar/applications", registrar)).data.find((row: { id: string }) => row.id === applicationId);
    assert.ok(queued, "submitted application reaches the staff queue");
    assert.equal(queued.submissions.length, 1, "the uploaded document is attached");

    assert.equal((await call(`/degree/registrar/documents/${upload.data.id}/review`, registrar, { status: "ACCEPTED" })).status, 201);
    const decision = await call(`/degree/registrar/applications/${applicationId}/decision`, registrar, { decision: "APPROVED" });
    assert.equal(decision.status, 201, JSON.stringify(decision.data));

    assert.ok(!ids((await call("/degree/registrar/applications", registrar)).data).includes(applicationId));
    const decided = (await call("/degree/registrar/applications?view=decided", registrar)).data.find((row: { id: string }) => row.id === applicationId);
    assert.ok(decided?.enrollment?.enrollmentNumber, "approved application stays findable with its enrollment");
    const mine = (await call("/degree/applications/mine", candidate)).data.find((row: { id: string }) => row.id === applicationId);
    assert.equal(mine.status, "APPROVED");
    assert.equal((await call("/degree/registrar/applications?view=decided", candidate)).status, 403, "applicants cannot read the staff history");
  } finally {
    if (applicationId) {
      await prisma.academicEnrollment.deleteMany({ where: { userId: { in: userIds } } });
      await prisma.degreeApplication.deleteMany({ where: { id: applicationId } });
    }
    if (requirementId) await prisma.degreeAdmissionRequirement.deleteMany({ where: { id: requirementId } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await prisma.$disconnect();
  }
});
