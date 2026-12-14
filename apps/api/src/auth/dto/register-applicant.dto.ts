import { IsEmail, IsString, IsNumberString, Matches, MaxLength, MinLength } from "class-validator";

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
  @IsNumberString()
  @MinLength(1)
  @MaxLength(30)
  robloxUserId!: string;

  @IsString()
  @Matches(/^[A-Za-z0-9_]{3,20}$/)
  @MaxLength(20)
  robloxUsername!: string;
}
