import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { CreatePersonnelDto, CreateUnitDto, CreateRankDto, CreatePositionDto, UpdatePersonnelDto } from "./dto/personnel.dto";

@Injectable()
export class PersonnelService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query = "") {
    return this.prisma.personnelRecord.findMany({
      ...(query ? { where: { OR: [
        { personnelNumber: { contains: query, mode: "insensitive" } },
        { user: { displayName: { contains: query, mode: "insensitive" } } },
        { user: { robloxUsername: { contains: query, mode: "insensitive" } } },
      ] } } : {}),
      orderBy: [{ createdAt: "desc" }],
      take: 100,
      include: { user: { select: { id: true, displayName: true, robloxUserId: true, robloxUsername: true, status: true } }, rank: true, position: true, organizationUnit: true },
    });
  }

  async create(dto: CreatePersonnelDto) {
    const [user, rank] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: dto.userId } }),
      this.prisma.rank.findUnique({ where: { id: dto.rankId } }),
    ]);
    if (!user) throw new NotFoundException("Account not found.");
    if (!rank || !rank.isActive) throw new NotFoundException("Active rank not found.");
    const [position, unit, existing] = await Promise.all([
      dto.positionId ? this.prisma.position.findUnique({ where: { id: dto.positionId } }) : Promise.resolve(null),
      dto.organizationUnitId ? this.prisma.organizationUnit.findUnique({ where: { id: dto.organizationUnitId } }) : Promise.resolve(null),
      this.prisma.personnelRecord.findFirst({ where: { OR: [{ userId: dto.userId }, { personnelNumber: dto.personnelNumber.trim() }] } }),
    ]);
    if (dto.positionId && (!position || !position.isActive)) throw new NotFoundException("Active position not found.");
    if (dto.organizationUnitId && (!unit || !unit.isActive)) throw new NotFoundException("Active organizational unit not found.");
    if (existing) throw new ConflictException("This account or personnel number is already registered.");
    return this.prisma.personnelRecord.create({ data: {
      userId: dto.userId, personnelNumber: dto.personnelNumber.trim(), rankId: dto.rankId,
      positionId: dto.positionId || null, organizationUnitId: dto.organizationUnitId || null,
      ...(dto.joinedAt ? { joinedAt: new Date(dto.joinedAt) } : {}), notes: dto.notes?.trim() || null,
    }, include: { user: { select: { id: true, displayName: true, robloxUsername: true } }, rank: true, position: true, organizationUnit: true } });
  }

  async update(id: string, dto: UpdatePersonnelDto) {
    const existing = await this.prisma.personnelRecord.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException("Personnel record not found.");
    if ((dto.organizationUnitId !== undefined && dto.organizationUnitId !== existing.organizationUnitId) ||
        (dto.status !== undefined && dto.status !== "ACTIVE")) {
      const ledDepartment = await this.prisma.organizationUnit.findFirst({
        where: { headPersonnelId: id }, select: { id: true, name: true },
      });
      if (ledDepartment) throw new ConflictException(`Reassign or clear the department head of ${ledDepartment.name} before moving or deactivating this personnel member.`);
    }
    if (dto.rankId) {
      const rank = await this.prisma.rank.findUnique({ where: { id: dto.rankId } });
      if (!rank || !rank.isActive) throw new NotFoundException("Active rank not found.");
    }
    if (dto.positionId) {
      const position = await this.prisma.position.findUnique({ where: { id: dto.positionId } });
      if (!position || !position.isActive) throw new NotFoundException("Active position not found.");
    }
    if (dto.organizationUnitId) {
      const unit = await this.prisma.organizationUnit.findUnique({ where: { id: dto.organizationUnitId } });
      if (!unit || !unit.isActive) throw new NotFoundException("Active organizational unit not found.");
    }
    return this.prisma.personnelRecord.update({ where: { id }, data: {
      ...(dto.rankId !== undefined ? { rankId: dto.rankId } : {}),
      ...(dto.positionId !== undefined ? { positionId: dto.positionId } : {}),
      ...(dto.organizationUnitId !== undefined ? { organizationUnitId: dto.organizationUnitId } : {}),
      ...(dto.status !== undefined ? { status: dto.status } : {}),
      ...(dto.joinedAt !== undefined ? { joinedAt: new Date(dto.joinedAt) } : {}),
      ...(dto.notes !== undefined ? { notes: dto.notes?.trim() || null } : {}),
    }, include: { user: { select: { id: true, displayName: true, robloxUsername: true } }, rank: true, position: true, organizationUnit: true } });
  }

  units() { return this.prisma.organizationUnit.findMany({ orderBy: { name: "asc" }, include: { parent: { select: { id: true, name: true } }, headPersonnel: { select: { id: true, personnelNumber: true, user: { select: { displayName: true, robloxUsername: true } } } }, _count: { select: { personnel: true, children: true } } } }); }
  ranks() { return this.prisma.rank.findMany({ where: { isActive: true }, orderBy: { level: "asc" } }); }
  positions() { return this.prisma.position.findMany({ where: { isActive: true }, orderBy: { title: "asc" } }); }

  async createUnit(dto: CreateUnitDto, actorId: string) {
    const code = dto.code.trim().toUpperCase();
    if (await this.prisma.organizationUnit.findUnique({ where: { code } })) throw new ConflictException("Organizational unit code already exists.");
    if (dto.parentId) {
      const parent = await this.prisma.organizationUnit.findUnique({ where: { id: dto.parentId } });
      if (!parent || !parent.isActive) throw new NotFoundException("Active parent unit not found.");
    }
    const unit = await this.prisma.organizationUnit.create({ data: { code, name: dto.name.trim(), description: dto.description?.trim() || null, parentId: dto.parentId || null } });
    await this.prisma.auditEvent.create({ data: { actorId, action: "ORGANIZATION_UNIT_CREATED", targetType: "OrganizationUnit", targetId: unit.id, metadata: { code, name: unit.name, parentId: unit.parentId } } });
    return unit;
  }
  async updateUnit(id: string, dto: import("./dto/personnel.dto").UpdateUnitDto, actorId: string) {
    const existing = await this.prisma.organizationUnit.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException("Department or organizational unit not found.");
    if (dto.parentId === id) throw new ConflictException("A department cannot be its own parent.");
    if (dto.parentId) {
      const parent = await this.prisma.organizationUnit.findUnique({ where: { id: dto.parentId } });
      if (!parent || !parent.isActive) throw new NotFoundException("Active parent department not found.");
      // Walk the proposed parent's ancestry to prevent indirect hierarchy cycles.
      let ancestorId: string | null = parent.id;
      const visited = new Set<string>();
      while (ancestorId) {
        if (ancestorId === id) throw new ConflictException("A department cannot be moved beneath one of its own descendants.");
        if (visited.has(ancestorId)) throw new ConflictException("The existing organizational hierarchy contains a cycle.");
        visited.add(ancestorId);
        const ancestor: { parentId: string | null } | null = await this.prisma.organizationUnit.findUnique({
          where: { id: ancestorId }, select: { parentId: true },
        });
        ancestorId = ancestor?.parentId ?? null;
      }
    }
    if (dto.headPersonnelId) {
      const head = await this.prisma.personnelRecord.findUnique({ where: { id: dto.headPersonnelId }, include: { user: { select: { status: true } } } });
      if (!head || head.organizationUnitId !== id || head.status !== "ACTIVE" || head.user.status !== "ACTIVE") throw new ConflictException("Department head must be an active account and active personnel member assigned to this department.");
    }
    const updated = await this.prisma.organizationUnit.update({ where: { id }, data: {
      ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
      ...(dto.description !== undefined ? { description: dto.description?.trim() || null } : {}),
      ...(dto.parentId !== undefined ? { parentId: dto.parentId || null } : {}),
      ...(dto.headPersonnelId !== undefined ? { headPersonnelId: dto.headPersonnelId || null } : {}),
      ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
    }, include: { parent: { select: { id: true, name: true } }, headPersonnel: { select: { id: true, personnelNumber: true, user: { select: { displayName: true, robloxUsername: true } } } } } });
    await this.prisma.auditEvent.create({ data: {
      actorId, action: "ORGANIZATION_UNIT_UPDATED", targetType: "OrganizationUnit", targetId: id,
      metadata: { before: { name: existing.name, parentId: existing.parentId, headPersonnelId: existing.headPersonnelId, isActive: existing.isActive },
        after: { name: updated.name, parentId: updated.parentId, headPersonnelId: updated.headPersonnelId, isActive: updated.isActive } },
    } });
    return updated;
  }

  async createRank(dto: CreateRankDto) {
    if (!Number.isInteger(Number(dto.level)) || Number(dto.level) < 1) throw new ConflictException("Rank level must be a positive whole number.");
    const code = dto.code.trim().toUpperCase();
    const existing = await this.prisma.rank.findFirst({ where: { OR: [{ code }, { level: Number(dto.level) }] } });
    if (existing) throw new ConflictException("Rank code or rank level already exists.");
    return this.prisma.rank.create({ data: { code, name: dto.name.trim(), level: Number(dto.level), description: dto.description?.trim() || null } });
  }
  async createPosition(dto: CreatePositionDto) {
    const code = dto.code.trim().toUpperCase();
    if (await this.prisma.position.findUnique({ where: { code } })) throw new ConflictException("Position code already exists.");
    return this.prisma.position.create({ data: { code, title: dto.title.trim(), description: dto.description?.trim() || null } });
  }
}
