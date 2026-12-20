import { Body, Controller, Get, Param, Patch, Post, UseGuards } from "@nestjs/common";
import { IsEnum, IsOptional, IsString, MaxLength, MinLength } from "class-validator";
import { CurrentUser, AuthenticatedUser } from "../auth/decorators/current-user.decorator";
import { RequirePermissions } from "../auth/decorators/require-permissions.decorator";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { PermissionGuard } from "../auth/guards/permission.guard";
import { NotificationsService } from "./notifications.service";

const categories = ["SYSTEM", "RECRUITMENT", "ACADEMIC", "DISCIPLINE", "LOGISTICS", "ANNOUNCEMENT"] as const;
const audiences = ["CANDIDATES", "STAFF", "EVERYONE"] as const;
class BroadcastDto {
  @IsString() @MinLength(4) @MaxLength(120) title!: string;
  @IsString() @MinLength(8) @MaxLength(2000) message!: string;
  @IsEnum(categories) category!: typeof categories[number];
  @IsEnum(audiences) audience!: typeof audiences[number];
  @IsOptional() @IsString() @MaxLength(300) link?: string;
}
@Controller("notifications")
@UseGuards(JwtAuthGuard, PermissionGuard)
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}
  @Get() @RequirePermissions("notifications.read")
  list(@CurrentUser() user: AuthenticatedUser) { return this.notifications.list(user.id); }
  @Patch(":id/read") @RequirePermissions("notifications.read")
  markRead(@Param("id") id: string, @CurrentUser() user: AuthenticatedUser) { return this.notifications.markRead(id, user.id); }
  @Patch("read-all") @RequirePermissions("notifications.read")
  markAllRead(@CurrentUser() user: AuthenticatedUser) { return this.notifications.markAllRead(user.id); }
  @Post("broadcast") @RequirePermissions("notifications.broadcast")
  broadcast(@Body() dto: BroadcastDto, @CurrentUser() user: AuthenticatedUser) { return this.notifications.broadcast(dto, user.id); }
}
