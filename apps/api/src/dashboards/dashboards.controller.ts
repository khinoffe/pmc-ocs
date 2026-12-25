import { Controller, Get, UseGuards } from "@nestjs/common";
import { AuthenticatedUser, CurrentUser } from "../auth/decorators/current-user.decorator";
import { RequireDashboard, RequireVerifiedGraduate } from "../auth/decorators/institutional-auth.decorators";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { PermissionGuard } from "../auth/guards/permission.guard";
import { DashboardsService } from "./dashboards.service";

@Controller("dashboards")
@UseGuards(JwtAuthGuard, PermissionGuard)
export class DashboardsController {
  constructor(private readonly dashboards: DashboardsService) {}

  @Get("opaa")
  @RequireDashboard("opaa")
  opaa(@CurrentUser() user: AuthenticatedUser) {
    return this.dashboards.opaa(user.id);
  }

  @Get("otaa")
  @RequireDashboard("otaa")
  otaa(@CurrentUser() user: AuthenticatedUser) {
    return this.dashboards.otaa(user.id);
  }

  @Get("odpa")
  @RequireDashboard("odpa")
  odpa(@CurrentUser() user: AuthenticatedUser) {
    return this.dashboards.odpa(user.id);
  }

  @Get("applicant")
  @RequireDashboard("applicant")
  applicant(@CurrentUser() user: AuthenticatedUser) {
    return this.dashboards.applicant(user.id);
  }

  @Get("cadet")
  @RequireDashboard("cadet")
  cadet(@CurrentUser() user: AuthenticatedUser) {
    return this.dashboards.cadet(user.id);
  }

  @Get("graduate")
  @RequireDashboard("graduate")
  @RequireVerifiedGraduate()
  graduate(@CurrentUser() user: AuthenticatedUser) {
    return this.dashboards.graduate(user.id);
  }
}
