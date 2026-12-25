import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { JwtService } from "@nestjs/jwt";
import { PrismaClient } from "../../src/generated/prisma";

const enabled = process.env.RUN_PERSONNEL_INTEGRATION === "true" &&
  Boolean(process.env.API_BASE_URL) && Boolean(process.env.DATABASE_URL);

test("staff are registered and reassigned with a history", { skip: !enabled }, async () => {
  if (process.env.NODE_ENV === "production") throw new Error("Personnel integration tests must never run against production.");
  const prisma = new PrismaClient();
  const base = process.env.API_BASE_URL!.replace(/\/$/, "") + "/api/v1";
  const userIds: string[] = [];

  async function account(roleKey: string) {
    const suffix = randomUUID();
    const user = await prisma.user.create({ data: {
      email: `personnel-${suffix}@example.test`, passwordHash: "!unset", displayName: `Personnel ${roleKey} ${suffix.slice(0, 8)}`, status: "ACTIVE",
      roles: { create: { role: { connect: { key: roleKey } } } },
    } });
    userIds.push(user.id);
    const session = await prisma.session.create({ data: { userId: user.id, tokenHash: randomUUID(), expiresAt: new Date(Date.now() + 900_000) } });
    const token = await new JwtService({ secret: process.env.JWT_ACCESS_SECRET ?? "" })
      .signAsync({ sub: user.id, sid: session.id, roles: [roleKey] }, { expiresIn: 900, issuer: "pmc-ocs-api", audience: "pmc-ocs-web" });
    return { id: user.id, name: user.displayName, headers: { Authorization: `Bearer ${token}` } };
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
    const admin = await account("SUPER_ADMIN");
    const staff = await account("INSTRUCTOR");
    const candidate = await account("OFFICER_CANDIDATE");

    const found = (name: string) => call(`/personnel/accounts?q=${encodeURIComponent(name)}`, admin.headers);
    assert.equal((await found(staff.name)).data[0]?.id, staff.id);
    assert.equal((await found(candidate.name)).data.length, 0, "candidate-only accounts are not employees");
    assert.equal((await call("/personnel/accounts?q=Personnel", staff.headers)).status, 403);

    const positions = (await call("/organization/positions", admin.headers)).data;
    const units = (await call("/organization/units", admin.headers)).data;
    const rank = (await call("/organization/ranks", admin.headers)).data[0];
    const head = positions.find((row: { code: string }) => row.code === "HEAD_INSTRUCTOR");
    assert.deepEqual([head.officialTitle, head.classification, head.officeCode], ["Head Instructor", "LOW_RANK", "OTAA"]);
    assert.ok(!positions.some((row: { code: string }) => row.code === "HEAD_FACULTY"), "retired positions are not offered");
    const unit = (code: string) => units.find((row: { code: string }) => row.code === code).id;

    const base = { userId: staff.id, personnelNumber: `CI-${randomUUID().slice(0, 12)}`, rankId: rank.id, positionId: head.id };
    assert.equal((await call("/personnel", admin.headers, { ...base, organizationUnitId: unit("OPAA") })).status, 409, "wrong office");
    const created = await call("/personnel", admin.headers, { ...base, organizationUnitId: unit("OTAA") });
    assert.equal(created.status, 201, JSON.stringify(created.data));
    const path = `/personnel/${created.data.id}`;
    assert.equal((await call(path, admin.headers, { organizationUnitId: unit("ODPA") }, "PATCH")).status, 409);
    assert.equal((await call(path, admin.headers, { positionId: null }, "PATCH")).status, 200);

    const history = (await call(`${path}/history`, admin.headers)).data;
    assert.equal(history.length, 2);
    assert.deepEqual([history[0].metadata.from.position, history[0].metadata.to.position, history[0].actor], ["Head Instructor", null, admin.name]);
    assert.equal((await call("/personnel/me", staff.headers)).data.record.personnelNumber, base.personnelNumber);
    assert.equal((await call("/personnel/me", candidate.headers)).data.record, null);
    assert.equal((await call("/personnel", staff.headers)).status, 403);
  } finally {
    await prisma.personnelRecord.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await prisma.$disconnect();
  }
});
