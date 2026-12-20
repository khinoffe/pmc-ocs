import { Controller, Get, NotFoundException, Param, UseGuards } from "@nestjs/common";
import { CurrentUser, AuthenticatedUser } from "../auth/decorators/current-user.decorator";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { PrismaService } from "../prisma/prisma.service";

@Controller("cors")
export class CorsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get("mine")
  @UseGuards(JwtAuthGuard)
  async mine(@CurrentUser() user: AuthenticatedUser) {
    const cadet = await this.prisma.cadetRecord.findUnique({
      where: { userId: user.id },
      include: {
        user: { select: { robloxUsername: true, displayName: true } },
        application: { select: { declaredAge: true, currentRank: true, currentUnit: true, currentPosition: true, course: true, program: true } },
        batch: true,
        cors: { where: { status: "ISSUED" }, orderBy: { issuedAt: "desc" }, take: 1, include: { subjects: { orderBy: { subjectCode: "asc" } } } },
      },
    });
    if (!cadet || !cadet.cors[0]) throw new NotFoundException("No issued Certificate of Registration was found for this cadet.");
    const cor = cadet.cors[0];
    return {
      corNumber: cor.corNumber, verificationCode: cor.verificationCode, issuedAt: cor.issuedAt,
      status: cor.status, programCode: cor.programCode, programName: cor.programName,
      phaseCode: cor.phaseCode, phaseName: cor.phaseName, totalUnits: cor.totalUnits,
      subjects: cor.subjects,
      cadet: { cadetNumber: cadet.cadetNumber, robloxUsername: cadet.user.robloxUsername ?? cadet.user.displayName,
        age: cadet.application.declaredAge, rank: cadet.application.currentRank, unit: cadet.application.currentUnit,
        position: cadet.application.currentPosition, course: cadet.application.course, program: cadet.application.program,
        batch: cadet.batch?.name ?? cadet.batch?.code ?? "Not assigned", admittedAt: cadet.admittedAt },
    };
  }

  @Get("verify/:code")
  async verify(@Param("code") code: string) {
    const cor = await this.prisma.corRecord.findUnique({
      where: { verificationCode: code.toUpperCase() },
      include: { cadet: { include: { user: { select: { robloxUsername: true, displayName: true } }, application: { select: { course: true, program: true } } } }, subjects: true },
    });
    if (!cor) throw new NotFoundException("This barcode does not match an issued COR.");
    return { valid: cor.status === "ISSUED", status: cor.status, corNumber: cor.corNumber,
      cadetNumber: cor.cadet.cadetNumber, robloxUsername: cor.cadet.user.robloxUsername ?? cor.cadet.user.displayName,
      course: cor.cadet.application.course, program: cor.programCode, phase: cor.phaseName,
      totalUnits: cor.totalUnits, issuedAt: cor.issuedAt };
  }
}
