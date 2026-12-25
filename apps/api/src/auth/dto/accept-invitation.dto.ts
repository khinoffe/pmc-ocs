import { IsEmail, IsIn, IsOptional, IsString, MaxLength, MinLength } from "class-validator";

export class ValidateInvitationDto {
  @IsString()
  @MinLength(32)
  @MaxLength(512)
  token!: string;
}

export class AcceptInvitationDto {
  @IsString()
  @MinLength(32)
  @MaxLength(512)
  token!: string;

  @IsOptional()
  @IsIn(["CREATE_ACCOUNT", "LINK_EXISTING"])
  mode?: "CREATE_ACCOUNT" | "LINK_EXISTING";

  @IsOptional()
  @IsEmail()
  @MaxLength(254)
  confirmedEmail?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  displayName?: string;

  @IsOptional()
  @IsString()
  @MinLength(12)
  @MaxLength(128)
  password?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(128)
  existingPassword?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  robloxUsername?: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  robloxUserId?: string;
}
