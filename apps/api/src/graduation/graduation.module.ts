import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { PrismaModule } from "../prisma/prisma.module";
import { NotificationsModule } from "../notifications/notifications.module";
import { GraduationController } from "./graduation.controller";
import { GraduationService } from "./graduation.service";

@Module({ imports: [PrismaModule, AuthModule, NotificationsModule], controllers: [GraduationController], providers: [GraduationService] })
export class GraduationModule {}
