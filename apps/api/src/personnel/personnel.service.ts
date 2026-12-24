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

  private audit(actorId: string, action: string, targetType: string, targetId: string, metadata?: Record<string, string | number | boolean | null | Record<string, string | null>>) {
    return this.prisma.auditEvent.create({ data: { actorId, action, targetType, targetId, ...(metadata ? { metadata } : {}) } });
  }

  async mine(userId: string) {
    const record = await this.prisma.personnelRecord.findUnique({ where: { userId }, select: { personnelNumber: true, status: true, rank: true, position: true, organizationUnit: { select: { code: true, name: true } } } });
    return { record };
  }

  // Accounts that can still be registered. Applicants and cadets are not employees, so candidate-only accounts are left out.
  accounts(query: string) {
    if (query.length < 2) return Promise.resolve([]);
    return this.prisma.user.findMany({
      where: {
        status: "ACTIVE", personnelRecord: null, roles: { some: { role: { key: { not: "OFFICER_CANDIDATE" } } } },
        OR: [{ displayName: { contains: query, mode: "insensitive" } }, { robloxUsername: { contains: query, mode: "insensitive" } }, { email: { contains: query, mode: "insensitive" } }],
      },
      select: { id: true, displayName: true, robloxUsername: true }, orderBy: { displayName: "asc" }, take: 20,
    });
  }

  async history(id: string) {
    const events = await this.prisma.auditEvent.findMany({ where: { targetType: "PersonnelRecord", targetId: id }, orderBy: { createdAt: "desc" }, take: 50, select: { id: true, action: true, actorId: true, metadata: true, createdAt: true } });
    const actors = await this.prisma.user.findMany({ where: { id: { in: events.flatMap((event) => event.actorId ? [event.actorId] : []) } }, select: { id: true, displayName: true } });
    return events.map(({ actorId, ...event }) => ({ ...event, actor: actors.find((actor) => actor.id === actorId)?.displayName ?? "Unknown account" }));
  }

  private checkOffice(position: { officeCode?: string | null } | null | undefined, unit: { code: string } | null | undefined) {
    if (position?.officeCode && unit && unit.code !== position.officeCode) throw new ConflictException(`That position belongs to ${position.officeCode}.`);
  }

  async create(dto: CreatePersonnelDto, actorId: string) {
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
    this.checkOffice(position, unit);
    const created = await this.prisma.personnelRecord.create({ data: {
      userId: dto.userId, personnelNumber: dto.personnelNumber.trim(), rankId: dto.rankId,
      positionId: dto.positionId || null, organizationUnitId: dto.organizationUnitId || null,
      ...(dto.joinedAt ? { joinedAt: new Date(dto.joinedAt) } : {}), notes: dto.notes?.trim() || null,
    }, include: { user: { select: { id: true, displayName: true, robloxUsername: true } }, rank: true, position: true, organizationUnit: true } });
    await this.audit(actorId, "PERSONNEL_REGISTERED", "PersonnelRecord", created.id, { to: { rank: created.rank?.name ?? null, position: created.position?.title ?? null, office: created.organizationUnit?.name ?? null } });
    return created;
  }

  async update(id: string, dto: UpdatePersonnelDto, actorId: string) {
    const existing = await this.prisma.personnelRecord.findUnique({ where: { id }, include: { rank: true, position: true, organizationUnit: true } });
    if (!existing) throw new NotFoundException("Personnel record not found.");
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
    if (dto.positionId !== undefined || dto.organizationUnitId !== undefined) {
      const positionId = dto.positionId === undefined ? existing.positionId : dto.positionId;
      const unitId = dto.organizationUnitId === undefined ? existing.organizationUnitId : dto.organizationUnitId;
      this.checkOffice(
        positionId ? await this.prisma.position.findUnique({ where: { id: positionId } }) : null,
        unitId ? await this.prisma.organizationUnit.findUnique({ where: { id: unitId } }) : null,
      );
    }
    const updated = await this.prisma.personnelRecord.update({ where: { id }, data: {
      ...(dto.rankId !== undefined ? { rankId: dto.rankId } : {}),
      ...(dto.positionId !== undefined ? { positionId: dto.positionId } : {}),
      ...(dto.organizationUnitId !== undefined ? { organizationUnitId: dto.organizationUnitId } : {}),
      ...(dto.status !== undefined ? { status: dto.status } : {}),
      ...(dto.joinedAt !== undefined ? { joinedAt: new Date(dto.joinedAt) } : {}),
      ...(dto.notes !== undefined ? { notes: dto.notes?.trim() || null } : {}),
    }, include: { user: { select: { id: true, displayName: true, robloxUsername: true } }, rank: true, position: true, organizationUnit: true } });
    // The before and after values are the assignment history.
    await this.audit(actorId, "PERSONNEL_UPDATED", "PersonnelRecord", id, { from: { rank: existing.rank?.name ?? null, position: existing.position?.title ?? null, office: existing.organizationUnit?.name ?? null, status: existing.status ?? null }, to: { rank: updated.rank?.name ?? null, position: updated.position?.title ?? null, office: updated.organizationUnit?.name ?? null, status: updated.status ?? null } });
    return updated;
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
    await this.audit(actorId, "ORGANIZATION_UNIT_CREATED", "OrganizationUnit", unit.id);
    return unit;
  }
  async updateUnit(id: string, dto: import("./dto/personnel.dto").UpdateUnitDto, actorId: string) {
    const existing = await this.prisma.organizationUnit.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException("Department or organizational unit not found.");
    if (dto.parentId === id) throw new ConflictException("A department cannot be its own parent.");
    if (dto.parentId) {
      const parent = await this.prisma.organizationUnit.findUnique({ where: { id: dto.parentId } });
      if (!parent || !parent.isActive) throw new NotFoundException("Active parent department not found.");
    }
    if (dto.headPersonnelId) {
      const head = await this.prisma.personnelRecord.findUnique({ where: { id: dto.headPersonnelId } });
      if (!head || head.organizationUnitId !== id || head.status !== "ACTIVE") throw new ConflictException("Department head must be an active personnel member assigned to this department.");
    }
    const updated = await this.prisma.organizationUnit.update({ where: { id }, data: {
      ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
      ...(dto.description !== undefined ? { description: dto.description?.trim() || null } : {}),
      ...(dto.parentId !== undefined ? { parentId: dto.parentId || null } : {}),
      ...(dto.headPersonnelId !== undefined ? { headPersonnelId: dto.headPersonnelId || null } : {}),
      ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
    }, include: { parent: { select: { id: true, name: true } }, headPersonnel: { select: { id: true, personnelNumber: true, user: { select: { displayName: true, robloxUsername: true } } } } } });
    await this.audit(actorId, "ORGANIZATION_UNIT_UPDATED", "OrganizationUnit", id, { changed: Object.keys(dto).join(", ") });
    return updated;
  }

  async createRank(dto: CreateRankDto, actorId: string) {
    if (!Number.isInteger(Number(dto.level)) || Number(dto.level) < 1) throw new ConflictException("Rank level must be a positive whole number.");
    const code = dto.code.trim().toUpperCase();
    const existing = await this.prisma.rank.findFirst({ where: { OR: [{ code }, { level: Number(dto.level) }] } });
    if (existing) throw new ConflictException("Rank code or rank level already exists.");
    const rank = await this.prisma.rank.create({ data: { code, name: dto.name.trim(), level: Number(dto.level), description: dto.description?.trim() || null } });
    await this.audit(actorId, "RANK_CREATED", "Rank", rank.id);
    return rank;
  }
  async createPosition(dto: CreatePositionDto, actorId: string) {
    const code = dto.code.trim().toUpperCase();
    if (await this.prisma.position.findUnique({ where: { code } })) throw new ConflictException("Position code already exists.");
    const position = await this.prisma.position.create({ data: { code, title: dto.title.trim(), description: dto.description?.trim() || null } });
    await this.audit(actorId, "POSITION_CREATED", "Position", position.id);
    return position;
  }
}
