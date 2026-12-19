import { IsDateString, IsEnum, IsInt, IsOptional, IsString, MaxLength, Min, MinLength } from "class-validator";
import { DisciplineSeverity, DisciplineSubjectType, DisciplineAppealStatus } from "../../generated/prisma";

export class CreateDisciplineCaseDto {
  @IsString() subjectId!: string;
  @IsEnum(DisciplineSubjectType) subjectType!: DisciplineSubjectType;
  @IsEnum(DisciplineSeverity) severity!: DisciplineSeverity;
  @IsString() @MinLength(3) @MaxLength(80) category!: string;
  @IsString() @MinLength(10) @MaxLength(10000) description!: string;
  @IsDateString() incidentAt!: string;
}
export class AssignDisciplineCaseDto {
  @IsString() assigneeId!: string;
}
export class CaseNotesDto {
  @IsOptional() @IsString() @MaxLength(10000) notes?: string;
}
export class DecideDisciplineCaseDto {
  @IsString() @MinLength(2) @MaxLength(100) outcome!: string;
  @IsString() @MinLength(10) @MaxLength(10000) rationale!: string;
}
export class AppealDisciplineCaseDto {
  @IsString() @MinLength(10) @MaxLength(10000) reason!: string;
}
export class ReviewAppealDto {
  @IsEnum(DisciplineAppealStatus) status!: DisciplineAppealStatus;
  @IsString() @MinLength(10) @MaxLength(10000) reviewNotes!: string;
}

export class DismissDisciplineCaseDto {
  @IsString() @MinLength(10) @MaxLength(10000) rationale!: string;
}
