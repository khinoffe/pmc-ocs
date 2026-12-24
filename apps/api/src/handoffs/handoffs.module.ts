import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { DisciplineModule } from "../discipline/discipline.module";
import { NotificationsModule } from "../notifications/notifications.module";
import { PrismaModule } from "../prisma/prisma.module";
import { HandoffsController } from "./handoffs.controller";
import { HandoffsService } from "./handoffs.service";

@Module({ imports: [PrismaModule, AuthModule, DisciplineModule, NotificationsModule], controllers: [HandoffsController], providers: [HandoffsService] })
export class HandoffsModule {}
