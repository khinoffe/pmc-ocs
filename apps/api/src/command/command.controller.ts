import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Res,
  UseGuards,
} from "@nestjs/common";
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEmail,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from "class-validator";
import { Throttle } from "@nestjs/throttler";
import { AuthenticatedUser, CurrentUser } from "../auth/decorators/current-user.decorator";
import { RequireDashboard, RequirePositions } from "../auth/decorators/institutional-auth.decorators";
import { RequirePermissions } from "../auth/decorators/require-permissions.decorator";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { PermissionGuard } from "../auth/guards/permission.guard";
import type { InstitutionalOfficeCode } from "../auth/security/institutional-rbac";
import type { AppointmentClassification } from "../auth/security/staff-lifecycle";
import { CommandService } from "./command.service";

class CreateDirectiveDto {
  @IsString() @MinLength(4) @MaxLength(160) title!: string;
  @IsString() @MinLength(10) @MaxLength(3000) body!: string;
  @IsIn(["ALL", "OPAA", "OTAA", "ODPA"]) targetOffice!: "ALL" | "OPAA" | "OTAA" | "ODPA";
  @IsIn(["ROUTINE", "PRIORITY", "IMMEDIATE"]) priority!: "ROUTINE" | "PRIORITY" | "IMMEDIATE";
}

class UpdateDirectiveDto {
  @IsIn(["ACTIVE", "ACKNOWLEDGED", "COMPLETED", "RESCINDED"])
  status!: "ACTIVE" | "ACKNOWLEDGED" | "COMPLETED" | "RESCINDED";
}

class InitiateAppointmentDto {
  @IsOptional() @IsEmail() @MaxLength(254) recipientEmail?: string;
  @IsOptional() @IsString() @MinLength(2) @MaxLength(120) recipientFullName?: string;
  @IsOptional() @IsString() @MinLength(2) @MaxLength(64) targetUserId?: string;
  @IsString() @MinLength(3) @MaxLength(80) proposedPositionCode!: string;
  @IsOptional() @IsIn(["COMMAND", "OPAA", "OTAA", "ODPA"]) proposedOfficeCode?: InstitutionalOfficeCode;
  @IsOptional()
  @IsIn(["INITIAL", "REAPPOINTMENT", "RENEWAL", "TRANSFER", "ACTING"])
  appointmentClassification?: AppointmentClassification;
  @IsOptional() @IsArray() @ArrayMaxSize(60) @IsString({ each: true }) proposedPermissions?: string[];
  @IsOptional() @IsString() @MinLength(8) @MaxLength(1500) justification?: string;
  @IsOptional() @IsString() @MinLength(8) @MaxLength(1500) rationale?: string;
  @IsOptional() @IsString() @MaxLength(1500) remarks?: string;
  @IsOptional() @IsBoolean() saveAsDraft?: boolean;
}

class DecideAppointmentDto {
  @IsIn(["APPROVED", "REJECTED"]) decision!: "APPROVED" | "REJECTED";
  @IsOptional() @IsString() @MaxLength(1500) decisionNotes?: string;
  @IsOptional() @IsString() @MaxLength(1500) rejectionReason?: string;
}

class SendAppointmentInvitationDto {
  @IsOptional() @IsBoolean() resend?: boolean;
  @IsOptional() @IsInt() @Min(1) @Max(336) expiryHours?: number;
}

class ReasonActionDto {
  @IsString() @MinLength(8) @MaxLength(1500) reason!: string;
}

class RenewAppointmentDto {
  @IsIn(["REAPPOINTMENT", "RENEWAL", "TRANSFER", "ACTING"])
  appointmentClassification!: "REAPPOINTMENT" | "RENEWAL" | "TRANSFER" | "ACTING";
  @IsOptional() @IsString() @MinLength(3) @MaxLength(80) proposedPositionCode?: string;
  @IsOptional() @IsIn(["COMMAND", "OPAA", "OTAA", "ODPA"]) proposedOfficeCode?: InstitutionalOfficeCode;
  @IsString() @MinLength(8) @MaxLength(1500) justification!: string;
  @IsOptional() @IsString() @MaxLength(1500) remarks?: string;
  @IsOptional() @IsBoolean() saveAsDraft?: boolean;
}

