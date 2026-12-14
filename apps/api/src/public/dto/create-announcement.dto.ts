import { IsBoolean, IsOptional, IsString, MaxLength, MinLength } from "class-validator";

export class CreateAnnouncementDto {
  @IsString()
  @MinLength(4)
  @MaxLength(120)
  title!: string;

  @IsString()
  @MinLength(4)
  @MaxLength(240)
  excerpt!: string;

  @IsString()
  @MinLength(10)
  @MaxLength(12000)
  content!: string;

  @IsOptional()
  @IsBoolean()
  isPublished?: boolean;
}
