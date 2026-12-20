import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

const attendanceStatuses = ["PRESENT", "ABSENT", "LATE", "EXCUSED"] as const;
const sessionTypes = ["ACADEMIC", "FORMATION", "PARADE", "PHYSICAL_TRAINING", "OTHER"] as const;

@Injectable()
export class AttendanceService {
  constructor(private readonly prisma: PrismaService) {}

  async createSession(dto: { title: string; sessionType: string; startsAt: string; endsAt?: string; location?: string; notes?: string; entries: { candidateId: string; status: string; remarks?: string }[] }, actorId: string) {
    if (!sessionTypes.includes(dto.sessionType as typeof sessionTypes[number])) throw new BadRequestException("Unsupported session type.");
    if (dto.endsAt && new Date(dto.endsAt) < new Date(dto.startsAt)) throw new BadRequestException("Session end cannot be before its start.");
    if (!dto.entries?.length || dto.entries.length > 500) throw new BadRequestException("Add between 1 and 500 candidate attendance entries.");
    if (new Set(dto.entries.map(x => x.candidateId)).size !== dto.entries.length) throw new BadRequestException("A candidate can only be listed once per session.");
    for (const entry of dto.entries) if (!attendanceStatuses.includes(entry.status as typeof attendanceStatuses[number])) throw new BadRequestException("An attendance status is invalid.");
    const candidates = await this.prisma.user.findMany({
      where: { id: { in: dto.entries.map(x => x.candidateId) }, roles: { some: { role: { key: "OFFICER_CANDIDATE" } } } },
      select: { id: true },
    });
    if (candidates.length !== dto.entries.length) throw new BadRequestException("Every attendance entry must belong to a registered Officer Candidate.");
    const session = await this.prisma.$transaction(async tx => {
      const created = await tx.attendanceSession.create({
        data: {
          title: dto.title.trim(), sessionType: dto.sessionType as typeof sessionTypes[number],
          startsAt: new Date(dto.startsAt), endsAt: dto.endsAt ? new Date(dto.endsAt) : null,
          location: dto.location?.trim() || null, notes: dto.notes?.trim() || null, createdById: actorId,
          entries: { create: dto.entries.map(entry => ({ candidateId: entry.candidateId, status: entry.status as typeof attendanceStatuses[number], remarks: entry.remarks?.trim() || null, recordedById: actorId })) },
        },
        include: { _count: { select: { entries: true } } },
      });
      await tx.auditEvent.create({ data: { actorId, action: "ATTENDANCE_SESSION_CREATED", targetType: "AttendanceSession", targetId: created.id, metadata: { sessionType: created.sessionType, entries: dto.entries.length } } });
      return created;
    });
    return session;
  }

  async sessions(from?: string, to?: string) {
    const startsAt: { gte?: Date; lte?: Date } = {};
    if (from) startsAt.gte = new Date(from);
    if (to) startsAt.lte = new Date(to);
    return this.prisma.attendanceSession.findMany({
      where: Object.keys(startsAt).length ? { startsAt } : {},
      include: { _count: { select: { entries: true } }, entries: { select: { status: true } } },
      orderBy: { startsAt: "desc" }, take: 100,
    }).then(rows => rows.map(({ entries, ...row }) => ({
      ...row, totals: {
        present: entries.filter(x => x.status === "PRESENT").length,
        absent: entries.filter(x => x.status === "ABSENT").length,
        late: entries.filter(x => x.status === "LATE").length,
        excused: entries.filter(x => x.status === "EXCUSED").length,
      },
    })));
  }

  async session(id: string) {
    const session = await this.prisma.attendanceSession.findUnique({
      where: { id },
      include: { entries: { include: { candidate: { select: { id: true, displayName: true, robloxUsername: true, cadetRecord: { select: { cadetNumber: true } } } } }, orderBy: { candidate: { displayName: "asc" } } } },
    });
    if (!session) throw new NotFoundException("Attendance session not found.");
    return session;
  }

  async updateEntry(id: string, status: string, remarks: string | undefined, actorId: string) {
    if (!attendanceStatuses.includes(status as typeof attendanceStatuses[number])) throw new BadRequestException("Unsupported attendance status.");
    const existing = await this.prisma.attendanceEntry.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException("Attendance entry not found.");
    const updated = await this.prisma.attendanceEntry.update({ where: { id }, data: { status: status as typeof attendanceStatuses[number], remarks: remarks?.trim() || null, recordedById: actorId, recordedAt: new Date() } });
    await this.prisma.auditEvent.create({ data: { actorId, action: "ATTENDANCE_ENTRY_UPDATED", targetType: "AttendanceEntry", targetId: id, metadata: { from: existing.status, to: status, remarks: remarks?.trim() || null } } });
    return updated;
  }

  async addPerformance(dto: { candidateId: string; category: string; rating: number; notes: string }, actorId: string) {
    const candidate = await this.prisma.user.findFirst({ where: { id: dto.candidateId, roles: { some: { role: { key: "OFFICER_CANDIDATE" } } } }, select: { id: true } });
    if (!candidate) throw new NotFoundException("Officer Candidate account not found.");
    const record = await this.prisma.cadetPerformanceRecord.create({ data: { candidateId: dto.candidateId, category: dto.category.trim(), rating: dto.rating, notes: dto.notes.trim(), recordedById: actorId } });
    await this.prisma.auditEvent.create({ data: { actorId, action: "CADET_PERFORMANCE_RECORDED", targetType: "CadetPerformanceRecord", targetId: record.id, metadata: { candidateId: dto.candidateId, category: dto.category, rating: dto.rating } } });
    return record;
  }

  async performance(candidateId: string) {
    const candidate = await this.prisma.user.findFirst({ where: { id: candidateId, roles: { some: { role: { key: "OFFICER_CANDIDATE" } } } }, select: { id: true } });
    if (!candidate) throw new NotFoundException("Officer Candidate account not found.");
    return this.prisma.cadetPerformanceRecord.findMany({ where: { candidateId }, orderBy: { recordedAt: "desc" }, include: { recordedBy: { select: { displayName: true } } } });
  }

  async myAttendance(candidateId: string) {
    const candidate = await this.prisma.user.findFirst({ where: { id: candidateId, roles: { some: { role: { key: "OFFICER_CANDIDATE" } } } }, select: { id: true } });
    if (!candidate) throw new NotFoundException("Officer Candidate account not found.");
    const entries = await this.prisma.attendanceEntry.findMany({ where: { candidateId }, include: { session: { select: { title: true, sessionType: true, startsAt: true, location: true } } }, orderBy: { session: { startsAt: "desc" } } });
    return { totals: { sessions: entries.length, present: entries.filter(x => x.status === "PRESENT").length, absent: entries.filter(x => x.status === "ABSENT").length, late: entries.filter(x => x.status === "LATE").length, excused: entries.filter(x => x.status === "EXCUSED").length }, entries };
  }
}
