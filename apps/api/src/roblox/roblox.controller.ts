import {
  Controller,
  Get,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import { Throttle } from "@nestjs/throttler";
import type { Request, Response } from "express";
import { AuthenticatedUser, CurrentUser } from "../auth/decorators/current-user.decorator";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { readCookie } from "../auth/security/cookies";
import { RobloxService } from "./roblox.service";

const STATE_COOKIE = "ocs_roblox_state";
const VERIFIER_COOKIE = "ocs_roblox_verifier";
const FLOW_TTL_MS = 5 * 60 * 1000;

@Controller("roblox")
@UseGuards(JwtAuthGuard)
export class RobloxController {
  constructor(private readonly roblox: RobloxService) {}

  private cookieOptions(path: string, maxAge: number) {
    return {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax" as const,
      path,
      maxAge,
    };
  }

  private clearFlowCookies(response: Response) {
    response.clearCookie(STATE_COOKIE, this.cookieOptions("/api/v1/roblox", 0));
    response.clearCookie(VERIFIER_COOKIE, this.cookieOptions("/api/v1/roblox", 0));
  }

  private settingsRedirect(response: Response, result: "connected" | "failed") {
    const origin = (process.env.WEB_ORIGIN ?? "http://localhost:3000").replace(/\/$/, "");
    this.clearFlowCookies(response);
    return response.redirect(302, `${origin}/settings/roblox?roblox=${result}`);
  }

  @Get("connect")
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  connect(@Res() response: Response) {
    const flow = this.roblox.createAuthorizationUrl();
    response.cookie(STATE_COOKIE, flow.state, this.cookieOptions("/api/v1/roblox", FLOW_TTL_MS));
    response.cookie(VERIFIER_COOKIE, flow.verifier, this.cookieOptions("/api/v1/roblox", FLOW_TTL_MS));
    return response.redirect(302, flow.url);
  }

  @Get("callback")
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async callback(
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: Request,
    @Query("code") code: string | undefined,
    @Query("state") state: string | undefined,
    @Query("error") providerError: string | undefined,
    @Res() response: Response,
  ) {
    try {
      await this.roblox.completeAuthorization({
        userId: user.id,
        code,
        state,
        providerError,
        expectedState: readCookie(request.headers.cookie, STATE_COOKIE),
        verifier: readCookie(request.headers.cookie, VERIFIER_COOKIE),
      });
      return this.settingsRedirect(response, "connected");
    } catch {
      return this.settingsRedirect(response, "failed");
    }
  }

  @Get("status")
  status(@CurrentUser() user: AuthenticatedUser) {
    return this.roblox.status(user.id);
  }

  @Post("unlink")
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  unlink(@CurrentUser() user: AuthenticatedUser) {
    return this.roblox.unlink(user.id);
  }
}
