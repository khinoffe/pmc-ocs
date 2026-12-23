import test from "node:test";
import assert from "node:assert/strict";
import { BadRequestException, NotFoundException } from "@nestjs/common";
import { AttendanceService } from "../src/attendance/attendance.service";

function makeService(overrides: Record<string, any> = {}) {
  const calls: Array<{ model: string; args: any }> = [];
  const prisma: any = {
    user: {
      findMany: async () => [{ id: "cadet-1" }, { id: "cadet-2" }],
      findFirst: async () => ({ id: "cadet-1" }),
    },
    attendanceSession: {
      create: async (args: any) => { calls.push({ model: "attendanceSession.create", args }); return { id: "session-1", ...args.data }; },
      findMany: async () => [],
      findUnique: async () => ({ id: "session-1", entries: [] }),
    },
    attendanceEntry: {
      findUnique: async () => ({ id: "entry-1", status: "PRESENT" }),
      update: async (args: any) => { calls.push({ model: "attendanceEntry.update", args }); return { id: "entry-1", ...args.data }; },
      findMany: async () => [],
    },
    cadetPerformanceRecord: {
      create: async (args: any) => ({ id: "performance-1", ...args.data }),
      findMany: async () => [],
    },
    auditEvent: {
      create: async (args: any) => { calls.push({ model: "auditEvent.create", args }); return args.data; },
    },
    $transaction: async (callback: (tx: any) => Promise<unknown>) => callback(prisma),
    ...overrides,
  };
  return { service: new AttendanceService(prisma), calls, prisma };
}

const baseSession = {
  title: "Morning formation",
  sessionType: "FORMATION",
  startsAt: "2026-12-21T08:00:00.000Z",
  entries: [{ candidateId: "cadet-1", status: "PRESENT" }],
};

test("attendance session rejects duplicate candidate entries before writing", async () => {
  const { service, calls } = makeService();
  await assert.rejects(
    service.createSession({ ...baseSession, entries: [
      { candidateId: "cadet-1", status: "PRESENT" },
      { candidateId: "cadet-1", status: "LATE" },
    ] }, "staff-1"),
    (error: unknown) => error instanceof BadRequestException,
  );
  assert.equal(calls.length, 0);
});

test("attendance session rejects invalid status and unsupported session type", async () => {
  const { service, calls } = makeService();
  await assert.rejects(
    service.createSession({ ...baseSession, entries: [{ candidateId: "cadet-1", status: "ON_LEAVE" }] }, "staff-1"),
    (error: unknown) => error instanceof BadRequestException,
  );
  await assert.rejects(
    service.createSession({ ...baseSession, sessionType: "UNRECOGNIZED" }, "staff-1"),
    (error: unknown) => error instanceof BadRequestException,
  );
  assert.equal(calls.length, 0);
});

test("attendance session rejects an end time earlier than its start", async () => {
  const { service, calls } = makeService();
  await assert.rejects(
    service.createSession({ ...baseSession, endsAt: "2026-12-21T07:59:00.000Z" }, "staff-1"),
    (error: unknown) => error instanceof BadRequestException,
  );
  assert.equal(calls.length, 0);
});

test("attendance session records entries and an audit event transactionally", async () => {
  const { service, calls } = makeService();
  const result = await service.createSession({
    ...baseSession,
    entries: [
      { candidateId: "cadet-1", status: "PRESENT" },
      { candidateId: "cadet-2", status: "LATE", remarks: "Arrived after formation began" },
    ],
  }, "staff-1");
  assert.equal(result.id, "session-1");
  const create = calls.find(call => call.model === "attendanceSession.create");
  assert.equal(create.args.data.entries.create.length, 2);
  assert.equal(create.args.data.entries.create[1].status, "LATE");
  assert.ok(calls.some(call => call.model === "auditEvent.create" && call.args.data.action === "ATTENDANCE_SESSION_CREATED"));
});

test("attendance entry update validates status and records the previous and new status", async () => {
  const { service, calls } = makeService();
  await assert.rejects(
    service.updateEntry("entry-1", "UNKNOWN", undefined, "staff-1"),
    (error: unknown) => error instanceof BadRequestException,
  );
  const updated = await service.updateEntry("entry-1", "EXCUSED", "Approved absence", "staff-1");
  assert.equal(updated.status, "EXCUSED");
  const audit = calls.find(call => call.model === "auditEvent.create");
  assert.equal(audit.args.data.action, "ATTENDANCE_ENTRY_UPDATED");
  assert.equal(audit.args.data.metadata.from, "PRESENT");
  assert.equal(audit.args.data.metadata.to, "EXCUSED");
});

test("attendance entry update returns not found for an unknown entry", async () => {
  const { service } = makeService({
    attendanceEntry: {
      findUnique: async () => null,
      update: async () => { throw new Error("must not update"); },
    },
  });
  await assert.rejects(
    service.updateEntry("missing", "PRESENT", undefined, "staff-1"),
    (error: unknown) => error instanceof NotFoundException,
  );
});

test("a finished session is locked against attendance changes", async () => {
  const { service } = makeService({
    attendanceEntry: {
      findUnique: async () => ({ id: "entry-1", status: "PRESENT", session: { startsAt: new Date("2020-01-01T00:00:00Z"), endsAt: new Date("2020-01-01T01:00:00Z"), cancelledAt: null } }),
      update: async () => { throw new Error("must not update"); },
    },
  });
  await assert.rejects(service.updateEntry("entry-1", "ABSENT", undefined, "staff-1"), /locked/);
});
