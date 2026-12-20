import { IsIn, IsOptional, IsString, MaxLength } from "class-validator";

const REVIEWABLE_STATUSES = [
  "UNDER_REVIEW", "FOR_CORRECTION", "FOR_EXAMINATION", "EXAMINATION_COMPLETED",
  "PASSED", "FAILED", "FINAL_APPLICATION", "FOR_INTERVIEW", "FOR_SELECTION_BOARD",
  "ACCEPTED", "REJECTED", "WAITLISTED",
] as const;

export class UpdateApplicationStatusDto {
  @IsIn(REVIEWABLE_STATUSES)
  status!: (typeof REVIEWABLE_STATUSES)[number];

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}
