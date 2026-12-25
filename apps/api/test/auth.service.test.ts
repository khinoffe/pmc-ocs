import test from "node:test";
import assert from "node:assert/strict";
import { ForbiddenException, HttpException, UnauthorizedException } from "@nestjs/common";
import * as argon2 from "argon2";
import { AuthService } from "../src/auth/auth.service";
import { PermissionGuard } from "../src/auth/guards/permission.guard";
import { REQUIRED_PERMISSIONS } from "../src/auth/decorators/require-permissions.decorator";
import { INVALID_CREDENTIALS_MESSAGE } from "../src/auth/security/session-family";

interface MemUser {
  id: string;
  email: string;
  passwordHash: string;
  displayName: string;
  robloxUserId: string | null;
  robloxUsername: string | null;
  status: string;
  emailVerifiedAt: Date | null;
  roles: string[];
}

interface MemSession {
  id: string;
  userId: string;
  tokenHash: string;
  userAgent: string | null;
  ipAddress: string | null;
  expiresAt: Date;
  revokedAt: Date | null;
  replacedBy: string | null;
}

function createAuthHarness() {
  let seq = 1;
  const users = new Map<string, MemUser>();
  const sessions = new Map<string, MemSession>();
  const verificationTokens = new Map<string, any>();
  const resetTokens = new Map<string, any>();
  const invitations = new Map<string, any>();
  const auditEvents: any[] = [];
  const roles = new Map<string, { id: string; key: string; name: string }>([
    ["OFFICER_CANDIDATE", { id: "role-cand", key: "OFFICER_CANDIDATE", name: "Officer Candidate" }],
    ["RECRUITMENT_OFFICER", { id: "role-rec", key: "RECRUITMENT_OFFICER", name: "Recruitment Officer" }],
  ]);

  const prisma: any = {
    user: {
      findFirst: async ({ where }: any) => {
        for (const u of users.values()) {
          if (where.OR) {
            const match = where.OR.some(
              (cond: any) =>
                (cond.email && u.email === cond.email) ||
                (cond.robloxUserId && u.robloxUserId === cond.robloxUserId),
            );
            if (match) return u;
          }
        }
        return null;
      },
      findUnique: async ({ where }: any) => {
        if (where.id) return users.get(where.id) ?? null;
        if (where.email) {
          for (const u of users.values()) if (u.email === where.email) return u;
        }
        return null;
      },
      create: async ({ data }: any) => {
        const id = `user-${seq++}`;
        const user: MemUser = {
          id,
          email: data.email,
          passwordHash: data.passwordHash,
          displayName: data.displayName,
          robloxUserId: data.robloxUserId ?? null,
          robloxUsername: data.robloxUsername ?? null,
          status: data.status,
          emailVerifiedAt: data.emailVerifiedAt ?? null,
          roles: ["OFFICER_CANDIDATE"],
        };
        users.set(id, user);
        if (data.emailVerificationTokens?.create) {
          const tokId = `vtok-${seq++}`;
          verificationTokens.set(tokId, {
            id: tokId,
            userId: id,
            tokenHash: data.emailVerificationTokens.create.tokenHash,
            expiresAt: data.emailVerificationTokens.create.expiresAt,
            usedAt: null,
          });
        }
        return user;
      },
      update: async ({ where, data }: any) => {
        const u = users.get(where.id);
        if (!u) throw new Error("User not found");
        Object.assign(u, data);
        return u;
      },
      delete: async ({ where }: any) => {
        users.delete(where.id);
      },
    },
    role: {
      findUnique: async ({ where }: any) => roles.get(where.key) ?? null,
    },
    rank: {
      findFirst: async () => null,
    },
    userRole: {
      findMany: async ({ where }: any) => {
        const u = users.get(where.userId);
        return (u?.roles ?? []).map((key) => ({ role: { key } }));
      },
    },
    session: {
      create: async ({ data }: any) => {
        const id = `sess-${seq++}`;
        const s: MemSession = {
          id,
          userId: data.userId,
          tokenHash: data.tokenHash,
          userAgent: data.userAgent ?? null,
          ipAddress: data.ipAddress ?? null,
          expiresAt: data.expiresAt,
          revokedAt: null,
          replacedBy: null,
        };
        sessions.set(id, s);
        return s;
      },
      findUnique: async ({ where }: any) => {
        let found: MemSession | undefined;
        if (where.id) found = sessions.get(where.id);
        if (where.tokenHash) {
          for (const s of sessions.values()) if (s.tokenHash === where.tokenHash) found = s;
        }
        if (!found) return null;
        return { ...found, user: users.get(found.userId) };
      },
      findFirst: async ({ where }: any) => {
        for (const s of sessions.values()) {
          if (where.id && s.id !== where.id) continue;
          if (where.userId && s.userId !== where.userId) continue;
          return s;
        }
        return null;
      },
      updateMany: async ({ where, data }: any) => {
        let count = 0;
        for (const s of sessions.values()) {
          if (where.id && typeof where.id === "string" && s.id !== where.id) continue;
          if (where.id?.in && !where.id.in.includes(s.id)) continue;
          if (where.userId && s.userId !== where.userId) continue;
          if (where.tokenHash && s.tokenHash !== where.tokenHash) continue;
          if (where.revokedAt === null && s.revokedAt !== null) continue;
          if (where.replacedBy === null && s.replacedBy !== null) continue;
          if (where.expiresAt?.gt && !(s.expiresAt > where.expiresAt.gt)) continue;
          Object.assign(s, data);
          count++;
        }
        return { count };
      },
    },
    emailVerificationToken: {
      findUnique: async ({ where }: any) => {
        for (const t of verificationTokens.values()) {
          if (t.tokenHash === where.tokenHash) return { ...t, user: users.get(t.userId) };
        }
        return null;
      },
      updateMany: async ({ where, data }: any) => {
        let count = 0;
        for (const t of verificationTokens.values()) {
          if (where.id && t.id !== where.id) continue;
          if (where.usedAt === null && t.usedAt !== null) continue;
          if (where.expiresAt?.gt && !(t.expiresAt > where.expiresAt.gt)) continue;
          Object.assign(t, data);
          count++;
        }
        return { count };
      },
    },
    passwordResetToken: {
      create: async ({ data }: any) => {
        const id = `rtok-${seq++}`;
        const rec = { id, ...data, usedAt: null };
        resetTokens.set(id, rec);
        return rec;
      },
      findUnique: async ({ where }: any) => {
        for (const t of resetTokens.values()) {
          if (t.tokenHash === where.tokenHash) return { ...t, user: users.get(t.userId) };
        }
        return null;
      },
      updateMany: async ({ where, data }: any) => {
        let count = 0;
        for (const t of resetTokens.values()) {
          if (where.id && t.id !== where.id) continue;
          if (where.usedAt === null && t.usedAt !== null) continue;
          if (where.expiresAt?.gt && !(t.expiresAt > where.expiresAt.gt)) continue;
          Object.assign(t, data);
          count++;
        }
        return { count };
      },
      delete: async ({ where }: any) => resetTokens.delete(where.id),
    },
    staffInvitation: {
      findFirst: async ({ where }: any) => {
        for (const inv of invitations.values()) {
          if (where.email && inv.email !== where.email) continue;
          if (where.acceptedAt === null && inv.acceptedAt !== null) continue;
          if (where.revokedAt === null && inv.revokedAt !== null) continue;
          if (where.expiresAt?.gt && !(inv.expiresAt > where.expiresAt.gt)) continue;
          return inv;
        }
        return null;
      },
      findUnique: async ({ where }: any) => {
        for (const inv of invitations.values()) {
          if (where.tokenHash && inv.tokenHash === where.tokenHash) {
            const role = [...roles.values()].find((r) => r.id === inv.roleId);
            return { ...inv, role };
          }
          if (where.id && inv.id === where.id) {
            const role = [...roles.values()].find((r) => r.id === inv.roleId);
            return { ...inv, role };
          }
        }
        return null;
      },
      create: async ({ data }: any) => {
        const id = `inv-${seq++}`;
        const inv = { id, ...data, acceptedAt: null, revokedAt: null, createdAt: new Date() };
        invitations.set(id, inv);
        return inv;
      },
      updateMany: async ({ where, data }: any) => {
        let count = 0;
        for (const inv of invitations.values()) {
          if (where.id && inv.id !== where.id) continue;
          if (where.tokenHash && inv.tokenHash !== where.tokenHash) continue;
          if (where.acceptedAt === null && inv.acceptedAt !== null) continue;
          if (where.revokedAt === null && inv.revokedAt !== null) continue;
          if (where.expiresAt?.gt && !(inv.expiresAt > where.expiresAt.gt)) continue;
          Object.assign(inv, data);
          count++;
        }
        return { count };
      },
      delete: async ({ where }: any) => invitations.delete(where.id),
    },
    auditEvent: {
      create: async ({ data }: any) => {
        auditEvents.push(data);
        return data;
      },
    },
    $transaction: async (input: any) => {
      if (typeof input === "function") return input(prisma);
      return Promise.all(input);
    },
  };

  const jwt: any = {
    signAsync: async (payload: any) => JSON.stringify(payload),
  };

  const mailer: any = {
    assertAvailable: () => {},
    sendEmailVerification: async () => false,
    sendPasswordReset: async () => false,
    sendStaffInvitation: async () => false,
  };

  const access: any = {
    resolveUserContext: async (userId: string) => {
      const user = users.get(userId);
      const roleKeys = user?.roles ?? [];
      return {
        subject: {
          userId,
          status: user?.status ?? "ACTIVE",
          roles: roleKeys,
          rolePermissions: [],
        },
        user: user ? { id: user.id, displayName: user.displayName, email: user.email } : { id: userId, displayName: "Test User", email: "" },
        roles: roleKeys.map((key) => ({ key, name: key })),
        effectivePermissions: [],
        deniedPermissions: [],
        dashboards: [],
        defaultDashboard: null,
        position: null,
        officeCode: null,
        personnelStatus: null,
        oicDelegation: null,
        isActingOic: false,
        isCadet: false,
        isApplicant: false,
        isGraduate: false,
        applicantStage: null,
        unreadNotifications: 0,
      };
    },
    getAppointmentRecords: async () => [],
    getPermissionOverridesMap: async () => ({}),
    getPersonnelLifecycleMap: async () => ({}),
    saveAppointmentRecords: async () => {},
    savePermissionOverride: async () => {},
    savePersonnelLifecycleProfile: async () => {},
  };
  const service = new AuthService(prisma, jwt, mailer, access);
  return { service, users, sessions, auditEvents };
}

