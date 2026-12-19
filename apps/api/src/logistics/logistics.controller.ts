import { Body, Controller, Get, Param, Post, Query, UseGuards } from "@nestjs/common";
import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from "class-validator";
import { CurrentUser, AuthenticatedUser } from "../auth/decorators/current-user.decorator";
import { RequirePermissions } from "../auth/decorators/require-permissions.decorator";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { PermissionGuard } from "../auth/guards/permission.guard";
import { LogisticsService } from "./logistics.service";

class CreateItemDto {
  @IsString() @MinLength(2) @MaxLength(40) sku!: string;
  @IsString() @MinLength(2) @MaxLength(120) name!: string;
  @IsString() @MinLength(2) @MaxLength(80) category!: string;
  @IsOptional() @IsString() @MaxLength(1000) description?: string;
  @IsOptional() @IsString() @MaxLength(30) unit?: string;
  @IsOptional() @IsInt() @Min(0) @Max(1000000) reorderLevel?: number;
  @IsOptional() @IsString() @MaxLength(120) location?: string;
}
class MovementDto {
  @IsIn(["RECEIVED", "ISSUED", "RETURNED"]) type!: "RECEIVED" | "ISSUED" | "RETURNED";
  @IsInt() @Min(1) @Max(1000000) quantity!: number;
  @IsOptional() @IsString() recipientId?: string;
  @IsOptional() @IsString() @MaxLength(80) reference?: string;
  @IsOptional() @IsString() @MaxLength(1000) notes?: string;
}

@Controller("logistics")
@UseGuards(JwtAuthGuard, PermissionGuard)
export class LogisticsController {
  constructor(private readonly logistics: LogisticsService) {}

  @Get("items") @RequirePermissions("logistics.read")
  items(@Query("q") q?: string) { return this.logistics.items(q?.trim() ?? ""); }

  @Post("items") @RequirePermissions("logistics.manage")
  createItem(@Body() dto: CreateItemDto, @CurrentUser() user: AuthenticatedUser) { return this.logistics.createItem(dto, user.id); }

  @Get("items/:id/movements") @RequirePermissions("logistics.read")
  movements(@Param("id") id: string) { return this.logistics.movements(id); }

  @Post("items/:id/movements") @RequirePermissions("logistics.manage")
  recordMovement(@Param("id") id: string, @Body() dto: MovementDto, @CurrentUser() user: AuthenticatedUser) {
    return this.logistics.recordMovement(id, dto, user.id);
  }
}
