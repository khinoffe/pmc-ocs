import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { PrismaModule } from "../prisma/prisma.module";
import { AcademicsController } from "./academics.controller";
import { AcademicsService } from "./academics.service";

@Module({ imports: [PrismaModule, AuthModule], controllers: [AcademicsController], providers: [AcademicsService] })
export class AcademicsModule {}
