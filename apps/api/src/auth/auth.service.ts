import {
  ConflictException, Injectable, UnauthorizedException,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { createHash, randomBytes } from "node:crypto";
import * as argon2 from "argon2";
import { PrismaService } from "../prisma/prisma.service";
import { MailerService } from "../mail/mailer.service";

const REFRESH_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const hashToken = (token: string) =>
  createHash("sha256").update(token).digest("hex");

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly mailer: MailerService,
  ) {}

  private async issueAccessToken(userId: string, sessionId: string, roles: string[]) {
    return this.jwt.signAsync(
      { sub: userId, sid: sessionId, roles },
      { expiresIn: 900, issuer: "pmc-ocs-api", audience: "pmc-ocs-web" },
    );
  }

  private async getRoleKeys(userId: string): Promise<string[]> {
    const assignments = await this.prisma.userRole.findMany({
      where: { userId },
      select: { role: { select: { key: true } } },
    });
    return assignments.map((item) => item.role.key);
  }

  async registerApplicant(input: {
    email: string; password: string; displayName: string; robloxUserId: string; robloxUsername: string;
  }) {
    this.mailer.assertAvailable();
    const email = input.email.trim().toLowerCase();
    const robloxUserId = input.robloxUserId.trim();
    const robloxUsername = input.robloxUsername.trim();
    const duplicate = await this.prisma.user.findFirst({
      where: { OR: [{ email }, { robloxUserId }] },
      select: { id: true },
    });
    if (duplicate) throw new ConflictException("An account already exists for this email or Roblox User ID.");

    const candidateRole = await this.prisma.role.findUnique({ where: { key: "OFFICER_CANDIDATE" } });
    if (!candidateRole) throw new ConflictException("Candidate account role is not initialized. Contact an administrator.");

    const passwordHash = await argon2.hash(input.password, { type: argon2.argon2id });
    const rawToken = randomBytes(40).toString("base64url");
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const user = await this.prisma.user.create({
      data: {
        email,
        passwordHash,
        displayName: input.displayName.trim(),
        robloxUserId,
        robloxUsername,
        status: "INVITED",
        roles: { create: { role: { connect: { id: candidateRole.id } } } },
        emailVerificationTokens: {
          create: { tokenHash: hashToken(rawToken), expiresAt },
        },
      },
      select: { id: true, email: true, displayName: true, robloxUserId: true, robloxUsername: true },
    });

    const webOrigin = (process.env.WEB_ORIGIN ?? "http://localhost:3000").replace(/\/$/, "");
    const verificationUrl = webOrigin + "/verify-email?token=" + encodeURIComponent(rawToken);
    try {
      const delivered = await this.mailer.sendEmailVerification({ email, verificationUrl });
      await this.prisma.auditEvent.create({
        data: { actorId: user.id, action: "APPLICANT_REGISTERED", targetType: "User", targetId: user.id },
      });
      return {
        success: true,
        message: "Check your email to verify your applicant account.",
        emailDelivery: delivered ? "EMAIL_SENT" : "DEVELOPMENT_PREVIEW",
        ...(!delivered && process.env.NODE_ENV !== "production" ? { verificationToken: rawToken, verificationUrl } : {}),
      };
    } catch (error) {
      await this.prisma.user.delete({ where: { id: user.id } });
      throw error;
    }
  }

  async resendApplicantVerification(emailInput: string) {
    this.mailer.assertAvailable();
    const generic = {
      success: true,
      message: "If an unverified applicant account exists for that email, a new verification link will be sent.",
    };
    const email = emailInput.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user || user.status !== "INVITED" || user.emailVerifiedAt) return generic;

    const now = new Date();
    const rawToken = randomBytes(40).toString("base64url");
    const expiresAt = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    const tokenRecord = await this.prisma.$transaction(async (tx) => {
      await tx.emailVerificationToken.updateMany({
        where: { userId: user.id, usedAt: null },
        data: { usedAt: now },
      });
      return tx.emailVerificationToken.create({
        data: { userId: user.id, tokenHash: hashToken(rawToken), expiresAt },
      });
    });
    const webOrigin = (process.env.WEB_ORIGIN ?? "http://localhost:3000").replace(/\/$/, "");
    const verificationUrl = webOrigin + "/verify-email?token=" + encodeURIComponent(rawToken);
    try {
      const delivered = await this.mailer.sendEmailVerification({ email, verificationUrl });
      await this.prisma.auditEvent.create({
        data: {
          actorId: user.id, action: "APPLICANT_VERIFICATION_RESENT",
          targetType: "User", targetId: user.id,
        },
      });
      return {
        ...generic,
        ...(!delivered && process.env.NODE_ENV !== "production"
          ? { verificationToken: rawToken, verificationUrl }
          : {}),
      };
    } catch (error) {
      await this.prisma.emailVerificationToken.update({
        where: { id: tokenRecord.id },
        data: { usedAt: new Date() },
      });
      throw error;
    }
  }

  async verifyApplicantEmail(token: string) {
    const tokenHash = hashToken(token);
    const record = await this.prisma.emailVerificationToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });
    const now = new Date();
    if (!record || record.usedAt || record.expiresAt <= now || record.user.status !== "INVITED") {
      throw new UnauthorizedException("Verification link is invalid, expired, or already used.");
    }

    await this.prisma.$transaction(async (tx) => {
      const claimed = await tx.emailVerificationToken.updateMany({
        where: { id: record.id, usedAt: null, expiresAt: { gt: now } },
        data: { usedAt: now },
      });
      if (claimed.count !== 1) throw new UnauthorizedException("Verification link has already been used.");
      await tx.user.update({
        where: { id: record.userId },
        data: { emailVerifiedAt: now, status: "ACTIVE" },
      });
      await tx.auditEvent.create({
        data: { actorId: record.userId, action: "APPLICANT_EMAIL_VERIFIED", targetType: "User", targetId: record.userId },
      });
    });
    return { success: true, message: "Email verified. You can now sign in and submit your application." };
  }

  async requestPasswordReset(emailInput: string) {
    this.mailer.assertAvailable();
    const email = emailInput.trim().toLowerCase();
    const generic = { success: true, message: "If an active account exists for that email, password reset instructions will be sent." };
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user || user.status !== "ACTIVE") return generic;

    const rawToken = randomBytes(40).toString("base64url");
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000);
    const token = await this.prisma.passwordResetToken.create({
      data: { userId: user.id, tokenHash: hashToken(rawToken), expiresAt },
    });
    const webOrigin = (process.env.WEB_ORIGIN ?? "http://localhost:3000").replace(/\/$/, "");
    const resetUrl = webOrigin + "/reset-password?token=" + encodeURIComponent(rawToken);
    try {
      const delivered = await this.mailer.sendPasswordReset({ email, resetUrl });
      await this.prisma.auditEvent.create({
        data: { actorId: user.id, action: "PASSWORD_RESET_REQUESTED", targetType: "User", targetId: user.id },
      });
      return {
        ...generic,
        ...(!delivered && process.env.NODE_ENV !== "production" ? { developmentResetUrl: resetUrl, resetToken: rawToken } : {}),
      };
    } catch (error) {
      await this.prisma.passwordResetToken.delete({ where: { id: token.id } });
      throw error;
    }
  }

  async resetPassword(tokenInput: string, newPassword: string) {
    const tokenHash = hashToken(tokenInput);
    const record = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });
    const now = new Date();
    if (!record || record.usedAt || record.expiresAt <= now || record.user.status !== "ACTIVE") {
      throw new UnauthorizedException("Password reset link is invalid, expired, or already used.");
    }
    const passwordHash = await argon2.hash(newPassword, { type: argon2.argon2id });
    await this.prisma.$transaction(async (tx) => {
      const claimed = await tx.passwordResetToken.updateMany({
        where: { id: record.id, usedAt: null, expiresAt: { gt: now } },
        data: { usedAt: now },
      });
      if (claimed.count !== 1) throw new UnauthorizedException("Password reset link has already been used.");
      await tx.user.update({ where: { id: record.userId }, data: { passwordHash } });
      await tx.session.updateMany({
        where: { userId: record.userId, revokedAt: null },
        data: { revokedAt: now },
      });
      await tx.auditEvent.create({
        data: { actorId: record.userId, action: "PASSWORD_RESET_COMPLETED", targetType: "User", targetId: record.userId },
      });
    });
    return { success: true, message: "Password updated. Sign in again with your new password." };
  }

  async login(identifier: string, password: string, userAgent?: string) {
    const normalized = identifier.trim();
    const user = await this.prisma.user.findFirst({
      where: {
        OR: [
          { email: normalized.toLowerCase() },
          { robloxUserId: normalized },
        ],
      },
    });

    if (!user || user.status !== "ACTIVE") {
      throw new UnauthorizedException("Invalid credentials or inactive account");
    }

    const valid = await argon2.verify(user.passwordHash, password).catch(() => false);
    if (!valid) throw new UnauthorizedException("Invalid credentials");

    const refreshToken = randomBytes(48).toString("base64url");
    const session = await this.prisma.session.create({
      data: {
        userId: user.id,
        tokenHash: hashToken(refreshToken),
        expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
        ...(userAgent ? { userAgent: userAgent.slice(0, 500) } : {}),
      },
    });

    const roles = await this.getRoleKeys(user.id);
    const accessToken = await this.issueAccessToken(user.id, session.id, roles);

    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: user.id },
        data: { lastLoginAt: new Date() },
      }),
      this.prisma.auditEvent.create({
        data: { actorId: user.id, action: "AUTH_LOGIN", targetType: "Session", targetId: session.id },
      }),
    ]);

    return {
      accessToken,
      refreshToken,
      tokenType: "Bearer",
      expiresIn: 900,
      user: { id: user.id, displayName: user.displayName, robloxUserId: user.robloxUserId, robloxUsername: user.robloxUsername, email: user.email, roles },
    };
  }

  async refresh(refreshToken: string) {
    const tokenHash = hashToken(refreshToken);
    const session = await this.prisma.session.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (!session || session.revokedAt || session.expiresAt <= new Date() || session.user.status !== "ACTIVE") {
      throw new UnauthorizedException("Refresh token is invalid or expired");
    }

    const nextRefreshToken = randomBytes(48).toString("base64url");
    const nextHash = hashToken(nextRefreshToken);
    const now = new Date();

    const rotated = await this.prisma.session.updateMany({
      where: { id: session.id, tokenHash, revokedAt: null, expiresAt: { gt: now } },
      data: {
        tokenHash: nextHash,
        expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
      },
    });
    if (rotated.count !== 1) throw new UnauthorizedException("Refresh token has already been used");

    const roles = await this.getRoleKeys(session.userId);
    const accessToken = await this.issueAccessToken(session.userId, session.id, roles);

    await this.prisma.auditEvent.create({
      data: { actorId: session.userId, action: "AUTH_REFRESH", targetType: "Session", targetId: session.id },
    });

    return {
      accessToken,
      refreshToken: nextRefreshToken,
      tokenType: "Bearer",
      expiresIn: 900,
    };
  }

  async logout(userId: string, sessionId: string, refreshToken?: string) {
    const session = await this.prisma.session.findFirst({
      where: { id: sessionId, userId },
    });
    if (!session) return { success: true };

    if (refreshToken && session.tokenHash !== hashToken(refreshToken)) {
      throw new UnauthorizedException("Refresh token does not match this session");
    }

    await this.prisma.$transaction([
      this.prisma.session.updateMany({
        where: { id: sessionId, userId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
      this.prisma.auditEvent.create({
        data: { actorId: userId, action: "AUTH_LOGOUT", targetType: "Session", targetId: sessionId },
      }),
    ]);
    return { success: true };
  }

  async createStaffInvitation(actorId: string, emailInput: string, roleKey: string) {
    const email = emailInput.trim().toLowerCase();
    const normalizedRole = roleKey.trim().toUpperCase();
    const assignableRoles = new Set([
      "RECRUITMENT_OFFICER", "ADMISSION_OFFICER", "EVALUATOR", "REGISTRAR",
      "TRAINING_OFFICER", "INSTRUCTOR", "ACADEMIC_OFFICER", "DISCIPLINARY_OFFICER", "LOGISTICS_OFFICER",
    ]);
    if (!assignableRoles.has(normalizedRole)) {
      throw new UnauthorizedException("This role cannot be assigned through staff invitations.");
    }
    this.mailer.assertAvailable();

    const role = await this.prisma.role.findUnique({ where: { key: normalizedRole } });
    if (!role) throw new UnauthorizedException("Unknown staff role.");
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) throw new UnauthorizedException("An account with this email already exists.");
    const pending = await this.prisma.staffInvitation.findFirst({ where: { email, acceptedAt: null, revokedAt: null, expiresAt: { gt: new Date() } } });
    if (pending) throw new ConflictException("An invitation for this email is still pending. Revoke or resend it instead.");

    const rawToken = randomBytes(48).toString("base64url");
    const expiresAt = new Date(Date.now() + 72 * 60 * 60 * 1000);
    const invitation = await this.prisma.staffInvitation.create({
      data: { email, tokenHash: hashToken(rawToken), roleId: role.id, invitedById: actorId, expiresAt },
    });

    const webOrigin = (process.env.WEB_ORIGIN ?? "http://localhost:3000").replace(/\/$/, "");
    const invitationUrl = webOrigin + "/invite/accept?token=" + encodeURIComponent(rawToken);
    try {
      const delivered = await this.mailer.sendStaffInvitation({
        email, roleName: role.name, invitationUrl, expiresAt,
      });
      await this.prisma.auditEvent.create({
        data: {
          actorId, action: "STAFF_INVITATION_CREATED", targetType: "StaffInvitation",
          targetId: invitation.id, metadata: { email, roleKey: normalizedRole, delivered },
        },
      });
      return {
        id: invitation.id, email, role: { key: role.key, name: role.name }, expiresAt,
        delivery: delivered ? "EMAIL_SENT" : "DEVELOPMENT_PREVIEW",
        ...(!delivered && process.env.NODE_ENV !== "production" ? { invitationToken: rawToken, invitationUrl } : {}),
      };
    } catch (error) {
      await this.prisma.staffInvitation.delete({ where: { id: invitation.id } });
      throw error;
    }
  }

  async listStaffInvitations() {
    const rows = await this.prisma.staffInvitation.findMany({
      orderBy: { createdAt: "desc" }, take: 200,
      select: { id: true, email: true, createdAt: true, expiresAt: true, acceptedAt: true, revokedAt: true, role: { select: { key: true, name: true } } },
    });
    const now = new Date();
    return rows.map((row) => ({
      ...row,
      status: row.acceptedAt ? "ACCEPTED" : row.revokedAt ? "REVOKED" : row.expiresAt <= now ? "EXPIRED" : "PENDING",
    }));
  }

  async revokeStaffInvitation(actorId: string, id: string) {
    const claimed = await this.prisma.staffInvitation.updateMany({ where: { id, acceptedAt: null, revokedAt: null }, data: { revokedAt: new Date() } });
    if (claimed.count !== 1) throw new ConflictException("This invitation was already accepted or revoked.");
    await this.prisma.auditEvent.create({ data: { actorId, action: "STAFF_INVITATION_REVOKED", targetType: "StaffInvitation", targetId: id } });
    return { success: true };
  }

  async resendStaffInvitation(actorId: string, id: string) {
    const invitation = await this.prisma.staffInvitation.findUnique({ where: { id }, include: { role: true } });
    if (!invitation || invitation.acceptedAt) throw new ConflictException("This invitation cannot be resent.");
    // Fail before revoking when email is unavailable.
    this.mailer.assertAvailable();
    if (!invitation.revokedAt) await this.revokeStaffInvitation(actorId, id);
    return this.createStaffInvitation(actorId, invitation.email, invitation.role.key);
  }

  async acceptStaffInvitation(token: string, displayNameInput: string, password: string) {
    const tokenHash = hashToken(token);
    const invitation = await this.prisma.staffInvitation.findUnique({
      where: { tokenHash },
      include: { role: true },
    });
    const now = new Date();
    if (!invitation || invitation.acceptedAt || invitation.revokedAt || invitation.expiresAt <= now) {
      throw new UnauthorizedException("Invitation is invalid, expired, or already used.");
    }

    const existing = await this.prisma.user.findUnique({ where: { email: invitation.email } });
    if (existing) throw new UnauthorizedException("An account already exists for this invitation.");

    const passwordHash = await argon2.hash(password, { type: argon2.argon2id });
    try {
      const user = await this.prisma.$transaction(async (tx) => {
        const claimed = await tx.staffInvitation.updateMany({
          where: { id: invitation.id, tokenHash, acceptedAt: null, revokedAt: null, expiresAt: { gt: now } },
          data: { acceptedAt: now },
        });
        if (claimed.count !== 1) throw new UnauthorizedException("Invitation has already been used.");

        const created = await tx.user.create({
          data: {
            email: invitation.email,
            displayName: displayNameInput.trim(),
            passwordHash,
            emailVerifiedAt: now,
            status: "ACTIVE",
            roles: { create: { role: { connect: { id: invitation.roleId } } } },
          },
          select: { id: true, email: true, displayName: true, status: true },
        });
        await tx.auditEvent.create({
          data: {
            actorId: created.id,
            action: "STAFF_INVITATION_ACCEPTED",
            targetType: "User",
            targetId: created.id,
            metadata: { roleKey: invitation.role.key },
          },
        });
        return created;
      });
      return { success: true, user };
    } catch (error) {
      if (error instanceof UnauthorizedException) throw error;
      throw new UnauthorizedException("Invitation could not be accepted. It may have already been used.");
    }
  }

  async getProfile(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true, displayName: true, robloxUserId: true, robloxUsername: true,
        email: true, status: true, roles: { select: { role: { select: { key: true, name: true, permissions: { select: { permission: { select: { key: true } } } } } } } },
        cadetRecord: { select: { graduationRecord: { select: { status: true } } } },
      },
    });
    if (!user || user.status !== "ACTIVE") throw new UnauthorizedException();
    const { cadetRecord, ...profile } = user;
    // Candidate self-service grants are left out: they must not open staff pages.
    const permissions = [...new Set(user.roles
      .filter((item) => item.role.key !== "OFFICER_CANDIDATE")
      .flatMap((item) => (item.role.permissions ?? []).map((grant) => grant.permission.key)))];
    return { ...profile, roles: user.roles.map((item) => ({ key: item.role.key, name: item.role.name })), permissions, isGraduate: cadetRecord?.graduationRecord?.status === "ISSUED" };
  }
}
