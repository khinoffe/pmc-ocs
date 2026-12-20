import { Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

type ReportType = "recruitment" | "academics" | "discipline" | "logistics" | "departments";

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  async overview() {
    const [applicants, activeCadets, activeStaff, applications, openRecruitmentCycles, activeDisciplineCases, inventory] = await Promise.all([
      this.prisma.application.count(),
      this.prisma.cadetRecord.count({ where: { status: "ACTIVE" } }),
      this.prisma.user.count({ where: { status: "ACTIVE", roles: { some: { role: { key: { not: "OFFICER_CANDIDATE" } } } } } }),
      this.prisma.application.groupBy({ by: ["status"], _count: { _all: true } }),
      this.prisma.recruitmentCycle.count({ where: { status: "OPEN" } }),
      this.prisma.disciplineCase.count({ where: { status: { notIn: ["CLOSED", "DECIDED"] } } }),
      this.prisma.logisticsItem.aggregate({ where: { isActive: true }, _count: { _all: true }, _sum: { quantity: true } }),
    ]);
    return {
      generatedAt: new Date().toISOString(),
      totals: { applicants, activeCadets, activeStaff, openRecruitmentCycles, activeDisciplineCases, inventoryItems: inventory._count._all, inventoryUnits: inventory._sum.quantity ?? 0 },
      applicationStatuses: applications.map((row) => ({ status: row.status, count: row._count._all })),
    };
  }

  async getReport(type: string) {
    switch (type as ReportType) {
      case "recruitment": return this.recruitment();
      case "academics": return this.academics();
      case "discipline": return this.discipline();
      case "logistics": return this.logistics();
      case "departments": return this.departments();
      default: throw new NotFoundException("Report category not found.");
    }
  }

  private async recruitment() {
    const [cycles, statuses, recent] = await Promise.all([
      this.prisma.recruitmentCycle.findMany({ orderBy: { createdAt: "desc" }, take: 20, select: { id: true, title: true, status: true, opensAt: true, closesAt: true, _count: { select: { applications: true } } } }),
      this.prisma.application.groupBy({ by: ["status"], _count: { _all: true } }),
      this.prisma.application.findMany({ orderBy: { submittedAt: "desc" }, take: 50, select: { trackingCode: true, course: true, program: true, status: true, submittedAt: true, recruitmentCycle: { select: { title: true } } } }),
    ]);
    return { cycles, statuses: statuses.map((x) => ({ status: x.status, count: x._count._all })), recent };
  }

  private async academics() {
    const [programs, activeSubjects, grades, activeCadets] = await Promise.all([
      this.prisma.trainingProgram.findMany({ where: { isActive: true }, orderBy: { name: "asc" }, select: { code: true, name: true, _count: { select: { phases: true } } } }),
      this.prisma.academicSubject.count({ where: { isActive: true } }),
      this.prisma.academicGrade.findMany({ select: { score: true, assessment: { select: { maxScore: true } } } }),
      this.prisma.cadetRecord.count({ where: { status: "ACTIVE" } }),
    ]);
    const valid = grades.filter((g) => g.assessment.maxScore > 0);
    const averagePercentage = valid.length ? valid.reduce((sum, g) => sum + (g.score / g.assessment.maxScore) * 100, 0) / valid.length : null;
    return { programs, activeSubjects, activeCadets, gradeEntries: valid.length, averagePercentage: averagePercentage === null ? null : Math.round(averagePercentage * 10) / 10 };
  }

  private async discipline() {
    const [statuses, severities, appeals, recent] = await Promise.all([
      this.prisma.disciplineCase.groupBy({ by: ["status"], _count: { _all: true } }),
      this.prisma.disciplineCase.groupBy({ by: ["severity"], _count: { _all: true } }),
      this.prisma.disciplineAppeal.groupBy({ by: ["status"], _count: { _all: true } }),
      this.prisma.disciplineCase.findMany({ orderBy: { createdAt: "desc" }, take: 50, select: { caseNumber: true, title: true, category: true, severity: true, status: true, createdAt: true } }),
    ]);
    return { statuses: statuses.map((x) => ({ status: x.status, count: x._count._all })), severities: severities.map((x) => ({ severity: x.severity, count: x._count._all })), appeals: appeals.map((x) => ({ status: x.status, count: x._count._all })), recent };
  }

  private async logistics() {
    const [items, movements] = await Promise.all([
      this.prisma.logisticsItem.findMany({ where: { isActive: true }, orderBy: { name: "asc" }, select: { sku: true, name: true, category: true, unit: true, quantity: true, reorderLevel: true, location: true } }),
      this.prisma.logisticsMovement.groupBy({ by: ["type"], _sum: { quantity: true }, _count: { _all: true } }),
    ]);
    const lowStock = items.filter((item) => item.quantity <= item.reorderLevel);
    return { itemCount: items.length, totalUnits: items.reduce((sum, item) => sum + item.quantity, 0), lowStockCount: lowStock.length, lowStock, movements: movements.map((x) => ({ type: x.type, quantity: x._sum.quantity ?? 0, transactions: x._count._all })) };
  }

  private async departments() {
    const units = await this.prisma.organizationUnit.findMany({ where: { isActive: true }, orderBy: { name: "asc" }, select: { code: true, name: true, _count: { select: { personnel: true } } } });
    return { departments: units.map((unit) => ({ code: unit.code, name: unit.name, personnelCount: unit._count.personnel })) };
  }

  async exportRows(type: string): Promise<{ headers: string[]; rows: Array<Array<string | number>> }> {
    const data = await this.getReport(type) as Record<string, unknown>;
    switch (type as ReportType) {
      case "recruitment": return { headers: ["Tracking Code", "Course", "Program", "Status", "Submitted At", "Recruitment Cycle"], rows: (data.recent as Array<{trackingCode:string;course:string;program:string;status:string;submittedAt:Date;recruitmentCycle:{title:string}|null}>).map((x) => [x.trackingCode,x.course,x.program,x.status,x.submittedAt.toISOString(),x.recruitmentCycle?.title ?? ""]) };
      case "academics": return { headers: ["Program Code", "Program", "Phases"], rows: (data.programs as Array<{code:string;name:string;_count:{phases:number}}>).map((x) => [x.code,x.name,x._count.phases]) };
      case "discipline": return { headers: ["Case Number", "Title", "Category", "Severity", "Status", "Created At"], rows: (data.recent as Array<{caseNumber:string;title:string;category:string;severity:string;status:string;createdAt:Date}>).map((x) => [x.caseNumber,x.title,x.category,x.severity,x.status,x.createdAt.toISOString()]) };
      case "logistics": return { headers: ["SKU","Item","Category","Unit","Quantity","Reorder Level","Location"], rows: (data.lowStock as Array<{sku:string;name:string;category:string;unit:string;quantity:number;reorderLevel:number;location:string|null}>).map((x) => [x.sku,x.name,x.category,x.unit,x.quantity,x.reorderLevel,x.location ?? ""]) };
      case "departments": return { headers: ["Department Code","Department","Personnel Count"], rows: (data.departments as Array<{code:string;name:string;personnelCount:number}>).map((x) => [x.code,x.name,x.personnelCount]) };
      default: throw new NotFoundException("Report category not found.");
    }
  }
}
