import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { PrismaModule } from "../prisma/prisma.module";
import { GraduationController } from "./graduation.controller";
import { GraduationService } from "./graduation.service";

@Module({ imports: [PrismaModule, AuthModule], controllers: [GraduationController], providers: [GraduationService] })
export class GraduationModule {}
