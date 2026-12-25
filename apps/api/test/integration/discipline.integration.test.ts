import test from "node:test";
import assert from "node:assert/strict";
import { PrismaClient } from "../../src/generated/prisma";
import argon2 from "argon2";
import { JwtService } from "@nestjs/jwt";
import { randomUUID } from "node:crypto";

const enabled = process.env.RUN_DISCIPLINE_INTEGRATION === "true" &&
  Boolean(process.env.API_BASE_URL) && Boolean(process.env.DATABASE_URL);

test("Phase 11 discipline routes are mounted and protected; tiered permissions are seeded", { skip: !enabled }, async () => {
  if (process.env.NODE_ENV === "production") throw new Error("Discipline integration tests must never run against production.");
  const prisma = new PrismaClient();
  const baseUrl = process.env.API_BASE_URL!.replace(/\/$/, "");
  try {
    await prisma.$connect();
    for (const route of [
      { path: "/discipline/cases", method: "GET" },
      { path: "/discipline/cases/example", method: "GET" },
      { path: "/discipline/appeals/example/review", method: "POST" },
      { path: "/discipline/cases/example/dismiss", method: "POST" },
      { path: "/discipline/cases/example/evidence", method: "POST" },
      { path: "/discipline/cases/example/evidence/example-file", method: "GET" },
    ]) {
      const response = await fetch(baseUrl + "/api/v1" + route.path, { method: route.method, headers: { "Content-Type": "application/json" }, body: route.method === "POST" ? JSON.stringify({ status: "UPHELD", reviewNotes: "CI authorization probe" }) : undefined });
      assert.equal(response.status, 401, `${route.method} ${route.path} must require authentication (received ${response.status})`);
    }

    const roles = await prisma.role.findMany({
      where: { key: { in: ["DISCIPLINARY_OFFICER", "OCS_SUPERINTENDENT", "OFFICER_CANDIDATE"] } },
      select: { key: true, permissions: { select: { permission: { select: { key: true } } } } },
    });
    const permissions = new Map(roles.map((r) => [r.key, new Set(r.permissions.map((p) => p.permission.key))]));
    for (const key of ["discipline.report", "discipline.assign", "discipline.investigate", "discipline.decide", "discipline.appeal", "discipline.close"]) {
      assert.ok(permissions.get("DISCIPLINARY_OFFICER")?.has(key), `ODPA disciplinary role must have ${key}`);
    }
    assert.ok(permissions.get("OCS_SUPERINTENDENT")?.has("discipline.command.decide"), "School Command role must decide major and critical cases");
    assert.ok(permissions.get("OCS_SUPERINTENDENT")?.has("discipline.command.review"), "School Command role must review escalated cases");
    assert.ok(permissions.get("OFFICER_CANDIDATE")?.has("discipline.appeal"), "Cadet/applicant self-service role must be able to appeal");
    assert.ok(permissions.get("OFFICER_CANDIDATE")?.has("discipline.read"), "Cadet/applicant self-service role must be able to view permitted own case records");
  } finally {
    await prisma.$disconnect();
  }
});

