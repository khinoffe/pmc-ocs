import { IsEmail, IsString, MaxLength } from "class-validator";

export class CreateInvitationDto {
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @IsString()
  @MaxLength(64)
  roleKey!: string;
}
