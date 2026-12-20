import { Controller, Get, Res, UseGuards } from "@nestjs/common";
import type { Response } from "express";
import { RequirePermissions } from "../auth/decorators/require-permissions.decorator";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { PermissionGuard } from "../auth/guards/permission.guard";
import { ReportsService } from "./reports.service";

@Controller("reports")
@UseGuards(JwtAuthGuard, PermissionGuard)
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get("overview") @RequirePermissions("reports.read")
  overview() { return this.reports.overview(); }

  @Get("recruitment") @RequirePermissions("reports.recruitment.read")
  recruitment() { return this.reports.getReport("recruitment"); }

  @Get("academics") @RequirePermissions("reports.academics.read")
  academics() { return this.reports.getReport("academics"); }

  @Get("discipline") @RequirePermissions("reports.discipline.read")
  discipline() { return this.reports.getReport("discipline"); }

  @Get("logistics") @RequirePermissions("reports.logistics.read")
  logistics() { return this.reports.getReport("logistics"); }

  @Get("departments") @RequirePermissions("reports.personnel.read")
  departments() { return this.reports.getReport("departments"); }

  @Get("recruitment/export.csv") @RequirePermissions("reports.recruitment.read")
  recruitmentCsv(@Res() res: Response) { return this.sendCsv("recruitment", res); }

  @Get("academics/export.csv") @RequirePermissions("reports.academics.read")
  academicsCsv(@Res() res: Response) { return this.sendCsv("academics", res); }

  @Get("discipline/export.csv") @RequirePermissions("reports.discipline.read")
  disciplineCsv(@Res() res: Response) { return this.sendCsv("discipline", res); }

  @Get("logistics/export.csv") @RequirePermissions("reports.logistics.read")
  logisticsCsv(@Res() res: Response) { return this.sendCsv("logistics", res); }

  @Get("departments/export.csv") @RequirePermissions("reports.personnel.read")
  departmentsCsv(@Res() res: Response) { return this.sendCsv("departments", res); }

  private async sendCsv(type: string, response: Response) {
    const report = await this.reports.exportRows(type);
    const escape = (value: string | number) => {
      const raw = String(value);
      const safe = typeof value === "string" && /^[\t\r\n ]*[=+\-@]/.test(raw) ? "'" + raw : raw;
      return /[",\n\r]/.test(safe) ? '"' + safe.replace(/"/g, '""') + '"' : safe;
    };
    const csv = [report.headers, ...report.rows].map((row) => row.map(escape).join(",")).join("\r\n");
    response.setHeader("Content-Type", "text/csv; charset=utf-8");
    response.setHeader("Content-Disposition", `attachment; filename="pmc-ocs-${type}-report.csv"`);
    response.send("\uFEFF" + csv);
  }
}
