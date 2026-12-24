import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

type Count = { label: string; count: number };

// Command oversight is counts only: no names, case details or contact data leave this service.
@Injectable()
export class CommandService {
  constructor(private readonly prisma: PrismaService) {}

  async overview(userId: string) {
    const [applications, cadets, personnel, discipline, handoffs, awaitingDecision, announcements, canAudit] = await Promise.all([
      this.prisma.application.groupBy({ by: ["status"], _count: { _all: true } }),
      this.prisma.cadetRecord.groupBy({ by: ["status"], _count: { _all: true } }),
      this.prisma.personnelRecord.groupBy({ by: ["status"], _count: { _all: true } }),
      this.prisma.disciplineCase.groupBy({ by: ["status"], _count: { _all: true } }),
      this.prisma.officeHandoff.groupBy({ by: ["toOffice", "status"], where: { status: { notIn: ["COMPLETED", "CANCELLED"] } }, _count: { _all: true } }),
      this.prisma.disciplineCase.count({ where: { severity: { in: ["MAJOR", "CRITICAL"] }, status: { in: ["FOR_DECISION", "ESCALATED"] } } }),
      this.prisma.announcement.count({ where: { isPublished: true } }),
      this.prisma.userRole.count({ where: { userId, role: { permissions: { some: { permission: { key: "audit.read" } } } } } }),
    ]);
    const counts = (rows: { status: string; _count: { _all: number } }[]): Count[] => rows.map((row) => ({ label: row.status, count: row._count._all }));
    const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const audit = canAudit
      ? (await this.prisma.auditEvent.groupBy({ by: ["action"], where: { createdAt: { gte: since } }, _count: { _all: true } }))
          .map((row) => ({ label: row.action, count: row._count._all })).sort((a, b) => b.count - a.count).slice(0, 15)
      : null;
    return {
      generatedAt: new Date(),
      applications: counts(applications),
      cadets: counts(cadets),
      personnel: counts(personnel),
      discipline: counts(discipline),
      openHandoffs: handoffs.map((row) => ({ label: `${row.toOffice} ${row.status}`, count: row._count._all })),
      awaitingCommandDecision: awaitingDecision,
      publishedAnnouncements: announcements,
      audit,
    };
  }
}
