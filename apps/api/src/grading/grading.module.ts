import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { PrismaModule } from "../prisma/prisma.module";
import { GradingController } from "./grading.controller";
import { GradingService } from "./grading.service";

@Module({ imports: [PrismaModule, AuthModule], controllers: [GradingController], providers: [GradingService] })
export class GradingModule {}
