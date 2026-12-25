import { Body, Controller, Get, Param, Patch, Post, Query, Res, UseGuards } from "@nestjs/common";
import { IsBoolean, IsDateString, IsOptional, IsString, MaxLength, MinLength } from "class-validator";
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
  @IsOptional() @IsBoolean() createOtaaHandoff?: boolean;
}

class StatusDto {
  @IsString() status!: string;
  @IsOptional() @IsString() @MaxLength(1000) notes?: string;
}

class AssignBatchDto {
  @IsOptional() @IsString() batchId?: string | null;
}

@Controller("cadets")
@UseGuards(JwtAuthGuard, PermissionGuard)
export class CadetsController {
  constructor(private readonly cadets: CadetsService) {}

  @Get() @RequirePermissions("cadets.read")
  list(
    @Query("q") q?: string,
    @Query("status") status?: string,
    @Query("batchId") batchId?: string,
  ) {
    return this.cadets.list(q?.trim() ?? "", status?.trim() || undefined, batchId?.trim() || undefined);
  }

  @Get("export") @RequirePermissions("cadets.read")
  async exportRoster(
    @CurrentUser() user: AuthenticatedUser,
    @Query("format") format: string | undefined,
    @Res() response: {
      setHeader: (name: string, value: string | number) => void;
      end: (body: Buffer) => void;
    },
  ) {
    const normalized = format === "excel" || format === "xlsx" || format === "xls" ? "excel" : "pdf";
    const result = await this.cadets.exportCadetRoster(user.id, normalized);
    response.setHeader("Content-Type", result.mimeType);
    response.setHeader("Content-Length", result.buffer.byteLength);
    response.setHeader("Content-Disposition", `attachment; filename="${result.filename}"`);
    response.setHeader("Cache-Control", "private, no-store");
    response.setHeader("X-Content-Type-Options", "nosniff");
    response.end(result.buffer);
  }

  @Get("id-audit") @RequirePermissions("cadets.read")
  idAudit() { return this.cadets.auditCadetIds(); }

  @Get("batches") @RequirePermissions("cadets.read")
  batches() { return this.cadets.batches(); }

  @Post("batches") @RequirePermissions("cadets.manage")
  createBatch(@Body() dto: BatchDto, @CurrentUser() user: AuthenticatedUser) { return this.cadets.createBatch(dto, user.id); }

  @Post("enroll") @RequirePermissions("registration.manage")
  enroll(@Body() dto: EnrollDto, @CurrentUser() user: AuthenticatedUser) { return this.cadets.enroll(dto, user.id); }

  @Patch(":id/batch") @RequirePermissions("cadets.manage")
  assignBatch(@Param("id") id: string, @Body() dto: AssignBatchDto, @CurrentUser() user: AuthenticatedUser) {
    return this.cadets.assignBatch(id, dto.batchId ?? null, user.id);
  }

  @Patch(":id/status") @RequirePermissions("cadets.manage")
  updateStatus(@Param("id") id: string, @Body() dto: StatusDto, @CurrentUser() user: AuthenticatedUser) { return this.cadets.updateStatus(id, dto, user.id); }
}
