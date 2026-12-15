import { IsBoolean, IsISO8601, IsOptional, IsString, MaxLength, MinLength } from "class-validator";
export class UpdateAnnouncementDto {
  @IsOptional() @IsString() @MinLength(4) @MaxLength(120) title?: string;
  @IsOptional() @IsString() @MinLength(4) @MaxLength(240) excerpt?: string;
  @IsOptional() @IsString() @MinLength(10) @MaxLength(12000) content?: string;
  @IsOptional() @IsBoolean() isPublished?: boolean;
  @IsOptional() @IsISO8601() startsAt?: string | null;
  @IsOptional() @IsISO8601() endsAt?: string | null;
}
