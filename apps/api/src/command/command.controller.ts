import { Controller, Get, UseGuards } from "@nestjs/common";
import { AuthenticatedUser, CurrentUser } from "../auth/decorators/current-user.decorator";
import { RequirePermissions } from "../auth/decorators/require-permissions.decorator";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { PermissionGuard } from "../auth/guards/permission.guard";
import { CommandService } from "./command.service";

@Controller("command")
@UseGuards(JwtAuthGuard, PermissionGuard)
export class CommandController {
  constructor(private readonly command: CommandService) {}

  @Get("overview")
  @RequirePermissions("discipline.command.review")
  overview(@CurrentUser() user: AuthenticatedUser) { return this.command.overview(user.id); }
}
