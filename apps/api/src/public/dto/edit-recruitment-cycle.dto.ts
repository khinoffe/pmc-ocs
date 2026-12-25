import { IsDateString, IsOptional, IsString, MaxLength, MinLength } from "class-validator";

export class EditRecruitmentCycleDto {
  @IsOptional()
  @IsString()
  @MinLength(4)
  @MaxLength(120)
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string | null;

  @IsOptional()
  @IsDateString()
  opensAt?: string | null;

  @IsOptional()
  @IsDateString()
  closesAt?: string | null;
}
