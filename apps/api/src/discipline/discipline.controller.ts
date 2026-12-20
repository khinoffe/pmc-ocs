import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from "@nestjs/common";
import { IsDateString, IsEnum, IsOptional, IsString, MaxLength, MinLength } from "class-validator";
import { CurrentUser, AuthenticatedUser } from "../auth/decorators/current-user.decorator";
import { RequirePermissions } from "../auth/decorators/require-permissions.decorator";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { PermissionGuard } from "../auth/guards/permission.guard";
import { DisciplineService } from "./discipline.service";

class CreateCaseDto {
  @IsString() @MinLength(2) @MaxLength(120) cadetId!: string;
  @IsString() @MinLength(4) @MaxLength(160) title!: string;
  @IsString() @MinLength(2) @MaxLength(80) category!: string;
  @IsString() @MinLength(10) @MaxLength(5000) description!: string;
  @IsDateString() incidentAt!: string;
  @IsOptional() @IsEnum(["MINOR", "MODERATE", "MAJOR", "CRITICAL"]) severity?: "MINOR" | "MODERATE" | "MAJOR" | "CRITICAL";
}
class AssignCaseDto { @IsString() @MinLength(2) officerId!: string; }
class CaseStatusDto { @IsEnum(["UNDER_REVIEW", "HEARING", "CLOSED"]) status!: "UNDER_REVIEW" | "HEARING" | "CLOSED"; }
class DecisionDto {
  @IsEnum(["NO_ACTION", "WARNING", "RESTRICTION", "SUSPENSION", "DISMISSAL"]) sanctionType!: "NO_ACTION" | "WARNING" | "RESTRICTION" | "SUSPENSION" | "DISMISSAL";
  @IsOptional() @IsString() @MaxLength(2000) sanctionDetails?: string;
  @IsOptional() @IsDateString() sanctionStartsAt?: string;
  @IsOptional() @IsDateString() sanctionEndsAt?: string;
  @IsString() @MinLength(10) @MaxLength(3000) decisionNotes!: string;
}
class ScheduleHearingDto {
  @IsDateString() scheduledAt!: string;
  @IsOptional() @IsString() @MaxLength(160) location?: string;
  @IsString() @MinLength(10) @MaxLength(2000) agenda!: string;
}
class UpdateHearingDto {
  @IsEnum(["COMPLETED", "ADJOURNED", "CANCELLED"]) status!: "COMPLETED" | "ADJOURNED" | "CANCELLED";
  @IsOptional() @IsString() @MaxLength(2000) outcome?: string;
  @IsOptional() @IsString() @MaxLength(3000) notes?: string;
}
class AppealDto { @IsString() @MinLength(20) @MaxLength(3000) grounds!: string; }
class ReviewAppealDto {
  @IsEnum(["ACCEPTED", "DENIED"]) status!: "ACCEPTED" | "DENIED";
  @IsString() @MinLength(10) @MaxLength(2000) response!: string;
}

@Controller("discipline")
@UseGuards(JwtAuthGuard, PermissionGuard)
export class DisciplineController {
  constructor(private readonly discipline: DisciplineService) {}

  @Get("cases") @RequirePermissions("discipline.read")
  cases(@Query("q") q: string | undefined, @Query("status") status: string | undefined) {
    return this.discipline.cases(q?.trim() ?? "", status);
  }

  @Get("cases/:id") @RequirePermissions("discipline.read")
  caseById(@Param("id") id: string) { return this.discipline.caseById(id); }

  @Post("cases") @RequirePermissions("discipline.manage")
  createCase(@Body() dto: CreateCaseDto, @CurrentUser() user: AuthenticatedUser) {
    return this.discipline.createCase(dto, user.id);
  }

  @Patch("cases/:id/assign") @RequirePermissions("discipline.manage")
  assign(@Param("id") id: string, @Body() dto: AssignCaseDto, @CurrentUser() user: AuthenticatedUser) {
    return this.discipline.assign(id, dto.officerId, user.id);
  }

  @Patch("cases/:id/status") @RequirePermissions("discipline.manage")
  updateStatus(@Param("id") id: string, @Body() dto: CaseStatusDto, @CurrentUser() user: AuthenticatedUser) {
    return this.discipline.updateStatus(id, dto.status, user.id);
  }

  @Post("cases/:id/hearings") @RequirePermissions("discipline.manage")
  scheduleHearing(@Param("id") id: string, @Body() dto: ScheduleHearingDto, @CurrentUser() user: AuthenticatedUser) {
    return this.discipline.scheduleHearing(id, dto, user.id);
  }

  @Patch("hearings/:id") @RequirePermissions("discipline.manage")
  updateHearing(@Param("id") id: string, @Body() dto: UpdateHearingDto, @CurrentUser() user: AuthenticatedUser) {
    return this.discipline.updateHearing(id, dto, user.id);
  }

  @Post("cases/:id/decision") @RequirePermissions("discipline.manage")
  decide(@Param("id") id: string, @Body() dto: DecisionDto, @CurrentUser() user: AuthenticatedUser) {
    return this.discipline.decide(id, dto, user.id);
  }

  @Post("cases/:id/appeals")
  appeal(@Param("id") id: string, @Body() dto: AppealDto, @CurrentUser() user: AuthenticatedUser) {
    return this.discipline.appeal(id, dto.grounds, user.id);
  }

  @Patch("appeals/:id/review") @RequirePermissions("discipline.manage")
  reviewAppeal(@Param("id") id: string, @Body() dto: ReviewAppealDto, @CurrentUser() user: AuthenticatedUser) {
    return this.discipline.reviewAppeal(id, dto, user.id);
  }

  @Get("mine") @RequirePermissions("discipline.own.read")
  mine(@CurrentUser() user: AuthenticatedUser) { return this.discipline.mine(user.id); }
}
