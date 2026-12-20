import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { PrismaModule } from "../prisma/prisma.module";
import { CadetsController } from "./cadets.controller";
import { CadetsService } from "./cadets.service";
import { MailerService } from "../mail/mailer.service";

@Module({ imports: [PrismaModule, AuthModule], controllers: [CadetsController], providers: [CadetsService, MailerService] })
export class CadetsModule {}
