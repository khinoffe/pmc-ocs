import { Body, Controller, Get, Param, Patch, Post, UseGuards } from "@nestjs/common";
import { AuthenticatedUser, CurrentUser } from "../auth/decorators/current-user.decorator";
import { RequirePermissions } from "../auth/decorators/require-permissions.decorator";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { PermissionGuard } from "../auth/guards/permission.guard";
import { CreateAnnouncementDto } from "./dto/create-announcement.dto";
import { UpdateAnnouncementDto } from "./dto/update-announcement.dto";
import { CreateRecruitmentCycleDto } from "./dto/create-recruitment-cycle.dto";
import { EditRecruitmentCycleDto } from "./dto/edit-recruitment-cycle.dto";
import { UpdateRecruitmentCycleDto } from "./dto/update-recruitment-cycle.dto";
import { PublicService } from "./public.service";

@Controller("public")
export class PublicController {
  constructor(private readonly publicService: PublicService) {}

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermissions("announcements.manage")
  @Get("announcements/manage")
  manageableAnnouncements() {
    return this.publicService.manageableAnnouncements();
  }

  @Get("announcements")
  announcements() { return this.publicService.announcements(); }

  @Get("announcements/:slug")
  announcementBySlug(@Param("slug") slug: string) { return this.publicService.announcementBySlug(slug); }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermissions("announcements.manage")
  @Post("announcements")
  createAnnouncement(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateAnnouncementDto) {
    return this.publicService.createAnnouncement(user.id, dto);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermissions("announcements.manage")
  @Patch("announcements/:id")
  updateAnnouncement(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Body() dto: UpdateAnnouncementDto) {
    return this.publicService.updateAnnouncement(user.id, id, dto);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermissions("recruitment.manage")
  @Get("recruitment-cycles/manage")
  manageableRecruitmentCycles() {
    return this.publicService.manageableRecruitmentCycles();
  }

  @Get("recruitment-cycles")
  recruitmentCycles() { return this.publicService.recruitmentCycles(); }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermissions("recruitment.manage")
  @Post("recruitment-cycles")
  createRecruitmentCycle(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateRecruitmentCycleDto) {
    return this.publicService.createRecruitmentCycle(user.id, dto);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermissions("recruitment.manage")
  @Patch("recruitment-cycles/:id")
  updateRecruitmentCycle(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Body() dto: EditRecruitmentCycleDto,
  ) {
    return this.publicService.updateRecruitmentCycle(user.id, id, dto);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermissions("recruitment.manage")
  @Patch("recruitment-cycles/:id/status")
  updateRecruitmentCycleStatus(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Body() dto: UpdateRecruitmentCycleDto) {
    return this.publicService.updateRecruitmentCycleStatus(user.id, id, dto.status);
  }
}
