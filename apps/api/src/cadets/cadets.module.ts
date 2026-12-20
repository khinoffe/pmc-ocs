import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { PrismaModule } from "../prisma/prisma.module";
import { CadetsController } from "./cadets.controller";
import { CadetsService } from "./cadets.service";
import { MailerService } from "../mail/mailer.service";
import { CorVerificationController } from "./cor-verification.controller";
import { CorPdfService } from "./cor-pdf.service";

@Module({ imports: [PrismaModule, AuthModule], controllers: [CadetsController, CorVerificationController], providers: [CadetsService, MailerService, CorPdfService] })
export class CadetsModule {}
