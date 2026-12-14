import {
  Injectable, UnauthorizedException,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { createHash, randomBytes } from "node:crypto";
import * as argon2 from "argon2";
import { PrismaService } from "../prisma/prisma.service";

const REFRESH_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const hashToken = (token: string) =>
  createHash("sha256").update(token).digest("hex");

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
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

  async getProfile(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true, displayName: true, robloxUserId: true, robloxUsername: true,
        email: true, status: true, roles: { select: { role: { select: { key: true, name: true } } } },
      },
    });
    if (!user || user.status !== "ACTIVE") throw new UnauthorizedException();
    return { ...user, roles: user.roles.map((item) => item.role) };
  }
}
