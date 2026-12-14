import { Body, Controller, Get, Headers, Post, UseGuards } from "@nestjs/common";
import { Throttle } from "@nestjs/throttler";
import { AuthService } from "./auth.service";
import { AuthenticatedUser, CurrentUser } from "./decorators/current-user.decorator";
import { RequirePermissions } from "./decorators/require-permissions.decorator";
import { AcceptInvitationDto } from "./dto/accept-invitation.dto";
import { CreateInvitationDto } from "./dto/create-invitation.dto";
import { LogoutDto } from "./dto/logout.dto";
import { LoginDto } from "./dto/login.dto";
import { RefreshDto } from "./dto/refresh.dto";
import { JwtAuthGuard } from "./guards/jwt-auth.guard";
import { PermissionGuard } from "./guards/permission.guard";

@Controller("auth")
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post("login")
  login(@Body() dto: LoginDto, @Headers("user-agent") userAgent?: string) {
    return this.auth.login(dto.identifier, dto.password, userAgent);
  }

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post("refresh")
  refresh(@Body() dto: RefreshDto) {
    return this.auth.refresh(dto.refreshToken);
  }

  @UseGuards(JwtAuthGuard)
  @Post("logout")
  logout(@CurrentUser() user: AuthenticatedUser, @Body() dto?: LogoutDto) {
    return this.auth.logout(user.id, user.sessionId, dto?.refreshToken);
  }

  @UseGuards(JwtAuthGuard)
  @Get("me")
  me(@CurrentUser() user: AuthenticatedUser) {
    return this.auth.getProfile(user.id);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermissions("roles.manage")
  @Post("staff-invitations")
  createInvitation(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateInvitationDto) {
    return this.auth.createStaffInvitation(user.id, dto.email, dto.roleKey);
  }

  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post("staff-invitations/accept")
  acceptInvitation(@Body() dto: AcceptInvitationDto) {
    return this.auth.acceptStaffInvitation(dto.token, dto.displayName, dto.password);
  }
}
