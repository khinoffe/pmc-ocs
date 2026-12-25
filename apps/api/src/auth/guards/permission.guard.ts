import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { DashboardId, InstitutionalOfficeCode, OfficialPositionCode } from "../security/institutional-rbac";
import { REQUIRED_PERMISSIONS } from "../decorators/require-permissions.decorator";
import {
  REQUIRE_CONFIDENTIAL_DISCIPLINE,
  REQUIRE_CURRICULUM_APPROVAL,
  REQUIRE_VERIFIED_GRADUATE,
  REQUIRED_DASHBOARD,
  REQUIRED_OFFICES,
  REQUIRED_POSITIONS,
} from "../decorators/institutional-auth.decorators";
import { InstitutionalAccessService, type ResolvedInstitutionalContext } from "../institutional-access.service";
import { evaluateGuardRequirements } from "../security/institutional-rbac";

@Injectable()
export class PermissionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly access: InstitutionalAccessService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];
    const permissions = this.reflector.getAllAndOverride<string[]>(REQUIRED_PERMISSIONS, targets) ?? [];
    const dashboard = this.reflector.getAllAndOverride<DashboardId | undefined>(REQUIRED_DASHBOARD, targets);
    const positions = this.reflector.getAllAndOverride<OfficialPositionCode[] | undefined>(REQUIRED_POSITIONS, targets);
    const offices = this.reflector.getAllAndOverride<InstitutionalOfficeCode[] | undefined>(REQUIRED_OFFICES, targets);
    const requireCurriculumApproval =
      this.reflector.getAllAndOverride<boolean | undefined>(REQUIRE_CURRICULUM_APPROVAL, targets) ?? false;
    const requireConfidentialDiscipline =
      this.reflector.getAllAndOverride<boolean | undefined>(REQUIRE_CONFIDENTIAL_DISCIPLINE, targets) ?? false;
    const requireVerifiedGraduate =
      this.reflector.getAllAndOverride<boolean | undefined>(REQUIRE_VERIFIED_GRADUATE, targets) ?? false;

    const hasRequirements =
      permissions.length > 0 ||
      Boolean(dashboard) ||
      Boolean(positions?.length) ||
      Boolean(offices?.length) ||
      requireCurriculumApproval ||
      requireConfidentialDiscipline ||
      requireVerifiedGraduate;

    if (!hasRequirements) return true;

    const request = context.switchToHttp().getRequest<{
      user?: { id: string };
      authz?: ResolvedInstitutionalContext;
    }>();
    if (!request.user?.id) throw new ForbiddenException();

    const resolved = await this.access.resolveUserContext(request.user.id);
    request.authz = resolved;

    const result = evaluateGuardRequirements(resolved.subject, {
      permissions,
      ...(dashboard !== undefined ? { dashboard } : {}),
      ...(positions !== undefined ? { positions } : {}),
      ...(offices !== undefined ? { offices } : {}),
      requireCurriculumApproval,
      requireConfidentialDiscipline,
      requireVerifiedGraduate,
    });

    if (!result.allowed) {
      throw new ForbiddenException(result.reason ?? "Access denied.");
    }
    return true;
  }
}
