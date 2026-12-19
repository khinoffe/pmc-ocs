import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { PrismaModule } from "../prisma/prisma.module";
import { CadetsController } from "./cadets.controller";
import { CadetsService } from "./cadets.service";

@Module({ imports: [PrismaModule, AuthModule], controllers: [CadetsController], providers: [CadetsService] })
export class CadetsModule {}
