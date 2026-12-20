import { Controller, Get, NotFoundException, Param } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

@Controller("cor")
export class CorVerificationController {
  constructor(private readonly prisma: PrismaService) {}

  @Get("verify/:code")
  async verify(@Param("code") code: string) {
    const certificate = await this.prisma.corCertificate.findUnique({
      where: { verificationCode: code.trim().toUpperCase() },
      include: { cadet: { select: { cadetNumber: true, status: true, user: { select: { robloxUsername: true, displayName: true } } } } },
    });
    if (!certificate) throw new NotFoundException("No certificate matches this barcode.");
    return {
      valid: certificate.status === "ISSUED" && certificate.cadet.status === "ACTIVE",
      status: certificate.status === "ISSUED" && certificate.cadet.status === "ACTIVE" ? "VALID" : "NOT VALID",
      certificateNo: certificate.certificateNo,
      cadetNumber: certificate.cadet.cadetNumber,
      robloxUsername: certificate.cadet.user.robloxUsername ?? certificate.cadet.user.displayName,
      programCode: certificate.programCode,
      courseCode: certificate.courseCode,
      phaseName: certificate.phaseName,
      issuedAt: certificate.issuedAt,
      checkedAt: new Date().toISOString(),
    };
  }
}
