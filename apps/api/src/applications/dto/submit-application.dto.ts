import { Type } from "class-transformer";
import { IsInt, IsString, MaxLength, Min, Max, MinLength } from "class-validator";

export class SubmitApplicationDto {
  @Type(() => Number)
  @IsInt()
  @Min(13)
  @Max(100)
  declaredAge!: number;

  @IsString()
  @MinLength(1)
  @MaxLength(80)
  currentRank!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(100)
  currentUnit!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(100)
  currentPosition!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(120)
  course!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(120)
  program!: string;
}
