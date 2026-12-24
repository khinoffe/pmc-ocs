import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

const attendanceStatuses = ["PRESENT", "ABSENT", "LATE", "EXCUSED"] as const;
const sessionTypes = ["ACADEMIC", "FORMATION", "PARADE", "PHYSICAL_TRAINING", "OTHER"] as const;

type Timing = { startsAt: Date; endsAt?: Date | null; warningMinutes?: number | null; cancelledAt?: Date | null };

// Always judged by the server clock. A session is locked from its end time onwards.
export function sessionStatus(session: Timing, now = new Date()) {
  if (session.cancelledAt) return "CANCELLED";
  const warning = (session.warningMinutes ?? 0) * 60_000;
  if (now < session.startsAt) return session.startsAt.getTime() - now.getTime() <= warning ? "UPCOMING" : "SCHEDULED";
  if (!session.endsAt) return "ONGOING";
  if (now >= session.endsAt) return "LOCKED";
  return session.endsAt.getTime() - now.getTime() <= warning ? "ENDING_SOON" : "ONGOING";
}

@Injectable()
export class AttendanceService {
  constructor(private readonly prisma: PrismaService) {}

  async createSession(dto: { title: string; sessionType: string; startsAt: string; endsAt?: string; warningMinutes?: number; location?: string; notes?: string; entries: { candidateId: string; status: string; remarks?: string }[] }, actorId: string) {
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
          startsAt: new Date(dto.startsAt), endsAt: dto.endsAt ? new Date(dto.endsAt) : null, warningMinutes: dto.warningMinutes ?? null,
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
      ...row, status: sessionStatus(row), serverTime: new Date(), totals: {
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
    return { ...session, status: sessionStatus(session), serverTime: new Date() };
  }

  async extendSession(id: string, endsAtInput: string, reason: string, actorId: string) {
    const session = await this.prisma.attendanceSession.findUnique({ where: { id } });
    if (!session) throw new NotFoundException("Attendance session not found.");
    if (session.cancelledAt) throw new BadRequestException("A cancelled session cannot be extended.");
    const endsAt = new Date(endsAtInput);
    if (endsAt <= new Date() || endsAt <= session.startsAt || (session.endsAt && endsAt <= session.endsAt)) {
      throw new BadRequestException("The new end time must be later than now and the current end time.");
    }
    const updated = await this.prisma.attendanceSession.update({ where: { id }, data: { endsAt } });
    await this.prisma.auditEvent.create({ data: { actorId, action: "ATTENDANCE_SESSION_EXTENDED", targetType: "AttendanceSession", targetId: id, metadata: { from: session.endsAt?.toISOString() ?? null, to: endsAt.toISOString(), reason: reason.trim() } } });
    return updated;
  }

  async cancelSession(id: string, reason: string, actorId: string) {
    const claimed = await this.prisma.attendanceSession.updateMany({ where: { id, cancelledAt: null }, data: { cancelledAt: new Date() } });
    if (claimed.count !== 1) throw new BadRequestException("Session not found or already cancelled.");
    await this.prisma.auditEvent.create({ data: { actorId, action: "ATTENDANCE_SESSION_CANCELLED", targetType: "AttendanceSession", targetId: id, metadata: { reason: reason.trim() } } });
    return { success: true };
  }

  // OTAA staff need names for roll call without access to the OPAA cadet records.
  roster(q: string) {
    return this.prisma.cadetRecord.findMany({
      where: { status: "ACTIVE", ...(q ? { OR: [{ cadetNumber: { contains: q, mode: "insensitive" as const } }, { user: { robloxUsername: { contains: q, mode: "insensitive" as const } } }, { user: { displayName: { contains: q, mode: "insensitive" as const } } }] } : {}) },
      take: 200, orderBy: { cadetNumber: "asc" },
      select: { id: true, cadetNumber: true, status: true, user: { select: { id: true, displayName: true, robloxUsername: true } }, application: { select: { program: true, course: true } } },
    });
  }

  async updateEntry(id: string, status: string, remarks: string | undefined, actorId: string) {
    if (!attendanceStatuses.includes(status as typeof attendanceStatuses[number])) throw new BadRequestException("Unsupported attendance status.");
    const existing = await this.prisma.attendanceEntry.findUnique({ where: { id }, include: { session: true } });
    if (!existing) throw new NotFoundException("Attendance entry not found.");
    const state = existing.session ? sessionStatus(existing.session) : "ONGOING";
    if (state === "LOCKED" || state === "CANCELLED") throw new ForbiddenException("This session is " + state.toLowerCase() + ". Records can no longer be changed.");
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
    const entries = await this.prisma.attendanceEntry.findMany({ where: { candidateId }, include: { session: { select: { title: true, sessionType: true, startsAt: true, endsAt: true, warningMinutes: true, cancelledAt: true, notes: true, location: true } } }, orderBy: { session: { startsAt: "desc" } } });
    return { totals: { sessions: entries.length, present: entries.filter(x => x.status === "PRESENT").length, absent: entries.filter(x => x.status === "ABSENT").length, late: entries.filter(x => x.status === "LATE").length, excused: entries.filter(x => x.status === "EXCUSED").length }, serverTime: new Date(), entries: entries.map(x => x.session ? { ...x, session: { ...x.session, status: sessionStatus(x.session) } } : x) };
  }
}
