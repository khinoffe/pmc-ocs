import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from "@nestjs/common";
import { Throttle } from "@nestjs/throttler";
import { AuthenticatedUser, CurrentUser } from "../auth/decorators/current-user.decorator";
import { RequirePermissions } from "../auth/decorators/require-permissions.decorator";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { PermissionGuard } from "../auth/guards/permission.guard";
import { ApplicationsService } from "./applications.service";
import { SubmitApplicationDto } from "./dto/submit-application.dto";
import { UpdateApplicationStatusDto } from "./dto/update-application-status.dto";
import { ListApplicationsQueryDto } from "./dto/list-applications-query.dto";

@Controller("applications")
export class ApplicationsController {
  constructor(private readonly applications: ApplicationsService) {}

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Get("track/:trackingCode")
  track(@Param("trackingCode") trackingCode: string) {
    return this.applications.track(trackingCode);
  }

  @UseGuards(JwtAuthGuard)
  @Get("mine")
  mine(@CurrentUser() user: AuthenticatedUser) {
    return this.applications.mine(user.id);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermissions("applications.read")
  @Get()
  list(@Query() query: ListApplicationsQueryDto) {
    return this.applications.list(query);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermissions("applications.read")
  @Get(":id/history")
  history(@Param("id") id: string) {
    return this.applications.history(id);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermissions("applications.submit")
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  @Post()
  submit(@CurrentUser() user: AuthenticatedUser, @Body() dto: SubmitApplicationDto) {
    return this.applications.submit(user.id, dto);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermissions("applications.submit")
  @Patch("mine/:trackingCode")
  resubmit(@CurrentUser() user: AuthenticatedUser, @Param("trackingCode") trackingCode: string, @Body() dto: SubmitApplicationDto) {
    return this.applications.resubmit(user.id, trackingCode, dto);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermissions("applications.review")
  @Patch(":id/status")
  updateStatus(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Body() dto: UpdateApplicationStatusDto) {
    return this.applications.updateStatus(id, user.id, dto);
  }
}
