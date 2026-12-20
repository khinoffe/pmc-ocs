import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { PrismaModule } from "../prisma/prisma.module";
import { DegreeProgressionController, CorVerificationController } from "./degree-progression.controller";
import { DegreeProgressionService } from "./degree-progression.service";

@Module({ imports: [PrismaModule, AuthModule], controllers: [DegreeProgressionController, CorVerificationController], providers: [DegreeProgressionService] })
export class DegreeProgressionModule {}
