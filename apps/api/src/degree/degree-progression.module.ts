import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { PrismaModule } from "../prisma/prisma.module";
import { DegreeProgressionController, CorVerificationController, CorRegistrarController } from "./degree-progression.controller";
import { CorService } from "./cor.service";
import { DegreeProgressionService } from "./degree-progression.service";

@Module({ imports: [PrismaModule, AuthModule], controllers: [DegreeProgressionController, CorVerificationController, CorRegistrarController], providers: [DegreeProgressionService, CorService] })
export class DegreeProgressionModule {}
