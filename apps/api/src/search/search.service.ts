import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

export type Hit = { title: string; detail: string; href: string };
const PAGE = 10;

@Injectable()
export class SearchService {
  constructor(private readonly prisma: PrismaService) {}

  // Each section runs only when a staff role grants the permission for that record type.
  private async permissions(userId: string): Promise<Set<string>> {
    const rows = await this.prisma.userRole.findMany({
      where: { userId, role: { key: { not: "OFFICER_CANDIDATE" } } },
      select: { role: { select: { permissions: { select: { permission: { select: { key: true } } } } } } },
    });
    return new Set(rows.flatMap((row) => row.role.permissions.map((grant) => grant.permission.key)));
  }

  async search(userId: string, q: string, page: number) {
    const granted = await this.permissions(userId);
    const like = { contains: q, mode: "insensitive" as const };
    const person = { OR: [{ displayName: like }, { robloxUsername: like }, { email: like }] };
    const paging = { take: PAGE + 1, skip: (page - 1) * PAGE };
    const sections: { label: string; hits: Hit[]; hasMore: boolean }[] = [];
    const add = (label: string, hits: Hit[]) => { if (hits.length) sections.push({ label, hits: hits.slice(0, PAGE), hasMore: hits.length > PAGE }); };
    const words = (value: string) => value.replaceAll("_", " ");

    if (granted.has("applications.read")) {
      const rows = await this.prisma.application.findMany({ ...paging, orderBy: { submittedAt: "desc" }, where: { OR: [{ trackingCode: like }, { program: like }, { course: like }, { applicant: person }] }, include: { applicant: { select: { displayName: true } } } });
      add("Applications", rows.map((r) => ({ title: r.applicant.displayName, detail: `${r.trackingCode} · ${r.program} · ${words(r.status)}`, href: "/staff/applications" })));
    }
    if (granted.has("registration.manage")) {
      const rows = await this.prisma.degreeApplication.findMany({ ...paging, orderBy: { createdAt: "desc" }, where: { OR: [{ applicationNumber: like }, { targetProgram: { code: like } }, { applicant: person }] }, include: { applicant: { select: { displayName: true } }, targetProgram: { select: { code: true } } } });
      add("Degree applications", rows.map((r) => ({ title: r.applicant.displayName, detail: `${r.applicationNumber} · ${r.targetProgram.code} · ${words(r.status)}`, href: "/staff/degree-applications" })));
    }
    if (granted.has("cadets.read")) {
      const rows = await this.prisma.cadetRecord.findMany({ ...paging, orderBy: { cadetNumber: "asc" }, where: { OR: [{ cadetNumber: like }, { user: person }] }, include: { user: { select: { displayName: true } } } });
      add("Cadets", rows.map((r) => ({ title: r.user.displayName, detail: `${r.cadetNumber} · ${words(r.status)}`, href: "/staff/cadets" })));
    }
    if (granted.has("personnel.read")) {
      const rows = await this.prisma.personnelRecord.findMany({ ...paging, orderBy: { personnelNumber: "asc" }, where: { OR: [{ personnelNumber: like }, { user: person }, { rank: { OR: [{ name: like }, { code: like }] } }, { position: { OR: [{ title: like }, { officialTitle: like }] } }, { organizationUnit: { OR: [{ name: like }, { code: like }] } }] }, include: { user: { select: { displayName: true } }, rank: true, position: true, organizationUnit: true } });
      add("Personnel", rows.map((r) => ({ title: `${r.rank.code} ${r.user.displayName}`, detail: [r.personnelNumber, r.position?.officialTitle ?? r.position?.title, r.organizationUnit?.code].filter(Boolean).join(" · "), href: "/staff/personnel" })));
    }
    if (granted.has("accounts.read")) {
      const rows = await this.prisma.user.findMany({ ...paging, orderBy: { displayName: "asc" }, where: person, select: { displayName: true, email: true, status: true } });
      add("Accounts", rows.map((r) => ({ title: r.displayName, detail: `${r.email ?? "No email"} · ${words(r.status)}`, href: "/staff/personnel" })));
    }
    if (granted.has("grades.read")) {
      const rows = await this.prisma.academicEnrollment.findMany({ ...paging, orderBy: { startedAt: "desc" }, where: { OR: [{ enrollmentNumber: like }, { program: { code: like } }, { student: person }] }, include: { student: { select: { displayName: true } }, program: { select: { code: true } } } });
      add("Enrollments", rows.map((r) => ({ title: r.student.displayName, detail: `${r.enrollmentNumber} · ${r.program.code}`, href: "/staff/degree-transcripts" })));
    }
    if (granted.has("training.manage")) {
      const rows = await this.prisma.academicSubject.findMany({ ...paging, orderBy: { code: "asc" }, where: { OR: [{ code: like }, { title: like }] }, include: { phase: { include: { program: { select: { code: true } } } } } });
      add("Assigned subjects", rows.map((r) => ({ title: r.title, detail: `${r.code} · ${r.phase.program.code} ${r.phase.name}`, href: "/staff/academics" })));
    }
    return { sections, page };
  }
}