test("AuthService normalizes login errors across missing, inactive, and wrong-password accounts", async () => {
  const { service, users } = createAuthHarness();
  const passwordHash = await argon2.hash("CorrectHorseBattery1!", { type: argon2.argon2id });

  users.set("u-active", {
    id: "u-active",
    email: "active@pmc.edu",
    passwordHash,
    displayName: "Active Officer",
    robloxUserId: "1001",
    robloxUsername: "ActiveOfficer",
    status: "ACTIVE",
    emailVerifiedAt: new Date(),
    roles: ["RECRUITMENT_OFFICER"],
  });
  users.set("u-invited", {
    id: "u-invited",
    email: "invited@pmc.edu",
    passwordHash,
    displayName: "Invited Candidate",
    robloxUserId: "1002",
    robloxUsername: "InvitedCand",
    status: "INVITED",
    emailVerifiedAt: null,
    roles: ["OFFICER_CANDIDATE"],
  });

  const messages: string[] = [];
  for (const [id, pwd] of [
    ["missing@pmc.edu", "WrongPass123!"],
    ["invited@pmc.edu", "CorrectHorseBattery1!"],
    ["active@pmc.edu", "WrongPass123!"],
  ] as const) {
    await assert.rejects(service.login(id, pwd, "test-agent", "203.0.113.1"), (err: unknown) => {
      assert.ok(err instanceof UnauthorizedException);
      messages.push(err.message);
      return true;
    });
  }

  assert.deepEqual(messages, [
    INVALID_CREDENTIALS_MESSAGE,
    INVALID_CREDENTIALS_MESSAGE,
    INVALID_CREDENTIALS_MESSAGE,
  ]);
});

