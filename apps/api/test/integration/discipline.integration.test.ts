import test from "node:test";
import assert from "node:assert/strict";
import { PrismaClient } from "../../src/generated/prisma";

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
