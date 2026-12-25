import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { randomUUID } from "node:crypto";
import {
  canApproveAppointment,
  canInitiateAppointment,
  getOfficialPosition,
  INSTITUTIONAL_OFFICE_LABELS,
  isOfficialPositionCode,
} from "../auth/security/institutional-rbac";
import {
  isSensitivePersonnelStatusChange,
  mapLifecycleStatusToDbStatus,
  normalizeAppointmentEmail,
  type PersonnelLifecycleStatus,
  type PersonnelStatusChangeEntry,
} from "../auth/security/staff-lifecycle";
import { InstitutionalAccessService } from "../auth/institutional-access.service";
import { PrismaService } from "../prisma/prisma.service";
import {
  CreatePersonnelDto,
  CreatePositionDto,
  CreateRankDto,
  CreateUnitDto,
  UpdatePersonnelDto,
  UpdatePersonnelLifecycleDto,
  UpdateUnitDto,
} from "./dto/personnel.dto";

export interface PersonnelDirectoryQuery {
  q?: string;
  office?: string;
  position?: string;
  appointmentStatus?: string;
  personnelStatus?: string;
  sortBy?: "name" | "personnelNumber" | "office" | "status" | "createdAt" | "lastLogin";
  sortDir?: "asc" | "desc";
  page?: number;
  pageSize?: number;
  envelope?: boolean;
}