class DesignateOicDto {
  @IsString() @MinLength(2) delegateUserId!: string;
  @IsString() @MinLength(8) @MaxLength(1000) reason!: string;
  @IsDateString() expiresAt!: string;
  @IsOptional() @IsDateString() startsAt?: string;
}

class UpdatePermissionOverrideDto {
  @IsArray() @ArrayMaxSize(60) @IsString({ each: true }) grantedPermissions!: string[];
  @IsArray() @ArrayMaxSize(60) @IsString({ each: true }) deniedPermissions!: string[];
  @IsOptional() @IsBoolean() confidentialDisciplineAccess?: boolean;
  @IsOptional() @IsBoolean() curriculumApprovalAccess?: boolean;
  @IsOptional() @IsString() @MaxLength(1000) notes?: string;
}

class DecideAdmissionDto {
  @IsIn(["ACCEPTED", "REJECTED", "WAITLISTED", "RETURN_TO_OPAA"])
  outcome!: "ACCEPTED" | "REJECTED" | "WAITLISTED" | "RETURN_TO_OPAA";

  @IsString()
  @MinLength(8)
  @MaxLength(2000)
  rationale!: string;
}

@Controller("command")
@UseGuards(JwtAuthGuard, PermissionGuard)
@RequireDashboard("command")
export class CommandController {
  constructor(private readonly command: CommandService) {}

  @Get("overview")
  @RequirePermissions("discipline.command.review")
  overview(@CurrentUser() user: AuthenticatedUser) {
    return this.command.overview(user.id);
  }

  @Get("directives")
  @RequirePermissions("discipline.command.review")
  listDirectives() {
    return this.command.listDirectives();
  }

  @Post("directives")
  @RequirePositions(
    "SCHOOL_COMMANDANT",
    "DEPUTY_SCHOOL_COMMANDANT",
    "SCHOOL_CHIEF_OF_STAFF",
    "COMMANDANT_OF_CADETS",
  )
  createDirective(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateDirectiveDto) {
    return this.command.createDirective(user.id, dto);
  }

  @Patch("directives/:id")
  @RequirePositions(
    "SCHOOL_COMMANDANT",
    "DEPUTY_SCHOOL_COMMANDANT",
    "SCHOOL_CHIEF_OF_STAFF",
    "COMMANDANT_OF_CADETS",
  )
  updateDirective(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Body() dto: UpdateDirectiveDto,
  ) {
    return this.command.updateDirectiveStatus(user.id, id, dto.status);
  }

  @Get("appointments")
  @RequirePermissions("discipline.command.review")
  listAppointments(
    @Query("status") status?: string,
    @Query("office") office?: string,
    @Query("position") position?: string,
    @Query("q") q?: string,
  ) {
    return this.command.listAppointments({
      ...(status !== undefined ? { status } : {}),
      ...(office !== undefined ? { office } : {}),
      ...(position !== undefined ? { position } : {}),
      ...(q !== undefined ? { q } : {}),
    });
  }

  @Get("appointments/:id")
  @RequirePermissions("discipline.command.review")
  getAppointment(@Param("id") id: string) {
    return this.command.getAppointment(id);
  }

  @Post("appointments")
  @RequirePositions(
    "SCHOOL_COMMANDANT",
    "DEPUTY_SCHOOL_COMMANDANT",
    "SCHOOL_CHIEF_OF_STAFF",
    "COMMANDANT_OF_CADETS",
  )
  initiateAppointment(@CurrentUser() user: AuthenticatedUser, @Body() dto: InitiateAppointmentDto) {
    return this.command.initiateAppointment(user.id, dto);
  }

  @Post("appointments/:id/submit")
  @RequirePositions(
    "SCHOOL_COMMANDANT",
    "DEPUTY_SCHOOL_COMMANDANT",
    "SCHOOL_CHIEF_OF_STAFF",
    "COMMANDANT_OF_CADETS",
  )
  submitDraftAppointment(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.command.submitDraftAppointment(user.id, id);
  }

  @Post("appointments/:id/decide")
  @RequirePositions("SCHOOL_COMMANDANT")
  decideAppointment(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Body() dto: DecideAppointmentDto,
  ) {
    return this.command.decideAppointment(user.id, id, dto);
  }

  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post("appointments/:id/send-invitation")
  @RequirePositions(
    "SCHOOL_COMMANDANT",
    "DEPUTY_SCHOOL_COMMANDANT",
    "SCHOOL_CHIEF_OF_STAFF",
    "COMMANDANT_OF_CADETS",
  )
  sendInvitation(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Body() dto: SendAppointmentInvitationDto,
  ) {
    return this.command.issueAppointmentInvitation(user.id, id, dto);
  }

