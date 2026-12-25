import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { JwtService } from "@nestjs/jwt";
import { PrismaClient } from "../../src/generated/prisma";

const enabled = process.env.RUN_HANDOFF_INTEGRATION === "true" &&
  Boolean(process.env.API_BASE_URL) && Boolean(process.env.DATABASE_URL);

test("an office handoff keeps its owner and history and cannot be duplicated", { skip: !enabled }, async () => {
  if (process.env.NODE_ENV === "production") throw new Error("Handoff integration tests must never run against production.");
  const prisma = new PrismaClient();
  const base = process.env.API_BASE_URL!.replace(/\/$/, "") + "/api/v1";
  const userIds: string[] = [];
  let handoffId = "";
  let applicationId = "";

  async function account(roleKey: string) {
    const suffix = randomUUID();
    const user = await prisma.user.create({ data: {
      email: `handoff-${suffix}@example.test`, passwordHash: "!unset", displayName: `Handoff ${roleKey}`, status: "ACTIVE",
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
    const instructor = await account("INSTRUCTOR");
    const logistics = await account("LOGISTICS_OFFICER");
    const command = await account("OCS_SUPERINTENDENT");

    const trackingCode = `CI-HO-${randomUUID().slice(0, 8)}`;
    const application = await prisma.application.create({ data: {
      trackingCode, applicantId: userIds[0]!, declaredAge: 20, currentRank: "CI", currentUnit: "CI",
      currentPosition: "CI", course: "CI", program: "CI", status: "UNDER_REVIEW",
    } });
    applicationId = application.id;
    const request = { fromOffice: "OPAA", toOffice: "OTAA", linkedType: "APPLICATION", linkedReference: trackingCode, summary: "Please schedule the entrance examination." };

    assert.equal((await call("/handoffs", candidate)).status, 403, "candidates cannot read handoffs");
    assert.equal((await call("/handoffs", logistics)).status, 403, "non-office accounts cannot read handoffs");
    assert.equal((await call("/handoffs", instructor, request)).status, 403, "cannot send for another office");
    assert.equal((await call("/handoffs", recruiter, request)).status, 400, "too early for OTAA");
    await prisma.application.update({ where: { id: applicationId }, data: { status: "FOR_EXAMINATION" } });

    const sent = await call("/handoffs", recruiter, request);
    assert.equal(sent.status, 201, JSON.stringify(sent.data));
    handoffId = sent.data.id;
    assert.equal(sent.data.linkedReference, trackingCode);
    assert.equal((await call("/handoffs", recruiter, request)).status, 409, "no second open handoff");

    const step = (who: Record<string, string>, action: string, note?: string) => call(`/handoffs/${handoffId}/actions`, who, { action, note });
    assert.equal((await step(recruiter, "receive")).status, 403, "the sender cannot receive");
    assert.equal((await step(instructor, "return")).status, 400, "a return needs a reason");
    assert.equal((await step(instructor, "return", "Schedule is missing.")).data.status, "RETURNED");
    assert.equal((await step(recruiter, "resubmit", "Schedule added.")).data.status, "SUBMITTED");
    assert.equal((await step(instructor, "receive")).data.owner, "Handoff INSTRUCTOR");
    const done = await step(instructor, "complete", "Examination assigned.");
    assert.equal(done.data.status, "COMPLETED", JSON.stringify(done.data));
    assert.deepEqual(done.data.history.map((event: { action: string }) => event.action), ["submit", "return", "resubmit", "receive", "complete"]);
    assert.ok((await call("/handoffs", command)).data.items.some((item: { id: string }) => item.id === handoffId), "command sees it");

    const again = await call("/handoffs", recruiter, request);
    assert.equal(again.status, 201, "a closed handoff allows a new one");
    await prisma.officeHandoff.delete({ where: { id: again.data.id } });
  } finally {
    if (handoffId) await prisma.officeHandoff.deleteMany({ where: { id: handoffId } });
    if (applicationId) await prisma.application.deleteMany({ where: { id: applicationId } });
    await prisma.auditEvent.deleteMany({ where: { actorId: { in: userIds } } });
    await prisma.notification.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await prisma.$disconnect();
  }
});
