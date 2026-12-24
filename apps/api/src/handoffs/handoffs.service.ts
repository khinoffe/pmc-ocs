import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { randomBytes } from "node:crypto";
import { Prisma } from "../generated/prisma";
import { DisciplineService } from "../discipline/discipline.service";
import { NotificationsService } from "../notifications/notifications.service";
import { PrismaService } from "../prisma/prisma.service";
import { CreateHandoffDto, HandoffActionDto } from "./handoffs.dto";
import { allowedActions, HANDOFF_OFFICES, HandoffOffice, LinkedType, membershipPermissions, nextAction, officesOf, OTAA_APPLICATION_STAGES, transition } from "./handoff.rules";

type Row = Prisma.OfficeHandoffGetPayload<object>;

@Injectable()
export class HandoffsService {
  constructor(private readonly prisma: PrismaService, private readonly discipline: DisciplineService, private readonly notifications: NotificationsService) {}

  private async offices(userId: string) {
    const assignments = await this.prisma.userRole.findMany({
      where: { userId },
      select: { role: { select: { permissions: { select: { permission: { select: { key: true } } } } } } },
    });
    const offices = officesOf(new Set(assignments.flatMap((a) => a.role.permissions.map((p) => p.permission.key))));
    if (!offices.length) throw new ForbiddenException("Handoffs are limited to office staff.");
    return offices;
  }

  // High Command oversees every handoff; each office sees what it sent or received.
  private visibleTo(offices: HandoffOffice[]): Prisma.OfficeHandoffWhereInput {
    return offices.includes("COMMAND") ? {} : { OR: [{ fromOffice: { in: offices } }, { toOffice: { in: offices } }] };
  }

  private async names(ids: (string | null)[]) {
    const users = await this.prisma.user.findMany({ where: { id: { in: ids.filter((id): id is string => Boolean(id)) } }, select: { id: true, displayName: true } });
    return new Map(users.map((user) => [user.id, user.displayName]));
  }

  private shape(row: Row, offices: HandoffOffice[], names: Map<string, string>) {
    const { openKey: _openKey, linkedId: _linkedId, createdById, ownerUserId, ...rest } = row;
    return { ...rest, createdBy: names.get(createdById) ?? "Unknown", owner: ownerUserId ? names.get(ownerUserId) ?? "Unknown" : null, actions: allowedActions(row, offices) };
  }

  async list(userId: string) {
    const offices = await this.offices(userId);
    const rows = await this.prisma.officeHandoff.findMany({ where: this.visibleTo(offices), orderBy: { updatedAt: "desc" }, take: 200 });
    const names = await this.names(rows.flatMap((row) => [row.createdById, row.ownerUserId]));
    const counts = await this.prisma.officeHandoff.groupBy({ by: ["toOffice", "status"], where: this.visibleTo(offices), _count: { _all: true } });
    return {
      offices,
      summary: counts.map((item) => ({ toOffice: item.toOffice, status: item.status, count: item._count._all })),
      items: rows.map((row) => this.shape(row, offices, names)),
    };
  }

  async detail(id: string, userId: string) {
    const offices = await this.offices(userId);
    const row = await this.prisma.officeHandoff.findFirst({ where: { id, ...this.visibleTo(offices) }, include: { events: { orderBy: { createdAt: "asc" } } } });
    if (!row) throw new NotFoundException("Handoff not found.");
    const names = await this.names([row.createdById, row.ownerUserId, ...row.events.map((event) => event.actorId)]);
    const { events, ...record } = row;
    return { ...this.shape(record, offices, names), history: events.map((event) => ({ action: event.action, status: event.toStatus, note: event.note, at: event.createdAt, actor: names.get(event.actorId) ?? "Unknown" })) };
  }

  // Resolves a reference the sender typed, and confirms the sender may hand that record on.
  private async linked(type: LinkedType, reference: string, from: HandoffOffice, to: HandoffOffice, userId: string) {
    if (type === "APPLICATION") {
      const record = await this.prisma.application.findUnique({ where: { trackingCode: reference }, select: { id: true, trackingCode: true, status: true } });
      if (!record) throw new NotFoundException("No application has that tracking code.");
      if (to === "OTAA" && !OTAA_APPLICATION_STAGES.includes(record.status)) throw new BadRequestException("This application has not reached the examination stage.");
      return { id: record.id, reference: record.trackingCode };
    }
    if (type === "PERSONNEL") {
      const record = await this.prisma.personnelRecord.findUnique({ where: { personnelNumber: reference }, select: { id: true, personnelNumber: true } });
      if (!record) throw new NotFoundException("No personnel record has that number.");
      return { id: record.id, reference: record.personnelNumber };
    }
    if (from !== "ODPA") throw new ForbiddenException("Only ODPA can refer a disciplinary case.");
    const found = await this.prisma.disciplineCase.findUnique({ where: { caseNumber: reference }, select: { id: true, caseNumber: true, subjectId: true } });
    if (!found || found.subjectId === userId) throw new NotFoundException("No case you may refer has that number.");
    // Throws unless this account may open the case.
    await this.discipline.detail(found.id, userId);
    return { id: found.id, reference: found.caseNumber };
  }

