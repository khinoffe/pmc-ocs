import {
  ConflictException, HttpException, HttpStatus, Injectable, UnauthorizedException,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { createHash, randomBytes } from "node:crypto";
import * as argon2 from "argon2";
import { PrismaService } from "../prisma/prisma.service";
import { MailerService } from "../mail/mailer.service";
import { REFRESH_TTL_MS } from "./security/cookies";
import { LoginAttemptGuard } from "./security/login-guard";
import { normalizeIp } from "./security/proxy";
import { InstitutionalAccessService } from "./institutional-access.service";
import {
  collectSessionFamilyIds,
  DUMMY_PASSWORD_HASH,
  evaluateRefreshSession,
  INVALID_CREDENTIALS_MESSAGE,
  REFRESH_INVALID_MESSAGE,
} from "./security/session-family";
import {
  getOfficialPosition,
  INSTITUTIONAL_OFFICE_LABELS,
} from "./security/institutional-rbac";
import {
  evaluateExistingAccountLinking,
  hashInvitationToken,
  maskEmailAddress,
  mergePermissionsForReappointment,
  normalizeAppointmentEmail,
  validateInvitationForOnboarding,
  type StaffAppointmentRecord,
  type PersonnelLifecycleStatus,
} from "./security/staff-lifecycle";
import { randomUUID } from "node:crypto";

const hashToken = (token: string) =>
  createHash("sha256").update(token).digest("hex");

class RefreshTokenReplayConflict extends Error {}

@Injectable()
export class AuthService {
  private readonly loginGuard = new LoginAttemptGuard();

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly mailer: MailerService,
    private readonly access: InstitutionalAccessService,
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

  private async revokeSessionFamily(userId: string, startSessionId: string, now: Date) {
    const familyIds = await collectSessionFamilyIds(startSessionId, async (id) => {
      const record = await this.prisma.session.findUnique({
        where: { id },
        select: { replacedBy: true },
      });
      return record?.replacedBy;
    });

    await this.prisma.$transaction([
      this.prisma.session.updateMany({
        where: { id: { in: familyIds }, userId, revokedAt: null },
        data: { revokedAt: now },
      }),
      this.prisma.auditEvent.create({
        data: {
          actorId: userId,
          action: "AUTH_REFRESH_REUSE_DETECTED",
          targetType: "Session",
          targetId: startSessionId,
          metadata: { revokedSessionCount: familyIds.length },
        },
      }),
    ]);
  }

  async login(identifier: string, password: string, userAgent?: string, ipAddress?: string) {
    const normalized = identifier.trim();
    const clientIp = normalizeIp(ipAddress);

    const attempt = this.loginGuard.check(normalized, clientIp);
    if (!attempt.allowed) {
      throw new HttpException(
        {
          statusCode: HttpStatus.TOO_MANY_REQUESTS,
          message: "Too many sign-in attempts. Please wait and try again.",
          retryAfterSeconds: attempt.retryAfterSeconds,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const user = await this.prisma.user.findFirst({
      where: {
        OR: [
          { email: normalized.toLowerCase() },
          { robloxUserId: normalized },
        ],
      },
    });

    if (!user || user.status !== "ACTIVE") {
      await argon2.verify(DUMMY_PASSWORD_HASH, password).catch(() => false);
      this.loginGuard.recordFailure(normalized, clientIp);
      throw new UnauthorizedException(INVALID_CREDENTIALS_MESSAGE);
    }

    const valid = await argon2.verify(user.passwordHash, password).catch(() => false);
    if (!valid) {
      this.loginGuard.recordFailure(normalized, clientIp);
      throw new UnauthorizedException(INVALID_CREDENTIALS_MESSAGE);
    }

    this.loginGuard.recordSuccess(normalized, clientIp);

    const refreshToken = randomBytes(48).toString("base64url");
    const session = await this.prisma.session.create({
      data: {
        userId: user.id,
        tokenHash: hashToken(refreshToken),
        expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
        ...(userAgent ? { userAgent: userAgent.slice(0, 500) } : {}),
        ...(clientIp !== "unknown" ? { ipAddress: clientIp.slice(0, 128) } : {}),
      },
    });

    const resolved = await this.access.resolveUserContext(user.id);
    const roles = resolved.roles.map((r) => r.key);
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
      user: {
        id: user.id,
        displayName: user.displayName,
        robloxUserId: user.robloxUserId,
        robloxUsername: user.robloxUsername,
        email: user.email,
        roles,
        defaultDashboard: resolved.defaultDashboard,
        dashboards: resolved.dashboards,
      },
    };
  }

  async refresh(refreshToken: string, userAgent?: string, ipAddress?: string) {
    const tokenHash = hashToken(refreshToken);
    const now = new Date();
    const session = await this.prisma.session.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    const state = evaluateRefreshSession(
      session
        ? {
            id: session.id,
            revokedAt: session.revokedAt,
            replacedBy: session.replacedBy,
            expiresAt: session.expiresAt,
            userStatus: session.user.status,
          }
        : null,
      now,
    );

    if (state === "REPLAY_DETECTED" && session) {
      await this.revokeSessionFamily(session.userId, session.id, now);
      throw new UnauthorizedException(REFRESH_INVALID_MESSAGE);
    }
    if (state !== "VALID" || !session) {
      throw new UnauthorizedException(REFRESH_INVALID_MESSAGE);
    }

    const nextRefreshToken = randomBytes(48).toString("base64url");
    const nextHash = hashToken(nextRefreshToken);
    const clientIp = normalizeIp(ipAddress);
    const nextUserAgent = userAgent?.slice(0, 500) ?? session.userAgent ?? undefined;
    const nextIpAddress =
      clientIp !== "unknown" ? clientIp.slice(0, 128) : (session.ipAddress ?? undefined);

    let nextSessionId: string;
    try {
      nextSessionId = await this.prisma.$transaction(async (tx) => {
        const created = await tx.session.create({
          data: {
            userId: session.userId,
            tokenHash: nextHash,
            expiresAt: new Date(now.getTime() + REFRESH_TTL_MS),
            ...(nextUserAgent ? { userAgent: nextUserAgent } : {}),
            ...(nextIpAddress ? { ipAddress: nextIpAddress } : {}),
          },
          select: { id: true },
        });

        const claimed = await tx.session.updateMany({
          where: {
            id: session.id,
            tokenHash,
            revokedAt: null,
            replacedBy: null,
            expiresAt: { gt: now },
          },
          data: {
            revokedAt: now,
            replacedBy: created.id,
          },
        });

        if (claimed.count !== 1) {
          throw new RefreshTokenReplayConflict();
        }
        return created.id;
      });
    } catch (error) {
      if (error instanceof RefreshTokenReplayConflict) {
        await this.revokeSessionFamily(session.userId, session.id, now);
        throw new UnauthorizedException(REFRESH_INVALID_MESSAGE);
      }
      throw error;
    }

    const roles = await this.getRoleKeys(session.userId);
    const accessToken = await this.issueAccessToken(session.userId, nextSessionId, roles);

    await this.prisma.auditEvent.create({
      data: { actorId: session.userId, action: "AUTH_REFRESH", targetType: "Session", targetId: nextSessionId },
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

  async validateStaffInvitation(token: string) {
    const tokenHash = hashInvitationToken(token);
    const invitation = await this.prisma.staffInvitation.findUnique({
      where: { tokenHash },
      include: { role: true },
    });

    const appointments = await this.access.getAppointmentRecords();
    const linkedAppointment = invitation
      ? appointments.find((item) => item.invitationId === invitation.id) ?? null
      : null;

    const validation = validateInvitationForOnboarding({
      invitation,
      appointment: linkedAppointment,
    });
    if (!validation.valid || !invitation) {
      throw new UnauthorizedException(
        validation.reason ?? "Invitation is invalid, expired, revoked, or already used.",
      );
    }

    const existingAccount = await this.prisma.user.findUnique({
      where: { email: normalizeAppointmentEmail(invitation.email) },
      select: { id: true, status: true },
    });

    const officialPos = linkedAppointment
      ? getOfficialPosition(linkedAppointment.proposedPositionCode)
      : null;

    return {
      valid: true,
      invitationId: invitation.id,
      appointmentId: linkedAppointment?.id ?? null,
      maskedEmail: maskEmailAddress(invitation.email),
      recipientFullName: linkedAppointment?.recipientFullName ?? null,
      officialPositionCode: linkedAppointment?.proposedPositionCode ?? null,
      officialPositionTitle: officialPos?.officialTitle ?? invitation.role.name,
      officeCode: linkedAppointment?.proposedOfficeCode ?? null,
      officeName: linkedAppointment
        ? INSTITUTIONAL_OFFICE_LABELS[linkedAppointment.proposedOfficeCode]
        : "PMC Officer Candidate School",
      appointmentClassification: linkedAppointment?.appointmentClassification ?? "INITIAL",
      approvedByName: linkedAppointment?.approvedByName ?? null,
      approvedAt: linkedAppointment?.approvedAt ?? null,
      expiresAt: invitation.expiresAt.toISOString(),
      existingAccountDetected: Boolean(existingAccount && existingAccount.status === "ACTIVE"),
    };
  }

  async acceptStaffInvitation(input: {
    token: string;
    mode?: "CREATE_ACCOUNT" | "LINK_EXISTING";
    confirmedEmail?: string;
    displayName?: string;
    password?: string;
    existingPassword?: string;
    robloxUsername?: string;
    robloxUserId?: string;
  }) {
    const tokenHash = hashInvitationToken(input.token);
    const invitation = await this.prisma.staffInvitation.findUnique({
      where: { tokenHash },
      include: { role: true },
    });
    const now = new Date();
    const nowIso = now.toISOString();

    const appointments = await this.access.getAppointmentRecords();
    const appointmentIndex = invitation
      ? appointments.findIndex((item) => item.invitationId === invitation.id)
      : -1;
    const linkedAppointment: StaffAppointmentRecord | null =
      appointmentIndex >= 0 ? appointments[appointmentIndex]! : null;

    const validation = validateInvitationForOnboarding({
      invitation,
      ...(linkedAppointment ? { appointment: linkedAppointment } : {}),
      ...(input.confirmedEmail !== undefined ? { confirmedEmail: input.confirmedEmail } : {}),
      now,
    });
    if (!validation.valid || !invitation) {
      throw new UnauthorizedException(
        validation.reason ?? "Invitation is invalid, expired, revoked, or already used.",
      );
    }

    const normalizedEmail = normalizeAppointmentEmail(invitation.email);
    const existing = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: { id: true, email: true, displayName: true, status: true, passwordHash: true },
    });

    const mode: "CREATE_ACCOUNT" | "LINK_EXISTING" =
      input.mode ?? (existing ? "LINK_EXISTING" : "CREATE_ACCOUNT");

    let existingPasswordVerified = false;
    if (mode === "LINK_EXISTING") {
      if (existing && input.existingPassword) {
        existingPasswordVerified = await argon2
          .verify(existing.passwordHash, input.existingPassword)
          .catch(() => false);
      } else {
        await argon2.verify(DUMMY_PASSWORD_HASH, input.existingPassword ?? "invalid").catch(() => false);
      }
    }

    const linkingCheck = evaluateExistingAccountLinking({
      appointmentEmail: linkedAppointment?.recipientEmail ?? normalizedEmail,
      existingAccount: existing
        ? { id: existing.id, email: existing.email, status: existing.status }
        : null,
      mode,
      existingPasswordVerified,
    });
    if (!linkingCheck.allowed) {
      throw new UnauthorizedException(
        linkingCheck.reason ?? "Account linking could not be authorized.",
      );
    }

    if (mode === "CREATE_ACCOUNT") {
      if (!input.displayName || input.displayName.trim().length < 2) {
        throw new UnauthorizedException("Display name is required to create your staff account.");
      }
      if (!input.password || input.password.length < 12) {
        throw new UnauthorizedException("A strong password (at least 12 characters) is required.");
      }
    }

    const passwordHash =
      mode === "CREATE_ACCOUNT" && input.password
        ? await argon2.hash(input.password, { type: argon2.argon2id })
        : null;

    const dbPosition = linkedAppointment
      ? await this.prisma.position.findUnique({
          where: { code: linkedAppointment.proposedPositionCode },
        })
      : null;
    const dbUnit =
      linkedAppointment && linkedAppointment.proposedOfficeCode !== "COMMAND"
        ? await this.prisma.organizationUnit.findUnique({
            where: { code: linkedAppointment.proposedOfficeCode },
          })
        : null;
    const defaultRank = await this.prisma.rank.findFirst({
      where: { isActive: true },
      orderBy: { level: "asc" },
    });

    try {
      const outcome = await this.prisma.$transaction(async (tx) => {
        const claimed = await tx.staffInvitation.updateMany({
          where: {
            id: invitation.id,
            tokenHash,
            acceptedAt: null,
            revokedAt: null,
            expiresAt: { gt: now },
          },
          data: { acceptedAt: now },
        });
        if (claimed.count !== 1) {
          throw new UnauthorizedException("Invitation has already been used.");
        }

        let userRecord: { id: string; email: string | null; displayName: string; status: string };

        if (mode === "CREATE_ACCOUNT") {
          userRecord = await tx.user.create({
            data: {
              email: normalizedEmail,
              displayName: (input.displayName ?? linkedAppointment?.recipientFullName ?? "OCS Staff").trim(),
              passwordHash: passwordHash!,
              emailVerifiedAt: now,
              status: "ACTIVE",
              ...(input.robloxUsername?.trim() ? { robloxUsername: input.robloxUsername.trim() } : {}),
              ...(input.robloxUserId?.trim() ? { robloxUserId: input.robloxUserId.trim() } : {}),
              roles: { create: { role: { connect: { id: invitation.roleId } } } },
            },
            select: { id: true, email: true, displayName: true, status: true },
          });
        } else {
          userRecord = await tx.user.update({
            where: { id: existing!.id },
            data: {
              emailVerifiedAt: now,
              ...(input.displayName?.trim() ? { displayName: input.displayName.trim() } : {}),
              ...(input.robloxUsername?.trim() ? { robloxUsername: input.robloxUsername.trim() } : {}),
            },
            select: { id: true, email: true, displayName: true, status: true },
          });

          const existingRoleLink = await tx.userRole.findUnique({
            where: {
              userId_roleId: { userId: userRecord.id, roleId: invitation.roleId },
            },
          });
          if (!existingRoleLink) {
            await tx.userRole.create({
              data: { userId: userRecord.id, roleId: invitation.roleId },
            });
          }
        }

        // Create or update PersonnelRecord bound to the approved official position and office
        let personnelId: string | null = null;
        if (linkedAppointment) {
          const existingPersonnel = await tx.personnelRecord.findUnique({
            where: { userId: userRecord.id },
          });
          if (existingPersonnel) {
            const updatedPersonnel = await tx.personnelRecord.update({
              where: { id: existingPersonnel.id },
              data: {
                status: "ACTIVE",
                ...(dbPosition ? { positionId: dbPosition.id } : {}),
                organizationUnitId: dbUnit ? dbUnit.id : null,
              },
            });
            personnelId = updatedPersonnel.id;
          } else if (defaultRank) {
            const serial = `OCS-STF-${now.getUTCFullYear()}-${randomUUID().slice(0, 6).toUpperCase()}`;
            const createdPersonnel = await tx.personnelRecord.create({
              data: {
                userId: userRecord.id,
                personnelNumber: serial,
                rankId: defaultRank.id,
                positionId: dbPosition?.id ?? null,
                organizationUnitId: dbUnit?.id ?? null,
                status: "ACTIVE",
                joinedAt: now,
                notes: `Appointed via Stage 5 direct staff appointment (${linkedAppointment.appointmentClassification}).`,
              },
            });
            personnelId = createdPersonnel.id;
          }
        }

        await tx.auditEvent.create({
          data: {
            actorId: userRecord.id,
            action:
              mode === "LINK_EXISTING"
                ? "STAFF_APPOINTMENT_ACCOUNT_LINKED"
                : "STAFF_INVITATION_ACCEPTED",
            targetType: "User",
            targetId: userRecord.id,
            metadata: {
              mode,
              roleKey: invitation.role.key,
              appointmentId: linkedAppointment?.id ?? null,
              positionCode: linkedAppointment?.proposedPositionCode ?? null,
              officeCode: linkedAppointment?.proposedOfficeCode ?? null,
              personnelId,
            },
          },
        });

        return { user: userRecord, personnelId };
      });

      // Update appointment lifecycle, preserve revoked permissions on reappointment, and record personnel lifecycle profile
      if (linkedAppointment && appointmentIndex >= 0) {
        const updatedAppointment: StaffAppointmentRecord = {
          ...linkedAppointment,
          targetUserId: outcome.user.id,
          status: "ACTIVE",
          invitationAcceptedAt: nowIso,
          emailVerifiedAt: nowIso,
          accountLinkedAt: nowIso,
          activatedAt: nowIso,
          updatedAt: nowIso,
          history: [
            ...linkedAppointment.history,
            {
              at: nowIso,
              status: "INVITATION_ACCEPTED",
              actorId: outcome.user.id,
              actorName: outcome.user.displayName,
              note: "Single-use invitation accepted.",
            },
            {
              at: nowIso,
              status: "EMAIL_VERIFIED",
              actorId: outcome.user.id,
              actorName: outcome.user.displayName,
              note: "Approved Gmail identity verified.",
            },
            {
              at: nowIso,
              status: "ACCOUNT_LINKED",
              actorId: outcome.user.id,
              actorName: outcome.user.displayName,
              note: mode === "LINK_EXISTING" ? "Existing OCS account securely linked." : "New staff account created.",
            },
            {
              at: nowIso,
              status: "ACTIVE",
              actorId: outcome.user.id,
              actorName: outcome.user.displayName,
              note: "Personnel record and institutional office access activated.",
            },
          ],
        };
        appointments[appointmentIndex] = updatedAppointment;
        await this.access.saveAppointmentRecords(appointments, outcome.user.id);

        // Preserve any previously revoked/denied permissions on reappointment
        if (linkedAppointment.proposedPermissions.length > 0) {
          const overrideMap = await this.access.getPermissionOverridesMap();
          const existingOverride = overrideMap[outcome.user.id];
          const merged = mergePermissionsForReappointment(
            existingOverride,
            linkedAppointment.proposedPermissions,
          );
          if (merged.deniedPermissions.length > 0 || existingOverride) {
            await this.access.savePermissionOverride(
              outcome.user.id,
              {
                userId: outcome.user.id,
                grantedPermissions: merged.grantedPermissions,
                deniedPermissions: merged.deniedPermissions,
                ...(existingOverride?.confidentialDisciplineAccess !== undefined
                  ? { confidentialDisciplineAccess: existingOverride.confidentialDisciplineAccess }
                  : {}),
                ...(existingOverride?.curriculumApprovalAccess !== undefined
                  ? { curriculumApprovalAccess: existingOverride.curriculumApprovalAccess }
                  : {}),
                notes:
                  merged.preservedRevocations.length > 0
                    ? `Preserved prior permission revocations during ${linkedAppointment.appointmentClassification}: ${merged.preservedRevocations.join(", ")}`
                    : existingOverride?.notes ?? null,
              },
              outcome.user.id,
            );
          }
        }

        if (outcome.personnelId) {
          const lifecycleMap = await this.access.getPersonnelLifecycleMap();
          const prevProfile = lifecycleMap[outcome.personnelId];
          await this.access.savePersonnelLifecycleProfile({
              personnelId: outcome.personnelId,
              userId: outcome.user.id,
              lifecycleStatus: "ACTIVE",
              activeAppointmentId: linkedAppointment.id,
              appointedAt: linkedAppointment.createdAt,
              approvedAt: linkedAppointment.approvedAt ?? null,
              activatedAt: nowIso,
              updatedAt: nowIso,
              statusHistory: [
                {
                  id: randomUUID(),
                  personnelId: outcome.personnelId,
                  userId: outcome.user.id,
                  previousStatus: prevProfile?.lifecycleStatus ?? "INACTIVE",
                  newStatus: "ACTIVE" as PersonnelLifecycleStatus,
                  reason: `Activated via approved ${linkedAppointment.appointmentClassification} staff appointment.`,
                  initiatedByUserId: linkedAppointment.initiatedByUserId,
                  initiatedByName: linkedAppointment.initiatedByName,
                  approvedByUserId: linkedAppointment.approvedByUserId ?? null,
                  approvedByName: linkedAppointment.approvedByName ?? null,
                  timestamp: nowIso,
                },
                ...(prevProfile?.statusHistory ?? []),
              ].slice(0, 100),
            }, outcome.user.id);
        }

        // Notify the initiating officer that onboarding is complete
        if (linkedAppointment.initiatedByUserId) {
          try {
            const pos = getOfficialPosition(linkedAppointment.proposedPositionCode);
            await this.prisma.notification.create({
              data: {
                userId: linkedAppointment.initiatedByUserId,
                type: "STAFF_ASSIGNMENT",
                title: "Staff Onboarding Completed",
                message: `${outcome.user.displayName} completed onboarding and is now ACTIVE as ${pos?.officialTitle ?? linkedAppointment.proposedPositionCode}.`,
                href: "/staff/personnel",
              },
            });
          } catch {
            // Non-fatal
          }
        }
      }

      const resolved = await this.access.resolveUserContext(outcome.user.id);

      return {
        success: true,
        mode,
        user: outcome.user,
        personnelId: outcome.personnelId,
        appointmentId: linkedAppointment?.id ?? null,
        officialPosition: resolved.position,
        officeCode: resolved.officeCode,
        redirectRoute: resolved.defaultDashboard,
      };
    } catch (error) {
      if (error instanceof UnauthorizedException) throw error;
      throw new UnauthorizedException("Invitation could not be accepted. It may have already been used.");
    }
  }

  async getProfile(userId: string) {
    const resolved = await this.access.resolveUserContext(userId);
    return {
      ...resolved.user,
      roles: resolved.roles,
      permissions: resolved.effectivePermissions,
      deniedPermissions: resolved.deniedPermissions,
      position: resolved.position,
      officeCode: resolved.officeCode,
      personnelStatus: resolved.personnelStatus,
      oicDelegation: resolved.oicDelegation,
      isActingOic: resolved.isActingOic,
      isCadet: resolved.isCadet,
      isApplicant: resolved.isApplicant,
      isGraduate: resolved.isGraduate,
      applicantStage: resolved.applicantStage,
      dashboards: resolved.dashboards,
      defaultDashboard: resolved.defaultDashboard,
      unreadNotifications: resolved.unreadNotifications,
    };
  }
}