@Injectable()
export class PersonnelService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: InstitutionalAccessService,
  ) {}

  private deriveLifecycleStatus(
    dbStatus: string,
    profileStatus?: PersonnelLifecycleStatus,
  ): PersonnelLifecycleStatus {
    if (profileStatus) return profileStatus;
    if (dbStatus === "SUSPENDED") return "SUSPENDED";
    if (dbStatus === "INACTIVE") return "INACTIVE";
    if (dbStatus === "DISCHARGED") return "RESIGNED";
    return "ACTIVE";
  }

  async list(input: string | PersonnelDirectoryQuery = "") {
    const opts: PersonnelDirectoryQuery =
      typeof input === "string" ? { q: input } : input;
    const query = opts.q?.trim().toLowerCase() ?? "";

    const [records, appointments, lifecycleMap] = await Promise.all([
      this.prisma.personnelRecord.findMany({
        orderBy: [{ createdAt: "desc" }],
        take: 300,
        include: {
          user: {
            select: {
              id: true,
              email: true,
              displayName: true,
              robloxUserId: true,
              robloxUsername: true,
              status: true,
              emailVerifiedAt: true,
              lastLoginAt: true,
              cadetRecord: { select: { id: true, cadetNumber: true, status: true } },
              roles: { select: { role: { select: { key: true, name: true } } } },
            },
          },
          rank: true,
          position: true,
          organizationUnit: true,
        },
      }),
      this.access.getAppointmentRecords(),
      this.access.getPersonnelLifecycleMap(),
    ]);

    const enriched = records.map((record) => {
      const profile = lifecycleMap[record.id];
      const lifecycleStatus = this.deriveLifecycleStatus(record.status, profile?.lifecycleStatus);
      const userEmail = record.user.email ? normalizeAppointmentEmail(record.user.email) : "";
      const personAppointments = appointments
        .filter(
          (appt) =>
            appt.targetUserId === record.userId ||
            (userEmail && normalizeAppointmentEmail(appt.recipientEmail) === userEmail),
        )
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      const latestAppointment = personAppointments[0] ?? null;
      const officialPos = record.position?.code ? getOfficialPosition(record.position.code) : null;
      const officeCode = officialPos?.officeCode ?? record.organizationUnit?.code ?? null;

      return {
        ...record,
        lifecycleStatus,
        officialPositionTitle: officialPos?.officialTitle ?? record.position?.title ?? null,
        officeCode,
        officeName:
          officeCode && officeCode in INSTITUTIONAL_OFFICE_LABELS
            ? INSTITUTIONAL_OFFICE_LABELS[officeCode as keyof typeof INSTITUTIONAL_OFFICE_LABELS]
            : record.organizationUnit?.name ?? null,
        appointmentStatus: latestAppointment?.status ?? "ACTIVE",
        activeAppointmentId: profile?.activeAppointmentId ?? latestAppointment?.id ?? null,
        appointedAt: profile?.appointedAt ?? latestAppointment?.createdAt ?? record.joinedAt.toISOString(),
        approvedAt: profile?.approvedAt ?? latestAppointment?.approvedAt ?? null,
        activatedAt: profile?.activatedAt ?? latestAppointment?.activatedAt ?? record.createdAt.toISOString(),
        appointmentCount: personAppointments.length,
        roles: record.user.roles.map((r) => r.role),
      };
    });

    const filtered = enriched.filter((row) => {
      if (opts.office && opts.office !== "ALL" && row.officeCode !== opts.office) return false;
      if (opts.position && opts.position !== "ALL" && row.position?.code !== opts.position) return false;
      if (
        opts.appointmentStatus &&
        opts.appointmentStatus !== "ALL" &&
        row.appointmentStatus !== opts.appointmentStatus
      ) {
        return false;
      }
      if (
        opts.personnelStatus &&
        opts.personnelStatus !== "ALL" &&
        row.lifecycleStatus !== opts.personnelStatus
      ) {
        return false;
      }
      if (query) {
        const haystack = [
          row.personnelNumber,
          row.user.cadetRecord?.cadetNumber ?? "",
          row.user.displayName,
          row.user.email ?? "",
          row.user.robloxUsername ?? "",
          row.officialPositionTitle ?? "",
          row.position?.code ?? "",
          row.officeCode ?? "",
          row.officeName ?? "",
          row.lifecycleStatus,
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(query)) return false;
      }
      return true;
    });

    const sortBy = opts.sortBy ?? "createdAt";
    const sortDir = opts.sortDir === "asc" ? 1 : -1;
    filtered.sort((a, b) => {
      switch (sortBy) {
        case "name":
          return a.user.displayName.localeCompare(b.user.displayName) * sortDir;
        case "personnelNumber":
          return a.personnelNumber.localeCompare(b.personnelNumber) * sortDir;
        case "office":
          return (a.officeCode ?? "").localeCompare(b.officeCode ?? "") * sortDir;
        case "status":
          return a.lifecycleStatus.localeCompare(b.lifecycleStatus) * sortDir;
        case "lastLogin": {
          const aTime = a.user.lastLoginAt ? new Date(a.user.lastLoginAt).getTime() : 0;
          const bTime = b.user.lastLoginAt ? new Date(b.user.lastLoginAt).getTime() : 0;
          return (aTime - bTime) * sortDir;
        }
        case "createdAt":
        default:
          return (new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()) * sortDir;
      }
    });

    if (!opts.envelope) {
      return filtered.slice(0, 100);
    }

    const pageSize = Math.min(Math.max(opts.pageSize ?? 20, 5), 100);
    const page = Math.max(opts.page ?? 1, 1);
    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const safePage = Math.min(page, totalPages);
    const items = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

    const summary = {
      total: enriched.length,
      active: enriched.filter((r) => r.lifecycleStatus === "ACTIVE").length,
      onLeave: enriched.filter((r) => r.lifecycleStatus === "ON_LEAVE").length,
      suspended: enriched.filter((r) => r.lifecycleStatus === "SUSPENDED").length,
      inactiveOrSeparated: enriched.filter((r) =>
        ["INACTIVE", "RESIGNED", "RETIRED", "REVOKED"].includes(r.lifecycleStatus),
      ).length,
    };

    return {
      items,
      total,
      page: safePage,
      pageSize,
      totalPages,
      summary,
    };
  }

  async getProfile(id: string) {
    const record = await this.prisma.personnelRecord.findUnique({
      where: { id },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            displayName: true,
            robloxUserId: true,
            robloxUsername: true,
            status: true,
            emailVerifiedAt: true,
            lastLoginAt: true,
            createdAt: true,
            cadetRecord: { select: { id: true, cadetNumber: true, status: true } },
          },
        },
        rank: true,
        position: true,
        organizationUnit: true,
      },
    });
    if (!record) throw new NotFoundException("Personnel record not found.");

    const [resolvedContext, appointments, lifecycleMap, overrideMap, auditHistory] = await Promise.all([
      this.access.resolveUserContext(record.userId),
      this.access.getAppointmentRecords(),
      this.access.getPersonnelLifecycleMap(),
      this.access.getPermissionOverridesMap(),
      this.prisma.auditEvent.findMany({
        where: {
          OR: [
            { targetType: "PersonnelRecord", targetId: record.id },
            { targetType: "User", targetId: record.userId },
          ],
        },
        orderBy: { createdAt: "desc" },
        take: 60,
        select: { id: true, action: true, actorId: true, targetType: true, targetId: true, metadata: true, createdAt: true },
      }),
    ]);

    const actorIds = [...new Set(auditHistory.flatMap((e) => (e.actorId ? [e.actorId] : [])))];
    const actors = await this.prisma.user.findMany({
      where: { id: { in: actorIds } },
      select: { id: true, displayName: true },
    });
    const actorMap = new Map(actors.map((a) => [a.id, a.displayName]));

    const userEmail = record.user.email ? normalizeAppointmentEmail(record.user.email) : "";
    const appointmentHistory = appointments
      .filter(
        (appt) =>
          appt.targetUserId === record.userId ||
          (userEmail && normalizeAppointmentEmail(appt.recipientEmail) === userEmail),
      )
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const lifecycleProfile = lifecycleMap[record.id];
    const lifecycleStatus = this.deriveLifecycleStatus(record.status, lifecycleProfile?.lifecycleStatus);
    const officialPos = record.position?.code ? getOfficialPosition(record.position.code) : null;
    const officeCode = officialPos?.officeCode ?? record.organizationUnit?.code ?? null;
    const override = overrideMap[record.userId] ?? null;

    return {
      id: record.id,
      personnelNumber: record.personnelNumber,
      dbStatus: record.status,
      lifecycleStatus,
      joinedAt: record.joinedAt,
      createdAt: record.createdAt,
      notes: record.notes,
      user: record.user,
      rank: record.rank,
      position: record.position,
      officialPositionTitle: officialPos?.officialTitle ?? record.position?.title ?? null,
      organizationUnit: record.organizationUnit,
      officeCode,
      officeName:
        officeCode && officeCode in INSTITUTIONAL_OFFICE_LABELS
          ? INSTITUTIONAL_OFFICE_LABELS[officeCode as keyof typeof INSTITUTIONAL_OFFICE_LABELS]
          : record.organizationUnit?.name ?? null,
      dates: {
        appointedAt: lifecycleProfile?.appointedAt ?? appointmentHistory[0]?.createdAt ?? record.joinedAt.toISOString(),
        approvedAt: lifecycleProfile?.approvedAt ?? appointmentHistory[0]?.approvedAt ?? null,
        activatedAt: lifecycleProfile?.activatedAt ?? appointmentHistory[0]?.activatedAt ?? record.createdAt.toISOString(),
        lastLoginAt: record.user.lastLoginAt,
      },
      roles: resolvedContext.roles,
      dashboards: resolvedContext.dashboards,
      permissions: {
        effective: resolvedContext.effectivePermissions,
        grantedOverrides: override?.grantedPermissions ?? [],
        deniedOverrides: override?.deniedPermissions ?? [],
        confidentialDisciplineAccess: override?.confidentialDisciplineAccess ?? null,
        curriculumApprovalAccess: override?.curriculumApprovalAccess ?? null,
        notes: override?.notes ?? null,
      },
      appointmentHistory,
      statusHistory: lifecycleProfile?.statusHistory ?? [],
      auditHistory: auditHistory.map((event) => ({
        id: event.id,
        action: event.action,
        targetType: event.targetType,
        metadata: event.metadata,
        createdAt: event.createdAt,
        actor: event.actorId ? actorMap.get(event.actorId) ?? "Unknown account" : "System",
      })),
    };
  }

  async updateLifecycleStatus(
    id: string,
    dto: UpdatePersonnelLifecycleDto,
    actorId: string,
  ) {
    const [actorContext, existing] = await Promise.all([
      this.access.resolveUserContext(actorId),
      this.prisma.personnelRecord.findUnique({
        where: { id },
        include: {
          user: { select: { id: true, displayName: true, email: true } },
          position: true,
        },
      }),
    ]);

    if (!existing) throw new NotFoundException("Personnel record not found.");

    const canManage =
      actorContext.effectivePermissions.includes("personnel.manage") ||
      canInitiateAppointment(actorContext.subject) ||
      canApproveAppointment(actorContext.subject);
    if (!canManage) {
      throw new ForbiddenException("You do not have permission to manage personnel lifecycle status.");
    }

    if (dto.lifecycleStatus === "REVOKED" && !canApproveAppointment(actorContext.subject)) {
      throw new ForbiddenException(
        "Revoking a staff member's institutional appointment status requires School Commandant (or active OIC) authority.",
      );
    }

    const lifecycleMap = await this.access.getPersonnelLifecycleMap();
    const existingProfile = lifecycleMap[existing.id];
    const previousStatus = this.deriveLifecycleStatus(existing.status, existingProfile?.lifecycleStatus);
    const nextStatus = dto.lifecycleStatus;
    const reason = dto.reason?.trim() ?? "";

    if (isSensitivePersonnelStatusChange(previousStatus, nextStatus) && reason.length < 8) {
      throw new BadRequestException(
        `A documented reason (minimum 8 characters) is required when changing personnel status to ${nextStatus}.`,
      );
    }

    const dbStatus = mapLifecycleStatusToDbStatus(nextStatus);
    const now = new Date();
    const nowIso = now.toISOString();
    const shouldRevokeSessions = ["SUSPENDED", "REVOKED", "RESIGNED", "RETIRED"].includes(nextStatus);

    const [updatedRecord, auditEvent] = await this.prisma.$transaction([
      this.prisma.personnelRecord.update({
        where: { id: existing.id },
        data: { status: dbStatus },
        include: {
          user: { select: { id: true, displayName: true, email: true, status: true } },
          rank: true,
          position: true,
          organizationUnit: true,
        },
      }),
      this.prisma.auditEvent.create({
        data: {
          actorId,
          action: "PERSONNEL_LIFECYCLE_CHANGED",
          targetType: "PersonnelRecord",
          targetId: existing.id,
          metadata: {
            userId: existing.userId,
            previousStatus,
            newStatus: nextStatus,
            dbStatus,
            sessionsRevoked: shouldRevokeSessions,
            reason: reason || null,
          },
        },
      }),
      ...(shouldRevokeSessions
        ? [
            this.prisma.session.updateMany({
              where: { userId: existing.userId, revokedAt: null },
              data: { revokedAt: now },
            }),
          ]
        : []),
    ]);

    const historyEntry: PersonnelStatusChangeEntry = {
      id: randomUUID(),
      personnelId: existing.id,
      userId: existing.userId,
      previousStatus,
      newStatus: nextStatus,
      reason: reason || `Status updated to ${nextStatus}`,
      initiatedByUserId: actorContext.user.id,
      initiatedByName: actorContext.user.displayName,
      approvedByUserId: canApproveAppointment(actorContext.subject) ? actorContext.user.id : null,
      approvedByName: canApproveAppointment(actorContext.subject) ? actorContext.user.displayName : null,
      timestamp: nowIso,
      auditEventId: auditEvent.id,
    };

    const savedProfile = await this.access.savePersonnelLifecycleProfile(
      existing.id,
      {
        personnelId: existing.id,
        userId: existing.userId,
        lifecycleStatus: nextStatus,
        activeAppointmentId: nextStatus === "ACTIVE" ? (existingProfile?.activeAppointmentId ?? null) : null,
        appointedAt: existingProfile?.appointedAt ?? existing.joinedAt.toISOString(),
        approvedAt: existingProfile?.approvedAt ?? null,
        activatedAt: existingProfile?.activatedAt ?? existing.createdAt.toISOString(),
        updatedAt: nowIso,
        statusHistory: [historyEntry, ...(existingProfile?.statusHistory ?? [])].slice(0, 100),
      },
      actorId,
    );

    try {
      await this.prisma.notification.create({
        data: {
          userId: existing.userId,
          type: "SYSTEM_NOTICE",
          title: `Personnel Status Updated: ${nextStatus.replaceAll("_", " ")}`,
          message: `Your personnel lifecycle status was updated from ${previousStatus.replaceAll("_", " ")} to ${nextStatus.replaceAll("_", " ")} by ${actorContext.user.displayName}.${reason ? ` Reason: ${reason}` : ""}`,
          href: "/staff/personnel",
        },
      });
    } catch {
      // Non-fatal
    }

    return {
      ...updatedRecord,
      lifecycleStatus: savedProfile.lifecycleStatus,
      sessionsRevoked: shouldRevokeSessions,
      latestChange: historyEntry,
    };
  }

  private audit(actorId: string, action: string, targetType: string, targetId: string, metadata?: Record<string, string | number | boolean | null | Record<string, string | null>>) {
    return this.prisma.auditEvent.create({ data: { actorId, action, targetType, targetId, ...(metadata ? { metadata } : {}) } });
  }

  async mine(userId: string) {
    const record = await this.prisma.personnelRecord.findUnique({ where: { userId }, select: { id: true, personnelNumber: true, status: true, rank: true, position: true, organizationUnit: { select: { code: true, name: true } } } });
    if (!record) return { record: null };
    const lifecycleMap = await this.access.getPersonnelLifecycleMap();
    const lifecycleStatus = this.deriveLifecycleStatus(record.status, lifecycleMap[record.id]?.lifecycleStatus);
    return { record: { ...record, lifecycleStatus } };
  }

  // Accounts that can still be registered. Applicants and cadets are not employees, so candidate-only accounts are left out.
  accounts(query: string) {
    if (query.length < 2) return Promise.resolve([]);
    return this.prisma.user.findMany({
      where: {
        status: "ACTIVE", personnelRecord: null, roles: { some: { role: { key: { not: "OFFICER_CANDIDATE" } } } },
        OR: [{ displayName: { contains: query, mode: "insensitive" } }, { robloxUsername: { contains: query, mode: "insensitive" } }, { email: { contains: query, mode: "insensitive" } }],
      },
      select: { id: true, displayName: true, robloxUsername: true, email: true }, orderBy: { displayName: "asc" }, take: 20,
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
  async updateUnit(id: string, dto: UpdateUnitDto, actorId: string) {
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
    if (!isOfficialPositionCode(code)) {
      throw new ConflictException("Only the 22 official PMC OCS organizational positions are permitted.");
    }
    if (await this.prisma.position.findUnique({ where: { code } })) throw new ConflictException("Position code already exists.");
    const position = await this.prisma.position.create({ data: { code, title: dto.title.trim(), description: dto.description?.trim() || null } });
    await this.audit(actorId, "POSITION_CREATED", "Position", position.id);
    return position;
  }
}