  @Post("appointments/:id/cancel")
  @RequirePositions(
    "SCHOOL_COMMANDANT",
    "DEPUTY_SCHOOL_COMMANDANT",
    "SCHOOL_CHIEF_OF_STAFF",
    "COMMANDANT_OF_CADETS",
  )
  cancelAppointment(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Body() dto: ReasonActionDto,
  ) {
    return this.command.cancelAppointment(user.id, id, dto.reason);
  }

  @Post("appointments/:id/revoke")
  @RequirePositions("SCHOOL_COMMANDANT")
  revokeAppointment(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Body() dto: ReasonActionDto,
  ) {
    return this.command.revokeAppointment(user.id, id, dto.reason);
  }

  @Post("appointments/:id/renew")
  @RequirePositions(
    "SCHOOL_COMMANDANT",
    "DEPUTY_SCHOOL_COMMANDANT",
    "SCHOOL_CHIEF_OF_STAFF",
    "COMMANDANT_OF_CADETS",
  )
  renewOrReappoint(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Body() dto: RenewAppointmentDto,
  ) {
    return this.command.renewOrReappoint(user.id, id, dto);
  }

  @Get("admissions")
  @RequirePermissions("discipline.command.review")
  listAdmissionsForCommand() {
    return this.command.listAdmissionsForCommand();
  }

  @Post("admissions/:applicationId/decide")
  @RequirePositions("SCHOOL_COMMANDANT")
  decideAdmission(
    @CurrentUser() user: AuthenticatedUser,
    @Param("applicationId") applicationId: string,
    @Body() dto: DecideAdmissionDto,
  ) {
    return this.command.decideAdmission(user.id, applicationId, dto);
  }

  @Get("oic-delegation")
  @RequirePermissions("discipline.command.review")
  getOicDelegation() {
    return this.command.getOicDelegation();
  }

  @Post("oic-delegation")
  @RequirePositions("SCHOOL_COMMANDANT")
  designateOic(@CurrentUser() user: AuthenticatedUser, @Body() dto: DesignateOicDto) {
    return this.command.designateOic(user.id, dto);
  }

  @Delete("oic-delegation")
  @RequirePositions("SCHOOL_COMMANDANT")
  revokeOic(@CurrentUser() user: AuthenticatedUser) {
    return this.command.revokeOic(user.id);
  }

  @Get("permissions")
  @RequirePermissions("audit.read")
  listPermissionOverrides() {
    return this.command.listPermissionOverrides();
  }

  @Put("permissions/:userId")
  @RequirePositions("SCHOOL_COMMANDANT")
  updatePermissionOverride(
    @CurrentUser() user: AuthenticatedUser,
    @Param("userId") targetUserId: string,
    @Body() dto: UpdatePermissionOverrideDto,
  ) {
    return this.command.updatePermissionOverride(user.id, targetUserId, dto);
  }

  @Get("audit")
  @RequirePermissions("audit.read")
  auditLog(@Query("limit") limit?: string) {
    const parsed = limit ? Number.parseInt(limit, 10) : 60;
    return this.command.auditLog(Number.isFinite(parsed) ? parsed : 60);
  }

  @Get("reports/export")
  @RequirePermissions("reports.read")
  async exportReport(
    @CurrentUser() user: AuthenticatedUser,
    @Query("format") format: string | undefined,
    @Res() response: {
      setHeader: (name: string, value: string | number) => void;
      end: (body: Buffer) => void;
    },
  ) {
    const normalized = format === "excel" || format === "xlsx" || format === "xls" ? "excel" : "pdf";
    const result = await this.command.exportReport(user.id, normalized);
    response.setHeader("Content-Type", result.mimeType);
    response.setHeader("Content-Length", result.buffer.byteLength);
    response.setHeader("Content-Disposition", `attachment; filename="${result.filename}"`);
    response.setHeader("Cache-Control", "private, no-store");
    response.setHeader("X-Content-Type-Options", "nosniff");
    response.end(result.buffer);
  }
}
