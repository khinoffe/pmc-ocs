import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { JwtService } from "@nestjs/jwt";
import { PrismaClient } from "../../src/generated/prisma";

const enabled = process.env.RUN_SEARCH_INTEGRATION === "true" &&
  Boolean(process.env.API_BASE_URL) && Boolean(process.env.DATABASE_URL);

test("search returns only the record types an account may read", { skip: !enabled }, async () => {
  if (process.env.NODE_ENV === "production") throw new Error("Search integration tests must never run against production.");
  const prisma = new PrismaClient();
  const base = process.env.API_BASE_URL!.replace(/\/$/, "") + "/api/v1";
  const userIds: string[] = [];
  let applicationId = "";

  async function account(roleKey: string) {
    const suffix = randomUUID();
    const user = await prisma.user.create({ data: {
      email: `search-${suffix}@example.test`, passwordHash: "!unset", displayName: `Searchable ${roleKey}`, status: "ACTIVE",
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
    const logistics = await account("LOGISTICS_OFFICER");
    const trackingCode = `CI-SR-${randomUUID().slice(0, 8)}`;
    applicationId = (await prisma.application.create({ data: {
      trackingCode, applicantId: userIds[0]!, declaredAge: 20, currentRank: "CI", currentUnit: "CI",
      currentPosition: "CI", course: "CI", program: "CI",
    } })).id;
    const labels = async (who: Record<string, string>) => {
      const result = await call(`/search?q=${trackingCode}`, who);
      assert.equal(result.status, 200, JSON.stringify(result.data));
      return result.data.sections.map((section: { label: string }) => section.label);
    };
    assert.deepEqual(await labels(recruiter), ["Applications"]);
    assert.deepEqual(await labels(candidate), [], "a candidate cannot search records");
    assert.deepEqual(await labels(logistics), []);
    assert.equal((await call(`/search?q=${trackingCode}`, {})).status, 401);
  } finally {
    if (applicationId) await prisma.application.deleteMany({ where: { id: applicationId } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await prisma.$disconnect();
  }
});