test("AuthService rotates refresh tokens, revokes compromised session family on replay, and preserves other devices", async () => {
  const { service, users, sessions, auditEvents } = createAuthHarness();
  const passwordHash = await argon2.hash("SecurePass123!", { type: argon2.argon2id });
  users.set("u-1", {
    id: "u-1",
    email: "cadet@pmc.edu",
    passwordHash,
    displayName: "Cadet One",
    robloxUserId: "2001",
    robloxUsername: "CadetOne",
    status: "ACTIVE",
    emailVerifiedAt: new Date(),
    roles: ["OFFICER_CANDIDATE"],
  });

  // Device A login + two rotations (S1 -> S2 -> S3)
  const deviceA1 = await service.login("cadet@pmc.edu", "SecurePass123!", "DeviceA", "198.51.100.1");
  const deviceB = await service.login("cadet@pmc.edu", "SecurePass123!", "DeviceB", "198.51.100.2");
  const deviceA2 = await service.refresh(deviceA1.refreshToken, "DeviceA", "198.51.100.1");
  const deviceA3 = await service.refresh(deviceA2.refreshToken, "DeviceA", "198.51.100.1");

  const sidA3 = JSON.parse(deviceA3.accessToken).sid;
  const sidB = JSON.parse(deviceB.accessToken).sid;
  assert.equal(sessions.get(sidA3)?.revokedAt, null);
  assert.equal(sessions.get(sidB)?.revokedAt, null);

  // Replay of already-rotated token from Device A1 revokes entire Device A lineage (including S3)
  await assert.rejects(
    service.refresh(deviceA1.refreshToken, "Attacker", "203.0.113.99"),
    (err: unknown) => err instanceof UnauthorizedException,
  );

  assert.notEqual(sessions.get(sidA3)?.revokedAt, null);
  assert.equal(sessions.get(sidB)?.revokedAt, null);
  assert.ok(auditEvents.some((e) => e.action === "AUTH_REFRESH_REUSE_DETECTED"));

  // Explicit logout revokes Device B session
  await service.logout("u-1", sidB);
  assert.notEqual(sessions.get(sidB)?.revokedAt, null);
});

