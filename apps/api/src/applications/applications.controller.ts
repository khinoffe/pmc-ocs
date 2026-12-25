import { Body, Controller, Get, Param, Patch, Post, Query, Res, UseGuards } from "@nestjs/common";
import { Throttle } from "@nestjs/throttler";
import { AuthenticatedUser, CurrentUser } from "../auth/decorators/current-user.decorator";
import { RequirePermissions } from "../auth/decorators/require-permissions.decorator";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { PermissionGuard } from "../auth/guards/permission.guard";
import { ApplicationsService } from "./applications.service";
import { EndorseToCommandDto, UpdateVerificationChecklistDto } from "./dto/admissions-processing.dto";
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
  @Get("export")
  async exportReport(
    @CurrentUser() user: AuthenticatedUser,
    @Query("format") format: string | undefined,
    @Res() response: {
      setHeader: (name: string, value: string | number) => void;
      end: (body: Buffer) => void;
    },
  ) {
    const normalized = format === "excel" || format === "xlsx" || format === "xls" ? "excel" : "pdf";
    const result = await this.applications.exportAdmissionsReport(user.id, normalized);
    response.setHeader("Content-Type", result.mimeType);
    response.setHeader("Content-Length", result.buffer.byteLength);
    response.setHeader("Content-Disposition", `attachment; filename="${result.filename}"`);
    response.setHeader("Cache-Control", "private, no-store");
    response.setHeader("X-Content-Type-Options", "nosniff");
    response.end(result.buffer);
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
  @RequirePermissions("applications.read")
  @Get(":id")
  detail(@Param("id") id: string) {
    return this.applications.detail(id);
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
  @Patch(":id/verification")
  updateVerification(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Body() dto: UpdateVerificationChecklistDto,
  ) {
    return this.applications.updateVerification(id, user.id, dto);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermissions("applications.review")
  @Post(":id/endorse")
  endorseToCommand(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Body() dto: EndorseToCommandDto,
  ) {
    return this.applications.endorseToCommand(id, user.id, dto);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermissions("applications.review")
  @Patch(":id/status")
  updateStatus(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Body() dto: UpdateApplicationStatusDto) {
    return this.applications.updateStatus(id, user.id, dto);
  }
}
