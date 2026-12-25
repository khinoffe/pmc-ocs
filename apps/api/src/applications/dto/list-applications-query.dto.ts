import { Type } from "class-transformer";
import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from "class-validator";

const APPLICATION_STATUSES = [
  "DRAFT", "SUBMITTED", "UNDER_REVIEW", "FOR_CORRECTION", "FOR_EXAMINATION",
  "EXAMINATION_COMPLETED", "PASSED", "FAILED", "FINAL_APPLICATION",
  "FOR_INTERVIEW", "FOR_SELECTION_BOARD", "ACCEPTED", "REJECTED", "WAITLISTED",
] as const;

export class ListApplicationsQueryDto {
  @IsOptional()
  @IsIn(APPLICATION_STATUSES)
  status?: (typeof APPLICATION_STATUSES)[number];

  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  cycleId?: string;

  @IsOptional()
  @IsIn(["PENDING", "PARTIAL", "VERIFIED"])
  verificationState?: "PENDING" | "PARTIAL" | "VERIFIED";

  @IsOptional()
  @IsIn(["newest", "oldest", "updated"])
  sort?: "newest" | "oldest" | "updated";

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  pageSize = 20;
}
