import {
  CanActivate, ExecutionContext, Injectable, UnauthorizedException,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { PrismaService } from "../../prisma/prisma.service";
import { readCookie } from "../security/cookies";

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<{
      headers: { authorization?: string; cookie?: string };
      user?: { id: string; sessionId: string; roles: string[] };
    }>();
    const authorization = request.headers.authorization;
    const bearer = authorization?.startsWith("Bearer ") ? authorization.slice(7) : undefined;
    const token = bearer ?? readCookie(request.headers.cookie, "ocs_access");
    if (!token) throw new UnauthorizedException();

    try {
      const payload = await this.jwt.verifyAsync<{
        sub: string; sid: string; roles: string[];
      }>(token, { issuer: "pmc-ocs-api", audience: "pmc-ocs-web" });

      const session = await this.prisma.session.findFirst({
        where: {
          id: payload.sid,
          userId: payload.sub,
          revokedAt: null,
          expiresAt: { gt: new Date() },
          user: { status: "ACTIVE" },
        },
        select: { id: true },
      });
      if (!session) throw new UnauthorizedException("Session is no longer active");

      request.user = { id: payload.sub, sessionId: payload.sid, roles: payload.roles ?? [] };
      return true;
    } catch {
      throw new UnauthorizedException("Invalid, expired, or revoked access session");
    }
  }
}
