import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from "@nestjs/common";
import { CurrentUser, AuthenticatedUser } from "../auth/decorators/current-user.decorator";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { PermissionGuard } from "../auth/guards/permission.guard";
import { RequirePermissions } from "../auth/decorators/require-permissions.decorator";
import { CreatePersonnelDto, CreatePositionDto, CreateRankDto, CreateUnitDto, UpdatePersonnelDto } from "./dto/personnel.dto";
import { PersonnelService } from "./personnel.service";

@Controller()
@UseGuards(JwtAuthGuard, PermissionGuard)
export class PersonnelController {
  constructor(private readonly personnel: PersonnelService) {}

  @Get("personnel")
  @RequirePermissions("personnel.read")
  list(@Query("q") query?: string) { return this.personnel.list(query?.trim() ?? ""); }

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
  createUnit(@Body() dto: CreateUnitDto) { return this.personnel.createUnit(dto); }

  @Get("organization/ranks")
  @RequirePermissions("personnel.read")
  ranks() { return this.personnel.ranks(); }

  @Post("organization/ranks")
  @RequirePermissions("organization.manage")
  createRank(@Body() dto: CreateRankDto) { return this.personnel.createRank(dto); }

  @Get("organization/positions")
  @RequirePermissions("personnel.read")
  positions() { return this.personnel.positions(); }

  @Post("organization/positions")
  @RequirePermissions("organization.manage")
  createPosition(@Body() dto: CreatePositionDto) { return this.personnel.createPosition(dto); }
}
