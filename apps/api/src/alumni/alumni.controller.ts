import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from "@nestjs/common";
import { IsIn, IsOptional, IsString, MaxLength } from "class-validator";
import { CurrentUser, AuthenticatedUser } from "../auth/decorators/current-user.decorator";
import { RequirePermissions } from "../auth/decorators/require-permissions.decorator";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { PermissionGuard } from "../auth/guards/permission.guard";
import { AlumniService } from "./alumni.service";

class UpdateAlumniDto {
  @IsOptional() @IsIn(["ACTIVE", "INACTIVE"]) status?: "ACTIVE" | "INACTIVE";
  @IsOptional() @IsString() @MaxLength(100) currentRank?: string;
  @IsOptional() @IsString() @MaxLength(120) currentUnit?: string;
  @IsOptional() @IsString() @MaxLength(120) currentPosition?: string;
  @IsOptional() @IsString() @MaxLength(1000) bio?: string;
}
@Controller("alumni")
@UseGuards(JwtAuthGuard, PermissionGuard)
export class AlumniController {
  constructor(private readonly alumni: AlumniService) {}
  @Get("me") mine(@CurrentUser() user: AuthenticatedUser) { return this.alumni.mine(user.id); }
  @Get() @RequirePermissions("cadets.read")
  list(@Query("q") q?: string, @Query("status") status?: "ACTIVE" | "INACTIVE") { return this.alumni.list(q?.trim() ?? "", status); }
  @Post("cadets/:cadetId/activate") @RequirePermissions("cadets.manage")
  activate(@Param("cadetId") cadetId: string, @CurrentUser() user: AuthenticatedUser) { return this.alumni.activate(cadetId, user.id); }
  @Patch(":id") @RequirePermissions("cadets.manage")
  update(@Param("id") id: string, @Body() dto: UpdateAlumniDto, @CurrentUser() user: AuthenticatedUser) { return this.alumni.update(id, dto, user.id); }
}
