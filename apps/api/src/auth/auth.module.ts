import { Module } from "@nestjs/common";
import { JwtModule } from "@nestjs/jwt";
import { AuthController } from "./auth.controller";
import { AuthService } from "./auth.service";
import { JwtAuthGuard } from "./guards/jwt-auth.guard";
import { PermissionGuard } from "./guards/permission.guard";
import { InstitutionalAccessService } from "./institutional-access.service";
import { MailerService } from "../mail/mailer.service";

@Module({
  imports: [
    JwtModule.register({
      secret: process.env.JWT_ACCESS_SECRET ?? "",
      signOptions: { expiresIn: "15m", issuer: "pmc-ocs-api", audience: "pmc-ocs-web" },
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, InstitutionalAccessService, JwtAuthGuard, PermissionGuard, MailerService],
  exports: [AuthService, InstitutionalAccessService, JwtAuthGuard, PermissionGuard, JwtModule, MailerService],
})
export class AuthModule {}
