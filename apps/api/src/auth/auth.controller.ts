import { Body, Controller, Get, Headers, Param, Post, Req, Res, UseGuards } from "@nestjs/common";
import type { Request, Response } from "express";
import { Throttle } from "@nestjs/throttler";
import { AuthService } from "./auth.service";
import { AuthenticatedUser, CurrentUser } from "./decorators/current-user.decorator";
import { RequirePermissions } from "./decorators/require-permissions.decorator";
import { AcceptInvitationDto, ValidateInvitationDto } from "./dto/accept-invitation.dto";
import { CreateInvitationDto } from "./dto/create-invitation.dto";
import { LoginDto } from "./dto/login.dto";
import { RequestPasswordResetDto } from "./dto/request-password-reset.dto";
import { ResetPasswordDto } from "./dto/reset-password.dto";
import { RegisterApplicantDto } from "./dto/register-applicant.dto";
import { VerifyEmailDto } from "./dto/verify-email.dto";
import { ResendVerificationDto } from "./dto/resend-verification.dto";
import { JwtAuthGuard } from "./guards/jwt-auth.guard";
import { PermissionGuard } from "./guards/permission.guard";
import {
  ACCESS_COOKIE,
  ACCESS_COOKIE_PATH,
  ACCESS_TTL_MS,
  buildClearCookieOptions,
  buildSessionCookieOptions,
  readCookie,
  REFRESH_COOKIE,
  REFRESH_COOKIE_PATH,
  REFRESH_TTL_MS,
} from "./security/cookies";
import { extractClientIp } from "./security/proxy";

@Controller("auth")
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  private setSessionCookies(response: Response, tokens: { accessToken: string; refreshToken: string }) {
    response.cookie(
      ACCESS_COOKIE,
      tokens.accessToken,
      buildSessionCookieOptions(ACCESS_COOKIE_PATH, ACCESS_TTL_MS),
    );
    response.cookie(
      REFRESH_COOKIE,
      tokens.refreshToken,
      buildSessionCookieOptions(REFRESH_COOKIE_PATH, REFRESH_TTL_MS),
    );
  }

  private clearSessionCookies(response: Response) {
    response.clearCookie(ACCESS_COOKIE, buildClearCookieOptions(ACCESS_COOKIE_PATH));
    response.clearCookie(REFRESH_COOKIE, buildClearCookieOptions(REFRESH_COOKIE_PATH));
  }

  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  @Post("applicant/register")
  registerApplicant(@Body() dto: RegisterApplicantDto) {
    return this.auth.registerApplicant(dto);
  }

  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  @Post("applicant/resend-verification")
  resendApplicantVerification(@Body() dto: ResendVerificationDto) {
    return this.auth.resendApplicantVerification(dto.email);
  }

  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post("applicant/verify-email")
  verifyApplicantEmail(@Body() dto: VerifyEmailDto) {
    return this.auth.verifyApplicantEmail(dto.token);
  }

  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  @Post("password/forgot")
  requestPasswordReset(@Body() dto: RequestPasswordResetDto) {
    return this.auth.requestPasswordReset(dto.email);
  }

  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post("password/reset")
  resetPassword(@Body() dto: ResetPasswordDto) {
    return this.auth.resetPassword(dto.token, dto.newPassword);
  }

  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post("login")
  async login(
    @Body() dto: LoginDto,
    @Headers("user-agent") userAgent: string | undefined,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.auth.login(dto.identifier, dto.password, userAgent, extractClientIp(request));
    this.setSessionCookies(response, result);
    return {
      tokenType: "Cookie",
      expiresIn: result.expiresIn,
      user: result.user,
    };
  }

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post("refresh")
  async refresh(@Req() request: Request, @Res({ passthrough: true }) response: Response) {
    const token = readCookie(request.headers.cookie, REFRESH_COOKIE);
    if (!token) {
      this.clearSessionCookies(response);
      return { success: false, message: "Refresh session is missing." };
    }
    try {
      const userAgent = typeof request.headers["user-agent"] === "string"
        ? request.headers["user-agent"]
        : undefined;
      const result = await this.auth.refresh(token, userAgent, extractClientIp(request));
      this.setSessionCookies(response, result);
      return { success: true, tokenType: "Cookie", expiresIn: result.expiresIn };
    } catch (error) {
      this.clearSessionCookies(response);
      throw error;
    }
  }

  @UseGuards(JwtAuthGuard)
  @Post("logout")
  async logout(
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.auth.logout(user.id, user.sessionId);
    this.clearSessionCookies(response);
    return result;
  }

  @UseGuards(JwtAuthGuard)
  @Get("me")
  me(@CurrentUser() user: AuthenticatedUser) {
    return this.auth.getProfile(user.id);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermissions("roles.manage")
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  @Post("staff-invitations")
  createInvitation(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateInvitationDto) {
    return this.auth.createStaffInvitation(user.id, dto.email, dto.roleKey);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermissions("roles.manage")
  @Get("staff-invitations")
  invitations() {
    return this.auth.listStaffInvitations();
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermissions("roles.manage")
  @Post("staff-invitations/:id/revoke")
  revokeInvitation(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.auth.revokeStaffInvitation(user.id, id);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermissions("roles.manage")
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  @Post("staff-invitations/:id/resend")
  resendInvitation(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.auth.resendStaffInvitation(user.id, id);
  }

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post("staff-invitations/validate")
  validateInvitation(@Body() dto: ValidateInvitationDto) {
    return this.auth.validateStaffInvitation(dto.token);
  }

  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post("staff-invitations/accept")
  acceptInvitation(@Body() dto: AcceptInvitationDto) {
    return this.auth.acceptStaffInvitation(dto);
  }
}
