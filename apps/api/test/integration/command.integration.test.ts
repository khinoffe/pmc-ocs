import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { JwtService } from "@nestjs/jwt";
import { PrismaClient } from "../../src/generated/prisma";

const enabled = process.env.RUN_COMMAND_INTEGRATION === "true" &&
  Boolean(process.env.API_BASE_URL) && Boolean(process.env.DATABASE_URL);

test("the command overview is restricted and carries counts only", { skip: !enabled }, async () => {
  if (process.env.NODE_ENV === "production") throw new Error("Command integration tests must never run against production.");
  const prisma = new PrismaClient();
  const base = process.env.API_BASE_URL!.replace(/\/$/, "") + "/api/v1";
  const userIds: string[] = [];

  async function account(roleKey: string) {
    const suffix = randomUUID();
    const user = await prisma.user.create({ data: {
      email: `command-${suffix}@example.test`, passwordHash: "!unset", displayName: `Command ${roleKey}`, status: "ACTIVE",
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

  try {
    const candidate = await account("OFFICER_CANDIDATE");
    const recruiter = await account("RECRUITMENT_OFFICER");
    const superintendent = await account("OCS_SUPERINTENDENT");
    const administrator = await account("SUPER_ADMIN");

    assert.equal((await call("/command/overview", candidate)).status, 403);
    assert.equal((await call("/command/overview", recruiter)).status, 403, "report readers are not command");
    const overview = await call("/command/overview", superintendent);
    assert.equal(overview.status, 200, JSON.stringify(overview.data));
    assert.equal(overview.data.audit, null, "audit summary needs audit.read");
    assert.ok(!JSON.stringify(overview.data).includes("@example.test"), "no contact data");
    assert.ok(!JSON.stringify(overview.data).includes("Command "), "no names");
    assert.ok(Array.isArray((await call("/command/overview", administrator)).data.audit));
  } finally {
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await prisma.$disconnect();
  }
});
