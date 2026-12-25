import {
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from "class-validator";
import { VERIFICATION_CHECK_KEYS, type VerificationCheckKey } from "../admissions-engine";

export class UpdateVerificationChecklistDto {
  @IsOptional()
  @IsIn(VERIFICATION_CHECK_KEYS)
  checkKey?: VerificationCheckKey;

  @IsOptional()
  @IsBoolean()
  checked?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  checkNotes?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  verificationNotes?: string;

  @IsOptional()
  @IsBoolean()
  assignToMe?: boolean;

  @IsOptional()
  @IsIn(["NOT_CHECKED", "VERIFIED", "ISSUES_REPORTED"])
  audioCheckStatus?: "NOT_CHECKED" | "VERIFIED" | "ISSUES_REPORTED";
}

export class EndorseToCommandDto {
  @IsIn(["ACCEPT", "WAITLIST", "REJECT"])
  recommendation!: "ACCEPT" | "WAITLIST" | "REJECT";

  @IsString()
  @MinLength(10)
  @MaxLength(2000)
  summary!: string;
}
