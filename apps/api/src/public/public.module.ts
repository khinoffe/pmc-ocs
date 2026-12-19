import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { PrismaModule } from "../prisma/prisma.module";
import { NotificationsModule } from "../notifications/notifications.module";
import { PublicController } from "./public.controller";
import { PublicService } from "./public.service";

@Module({
  imports: [PrismaModule, AuthModule, NotificationsModule],
  controllers: [PublicController],
  providers: [PublicService],
})
export class PublicModule {}
