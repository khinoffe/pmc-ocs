import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { PrismaModule } from "../prisma/prisma.module";
import { NotificationsModule } from "../notifications/notifications.module";
import { ScreeningController } from "./screening.controller";
import { ScreeningService } from "./screening.service";
@Module({ imports:[PrismaModule,AuthModule,NotificationsModule],controllers:[ScreeningController],providers:[ScreeningService] })
export class ScreeningModule {}
