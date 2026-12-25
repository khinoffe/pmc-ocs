import {
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from "class-validator";
import {
  PERSONNEL_LIFECYCLE_STATUSES,
  type PersonnelLifecycleStatus,
} from "../../auth/security/staff-lifecycle";

export enum PersonnelState {
  ACTIVE = "ACTIVE",
  INACTIVE = "INACTIVE",
  SUSPENDED = "SUSPENDED",
  GRADUATED = "GRADUATED",
  DISCHARGED = "DISCHARGED",
}

export class CreatePersonnelDto {
  @IsString() @MinLength(1) @MaxLength(64) userId!: string;
  @IsString() @MinLength(2) @MaxLength(32) personnelNumber!: string;
  @IsString() @MinLength(1) rankId!: string;
  @IsOptional() @IsString() positionId?: string;
  @IsOptional() @IsString() organizationUnitId?: string;
  @IsOptional() @IsDateString() joinedAt?: string;
  @IsOptional() @IsString() @MaxLength(1000) notes?: string;
}

export class UpdatePersonnelDto {
  @IsOptional() @IsString() rankId?: string;
  @IsOptional() @IsString() positionId?: string | null;
  @IsOptional() @IsString() organizationUnitId?: string | null;
  @IsOptional() @IsEnum(PersonnelState) status?: PersonnelState;
  @IsOptional() @IsDateString() joinedAt?: string;
  @IsOptional() @IsString() @MaxLength(1000) notes?: string | null;
}

export class UpdatePersonnelLifecycleDto {
  @IsIn(PERSONNEL_LIFECYCLE_STATUSES)
  lifecycleStatus!: PersonnelLifecycleStatus;

  @IsOptional()
  @IsString()
  @MaxLength(1500)
  reason?: string;
}

export class CreateUnitDto {
  @IsString() @MinLength(2) @MaxLength(24) code!: string;
  @IsString() @MinLength(2) @MaxLength(100) name!: string;
  @IsOptional() @IsString() @MaxLength(500) description?: string;
  @IsOptional() @IsString() parentId?: string;
}

export class UpdateUnitDto {
  @IsOptional() @IsString() @MinLength(2) @MaxLength(100) name?: string;
  @IsOptional() @IsString() @MaxLength(500) description?: string | null;
  @IsOptional() @IsString() parentId?: string | null;
  @IsOptional() @IsString() headPersonnelId?: string | null;
  @IsOptional() isActive?: boolean;
}

export class CreateRankDto {
  @IsString() @MinLength(2) @MaxLength(24) code!: string;
  @IsString() @MinLength(2) @MaxLength(80) name!: string;
  @IsInt() @Min(1) @Max(1000) level!: number;
  @IsOptional() @IsString() @MaxLength(500) description?: string;
}

export class CreatePositionDto {
  @IsString() @MinLength(2) @MaxLength(24) code!: string;
  @IsString() @MinLength(2) @MaxLength(100) title!: string;
  @IsOptional() @IsString() @MaxLength(500) description?: string;
}
