import { BadRequestException, Body, Controller, Get, Param, Post, Query, StreamableFile, UploadedFile, UseGuards, UseInterceptors } from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { IsBoolean, IsIn, IsOptional, IsString, MaxLength, MinLength } from "class-validator";
import { CurrentUser, AuthenticatedUser } from "../auth/decorators/current-user.decorator";
import { RequirePermissions } from "../auth/decorators/require-permissions.decorator";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { PermissionGuard } from "../auth/guards/permission.guard";
import { CorService } from "./cor.service";
import { DegreeProgressionService, UploadedDocument } from "./degree-progression.service";

class CreateDegreeApplicationDto { @IsString() targetProgramId!: string; }
class CreateRequirementDto {
  @IsString() @MinLength(2) @MaxLength(40) code!: string;
  @IsString() @MinLength(3) @MaxLength(180) title!: string;
  @IsOptional() @IsString() @MaxLength(1000) description?: string;
  @IsOptional() @IsBoolean() isRequired?: boolean;
}
class UploadRequirementDto { @IsString() requirementId!: string; }
class DecideDegreeApplicationDto {
  @IsIn(["APPROVED", "FOR_CORRECTION", "REJECTED"]) decision!: "APPROVED" | "FOR_CORRECTION" | "REJECTED";
  @IsOptional() @IsString() @MaxLength(2000) notes?: string;
}
class ReviewDocumentDto {
  @IsIn(["ACCEPTED", "REJECTED"]) status!: "ACCEPTED" | "REJECTED";
  @IsOptional() @IsString() @MaxLength(2000) notes?: string;
}

const documentInterceptor = FileInterceptor("file", {
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, callback) => {
    if (!["application/pdf", "image/png", "image/jpeg"].includes(file.mimetype))
      return callback(new BadRequestException("Only PDF, PNG, and JPEG files are accepted."), false);
    callback(null, true);
  },
});

@Controller("degree")
@UseGuards(JwtAuthGuard, PermissionGuard)
export class DegreeProgressionController {
  constructor(private readonly degrees: DegreeProgressionService) {}

  @Get("catalog") catalog() { return this.degrees.catalog(); }
  @Get("enrollments/mine") enrollments(@CurrentUser() user: AuthenticatedUser) { return this.degrees.myEnrollments(user.id); }
  @Get("applications/mine") mine(@CurrentUser() user: AuthenticatedUser) { return this.degrees.myApplications(user.id); }
  @Post("applications") create(@Body() dto: CreateDegreeApplicationDto, @CurrentUser() user: AuthenticatedUser) {
    return this.degrees.createApplication(user.id, dto.targetProgramId);
  }
  @Post("applications/:id/documents")
  @UseInterceptors(documentInterceptor)
  upload(@Param("id") id: string, @Body() dto: UploadRequirementDto, @UploadedFile() file: UploadedDocument, @CurrentUser() user: AuthenticatedUser) {
    return this.degrees.submitDocument(user.id, id, dto.requirementId, file);
  }
  @Post("applications/:id/submit")
  submit(@Param("id") id: string, @CurrentUser() user: AuthenticatedUser) { return this.degrees.submitApplication(user.id, id); }

  @Get("applications/documents/:id/download")
  async downloadOwnRequirementDocument(@Param("id") id: string, @CurrentUser() user: AuthenticatedUser) {
    const document = await this.degrees.downloadRequirementDocument(id, user.id, false);
    return new StreamableFile(document.content, {
      type: document.mimeType,
      disposition: `attachment; filename="${document.fileName}"`,
    });
  }

  @Get("registrar/documents/:id/download")
  @RequirePermissions("registration.manage")
  async downloadRegistrarRequirementDocument(@Param("id") id: string, @CurrentUser() user: AuthenticatedUser) {
    const document = await this.degrees.downloadRequirementDocument(id, user.id, true);
    return new StreamableFile(document.content, {
      type: document.mimeType,
      disposition: `attachment; filename="${document.fileName}"`,
    });
  }

