import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly jwt: JwtService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<{
      headers: { authorization?: string };
      user?: { id: string; sessionId: string; roles: string[] };
    }>();
    const header = request.headers.authorization;
    if (!header?.startsWith("Bearer ")) throw new UnauthorizedException();

    try {
      const payload = await this.jwt.verifyAsync<{
        sub: string; sid: string; roles: string[];
      }>(header.slice(7), { issuer: "pmc-ocs-api", audience: "pmc-ocs-web" });
      request.user = { id: payload.sub, sessionId: payload.sid, roles: payload.roles ?? [] };
      return true;
    } catch {
      throw new UnauthorizedException("Invalid or expired access token");
    }
  }
}
