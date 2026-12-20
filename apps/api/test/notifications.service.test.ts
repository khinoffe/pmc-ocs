import test from "node:test";
import assert from "node:assert/strict";
import { NotificationsService } from "../src/notifications/notifications.service";
import { NotificationType } from "../src/generated/prisma";

function makeService(options: { preference?: any; user?: any } = {}) {
  const calls: Array<{ model: string; args: any }> = [];
  const prisma: any = {
    user: { findUnique: async () => options.user ?? { email: "candidate@example.test", emailVerifiedAt: new Date(), status: "ACTIVE" } },
    notificationPreference: {
      findUnique: async () => options.preference ?? null,
      findMany: async () => [],
      upsert: async (args: any) => { calls.push({ model: "notificationPreference.upsert", args }); return args.create; },
    },
    notification: {
      create: async (args: any) => { calls.push({ model: "notification.create", args }); return { id: "notification-1", ...args.data }; },
      count: async (args: any) => { calls.push({ model: "notification.count", args }); return 2; },
      findMany: async (args: any) => { calls.push({ model: "notification.findMany", args }); return []; },
      updateMany: async (args: any) => { calls.push({ model: "notification.updateMany", args }); return { count: 1 }; },
      findFirst: async (args: any) => { calls.push({ model: "notification.findFirst", args }); return { id: "notification-1", readAt: new Date() }; },
    },
    auditEvent: { create: async (args: any) => { calls.push({ model: "auditEvent.create", args }); } },
    $transaction: async (operations: Promise<unknown>[]) => Promise.all(operations),
  };
  const mailerCalls: any[] = [];
  const mailer: any = {
    isConfigured: () => true,
    sendNotificationEmail: async (args: any) => { mailerCalls.push(args); return true; },
  };
  return { service: new NotificationsService(prisma, mailer), calls, mailerCalls };
}

test("notification defaults to in-app and does not email without explicit opt-in", async () => {
  const { service, calls, mailerCalls } = makeService();
  await service.notify({ userId: "user-1", type: NotificationType.APPLICATION_UPDATE, title: "Application update", message: "Your application changed." });
  assert.ok(calls.some((call) => call.model === "notification.create"));
  assert.equal(mailerCalls.length, 0);
});

test("notification email requires an explicit preference and verified email", async () => {
  const { service, mailerCalls } = makeService({ preference: { inAppEnabled: false, emailEnabled: true }, user: { email: "candidate@example.test", emailVerifiedAt: null, status: "ACTIVE" } });
  const result = await service.notify({ userId: "user-1", type: NotificationType.EXAM_RESULT, title: "Exam result", message: "A result is available." });
  assert.equal(result, null);
  assert.equal(mailerCalls.length, 0);
});

test("notification list is always scoped to the authenticated recipient", async () => {
  const { service, calls } = makeService();
  await service.list("user-123", { page: 1, pageSize: 10 });
  const query = calls.find((call) => call.model === "notification.findMany")?.args;
  assert.equal(query.where.userId, "user-123");
  assert.equal(query.take, 10);
});

test("mark-read only updates a notification owned by the recipient", async () => {
  const { service, calls } = makeService();
  await service.markRead("user-123", "notification-1");
  const update = calls.find((call) => call.model === "notification.updateMany")?.args;
  assert.deepEqual(update.where, { id: "notification-1", userId: "user-123", readAt: null });
});

test("external notification links are removed before persistence or email", async () => {
  const { service, calls } = makeService();
  await service.notify({ userId: "user-1", type: NotificationType.SYSTEM_NOTICE, title: "Notice", message: "A system notice.", href: "https://example.com" });
  const created = calls.find((call) => call.model === "notification.create");
  assert.equal(created.args.data.href, null);
});
