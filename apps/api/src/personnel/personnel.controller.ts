import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from "@nestjs/common";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { PermissionGuard } from "../auth/guards/permission.guard";
import { RequirePermissions } from "../auth/decorators/require-permissions.decorator";
import { CreatePersonnelDto, CreatePositionDto, CreateRankDto, CreateUnitDto, UpdatePersonnelDto, UpdateUnitDto } from "./dto/personnel.dto";
import { AuthenticatedUser, CurrentUser } from "../auth/decorators/current-user.decorator";
import { PersonnelService } from "./personnel.service";

@Controller()
@UseGuards(JwtAuthGuard, PermissionGuard)
export class PersonnelController {
  constructor(private readonly personnel: PersonnelService) {}

  @Get("personnel")
  @RequirePermissions("personnel.read")
  list(@Query("q") query?: string) { return this.personnel.list(query?.trim() ?? ""); }

  // Any signed-in account may read its own identity; no permission needed.
  @Get("personnel/me")
  me(@CurrentUser() user: AuthenticatedUser) { return this.personnel.mine(user.id); }

  @Get("personnel/accounts")
  @RequirePermissions("personnel.manage")
  accounts(@Query("q") query?: string) { return this.personnel.accounts(query?.trim() ?? ""); }

  @Get("personnel/:id/history")
  @RequirePermissions("personnel.read")
  history(@Param("id") id: string) { return this.personnel.history(id); }

  @Post("personnel")
  @RequirePermissions("personnel.manage")
  create(@Body() dto: CreatePersonnelDto, @CurrentUser() user: AuthenticatedUser) { return this.personnel.create(dto, user.id); }

  @Patch("personnel/:id")
  @RequirePermissions("personnel.manage")
  update(@Param("id") id: string, @Body() dto: UpdatePersonnelDto, @CurrentUser() user: AuthenticatedUser) { return this.personnel.update(id, dto, user.id); }

  @Get("organization/units")
  @RequirePermissions("personnel.read")
  units() { return this.personnel.units(); }

  @Post("organization/units")
  @RequirePermissions("organization.manage")
  createUnit(@Body() dto: CreateUnitDto, @CurrentUser() user: AuthenticatedUser) { return this.personnel.createUnit(dto, user.id); }

  @Patch("organization/units/:id")
  @RequirePermissions("organization.manage")
  updateUnit(@Param("id") id: string, @Body() dto: UpdateUnitDto, @CurrentUser() user: AuthenticatedUser) { return this.personnel.updateUnit(id, dto, user.id); }

  @Get("organization/ranks")
  @RequirePermissions("personnel.read")
  ranks() { return this.personnel.ranks(); }

  @Post("organization/ranks")
  @RequirePermissions("organization.manage")
  createRank(@Body() dto: CreateRankDto, @CurrentUser() user: AuthenticatedUser) { return this.personnel.createRank(dto, user.id); }

  @Get("organization/positions")
  @RequirePermissions("personnel.read")
  positions() { return this.personnel.positions(); }

  @Post("organization/positions")
  @RequirePermissions("organization.manage")
  createPosition(@Body() dto: CreatePositionDto, @CurrentUser() user: AuthenticatedUser) { return this.personnel.createPosition(dto, user.id); }
}