test("Phase 11 authenticated case lifecycle works end to end with isolated test accounts", { skip: !enabled }, async () => {
  if (process.env.NODE_ENV === "production") throw new Error("Discipline end-to-end tests must never run against production.");
  const prisma = new PrismaClient();
  const baseUrl = process.env.API_BASE_URL!.replace(/\/$/, "");
  const createdUserIds: string[] = [];
  const createdCaseIds: string[] = [];
  const password = "Phase11-Test-Password-Only";
  async function account(roleKey: string, label: string) {
    const suffix = randomUUID();
    const user = await prisma.user.create({
      data: {
        email: `phase11-${label}-${suffix}@example.test`,
        passwordHash: await argon2.hash(password),
        displayName: `Phase 11 ${label}`,
        robloxUsername: `P11_${label}_${suffix.slice(0, 8)}`,
        status: "ACTIVE",
        roles: { create: { role: { connect: { key: roleKey } } } },
      },
    });
    createdUserIds.push(user.id);
    const session = await prisma.session.create({
      data: { userId: user.id, tokenHash: randomUUID(), expiresAt: new Date(Date.now() + 15 * 60 * 1000) },
    });
    const jwt = new JwtService({ secret: process.env.JWT_ACCESS_SECRET ?? "" });
    const accessToken = await jwt.signAsync(
      { sub: user.id, sid: session.id, roles: [roleKey] },
      { expiresIn: 900, issuer: "pmc-ocs-api", audience: "pmc-ocs-web" },
    );
    return { user, headers: { Authorization: `Bearer ${accessToken}` } };
  }
  async function request<T>(path: string, actor: { headers: Record<string, string> }, method = "GET", body?: unknown) {
    const response = await fetch(baseUrl + "/api/v1" + path, {
      method,
      headers: { origin: process.env.WEB_ORIGIN ?? "http://localhost:3000", ...actor.headers, ...(body instanceof FormData ? {} : { "Content-Type": "application/json" }) },
      body: body === undefined ? undefined : body instanceof FormData ? body : JSON.stringify(body),
    });
    const data = method === "GET" && response.headers.get("content-disposition") ? await response.arrayBuffer() : await response.json().catch(() => ({}));
    return { response, data: data as T };
  }
  try {
    await prisma.$connect();
    const reporter = await account("DISCIPLINARY_OFFICER", "Reporter");
    const investigator = await account("DISCIPLINARY_OFFICER", "Investigator");
    const decider = await account("DISCIPLINARY_OFFICER", "Decider");
    const subject = await account("OFFICER_CANDIDATE", "Subject");
    const reviewer = await account("OCS_SUPERINTENDENT", "Reviewer");

    const reported = await request<{ id: string }>("/discipline/cases", reporter, "POST", {
      subjectId: subject.user.id,
      subjectType: "CADET",
      severity: "MINOR",
      category: "CI lifecycle test",
      description: "Disposable test incident for the Phase 11 lifecycle.",
      incidentAt: new Date().toISOString(),
    });
    assert.equal(reported.response.status, 201);
    createdCaseIds.push(reported.data.id);
    const casePath = `/discipline/cases/${reported.data.id}`;

    const assigned = await request(casePath + "/assign", reporter, "POST", { assigneeId: investigator.user.id });
    assert.equal(assigned.response.status, 201);
    const investigated = await request(casePath + "/investigation", investigator, "POST", { notes: "Test investigation note recorded." });
    assert.equal(investigated.response.status, 201);

    const form = new FormData();
    form.append("file", new Blob(["%PDF-1.4\\nPhase 11 evidence test"], { type: "application/pdf" }), "phase11-evidence.pdf");
    form.append("description", "Disposable CI evidence file.");
    const uploaded = await request<{ id: string }>(casePath + "/evidence", investigator, "POST", form);
    assert.equal(uploaded.response.status, 201);
    const downloaded = await request<ArrayBuffer>(casePath + "/evidence/" + uploaded.data.id, investigator);
    assert.equal(downloaded.response.status, 200);
    assert.equal(Buffer.from(downloaded.data).subarray(0, 5).toString("ascii"), "%PDF-");
    const deniedDownload = await request(casePath + "/evidence/" + uploaded.data.id, subject);
    assert.equal(deniedDownload.response.status, 403);

    assert.equal((await request(casePath, decider)).response.status, 403, "not assigned and not yet up for decision");
    assert.equal((await request(casePath + "/evidence/" + uploaded.data.id, decider)).response.status, 403);
    const found = await request<{ id: string }[]>(`/discipline/accounts?q=${encodeURIComponent(subject.user.robloxUsername!)}`, reporter);
    assert.equal(found.data[0]?.id, subject.user.id);
    assert.equal((await request(casePath + "/send-for-decision", decider, "POST")).response.status, 403);
    assert.equal((await request(casePath + "/send-for-decision", investigator, "POST")).response.status, 201);
    assert.equal((await request(casePath, decider)).response.status, 200);
    const decided = await request(casePath + "/decision", decider, "POST", {
      outcome: "Written warning",
      rationale: "Disposable CI decision with a sufficient written rationale.",
    });
    assert.equal(decided.response.status, 201);

    const appealed = await request<{ id: string }>(casePath + "/appeals", subject, "POST", {
      reason: "Disposable CI appeal requesting independent review.",
    });
    assert.equal(appealed.response.status, 201);
    const reviewed = await request("/discipline/appeals/" + appealed.data.id + "/review", reviewer, "POST", {
      status: "UPHELD",
      reviewNotes: "Independent CI appeal review completed.",
    });
    assert.equal(reviewed.response.status, 201);

    const closed = await request(casePath + "/close", reporter, "POST", { notes: "All disposable CI actions completed." });
    assert.equal(closed.response.status, 201);
    const finalCase = await request<{ status: string }>(casePath, reporter);
    assert.equal(finalCase.response.status, 200);
    assert.equal(finalCase.data.status, "CLOSED");
  } finally {
    if (createdCaseIds.length) await prisma.disciplineCase.deleteMany({ where: { id: { in: createdCaseIds } } });
    if (createdUserIds.length) {
      await prisma.session.deleteMany({ where: { userId: { in: createdUserIds } } });
      await prisma.userRole.deleteMany({ where: { userId: { in: createdUserIds } } });
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    }
    await prisma.$disconnect();
  }
});
