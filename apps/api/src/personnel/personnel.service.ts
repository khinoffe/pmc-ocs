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

  async create(dto: CreatePersonnelDto, actorId: string) {
    const [user, rank] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: dto.userId }, include: { roles: { include: { role: { select: { key: true } } } } } }),
      this.prisma.rank.findUnique({ where: { id: dto.rankId } }),
    ]);
    if (!user || user.status !== "ACTIVE") throw new NotFoundException("Active staff account not found.");
    const staffRoleKeys = ["SUPER_ADMIN", "SYSTEM_ADMIN", "OCS_SUPERINTENDENT", "RECRUITMENT_OFFICER", "ADMISSION_OFFICER", "EVALUATOR", "REGISTRAR", "TRAINING_OFFICER", "INSTRUCTOR", "ACADEMIC_OFFICER", "DISCIPLINARY_OFFICER"];
    if (!user.roles.some(({ role }) => staffRoleKeys.includes(role.key))) {
      throw new ConflictException("Only an active staff account with an authorized staff role can be registered as personnel.");
    }
    if (!rank || !rank.isActive) throw new NotFoundException("Active rank not found.");
    const [position, unit, existing] = await Promise.all([
      dto.positionId ? this.prisma.position.findUnique({ where: { id: dto.positionId } }) : Promise.resolve(null),
      dto.organizationUnitId ? this.prisma.organizationUnit.findUnique({ where: { id: dto.organizationUnitId } }) : Promise.resolve(null),
      this.prisma.personnelRecord.findFirst({ where: { OR: [{ userId: dto.userId }, { personnelNumber: dto.personnelNumber.trim() }] } }),
    ]);
    if (dto.positionId && (!position || !position.isActive)) throw new NotFoundException("Active position not found.");
    if (dto.organizationUnitId && (!unit || !unit.isActive)) throw new NotFoundException("Active organizational unit not found.");
    if (existing) throw new ConflictException("This account or personnel number is already registered.");
    return this.prisma.$transaction(async tx => {
      const record = await tx.personnelRecord.create({ data: {
        userId: dto.userId, personnelNumber: dto.personnelNumber.trim(), rankId: dto.rankId,
        positionId: dto.positionId || null, organizationUnitId: dto.organizationUnitId || null,
        ...(dto.joinedAt ? { joinedAt: new Date(dto.joinedAt) } : {}), notes: dto.notes?.trim() || null,
      }, include: { user: { select: { id: true, displayName: true, robloxUsername: true } }, rank: true, position: true, organizationUnit: true } });
      await tx.auditEvent.create({ data: { actorId, action: "PERSONNEL_RECORD_CREATED", targetType: "PersonnelRecord", targetId: record.id, metadata: { userId: dto.userId, personnelNumber: record.personnelNumber } } });
      return record;
    });
  }

  async update(id: string, dto: UpdatePersonnelDto, actorId: string) {
    const existing = await this.prisma.personnelRecord.findUnique({ where: { id } });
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
    return this.prisma.$transaction(async tx => {
      const updated = await tx.personnelRecord.update({ where: { id }, data: {
        ...(dto.rankId !== undefined ? { rankId: dto.rankId } : {}),
        ...(dto.positionId !== undefined ? { positionId: dto.positionId } : {}),
        ...(dto.organizationUnitId !== undefined ? { organizationUnitId: dto.organizationUnitId } : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
        ...(dto.joinedAt !== undefined ? { joinedAt: new Date(dto.joinedAt) } : {}),
        ...(dto.notes !== undefined ? { notes: dto.notes?.trim() || null } : {}),
      }, include: { user: { select: { id: true, displayName: true, robloxUsername: true } }, rank: true, position: true, organizationUnit: true } });
      await tx.auditEvent.create({ data: {
        actorId, action: "PERSONNEL_RECORD_UPDATED", targetType: "PersonnelRecord", targetId: id,
        metadata: { before: { rankId: existing.rankId, positionId: existing.positionId, organizationUnitId: existing.organizationUnitId, status: existing.status },
          after: { rankId: updated.rankId, positionId: updated.positionId, organizationUnitId: updated.organizationUnitId, status: updated.status } },
      } });
      return updated;
    });
  }

  units() { return this.prisma.organizationUnit.findMany({ where: { isActive: true }, orderBy: { name: "asc" }, include: { parent: { select: { id: true, name: true } } } }); }
  ranks() { return this.prisma.rank.findMany({ where: { isActive: true }, orderBy: { level: "asc" } }); }
  positions() { return this.prisma.position.findMany({ where: { isActive: true }, orderBy: { title: "asc" } }); }

  async createUnit(dto: CreateUnitDto) {
    const code = dto.code.trim().toUpperCase();
    if (await this.prisma.organizationUnit.findUnique({ where: { code } })) throw new ConflictException("Organizational unit code already exists.");
    if (dto.parentId) {
      const parent = await this.prisma.organizationUnit.findUnique({ where: { id: dto.parentId } });
      if (!parent || !parent.isActive) throw new NotFoundException("Active parent unit not found.");
    }
    return this.prisma.organizationUnit.create({ data: { code, name: dto.name.trim(), description: dto.description?.trim() || null, parentId: dto.parentId || null } });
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
