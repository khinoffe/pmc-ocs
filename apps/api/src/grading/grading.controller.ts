import { Body, Controller, Get, Param, Post, UseGuards } from "@nestjs/common";
import { IsDateString, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from "class-validator";
import { CurrentUser, AuthenticatedUser } from "../auth/decorators/current-user.decorator";
import { RequirePermissions } from "../auth/decorators/require-permissions.decorator";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { PermissionGuard } from "../auth/guards/permission.guard";
import { GradingService } from "./grading.service";

class AssessmentDto {
  @IsString() @MinLength(2) @MaxLength(160) title!: string;
  @IsOptional() @IsString() @MaxLength(1000) description?: string;
  @IsInt() @Min(1) @Max(1000) maxScore!: number;
  @IsOptional() @IsDateString() dueAt?: string;
}
class GradeDto {
  @IsString() candidateId!: string;
  @IsInt() @Min(0) score!: number;
  @IsOptional() @IsString() @MaxLength(2000) remarks?: string;
}

@Controller("academics")
@UseGuards(JwtAuthGuard, PermissionGuard)
export class GradingController {
  constructor(private readonly grading: GradingService) {}

  @Post("subjects/:subjectId/assessments")
  @RequirePermissions("assessments.manage")
  createAssessment(@Param("subjectId") subjectId: string, @Body() dto: AssessmentDto, @CurrentUser() user: AuthenticatedUser) {
    return this.grading.createAssessment(subjectId, dto, user.id);
  }

  @Get("subjects/:subjectId/assessments")
  @RequirePermissions("grades.read")
  assessments(@Param("subjectId") subjectId: string, @CurrentUser() user: AuthenticatedUser) { return this.grading.assessments(subjectId, user.id); }

  @Get("assessments/:assessmentId/roster")
  @RequirePermissions("grades.read")
  roster(@Param("assessmentId") assessmentId: string, @CurrentUser() user: AuthenticatedUser) { return this.grading.roster(assessmentId, user.id); }

  @Post("assessments/:assessmentId/grades")
  @RequirePermissions("grades.manage")
  recordGrade(@Param("assessmentId") assessmentId: string, @Body() dto: GradeDto, @CurrentUser() user: AuthenticatedUser) {
    return this.grading.recordGrade(assessmentId, dto, user.id);
  }

  @Get("candidates/:candidateId/grades")
  @RequirePermissions("grades.read")
  candidateGrades(@Param("candidateId") candidateId: string, @CurrentUser() user: AuthenticatedUser) { return this.grading.candidateGrades(candidateId, user.id); }
}
