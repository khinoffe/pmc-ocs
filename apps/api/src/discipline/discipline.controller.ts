import { Body, Controller, Get, Param, Post, Query, UseGuards } from "@nestjs/common";
import { CurrentUser, AuthenticatedUser } from "../auth/decorators/current-user.decorator";
import { RequirePermissions } from "../auth/decorators/require-permissions.decorator";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { PermissionGuard } from "../auth/guards/permission.guard";
import { AppealDisciplineCaseDto, AssignDisciplineCaseDto, CaseNotesDto, CreateDisciplineCaseDto, DecideDisciplineCaseDto, ReviewAppealDto } from "./dto/discipline.dto";
import { DisciplineService } from "./discipline.service";

@Controller("discipline")
@UseGuards(JwtAuthGuard, PermissionGuard)
export class DisciplineController {
  constructor(private readonly discipline: DisciplineService) {}

  @Get("cases")
  @RequirePermissions("discipline.read")
  list(@CurrentUser() user: AuthenticatedUser, @Query("status") status?: string) {
    return this.discipline.list(user.id, status);
  }

  @Post("cases")
  @RequirePermissions("discipline.report")
  report(@Body() dto: CreateDisciplineCaseDto, @CurrentUser() user: AuthenticatedUser) {
    return this.discipline.report(dto, user.id);
  }

  @Get("cases/:id")
  @RequirePermissions("discipline.read")
  detail(@Param("id") id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.discipline.detail(id, user.id);
  }

  @Post("cases/:id/assign")
  @RequirePermissions("discipline.assign")
  assign(@Param("id") id: string, @Body() dto: AssignDisciplineCaseDto, @CurrentUser() user: AuthenticatedUser) {
    return this.discipline.assign(id, dto.assigneeId, user.id);
  }

  @Post("cases/:id/investigation")
  @RequirePermissions("discipline.investigate")
  investigation(@Param("id") id: string, @Body() dto: CaseNotesDto, @CurrentUser() user: AuthenticatedUser) {
    return this.discipline.addInvestigationNote(id, dto.notes ?? "", user.id);
  }

  @Post("cases/:id/decision")
  decide(@Param("id") id: string, @Body() dto: DecideDisciplineCaseDto, @CurrentUser() user: AuthenticatedUser) {
    return this.discipline.decide(id, dto, user.id);
  }

  @Post("cases/:id/dismiss")
  dismiss(@Param("id") id: string, @Body() dto: DecideDisciplineCaseDto, @CurrentUser() user: AuthenticatedUser) {
    return this.discipline.dismiss(id, dto.rationale, user.id);
  }

  @Post("cases/:id/appeals")
  @RequirePermissions("discipline.appeal")
  appeal(@Param("id") id: string, @Body() dto: AppealDisciplineCaseDto, @CurrentUser() user: AuthenticatedUser) {
    return this.discipline.appeal(id, dto.reason, user.id);
  }

  @Post("appeals/:appealId/review")
  @RequirePermissions("discipline.appeal.review")
  reviewAppeal(@Param("appealId") appealId: string, @Body() dto: ReviewAppealDto, @CurrentUser() user: AuthenticatedUser) {
    return this.discipline.reviewAppeal(appealId, dto, user.id);
  }

  @Post("cases/:id/close")
  @RequirePermissions("discipline.close")
  close(@Param("id") id: string, @Body() dto: CaseNotesDto, @CurrentUser() user: AuthenticatedUser) {
    return this.discipline.close(id, dto.notes ?? "", user.id);
  }
}
