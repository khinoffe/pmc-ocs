import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from "@nestjs/common";
import { IsDateString, IsOptional, IsString, MaxLength, MinLength } from "class-validator";
import { CurrentUser, AuthenticatedUser } from "../auth/decorators/current-user.decorator";
import { RequirePermissions } from "../auth/decorators/require-permissions.decorator";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { PermissionGuard } from "../auth/guards/permission.guard";
import { CadetsService } from "./cadets.service";

class BatchDto {
  @IsString() @MinLength(2) @MaxLength(40) code!: string;
  @IsString() @MinLength(3) @MaxLength(120) name!: string;
  @IsOptional() @IsDateString() startsAt?: string;
  @IsOptional() @IsDateString() endsAt?: string;
}
class EnrollDto {
  @IsString() applicationId!: string;
  @IsOptional() @IsString() batchId?: string;
  @IsOptional() @IsDateString() admittedAt?: string;
}
class StatusDto {
  @IsString() status!: string;
  @IsOptional() @IsString() @MaxLength(1000) notes?: string;
}

@Controller("cadets")
@UseGuards(JwtAuthGuard, PermissionGuard)
export class CadetsController {
  constructor(private readonly cadets: CadetsService) {}

  @Get("me/cor")
  myCertificate(@CurrentUser() user: AuthenticatedUser) { return this.cadets.myCertificate(user.id); }

  @Get() @RequirePermissions("cadets.read")
  list(@Query("q") q?: string) { return this.cadets.list(q?.trim() ?? ""); }

  @Get("batches") @RequirePermissions("cadets.read")
  batches() { return this.cadets.batches(); }

  @Post("batches") @RequirePermissions("cadets.manage")
  createBatch(@Body() dto: BatchDto, @CurrentUser() user: AuthenticatedUser) { return this.cadets.createBatch(dto, user.id); }

  @Post("enroll") @RequirePermissions("registration.manage")
  enroll(@Body() dto: EnrollDto, @CurrentUser() user: AuthenticatedUser) { return this.cadets.enroll(dto, user.id); }

  @Patch(":id/status") @RequirePermissions("cadets.manage")
  updateStatus(@Param("id") id: string, @Body() dto: StatusDto, @CurrentUser() user: AuthenticatedUser) { return this.cadets.updateStatus(id, dto, user.id); }
}
