import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { RobloxController } from "./roblox.controller";
import { RobloxService } from "./roblox.service";

@Module({
  imports: [AuthModule],
  controllers: [RobloxController],
  providers: [RobloxService],
})
export class RobloxModule {}