  @Post("registrar/programs/:programId/requirements")
  @RequirePermissions("registration.manage")
  createRequirement(@Param("programId") programId: string, @Body() dto: CreateRequirementDto, @CurrentUser() user: AuthenticatedUser) {
    return this.degrees.createRequirement(user.id, programId, dto);
  }
  @Get("registrar/applications")
  @RequirePermissions("registration.manage")
  queue(@Query("view") view?: string) { return this.degrees.registrarQueue(view === "decided" ? "decided" : "open"); }
  @Post("registrar/documents/:id/review")
  @RequirePermissions("registration.manage")
  review(@Param("id") id: string, @Body() dto: ReviewDocumentDto, @CurrentUser() user: AuthenticatedUser) {
    return this.degrees.reviewSubmission(user.id, id, dto.status, dto.notes);
  }
  @Post("registrar/applications/:id/decision")
  @RequirePermissions("registration.manage")
  decide(@Param("id") id: string, @Body() dto: DecideDegreeApplicationDto, @CurrentUser() user: AuthenticatedUser) {
    return this.degrees.decideApplication(user.id, id, dto.decision, dto.notes);
  }
  @Post("registrar/enrollments/:id/complete")
  @RequirePermissions("training.manage")
  complete(@Param("id") id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.degrees.completeEnrollment(user.id, id);
  }
  @Get("enrollments/:id/transcript")
  transcript(@Param("id") id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.degrees.transcript(id, user.id, false);
  }

  @Get("registrar/enrollments")
  @RequirePermissions("grades.read")
  registrarEnrollments() { return this.degrees.registrarEnrollments(); }

  @Get("registrar/enrollments/:id/transcript")
  @RequirePermissions("grades.read")
  registrarTranscript(@Param("id") id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.degrees.transcript(id, user.id, true);
  }

  @Get("enrollments/:id/cor/download")
  async downloadCor(@Param("id") id: string, @CurrentUser() user: AuthenticatedUser) {
    const cor = await this.degrees.downloadCor(user.id, id);
    return new StreamableFile(cor.content, {
      type: "application/pdf",
      disposition: `attachment; filename="${cor.corNumber}.pdf"`,
    });
  }

  @Post("registrar/enrollments/:id/cor")
  @RequirePermissions("cor.manage")
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: 5 * 1024 * 1024, files: 1 } }))
  issueCor(@Param("id") id: string, @UploadedFile() file: UploadedDocument, @CurrentUser() user: AuthenticatedUser) {
    return this.degrees.issueCor(user.id, id, file);
  }
}

@Controller("degree/cor")
export class CorVerificationController {
  constructor(private readonly degrees: DegreeProgressionService) {}
  @Get("verify/:code") verify(@Param("code") code: string) { return this.degrees.verifyCor(code); }
}

class GenerateCorDto { @IsString() phaseId!: string; }
class RevokeCorDto { @IsString() @MinLength(3) @MaxLength(500) reason!: string; }

@Controller("degree/registrar/cor")
@UseGuards(JwtAuthGuard, PermissionGuard)
@RequirePermissions("cor.manage")
export class CorRegistrarController {
  constructor(private readonly cors: CorService) {}

  @Get() candidates() { return this.cors.candidates(); }

  @Post(":enrollmentId")
  generate(@Param("enrollmentId") id: string, @Body() dto: GenerateCorDto, @CurrentUser() user: AuthenticatedUser) {
    return this.cors.generate(user.id, id, dto.phaseId);
  }

  @Get(":enrollmentId/download")
  async download(@Param("enrollmentId") id: string) {
    const cor = await this.cors.download(id);
    return new StreamableFile(cor.content, { type: "application/pdf", disposition: `attachment; filename="${cor.corNumber}.pdf"` });
  }

  @Post(":enrollmentId/revoke")
  revoke(@Param("enrollmentId") id: string, @Body() dto: RevokeCorDto, @CurrentUser() user: AuthenticatedUser) {
    return this.cors.revoke(user.id, id, dto.reason);
  }
}