  async create(dto: CreateHandoffDto, userId: string) {
    const offices = await this.offices(userId);
    if (!offices.includes(dto.fromOffice)) throw new ForbiddenException("You can only send for your own office.");
    if (dto.fromOffice === dto.toOffice) throw new BadRequestException("Choose a different receiving office.");
    const target = await this.linked(dto.linkedType, dto.linkedReference.trim(), dto.fromOffice, dto.toOffice, userId);
    const openKey = `${dto.toOffice}:${dto.linkedType}:${target.id}`;
    const reference = `HO-${new Date().getUTCFullYear()}-${randomBytes(4).toString("hex").toUpperCase()}`;
    try {
      const row = await this.prisma.officeHandoff.create({ data: {
        reference, openKey, fromOffice: dto.fromOffice, toOffice: dto.toOffice, linkedType: dto.linkedType,
        linkedId: target.id, linkedReference: target.reference, summary: dto.summary.trim(),
        nextAction: nextAction("SUBMITTED", dto.fromOffice, dto.toOffice), createdById: userId,
        events: { create: { actorId: userId, action: "submit", toStatus: "SUBMITTED" } },
      } });
      await this.audit(userId, "handoff.submit", row);
      await this.tellOffice(row, userId);
      return this.detail(row.id, userId);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new ConflictException("That office already has an open handoff for this record.");
      }
      throw error;
    }
  }

  async act(id: string, dto: HandoffActionDto, userId: string) {
    const offices = await this.offices(userId);
    const row = await this.prisma.officeHandoff.findFirst({ where: { id, ...this.visibleTo(offices) } });
    if (!row) throw new NotFoundException("Handoff not found.");
    if (!allowedActions(row, offices).includes(dto.action)) throw new ForbiddenException("That step is not available to your office at this status.");
    const rule = transition(dto.action);
    const note = dto.note?.trim();
    if (rule.needsNote && !note) throw new BadRequestException("Add a short note for this step.");
    const closed = rule.to === "COMPLETED" || rule.to === "CANCELLED";
    await this.prisma.$transaction(async (tx) => {
      const changed = await tx.officeHandoff.updateMany({ where: { id, status: row.status }, data: {
        status: rule.to,
        nextAction: nextAction(rule.to, row.fromOffice, row.toOffice),
        ownerUserId: rule.to === "RETURNED" ? row.createdById : rule.to === "SUBMITTED" ? null : rule.side === "to" ? userId : row.ownerUserId,
        ...(closed ? { openKey: null } : {}),
      } });
      if (!changed.count) throw new ConflictException("Someone else updated this handoff. Reload and try again.");
      await tx.officeHandoffEvent.create({ data: { handoffId: id, actorId: userId, action: dto.action, fromStatus: row.status, toStatus: rule.to, note: note || null } });
    });
    await this.audit(userId, `handoff.${dto.action}`, row);
    if (dto.action === "resubmit") await this.tellOffice(row, userId);
    else if (rule.to === "RETURNED" || rule.to === "COMPLETED") await this.tell(row.createdById, row, `${row.reference} was ${rule.to.toLowerCase()} by ${row.toOffice}.`, userId);
    return this.detail(id, userId);
  }

  private audit(actorId: string, action: string, row: Row) {
    return this.prisma.auditEvent.create({ data: { actorId, action, entityType: "OfficeHandoff", entityId: row.id, metadata: { reference: row.reference, from: row.fromOffice, to: row.toOffice } } });
  }

  // Notices name only the reference; details stay behind the permission check.
  private async tell(recipient: string, row: Row, message: string, actorId: string) {
    if (recipient === actorId) return;
    // A failed notice must not undo or hide a saved handoff.
    await this.notifications.notify({ userId: recipient, type: "APPROVAL_REQUIRED", title: "Office handoff", message, href: "/staff/handoffs" }).catch(() => undefined);
  }

  private async tellOffice(row: Row, actorId: string) {
    if (!HANDOFF_OFFICES.includes(row.toOffice as HandoffOffice)) return;
    const members = await this.prisma.userRole.findMany({
      where: { user: { status: "ACTIVE" }, role: { permissions: { some: { permission: { key: { in: membershipPermissions(row.toOffice as HandoffOffice) } } } } } },
      select: { userId: true }, distinct: ["userId"], take: 50,
    });
    for (const member of members) await this.tell(member.userId, row, `${row.reference} from ${row.fromOffice} is waiting for ${row.toOffice}.`, actorId);
  }
}
