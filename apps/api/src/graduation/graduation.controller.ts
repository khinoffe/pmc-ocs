import { Body, Controller, Get, Param, Post, Query, UseGuards } from "@nestjs/common";
import { IsDateString, IsIn, IsOptional, IsString, MaxLength, MinLength } from "class-validator";
import { CurrentUser, AuthenticatedUser } from "../auth/decorators/current-user.decorator";
import { RequirePermissions } from "../auth/decorators/require-permissions.decorator";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { PermissionGuard } from "../auth/guards/permission.guard";
import { GraduationService } from "./graduation.service";

class ClearanceDto {
  @IsIn(["ACADEMIC", "ATTENDANCE", "DISCIPLINE", "LOGISTICS", "ADMINISTRATIVE"]) area!: "ACADEMIC" | "ATTENDANCE" | "DISCIPLINE" | "LOGISTICS" | "ADMINISTRATIVE";
  @IsIn(["CLEARED", "NOT_CLEARED"]) status!: "CLEARED" | "NOT_CLEARED";
  @IsString() @MinLength(5) @MaxLength(2000) notes!: string;
}
class GraduationDto {
  @IsDateString() graduationDate!: string;
  @IsOptional() @IsString() @MaxLength(120) honors?: string;
}
class CommissionDto {
  @IsString() @MinLength(2) @MaxLength(100) rankName!: string;
  @IsString() @MinLength(2) @MaxLength(120) unitName!: string;
  @IsString() @MinLength(2) @MaxLength(120) positionName!: string;
  @IsDateString() commissionedAt!: string;
}

@Controller("graduation")
@UseGuards(JwtAuthGuard, PermissionGuard)
export class GraduationController {
  constructor(private readonly graduation: GraduationService) {}

  @Get("me")
  mine(@CurrentUser() user: AuthenticatedUser) { return this.graduation.mine(user.id); }

  @Get("cadets")
  @RequirePermissions("cadets.read")
  list(@Query("q") q?: string) { return this.graduation.list(q?.trim() ?? ""); }

  @Post("cadets/:cadetId/clearances")
  @RequirePermissions("cadets.manage")
  clearance(@Param("cadetId") cadetId: string, @Body() dto: ClearanceDto, @CurrentUser() user: AuthenticatedUser) {
    return this.graduation.updateClearance(cadetId, dto, user.id);
  }

  @Post("cadets/:cadetId/graduate")
  @RequirePermissions("cadets.manage")
  graduate(@Param("cadetId") cadetId: string, @Body() dto: GraduationDto, @CurrentUser() user: AuthenticatedUser) {
    return this.graduation.issueGraduation(cadetId, dto, user.id);
  }

  @Post("cadets/:cadetId/commission")
  @RequirePermissions("cadets.manage")
  commission(@Param("cadetId") cadetId: string, @Body() dto: CommissionDto, @CurrentUser() user: AuthenticatedUser) {
    return this.graduation.commission(cadetId, dto, user.id);
  }
}
