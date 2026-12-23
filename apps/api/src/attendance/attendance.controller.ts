import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from "@nestjs/common";
import { IsArray, IsDateString, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from "class-validator";
import { CurrentUser, AuthenticatedUser } from "../auth/decorators/current-user.decorator";
import { RequirePermissions } from "../auth/decorators/require-permissions.decorator";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { PermissionGuard } from "../auth/guards/permission.guard";
import { AttendanceService } from "./attendance.service";

class AttendanceEntryDto {
  @IsString() candidateId!: string;
  @IsIn(["PRESENT", "ABSENT", "LATE", "EXCUSED"]) status!: string;
  @IsOptional() @IsString() @MaxLength(1000) remarks?: string;
}
class AttendanceSessionDto {
  @IsString() @MinLength(3) @MaxLength(160) title!: string;
  @IsIn(["ACADEMIC", "FORMATION", "PARADE", "PHYSICAL_TRAINING", "OTHER"]) sessionType!: string;
  @IsDateString() startsAt!: string;
  @IsOptional() @IsDateString() endsAt?: string;
  @IsOptional() @IsInt() @Min(0) @Max(1440) warningMinutes?: number;
  @IsOptional() @IsString() @MaxLength(160) location?: string;
  @IsOptional() @IsString() @MaxLength(2000) notes?: string;
  @IsArray() entries!: AttendanceEntryDto[];
}
class ExtendDto {
  @IsDateString() endsAt!: string;
  @IsString() @MinLength(5) @MaxLength(500) reason!: string;
}
class CancelDto {
  @IsString() @MinLength(5) @MaxLength(500) reason!: string;
}
class UpdateAttendanceDto {
  @IsIn(["PRESENT", "ABSENT", "LATE", "EXCUSED"]) status!: string;
  @IsOptional() @IsString() @MaxLength(1000) remarks?: string;
}
class PerformanceDto {
  @IsString() candidateId!: string;
  @IsString() @MinLength(2) @MaxLength(80) category!: string;
  @IsInt() @Min(1) @Max(5) rating!: number;
  @IsString() @MinLength(5) @MaxLength(3000) notes!: string;
}

@Controller("attendance")
@UseGuards(JwtAuthGuard, PermissionGuard)
export class AttendanceController {
  constructor(private readonly attendance: AttendanceService) {}

  @Get("me")
  myAttendance(@CurrentUser() user: AuthenticatedUser) { return this.attendance.myAttendance(user.id); }

  @Get("sessions")
  @RequirePermissions("attendance.read")
  sessions(@Query("from") from?: string, @Query("to") to?: string) { return this.attendance.sessions(from, to); }

  @Get("sessions/:id")
  @RequirePermissions("attendance.read")
  session(@Param("id") id: string) { return this.attendance.session(id); }

  @Get("roster")
  @RequirePermissions("attendance.manage")
  roster(@Query("q") q?: string) { return this.attendance.roster(q?.trim() ?? ""); }

  @Post("sessions/:id/extend")
  @RequirePermissions("attendance.manage")
  extend(@Param("id") id: string, @Body() dto: ExtendDto, @CurrentUser() user: AuthenticatedUser) { return this.attendance.extendSession(id, dto.endsAt, dto.reason, user.id); }

  @Post("sessions/:id/cancel")
  @RequirePermissions("attendance.manage")
  cancel(@Param("id") id: string, @Body() dto: CancelDto, @CurrentUser() user: AuthenticatedUser) { return this.attendance.cancelSession(id, dto.reason, user.id); }

  @Post("sessions")
  @RequirePermissions("attendance.manage")
  createSession(@Body() dto: AttendanceSessionDto, @CurrentUser() user: AuthenticatedUser) { return this.attendance.createSession(dto, user.id); }

  @Patch("entries/:id")
  @RequirePermissions("attendance.manage")
  updateEntry(@Param("id") id: string, @Body() dto: UpdateAttendanceDto, @CurrentUser() user: AuthenticatedUser) { return this.attendance.updateEntry(id, dto.status, dto.remarks, user.id); }

  @Post("performance")
  @RequirePermissions("attendance.manage")
  addPerformance(@Body() dto: PerformanceDto, @CurrentUser() user: AuthenticatedUser) { return this.attendance.addPerformance(dto, user.id); }

  @Get("candidates/:candidateId/performance")
  @RequirePermissions("attendance.read")
  performance(@Param("candidateId") candidateId: string) { return this.attendance.performance(candidateId); }
}
