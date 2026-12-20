import test from "node:test";
import assert from "node:assert/strict";
import { randomInt, randomUUID } from "node:crypto";
import { PrismaClient } from "../../src/generated/prisma";

const enabled =
  process.env.RUN_RECRUITMENT_INTEGRATION === "true" &&
  Boolean(process.env.API_BASE_URL) &&
  Boolean(process.env.DATABASE_URL);

test(
  "applicant registration, verification, submission, tracking, and permission boundaries",
  { skip: !enabled },
  async () => {
    if (process.env.NODE_ENV === "production") {
      throw new Error("Recruitment integration tests must never run against production.");
    }

    const prisma = new PrismaClient();
    const baseUrl = process.env.API_BASE_URL!.replace(/\/$/, "");
    const api = (path: string) => baseUrl + "/api/v1" + path;
    const suffix = randomUUID().replace(/-/g, "").slice(0, 12);
    const email = `ocs-integration-${suffix}@example.test`;
    const password = "Integration-Test-Password-2026!";
    const robloxUserId = String(randomInt(100_000_000, 999_999_999));
    const robloxUsername = `OCSTest_${suffix.slice(0, 8)}`;
    let cycleId: string | undefined;

    async function request(path: string, options: RequestInit = {}) {
      const response = await fetch(api(path), {
        ...options,
        headers: {
          "content-type": "application/json",
          ...(options.headers ?? {}),
        },
      });
      const body = await response.json().catch(() => null);
      return { response, body };
    }

    try {
      await prisma.$connect();
      const now = new Date();
      const cycle = await prisma.recruitmentCycle.create({
        data: {
          title: "Automated Integration Cycle " + suffix,
          slug: "integration-" + suffix,
          description: "Disposable cycle created by automated integration tests.",
          status: "OPEN",
          opensAt: new Date(now.getTime() - 60_000),
          closesAt: new Date(now.getTime() + 60 * 60_000),
        },
        select: { id: true },
      });
      cycleId = cycle.id;

      const registration = await request("/auth/applicant/register", {
        method: "POST",
        body: JSON.stringify({
          email,
          password,
          displayName: "OCS Integration Candidate",
        }),
      });
      assert.equal(registration.response.status, 201, JSON.stringify(registration.body));
      assert.equal(registration.body.success, true);
      assert.ok(registration.body.verificationToken, "development preview must expose a verification token");

      const firstToken = registration.body.verificationToken as string;
      const resend = await request("/auth/applicant/resend-verification", {
        method: "POST",
        body: JSON.stringify({ email }),
      });
      assert.equal(resend.response.status, 201, JSON.stringify(resend.body));
      assert.equal(resend.body.success, true);
      assert.ok(resend.body.verificationToken);
      assert.notEqual(resend.body.verificationToken, firstToken);

      const oldToken = await request("/auth/applicant/verify-email", {
        method: "POST",
        body: JSON.stringify({ token: firstToken }),
      });
      assert.equal(oldToken.response.status, 401, "resending must invalidate the previous token");

      const verification = await request("/auth/applicant/verify-email", {
        method: "POST",
        body: JSON.stringify({ token: resend.body.verificationToken }),
      });
      assert.equal(verification.response.status, 201, JSON.stringify(verification.body));
      assert.equal(verification.body.success, true);

      const replay = await request("/auth/applicant/verify-email", {
        method: "POST",
        body: JSON.stringify({ token: resend.body.verificationToken }),
      });
      assert.equal(replay.response.status, 401, "verification tokens must be one-time use");

      // Simulate a verified Roblox OAuth link at the persistence layer.
      // The integration test does not call Roblox; production linking is covered
      // by the dedicated OAuth flow and must never accept identifiers at registration.
      await prisma.user.update({
        where: { email },
        data: { robloxUserId, robloxUsername },
      });

      const login = await request("/auth/login", {
        method: "POST",
        body: JSON.stringify({ identifier: email, password }),
      });
      assert.equal(login.response.status, 201, JSON.stringify(login.body));
      assert.equal(login.body.user.robloxUserId, robloxUserId);

      const cookies = login.response.headers
        .getSetCookie()
        .map((value) => value.split(";")[0])
        .join("; ");
      assert.ok(cookies.includes("ocs_access="), "login must issue the access cookie");
      assert.ok(cookies.includes("ocs_refresh="), "login must issue the refresh cookie");

      const me = await request("/auth/me", { headers: { cookie: cookies } });
      assert.equal(me.response.status, 200);
      assert.equal(me.body.robloxUserId, robloxUserId);

      const forbiddenQueue = await request("/applications", {
        headers: { cookie: cookies },
      });
      assert.equal(forbiddenQueue.response.status, 403, "applicants must not access the staff queue");

      const forbiddenAnnouncements = await request("/public/announcements/manage", {
        headers: { cookie: cookies },
      });
      assert.equal(forbiddenAnnouncements.response.status, 403, "applicants must not manage announcements");

      const forbiddenRecruitment = await request("/public/recruitment-cycles/manage", {
        headers: { cookie: cookies },
      });
      assert.equal(forbiddenRecruitment.response.status, 403, "applicants must not manage recruitment cycles");

      const publicCycles = await request("/public/recruitment-cycles");
      assert.equal(publicCycles.response.status, 200);
      assert.ok(publicCycles.body.some((item: { slug: string }) => item.slug === "integration-" + suffix));

      const applicationPayload = {
        declaredAge: 21,
        currentRank: "Candidate",
        currentUnit: "OCS Integration Unit",
        currentPosition: "Applicant",
        course: "Officer Candidate",
        program: "Initial Officer Candidate Program",
      };
      const submission = await request("/applications", {
        method: "POST",
        headers: { cookie: cookies },
        body: JSON.stringify(applicationPayload),
      });
      assert.equal(submission.response.status, 201, JSON.stringify(submission.body));
      assert.match(submission.body.trackingCode, /^OCS-\d{4}-[A-F0-9]{32}$/);
      assert.equal(submission.body.status, "SUBMITTED");

      const trackingCode = submission.body.trackingCode as string;
      const tracking = await request("/applications/track/" + encodeURIComponent(trackingCode));
      assert.equal(tracking.response.status, 200);
      assert.equal(tracking.body.trackingCode, trackingCode);
      assert.equal(tracking.body.status, "SUBMITTED");

      const mine = await request("/applications/mine", {
        headers: { cookie: cookies },
      });
      assert.equal(mine.response.status, 200);
      assert.ok(mine.body.some((item: { trackingCode: string }) => item.trackingCode === trackingCode));

      const duplicate = await request("/applications", {
        method: "POST",
        headers: { cookie: cookies },
        body: JSON.stringify(applicationPayload),
      });
      assert.equal(duplicate.response.status, 409, "an applicant must not create a second active application");

      const logout = await request("/auth/logout", {
        method: "POST",
        headers: { cookie: cookies },
      });
      assert.equal(logout.response.status, 201, JSON.stringify(logout.body));

      const afterLogout = await request("/auth/me", { headers: { cookie: cookies } });
      assert.equal(afterLogout.response.status, 401, "logout must revoke the active session");
    } finally {
      const user = await prisma.user.findUnique({ where: { email }, select: { id: true } }).catch(() => null);
      if (user) {
        await prisma.application.deleteMany({ where: { applicantId: user.id } });
        await prisma.user.delete({ where: { id: user.id } });
      }
      if (cycleId) {
        await prisma.recruitmentCycle.delete({ where: { id: cycleId } }).catch(() => undefined);
      }
      await prisma.$disconnect();
    }
  },
);
