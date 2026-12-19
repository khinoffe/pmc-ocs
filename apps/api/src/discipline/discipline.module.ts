import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { PrismaModule } from "../prisma/prisma.module";
import { DisciplineController } from "./discipline.controller";
import { DisciplineService } from "./discipline.service";

@Module({ imports: [PrismaModule, AuthModule], controllers: [DisciplineController], providers: [DisciplineService] })
export class DisciplineModule {}
