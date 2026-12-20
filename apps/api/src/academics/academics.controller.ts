import { Body, Controller, Get, Param, Post, UseGuards } from "@nestjs/common";
import { IsInt, IsOptional, IsString, MaxLength, Min, MinLength } from "class-validator";
import { CurrentUser, AuthenticatedUser } from "../auth/decorators/current-user.decorator";
import { RequirePermissions } from "../auth/decorators/require-permissions.decorator";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { PermissionGuard } from "../auth/guards/permission.guard";
import { AcademicsService } from "./academics.service";

class ProgramDto {
  @IsString() @MinLength(2) @MaxLength(80) code!: string;
  @IsString() @MinLength(3) @MaxLength(160) name!: string;
  @IsOptional() @IsString() @MaxLength(1000) description?: string;
}
class PhaseDto {
  @IsString() @MinLength(2) @MaxLength(80) code!: string;
  @IsString() @MinLength(3) @MaxLength(160) name!: string;
  @IsInt() @Min(1) sequence!: number;
  @IsOptional() @IsString() @MaxLength(1000) description?: string;
}
class SubjectDto {
  @IsString() @MinLength(2) @MaxLength(40) code!: string;
  @IsString() @MinLength(3) @MaxLength(160) title!: string;
  @IsInt() @Min(1) units!: number;
  @IsOptional() @IsString() @MaxLength(1000) description?: string;
}
class AssignmentDto {
  @IsString() instructorId!: string;
}
class RevokeTranscriptDto {
  @IsString() @MinLength(5) @MaxLength(1000) reason!: string;
}

@Controller("academics")
@UseGuards(JwtAuthGuard, PermissionGuard)
export class AcademicsController {
  constructor(private readonly academics: AcademicsService) {}

  @Get("me/transcripts/issued")
  issuedTranscriptsMe(@CurrentUser() user: AuthenticatedUser) { return this.academics.issuedTranscripts(user.id); }

  @Post("candidates/:candidateId/transcript/issue")
  @RequirePermissions("transcripts.issue")
  issueTranscript(@Param("candidateId") candidateId: string, @CurrentUser() user: AuthenticatedUser) {
    return this.academics.issueTranscript(candidateId, user.id);
  }

  @Get("candidates/:candidateId/transcripts")
  @RequirePermissions("grades.read")
  candidateTranscriptRecords(@Param("candidateId") candidateId: string) {
    return this.academics.candidateTranscriptRecords(candidateId);
  }

  @Post("transcripts/:recordId/revoke")
  @RequirePermissions("transcripts.revoke")
  revokeTranscript(@Param("recordId") recordId: string, @Body() dto: RevokeTranscriptDto, @CurrentUser() user: AuthenticatedUser) {
    return this.academics.revokeTranscript(recordId, user.id, dto.reason);
  }

  @Get("me/transcript")
  transcriptMe(@CurrentUser() user: AuthenticatedUser) { return this.academics.transcript(user.id); }

  @Get("candidates/:candidateId/transcript")
  @RequirePermissions("grades.read")
  candidateTranscript(@Param("candidateId") candidateId: string) { return this.academics.transcript(candidateId); }

  @Get("programs")
  @RequirePermissions("training.manage")
  programs() { return this.academics.programs(); }

  @Post("programs")
  @RequirePermissions("training.manage")
  createProgram(@Body() dto: ProgramDto, @CurrentUser() user: AuthenticatedUser) {
    return this.academics.createProgram(dto, user.id);
  }

  @Get("programs/:programId/phases")
  @RequirePermissions("training.manage")
  phases(@Param("programId") programId: string) { return this.academics.phases(programId); }

  @Post("programs/:programId/phases")
  @RequirePermissions("training.manage")
  createPhase(@Param("programId") programId: string, @Body() dto: PhaseDto, @CurrentUser() user: AuthenticatedUser) {
    return this.academics.createPhase(programId, dto, user.id);
  }

  @Get("phases/:phaseId/subjects")
  @RequirePermissions("training.manage")
  subjects(@Param("phaseId") phaseId: string) { return this.academics.subjects(phaseId); }

  @Post("phases/:phaseId/subjects")
  @RequirePermissions("training.manage")
  createSubject(@Param("phaseId") phaseId: string, @Body() dto: SubjectDto, @CurrentUser() user: AuthenticatedUser) {
    return this.academics.createSubject(phaseId, dto, user.id);
  }

  @Post("subjects/:subjectId/instructor")
  @RequirePermissions("training.manage")
  assignInstructor(@Param("subjectId") subjectId: string, @Body() dto: AssignmentDto, @CurrentUser() user: AuthenticatedUser) {
    return this.academics.assignInstructor(subjectId, dto.instructorId, user.id);
  }
}