test("AuthService enforces progressive cooldown after repeated failures, email verification, password reset, and staff invitations", async () => {
  const { service, sessions } = createAuthHarness();

  // Applicant registration + email verification + single-use token enforcement
  const reg: any = await service.registerApplicant({
    email: "applicant@pmc.edu",
    password: "InitialPassword1!",
    displayName: "Applicant One",
    robloxUserId: "3001",
    robloxUsername: "ApplicantOne",
  });
  assert.ok(reg.verificationToken);
  await service.verifyApplicantEmail(reg.verificationToken);
  await assert.rejects(
    service.verifyApplicantEmail(reg.verificationToken),
    (err: unknown) => err instanceof UnauthorizedException,
  );

  // Trigger progressive cooldown (5 failed attempts from same IP)
  for (let i = 0; i < 5; i++) {
    await assert.rejects(
      service.login("applicant@pmc.edu", "WrongPassword!", "Bot", "198.51.100.77"),
      (err: unknown) => err instanceof UnauthorizedException,
    );
  }
  await assert.rejects(
    service.login("applicant@pmc.edu", "InitialPassword1!", "Bot", "198.51.100.77"),
    (err: unknown) => err instanceof HttpException && err.getStatus() === 429,
  );

  // Legitimate login from another IP still succeeds
  const signedIn = await service.login("applicant@pmc.edu", "InitialPassword1!", "Chrome", "203.0.113.8");
  const activeSid = JSON.parse(signedIn.accessToken).sid;
  assert.equal(sessions.get(activeSid)?.revokedAt, null);

  // Password reset revokes active sessions
  const resetReq: any = await service.requestPasswordReset("applicant@pmc.edu");
  assert.ok(resetReq.resetToken);
  await service.resetPassword(resetReq.resetToken, "UpdatedPassword2!");
  assert.notEqual(sessions.get(activeSid)?.revokedAt, null);

  // Staff invitation rejects non-assignable SUPER_ADMIN role and accepts valid staff role
  await assert.rejects(
    service.createStaffInvitation("admin-1", "bad@pmc.edu", "SUPER_ADMIN"),
    (err: unknown) => err instanceof UnauthorizedException,
  );
  const originalNodeEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = "test";
  try {
    const inv: any = await service.createStaffInvitation("admin-1", "officer@pmc.edu", "RECRUITMENT_OFFICER");
    assert.ok(inv.invitationToken);
    const accepted = await service.acceptStaffInvitation({
      token: inv.invitationToken,
      displayName: "Officer Two",
      password: "OfficerPass1!",
    });
    assert.equal(accepted.success, true);
  } finally {
    if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = originalNodeEnv;
  }
});

test("PermissionGuard enforces required permissions and rejects unauthorized users", async () => {
  const reflector: any = {
    getAllAndOverride: (metadataKey: string) =>
      metadataKey === REQUIRED_PERMISSIONS ? ["roles.manage"] : undefined,
  };
  const accessAllow: any = {
    resolveUserContext: async () => ({
      subject: { userId: "user-1", status: "ACTIVE", roles: [], rolePermissions: ["roles.manage"] },
    }),
  };
  const accessDeny: any = {
    resolveUserContext: async () => ({
      subject: { userId: "user-1", status: "ACTIVE", roles: [], rolePermissions: ["applications.read"] },
    }),
  };
  const ctx: any = {
    getHandler: () => ({}),
    getClass: () => ({}),
    switchToHttp: () => ({ getRequest: () => ({ user: { id: "user-1" } }) }),
  };

  assert.equal(await new PermissionGuard(reflector, accessAllow).canActivate(ctx), true);
  await assert.rejects(
    new PermissionGuard(reflector, accessDeny).canActivate(ctx),
    (err: unknown) => err instanceof ForbiddenException,
  );
});
