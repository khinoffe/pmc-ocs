import { BadRequestException, Body, Controller, Get, Param, Patch, Post, Query, Res, UploadedFile, UseGuards, UseInterceptors } from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { CurrentUser, AuthenticatedUser } from "../auth/decorators/current-user.decorator";
import { RequireConfidentialDiscipline } from "../auth/decorators/institutional-auth.decorators";
import { RequirePermissions } from "../auth/decorators/require-permissions.decorator";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { PermissionGuard } from "../auth/guards/permission.guard";
import { AppealDisciplineCaseDto, AssignDisciplineCaseDto, CaseNotesDto, CreateDisciplineCaseDto, DecideDisciplineCaseDto, DismissDisciplineCaseDto, ReviewAppealDto } from "./dto/discipline.dto";
import { IsDateString, IsIn, IsOptional, IsString, MaxLength, MinLength } from "class-validator";

class ScheduleHearingDto {
  @IsDateString() scheduledAt!: string;
  @IsOptional() @IsString() @MaxLength(160) location?: string;
  @IsString() @MinLength(10) @MaxLength(2000) agenda!: string;
}
class UpdateHearingDto {
  @IsIn(["COMPLETED", "ADJOURNED", "CANCELLED"]) status!: "COMPLETED" | "ADJOURNED" | "CANCELLED";
  @IsOptional() @IsString() @MaxLength(2000) outcome?: string;
  @IsOptional() @IsString() @MaxLength(3000) notes?: string;
}
import { DisciplineService } from "./discipline.service";

@Controller("discipline")
@UseGuards(JwtAuthGuard, PermissionGuard)
export class DisciplineController {
  constructor(private readonly discipline: DisciplineService) {}

  @Get("cases")
  @RequirePermissions("discipline.read")
  list(@CurrentUser() user: AuthenticatedUser, @Query("status") status?: string) {
    return this.discipline.list(user.id, status);
  }

  @Post("cases")
  @RequirePermissions("discipline.report")
  report(@Body() dto: CreateDisciplineCaseDto, @CurrentUser() user: AuthenticatedUser) {
    return this.discipline.report(dto, user.id);
  }

  @Get("accounts")
  @RequirePermissions("discipline.report")
  accounts(@Query("q") query?: string) { return this.discipline.accounts(query?.trim() ?? ""); }

  @Get("investigators")
  @RequirePermissions("discipline.assign")
  investigators() { return this.discipline.investigators(); }

  @Post("cases/:id/send-for-decision")
  @RequirePermissions("discipline.investigate")
  sendForDecision(@Param("id") id: string, @CurrentUser() user: AuthenticatedUser) { return this.discipline.submitForDecision(id, user.id); }

  @Get("cases/:id")
  @RequirePermissions("discipline.read")
  detail(@Param("id") id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.discipline.detail(id, user.id);
  }

  @Post("cases/:id/assign")
  @RequirePermissions("discipline.assign")
  assign(@Param("id") id: string, @Body() dto: AssignDisciplineCaseDto, @CurrentUser() user: AuthenticatedUser) {
    return this.discipline.assign(id, dto.assigneeId, user.id);
  }

  @Post("cases/:id/investigation")
  @RequirePermissions("discipline.investigate")
  investigation(@Param("id") id: string, @Body() dto: CaseNotesDto, @CurrentUser() user: AuthenticatedUser) {
    return this.discipline.addInvestigationNote(id, dto.notes ?? "", user.id);
  }

  @Post("cases/:id/evidence")
  @RequirePermissions("discipline.investigate")
  @UseInterceptors(FileInterceptor("file", {
    limits: { fileSize: 5 * 1024 * 1024, files: 1 },
    fileFilter: (_request, file, callback) => {
      const allowed = ["application/pdf", "image/jpeg", "image/png"];
      if (!allowed.includes(file.mimetype)) return callback(new BadRequestException("Only PDF, JPEG, and PNG evidence files are accepted."), false);
      callback(null, true);
    },
  }))
  uploadEvidence(
    @Param("id") id: string,
    @UploadedFile() file: { originalname: string; mimetype: string; size: number; buffer: Buffer },
    @Body("description") description: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.discipline.uploadEvidence(id, file, description, user.id);
  }

  @Get("cases/:id/evidence/:evidenceId")
  @RequirePermissions("discipline.read")
  @RequireConfidentialDiscipline()
  async downloadEvidence(
    @Param("id") id: string,
    @Param("evidenceId") evidenceId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Res() response: any,
  ) {
    const evidence = await this.discipline.downloadEvidence(id, evidenceId, user.id);
    const filename = encodeURIComponent(evidence.label).replace(/['()]/g, escape);
    response.setHeader("Content-Type", evidence.mimeType);
    response.setHeader("Content-Length", evidence.sizeBytes);
    response.setHeader("Content-Disposition", `attachment; filename*=UTF-8''${filename}`);
    response.setHeader("Cache-Control", "private, no-store");
    response.setHeader("X-Content-Type-Options", "nosniff");
    response.end(evidence.content);
  }

  @Post("cases/:id/hearings")
  @RequirePermissions("discipline.investigate")
  scheduleHearing(@Param("id") id: string, @Body() dto: ScheduleHearingDto, @CurrentUser() user: AuthenticatedUser) {
    return this.discipline.scheduleHearing(id, dto, user.id);
  }

  @Patch("hearings/:hearingId")
  @RequirePermissions("discipline.investigate")
  updateHearing(@Param("hearingId") hearingId: string, @Body() dto: UpdateHearingDto, @CurrentUser() user: AuthenticatedUser) {
    return this.discipline.updateHearing(hearingId, dto, user.id);
  }

  @Post("cases/:id/decision")
  decide(@Param("id") id: string, @Body() dto: DecideDisciplineCaseDto, @CurrentUser() user: AuthenticatedUser) {
    return this.discipline.decide(id, dto, user.id);
  }

  @Post("cases/:id/dismiss")
  dismiss(@Param("id") id: string, @Body() dto: DismissDisciplineCaseDto, @CurrentUser() user: AuthenticatedUser) {
    return this.discipline.dismiss(id, dto.rationale, user.id);
  }

  @Post("cases/:id/appeals")
  @RequirePermissions("discipline.appeal")
  appeal(@Param("id") id: string, @Body() dto: AppealDisciplineCaseDto, @CurrentUser() user: AuthenticatedUser) {
    return this.discipline.appeal(id, dto.reason, user.id);
  }

  @Post("appeals/:appealId/review")
  @RequirePermissions("discipline.appeal.review")
  reviewAppeal(@Param("appealId") appealId: string, @Body() dto: ReviewAppealDto, @CurrentUser() user: AuthenticatedUser) {
    return this.discipline.reviewAppeal(appealId, dto, user.id);
  }

  @Post("cases/:id/close")
  @RequirePermissions("discipline.close")
  close(@Param("id") id: string, @Body() dto: CaseNotesDto, @CurrentUser() user: AuthenticatedUser) {
    return this.discipline.close(id, dto.notes ?? "", user.id);
  }
}
