import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { CreatePersonnelDto, CreateUnitDto, CreateRankDto, CreatePositionDto, UpdatePersonnelDto } from "./dto/personnel.dto";

@Injectable()
export class PersonnelService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query = "") {
    return this.prisma.personnelRecord.findMany({
      where: query ? { OR: [
        { personnelNumber: { contains: query, mode: "insensitive" } },
        { user: { displayName: { contains: query, mode: "insensitive" } } },
        { user: { robloxUsername: { contains: query, mode: "insensitive" } } },
      ] } : undefined,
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
    const existing = await this.prisma.personnelRecord.findFirst({ where: { OR: [{ userId: dto.userId }, { personnelNumber: dto.personnelNumber }] } });
    if (existing) throw new ConflictException("This account or personnel number is already registered.");
    return this.prisma.personnelRecord.create({ data: {
      userId: dto.userId, personnelNumber: dto.personnelNumber.trim(), rankId: dto.rankId,
      positionId: dto.positionId || null, organizationUnitId: dto.organizationUnitId || null,
      joinedAt: dto.joinedAt ? new Date(dto.joinedAt) : undefined, notes: dto.notes?.trim() || null,
    }, include: { user: { select: { id: true, displayName: true, robloxUsername: true } }, rank: true, position: true, organizationUnit: true } });
  }

  async update(id: string, dto: UpdatePersonnelDto) {
    const existing = await this.prisma.personnelRecord.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException("Personnel record not found.");
    if (dto.rankId) {
      const rank = await this.prisma.rank.findUnique({ where: { id: dto.rankId } });
      if (!rank || !rank.isActive) throw new NotFoundException("Active rank not found.");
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

  units() { return this.prisma.organizationUnit.findMany({ where: { isActive: true }, orderBy: { name: "asc" }, include: { parent: { select: { id: true, name: true } } } }); }
  ranks() { return this.prisma.rank.findMany({ where: { isActive: true }, orderBy: { level: "asc" } }); }
  positions() { return this.prisma.position.findMany({ where: { isActive: true }, orderBy: { title: "asc" } }); }

  async createUnit(dto: CreateUnitDto) {
    if (dto.parentId && !(await this.prisma.organizationUnit.findUnique({ where: { id: dto.parentId } }))) throw new NotFoundException("Parent unit not found.");
    return this.prisma.organizationUnit.create({ data: { code: dto.code.trim().toUpperCase(), name: dto.name.trim(), description: dto.description?.trim(), parentId: dto.parentId || null } });
  }
  async createRank(dto: CreateRankDto) {
    if (!Number.isInteger(Number(dto.level)) || Number(dto.level) < 1) throw new ConflictException("Rank level must be a positive whole number.");
    return this.prisma.rank.create({ data: { code: dto.code.trim().toUpperCase(), name: dto.name.trim(), level: Number(dto.level), description: dto.description?.trim() } });
  }
  createPosition(dto: CreatePositionDto) {
    return this.prisma.position.create({ data: { code: dto.code.trim().toUpperCase(), title: dto.title.trim(), description: dto.description?.trim() } });
  }
}
