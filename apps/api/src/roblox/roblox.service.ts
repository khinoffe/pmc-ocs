import {
  BadRequestException,
  ConflictException,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from "@nestjs/common";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { PrismaService } from "../prisma/prisma.service";

type RobloxUserInfo = {
  sub?: string;
  preferred_username?: string;
  nickname?: string;
  name?: string;
  profile?: string;
  picture?: string | null;
};

type RobloxTokenResponse = {
  access_token?: string;
  token_type?: string;
  expires_in?: number;
};

@Injectable()
export class RobloxService {
  constructor(private readonly prisma: PrismaService) {}

  private config() {
    const clientId = process.env.ROBLOX_CLIENT_ID;
    const clientSecret = process.env.ROBLOX_CLIENT_SECRET;
    const redirectUri = process.env.ROBLOX_REDIRECT_URI;
    if (!clientId || !clientSecret || !redirectUri) {
      throw new ServiceUnavailableException("Roblox account linking is not configured.");
    }
    return { clientId, clientSecret, redirectUri };
  }

  private challenge(verifier: string) {
    return createHash("sha256").update(verifier).digest("base64url");
  }

  createAuthorizationUrl() {
    const { clientId, redirectUri } = this.config();
    const state = randomBytes(32).toString("base64url");
    const verifier = randomBytes(64).toString("base64url");
    const url = new URL("https://apis.roblox.com/oauth/v1/authorize");
    url.search = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      scope: "openid profile",
      response_type: "code",
      state,
      code_challenge: this.challenge(verifier),
      code_challenge_method: "S256",
    }).toString();
    return { url: url.toString(), state, verifier };
  }

  private stateMatches(expected: string | undefined, received: string | undefined) {
    if (!expected || !received) return false;
    const a = Buffer.from(expected);
    const b = Buffer.from(received);
    return a.length === b.length && timingSafeEqual(a, b);
  }

  async completeAuthorization(input: {
    userId: string;
    code?: string | undefined;
    state?: string | undefined;
    expectedState?: string | undefined;
    verifier?: string | undefined;
    providerError?: string | undefined;
  }) {
    if (input.providerError) throw new UnauthorizedException("Roblox authorization was not approved.");
    if (!input.code || !input.verifier || !this.stateMatches(input.expectedState, input.state)) {
      throw new BadRequestException("Roblox authorization state is invalid or expired. Please try again.");
    }

    const { clientId, clientSecret, redirectUri } = this.config();
    const tokenResponse = await fetch("https://apis.roblox.com/oauth/v1/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code: input.code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        code_verifier: input.verifier,
      }),
      signal: AbortSignal.timeout(10_000),
    }).catch(() => {
      throw new ServiceUnavailableException("Roblox authorization service is temporarily unavailable.");
    });

    if (!tokenResponse.ok) {
      throw new UnauthorizedException("Roblox authorization code could not be verified. Please reconnect.");
    }
    const tokens = await tokenResponse.json() as RobloxTokenResponse;
    if (!tokens.access_token || tokens.token_type?.toLowerCase() !== "bearer") {
      throw new UnauthorizedException("Roblox did not return a valid access token.");
    }

    const profileResponse = await fetch("https://apis.roblox.com/oauth/v1/userinfo", {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
      signal: AbortSignal.timeout(10_000),
    }).catch(() => {
      throw new ServiceUnavailableException("Roblox profile service is temporarily unavailable.");
    });
    if (!profileResponse.ok) {
      throw new UnauthorizedException("Roblox profile verification failed. Please reconnect.");
    }

    const profile = await profileResponse.json() as RobloxUserInfo;
    const robloxUserId = profile.sub?.trim();
    const robloxUsername = (profile.preferred_username ?? profile.nickname ?? profile.name)?.trim();
    if (!robloxUserId || !/^\d{1,24}$/.test(robloxUserId) || !robloxUsername) {
      throw new UnauthorizedException("Roblox returned an incomplete identity profile.");
    }

    const owner = await this.prisma.user.findUnique({
      where: { robloxUserId },
      select: { id: true },
    });
    if (owner && owner.id !== input.userId) {
      throw new ConflictException("This Roblox account is already linked to another OCS account.");
    }

    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.user.update({
          where: { id: input.userId },
          data: { robloxUserId, robloxUsername },
        });
        await tx.auditEvent.create({
          data: {
            actorId: input.userId,
            action: "ROBLOX_ACCOUNT_LINKED",
            targetType: "User",
            targetId: input.userId,
            metadata: { robloxUserId, robloxUsername },
          },
        });
      });
    } catch (error) {
      if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
        throw new ConflictException("This Roblox account is already linked to another OCS account.");
      }
      throw error;
    }

    return { success: true, linked: true, robloxUserId, robloxUsername };
  }

  async status(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { robloxUserId: true, robloxUsername: true },
    });
    if (!user) throw new UnauthorizedException();
    return {
      linked: Boolean(user.robloxUserId),
      robloxUserId: user.robloxUserId,
      robloxUsername: user.robloxUsername,
      profileUrl: user.robloxUserId ? `https://www.roblox.com/users/${user.robloxUserId}/profile` : null,
    };
  }

  async unlink(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { robloxUserId: true, robloxUsername: true },
    });
    if (!user?.robloxUserId) return { success: true, linked: false };

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: { robloxUserId: null, robloxUsername: null },
      });
      await tx.auditEvent.create({
        data: {
          actorId: userId,
          action: "ROBLOX_ACCOUNT_UNLINKED",
          targetType: "User",
          targetId: userId,
          metadata: { robloxUserId: user.robloxUserId },
        },
      });
    });
    return { success: true, linked: false };
  }
}
