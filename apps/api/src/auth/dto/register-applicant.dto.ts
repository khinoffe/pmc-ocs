import { IsEmail, IsString, MaxLength, MinLength } from "class-validator";

export class RegisterApplicantDto {
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @IsString()
  @MinLength(12)
  @MaxLength(128)
  password!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(80)
  displayName!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(30)
  robloxUserId!: string;

  @IsString()
  @MinLength(3)
  @MaxLength(32)
  robloxUsername!: string;
}
