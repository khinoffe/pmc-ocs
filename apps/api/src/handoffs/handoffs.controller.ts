import { Body, Controller, Get, Param, Post, UseGuards } from "@nestjs/common";
import { AuthenticatedUser, CurrentUser } from "../auth/decorators/current-user.decorator";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { CreateHandoffDto, HandoffActionDto } from "./handoffs.dto";
import { HandoffsService } from "./handoffs.service";

// Office membership is checked inside the service, because it spans several permissions.
@Controller("handoffs")
@UseGuards(JwtAuthGuard)
export class HandoffsController {
  constructor(private readonly handoffs: HandoffsService) {}

  @Get() list(@CurrentUser() user: AuthenticatedUser) { return this.handoffs.list(user.id); }
  @Get(":id") detail(@Param("id") id: string, @CurrentUser() user: AuthenticatedUser) { return this.handoffs.detail(id, user.id); }
  @Post() create(@Body() dto: CreateHandoffDto, @CurrentUser() user: AuthenticatedUser) { return this.handoffs.create(dto, user.id); }
  @Post(":id/actions") act(@Param("id") id: string, @Body() dto: HandoffActionDto, @CurrentUser() user: AuthenticatedUser) { return this.handoffs.act(id, dto, user.id); }
}
