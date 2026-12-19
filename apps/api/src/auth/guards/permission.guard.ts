import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { PrismaService } from "../../prisma/prisma.service";
import { REQUIRED_PERMISSIONS } from "../decorators/require-permissions.decorator";

@Injectable()
export class PermissionGuard implements CanActivate {
  constructor(private readonly reflector: Reflector, private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const required = this.reflector.getAllAndOverride<string[]>(REQUIRED_PERMISSIONS, [
      context.getHandler(), context.getClass(),
    ]) ?? [];
    if (required.length === 0) return true;

    const request = context.switchToHttp().getRequest<{ user?: { id: string } }>();
    if (!request.user?.id) throw new ForbiddenException();

    const assignments = await this.prisma.userRole.findMany({
      where: { userId: request.user.id },
      select: { role: { select: { permissions: { select: { permission: { select: { key: true } } } } } } },
    });
    const granted = new Set(assignments.flatMap((assignment) =>
      assignment.role.permissions.map((item) => item.permission.key),
    ));
    if (!required.every((permission) => granted.has(permission))) throw new ForbiddenException("Missing required permission");
    return true;
  }
}
