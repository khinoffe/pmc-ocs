import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { PrismaModule } from "../prisma/prisma.module";
import { AlumniController } from "./alumni.controller";
import { AlumniService } from "./alumni.service";
@Module({ imports: [PrismaModule, AuthModule], controllers: [AlumniController], providers: [AlumniService] })
export class AlumniModule {}
