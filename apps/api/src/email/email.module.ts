import { Controller, Get, Module, Query, UseGuards } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { RequirePermissions } from "../auth/decorators/require-permissions.decorator";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { PermissionGuard } from "../auth/guards/permission.guard";
import { PrismaService } from "../prisma/prisma.service";

@Controller("email")
@UseGuards(JwtAuthGuard, PermissionGuard)
@RequirePermissions("settings.manage")
class EmailController {
  constructor(private readonly prisma: PrismaService) {}

  @Get("history")
  history(@Query("status") status?: string) {
    return this.prisma.emailLog.findMany({ where: status ? { status } : {}, orderBy: { createdAt: "desc" }, take: 100 });
  }
}

@Module({ imports: [AuthModule], controllers: [EmailController] })
export class EmailModule {}
