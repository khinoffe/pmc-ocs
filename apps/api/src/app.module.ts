import { Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { ThrottlerModule } from "@nestjs/throttler";
import { AuthModule } from "./auth/auth.module";
import { ProxyThrottlerGuard } from "./auth/guards/proxy-throttler.guard";
import { HealthModule } from "./health/health.module";
import { PrismaModule } from "./prisma/prisma.module";
import { ApplicationsModule } from "./applications/applications.module";
import { PublicModule } from "./public/public.module";
import { PersonnelModule } from "./personnel/personnel.module";
import { ScreeningModule } from "./screening/screening.module";
import { AcademicsModule } from "./academics/academics.module";
import { GradingModule } from "./grading/grading.module";
import { CadetsModule } from "./cadets/cadets.module";
import { LogisticsModule } from "./logistics/logistics.module";
import { DisciplineModule } from "./discipline/discipline.module";
import { NotificationsModule } from "./notifications/notifications.module";
import { DegreeProgressionModule } from "./degree/degree-progression.module";
import { AttendanceModule } from "./attendance/attendance.module";
import { GraduationModule } from "./graduation/graduation.module";
import { AlumniModule } from "./alumni/alumni.module";
import { SearchModule } from "./search/search.module";
import { EmailModule } from "./email/email.module";
import { HandoffsModule } from "./handoffs/handoffs.module";
import { CommandModule } from "./command/command.module";
import { DashboardsModule } from "./dashboards/dashboards.module";

@Module({
  imports: [
    PrismaModule,
    AuthModule,
    HealthModule,
    ApplicationsModule,
    PublicModule,
    PersonnelModule,
    ScreeningModule,
    AcademicsModule,
    GradingModule,
    CadetsModule,
    LogisticsModule,
    DisciplineModule,
    NotificationsModule,
    DegreeProgressionModule,
    AttendanceModule,
    GraduationModule,
    AlumniModule,
    SearchModule,
    EmailModule,
    HandoffsModule,
    CommandModule,
    DashboardsModule,
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 120 }]),
  ],
  providers: [{ provide: APP_GUARD, useClass: ProxyThrottlerGuard }],
})
export class AppModule {}
