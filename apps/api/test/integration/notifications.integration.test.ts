import test from "node:test";
import assert from "node:assert/strict";
import { PrismaClient } from "../../src/generated/prisma";
import { JwtService } from "@nestjs/jwt";
import { randomUUID } from "node:crypto";

const enabled = process.env.RUN_NOTIFICATION_INTEGRATION === "true" &&
  Boolean(process.env.API_BASE_URL) && Boolean(process.env.DATABASE_URL);

test("Phase 12 notification endpoints isolate recipients and persist preferences", { skip: !enabled }, async () => {
  if (process.env.NODE_ENV === "production") throw new Error("Notification integration tests must never run against production.");
  const prisma = new PrismaClient();
  const baseUrl = process.env.API_BASE_URL!.replace(/\/$/, "");
  const userIds: string[] = [];
  const notificationIds: string[] = [];
  const passwordHash = "unused-in-this-session-auth-test";
  async function createActor(label: string) {
    const suffix = randomUUID();
    const user = await prisma.user.create({
      data: {
        email: `phase12-${label}-${suffix}@example.test`,
        passwordHash,
        displayName: `Phase 12 ${label}`,
        robloxUsername: `P12_${label}_${suffix.slice(0, 8)}`,
        status: "ACTIVE",
        roles: { create: { role: { connect: { key: "OFFICER_CANDIDATE" } } } },
      },
    });
    userIds.push(user.id);
    const session = await prisma.session.create({
      data: { userId: user.id, tokenHash: randomUUID(), expiresAt: new Date(Date.now() + 15 * 60 * 1000) },
    });
    const jwt = new JwtService({ secret: process.env.JWT_ACCESS_SECRET ?? "" });
    const token = await jwt.signAsync(
      { sub: user.id, sid: session.id, roles: ["OFFICER_CANDIDATE"] },
      { expiresIn: 900, issuer: "pmc-ocs-api", audience: "pmc-ocs-web" },
    );
    return { user, headers: { Authorization: `Bearer ${token}` } };
  }
  async function call<T>(path: string, actor: { headers: Record<string, string> }, method = "GET", body?: unknown) {
    const response = await fetch(baseUrl + "/api/v1" + path, {
      method,
      headers: { origin: process.env.WEB_ORIGIN ?? "http://localhost:3000", ...actor.headers, ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { response, data: await response.json().catch(() => ({})) as T };
  }
  try {
    await prisma.$connect();
    const recipient = await createActor("Recipient");
    const other = await createActor("Other");
    const own = await prisma.notification.create({
      data: { userId: recipient.user.id, type: "APPLICATION_UPDATE", title: "Your application", message: "Your application has an update." },
    });
    const foreign = await prisma.notification.create({
      data: { userId: other.user.id, type: "SYSTEM_NOTICE", title: "Private notice", message: "This belongs to another user." },
    });
    notificationIds.push(own.id, foreign.id);

    const listed = await call<{ data: Array<{ id: string }> }>("/notifications?page=1&pageSize=20", recipient);
    assert.equal(listed.response.status, 200);
    assert.ok(listed.data.data.some((item) => item.id === own.id));
    assert.equal(listed.data.data.some((item) => item.id === foreign.id), false);

    const count = await call<{ count: number }>("/notifications/unread-count", recipient);
    assert.equal(count.data.count, 1);
    const denied = await call("/notifications/" + foreign.id + "/read", recipient, "PATCH");
    assert.equal(denied.response.status, 404);

    const marked = await call("/notifications/" + own.id + "/read", recipient, "PATCH");
    assert.equal(marked.response.status, 200);
    const afterRead = await call<{ count: number }>("/notifications/unread-count", recipient);
    assert.equal(afterRead.data.count, 0);

    await prisma.notification.create({
      data: { userId: recipient.user.id, type: "EXAM_RESULT", title: "Exam result", message: "Your exam has been processed." },
    });
    const allRead = await call<{ updated: number }>("/notifications/read-all", recipient, "POST");
    assert.equal(allRead.response.status, 201);
    const afterAll = await call<{ count: number }>("/notifications/unread-count", recipient);
    assert.equal(afterAll.data.count, 0);

    const defaults = await call<Array<{ type: string; inAppEnabled: boolean; emailEnabled: boolean }>>("/notifications/preferences", recipient);
    assert.equal(defaults.response.status, 200);
    assert.ok(defaults.data.length >= 8);
    assert.ok(defaults.data.every((item) => item.inAppEnabled && !item.emailEnabled));

    const saved = await call<{ type: string; emailEnabled: boolean }>("/notifications/preferences", recipient, "PUT", {
      type: "APPLICATION_UPDATE", inAppEnabled: true, emailEnabled: true,
    });
    assert.equal(saved.response.status, 200);
    assert.equal(saved.data.emailEnabled, true);
  } finally {
    if (notificationIds.length) await prisma.notification.deleteMany({ where: { id: { in: notificationIds } } });
    if (userIds.length) {
      await prisma.notification.deleteMany({ where: { userId: { in: userIds } } });
      await prisma.notificationPreference.deleteMany({ where: { userId: { in: userIds } } });
      await prisma.session.deleteMany({ where: { userId: { in: userIds } } });
      await prisma.userRole.deleteMany({ where: { userId: { in: userIds } } });
      await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    }
    await prisma.$disconnect();
  }
});
