import { Injectable, UnauthorizedException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import {
  getOfficialPosition,
  GOVERNANCE_SETTING_KEYS,
  isActingOic,
  parseCommandDirectives,
  parseOicDelegation,
  parsePermissionOverridesMap,
  parseStaffAppointments,
  resolveAuthorizedDashboards,
  resolveDefaultDashboard,
  resolveEffectivePermissions,
  type AuthorizationSubject,
  type CommandDirective,
  type DashboardId,
  type InstitutionalOfficeCode,
  type InstitutionalPositionSummary,
  type OicDelegation,
  type StaffAppointmentRequest,
  type UserPermissionOverride,
} from "./security/institutional-rbac";
import {
  isPersonnelRestrictedStatus,
  parsePersonnelLifecycleMap,
  parseStaffAppointmentRecords,
  PERSONNEL_LIFECYCLE_SETTING_KEY,
  type PersonnelLifecycleProfile,
  type PersonnelLifecycleStatus,
  type StaffAppointmentRecord,
} from "./security/staff-lifecycle";
import {
  ADMISSIONS_PROCESSING_SETTING_KEY,
  parseAdmissionsProcessingMap,
  type AdmissionProcessingRecord,
} from "../applications/admissions-engine";

export interface ResolvedInstitutionalContext {
  subject: AuthorizationSubject;
  effectivePermissions: string[];
  deniedPermissions: string[];
  dashboards: DashboardId[];
  defaultDashboard: DashboardId | null;
  position: InstitutionalPositionSummary | null;
  officeCode: InstitutionalOfficeCode | null;
  personnelStatus: PersonnelLifecycleStatus | null;
  oicDelegation: OicDelegation | null;
  isActingOic: boolean;
  isCadet: boolean;
  isApplicant: boolean;
  isGraduate: boolean;
  applicantStage: string | null;
  unreadNotifications: number;
  roles: { key: string; name: string }[];
  user: {
    id: string;
    displayName: string;
    email: string;
    robloxUserId: string | null;
    robloxUsername: string | null;
    status: string;
  };
}

@Injectable()
export class InstitutionalAccessService {
  constructor(private readonly prisma: PrismaService) {}

  async getOicDelegation(): Promise<OicDelegation | null> {
    const setting = await this.prisma.platformSetting.findUnique({
      where: { key: GOVERNANCE_SETTING_KEYS.OIC_DELEGATION },
    });
    return parseOicDelegation(setting?.value);
  }

  async saveOicDelegation(delegation: OicDelegation | null, actorId: string): Promise<OicDelegation | null> {
    await this.prisma.platformSetting.upsert({
      where: { key: GOVERNANCE_SETTING_KEYS.OIC_DELEGATION },
      update: { value: delegation as never, updatedById: actorId },
      create: {
        key: GOVERNANCE_SETTING_KEYS.OIC_DELEGATION,
        value: delegation as never,
        updatedById: actorId,
      },
    });
    return delegation;
  }

  async getPermissionOverridesMap(): Promise<Record<string, UserPermissionOverride>> {
    const setting = await this.prisma.platformSetting.findUnique({
      where: { key: GOVERNANCE_SETTING_KEYS.PERMISSION_OVERRIDES },
    });
    return parsePermissionOverridesMap(setting?.value);
  }

  async savePermissionOverride(
    userId: string,
    override: UserPermissionOverride,
    actorId: string,
  ): Promise<UserPermissionOverride> {
    const current = await this.getPermissionOverridesMap();
    const next: Record<string, UserPermissionOverride> = {
      ...current,
      [userId]: {
        ...override,
        userId,
        updatedByUserId: actorId,
        updatedAt: new Date().toISOString(),
      },
    };
    await this.prisma.platformSetting.upsert({
      where: { key: GOVERNANCE_SETTING_KEYS.PERMISSION_OVERRIDES },
      update: { value: next as never, updatedById: actorId },
      create: {
        key: GOVERNANCE_SETTING_KEYS.PERMISSION_OVERRIDES,
        value: next as never,
        updatedById: actorId,
      },
    });
    return next[userId]!;
  }

  async getCommandDirectives(): Promise<CommandDirective[]> {
    const setting = await this.prisma.platformSetting.findUnique({
      where: { key: GOVERNANCE_SETTING_KEYS.COMMAND_DIRECTIVES },
    });
    return parseCommandDirectives(setting?.value);
  }

  async saveCommandDirectives(directives: CommandDirective[], actorId: string): Promise<CommandDirective[]> {
    await this.prisma.platformSetting.upsert({
      where: { key: GOVERNANCE_SETTING_KEYS.COMMAND_DIRECTIVES },
      update: { value: directives as never, updatedById: actorId },
      create: {
        key: GOVERNANCE_SETTING_KEYS.COMMAND_DIRECTIVES,
        value: directives as never,
        updatedById: actorId,
      },
    });
    return directives;
  }

  async getStaffAppointments(): Promise<StaffAppointmentRequest[]> {
    const setting = await this.prisma.platformSetting.findUnique({
      where: { key: GOVERNANCE_SETTING_KEYS.STAFF_APPOINTMENTS },
    });
    return parseStaffAppointments(setting?.value);
  }

  async saveStaffAppointments(
    appointments: StaffAppointmentRequest[],
    actorId: string,
  ): Promise<StaffAppointmentRequest[]> {
    await this.prisma.platformSetting.upsert({
      where: { key: GOVERNANCE_SETTING_KEYS.STAFF_APPOINTMENTS },
      update: { value: appointments as never, updatedById: actorId },
      create: {
        key: GOVERNANCE_SETTING_KEYS.STAFF_APPOINTMENTS,
        value: appointments as never,
        updatedById: actorId,
      },
    });
    return appointments;
  }

  async getAppointmentRecords(): Promise<StaffAppointmentRecord[]> {
    const setting = await this.prisma.platformSetting.findUnique({
      where: { key: GOVERNANCE_SETTING_KEYS.STAFF_APPOINTMENTS },
    });
    return parseStaffAppointmentRecords(setting?.value);
  }

  async saveAppointmentRecords(
    appointments: StaffAppointmentRecord[],
    actorId?: string | null,
  ): Promise<StaffAppointmentRecord[]> {
    await this.prisma.platformSetting.upsert({
      where: { key: GOVERNANCE_SETTING_KEYS.STAFF_APPOINTMENTS },
      update: { value: appointments as never, ...(actorId ? { updatedById: actorId } : {}) },
      create: {
        key: GOVERNANCE_SETTING_KEYS.STAFF_APPOINTMENTS,
        value: appointments as never,
        ...(actorId ? { updatedById: actorId } : {}),
      },
    });
    return appointments;
  }

  async getPersonnelLifecycleMap(): Promise<Record<string, PersonnelLifecycleProfile>> {
    const setting = await this.prisma.platformSetting.findUnique({
      where: { key: PERSONNEL_LIFECYCLE_SETTING_KEY },
    });
    return parsePersonnelLifecycleMap(setting?.value);
  }

  async savePersonnelLifecycleProfile(
    profile: PersonnelLifecycleProfile,
    actorId?: string | null,
  ): Promise<PersonnelLifecycleProfile> {
    const current = await this.getPersonnelLifecycleMap();
    const next: Record<string, PersonnelLifecycleProfile> = {
      ...current,
      [profile.personnelId]: profile,
    };
    await this.prisma.platformSetting.upsert({
      where: { key: PERSONNEL_LIFECYCLE_SETTING_KEY },
      update: { value: next as never, ...(actorId ? { updatedById: actorId } : {}) },
      create: {
        key: PERSONNEL_LIFECYCLE_SETTING_KEY,
        value: next as never,
        ...(actorId ? { updatedById: actorId } : {}),
      },
    });
    return profile;
  }

  async getAdmissionsProcessingMap(): Promise<Record<string, AdmissionProcessingRecord>> {
    const setting = await this.prisma.platformSetting.findUnique({
      where: { key: ADMISSIONS_PROCESSING_SETTING_KEY },
    });
    return parseAdmissionsProcessingMap(setting?.value);
  }

  async saveAdmissionProcessingRecord(
    record: AdmissionProcessingRecord,
  ): Promise<AdmissionProcessingRecord> {
    const current = await this.getAdmissionsProcessingMap();
    const stamped: AdmissionProcessingRecord = {
      ...record,
      updatedAt: new Date().toISOString(),
    };
    const next: Record<string, AdmissionProcessingRecord> = {
      ...current,
      [record.applicationId]: stamped,
    };
    await this.prisma.platformSetting.upsert({
      where: { key: ADMISSIONS_PROCESSING_SETTING_KEY },
      update: { value: next as never },
      create: {
        key: ADMISSIONS_PROCESSING_SETTING_KEY,
        value: next as never,
        description: "Phase 6 OPAA applicant verification, endorsement, and Command approval metadata.",
      },
    });
    return stamped;
  }

  async resolveUserContext(userId: string): Promise<ResolvedInstitutionalContext> {
    const [user, oicDelegation, overridesMap, lifecycleMap, unreadNotifications] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          displayName: true,
          email: true,
          robloxUserId: true,
          robloxUsername: true,
          status: true,
          roles: {
            select: {
              role: {
                select: {
                  key: true,
                  name: true,
                  permissions: { select: { permission: { select: { key: true } } } },
                },
              },
            },
          },
          personnelRecord: {
            select: {
              id: true,
              status: true,
              position: { select: { code: true, title: true, officialTitle: true, officeCode: true, classification: true } },
              organizationUnit: { select: { code: true, name: true } },
            },
          },
          cadetRecord: {
            select: {
              id: true,
              status: true,
              graduationRecord: { select: { status: true } },
            },
          },
          applications: {
            orderBy: { createdAt: "desc" },
            take: 1,
            select: { status: true },
          },
        },
      }),
      this.getOicDelegation(),
      this.getPermissionOverridesMap(),
      this.getPersonnelLifecycleMap(),
      this.prisma.notification.count({ where: { userId, readAt: null } }),
    ]);

    if (!user || user.status !== "ACTIVE") {
      throw new UnauthorizedException();
    }

    const roles = user.roles.map((item) => ({ key: item.role.key, name: item.role.name }));
    const roleKeys = roles.map((role) => role.key);

    const personnelLifecycle = user.personnelRecord
      ? lifecycleMap[user.personnelRecord.id] ?? null
      : null;

    const effectivePersonnelStatus: PersonnelLifecycleStatus | null = user.personnelRecord
      ? personnelLifecycle?.lifecycleStatus ??
        (user.personnelRecord.status === "ACTIVE"
          ? "ACTIVE"
          : user.personnelRecord.status === "SUSPENDED"
            ? "SUSPENDED"
            : user.personnelRecord.status === "DISCHARGED"
              ? "REVOKED"
              : "INACTIVE")
      : null;

    // Restricted personnel (INACTIVE, SUSPENDED, ON_LEAVE, RESIGNED, RETIRED, REVOKED)
    // must NEVER retain active staff/position permissions or OIC authority.
    const hasRestrictedPersonnelStatus = Boolean(
      user.personnelRecord &&
        (user.personnelRecord.status !== "ACTIVE" || isPersonnelRestrictedStatus(effectivePersonnelStatus)),
    );

    const rolePermissions = hasRestrictedPersonnelStatus
      ? []
      : [
          ...new Set(
            user.roles
              .filter((item) => item.role.key !== "OFFICER_CANDIDATE")
              .flatMap((item) => (item.role.permissions ?? []).map((grant) => grant.permission.key)),
          ),
        ];

    const activePersonnel = !hasRestrictedPersonnelStatus && user.personnelRecord?.status === "ACTIVE"
      ? user.personnelRecord
      : null;
    const rawPositionCode = activePersonnel?.position?.code ?? null;
    const officialPos = getOfficialPosition(rawPositionCode);

    const position: InstitutionalPositionSummary | null = activePersonnel?.position
      ? {
          code: activePersonnel.position.code,
          officialTitle: officialPos?.officialTitle ?? activePersonnel.position.officialTitle ?? activePersonnel.position.title,
          officeTitle: officialPos?.officeTitle ?? activePersonnel.position.title,
          officeCode:
            officialPos?.officeCode ??
            ((activePersonnel.position.officeCode ?? activePersonnel.organizationUnit?.code ?? null) as InstitutionalOfficeCode | null),
          tier: officialPos?.tier ?? activePersonnel.position.classification ?? null,
        }
      : null;

    const unitCode = activePersonnel?.organizationUnit?.code;
    const officeCode: InstitutionalOfficeCode | null =
      position?.officeCode ??
      (unitCode === "OPAA" || unitCode === "OTAA" || unitCode === "ODPA" ? unitCode : null);

    const isGraduate = user.cadetRecord?.graduationRecord?.status === "ISSUED";
    const isCadet = Boolean(user.cadetRecord && user.cadetRecord.status !== "DROPPED" && !isGraduate);
    const latestApplication = user.applications[0] ?? null;
    const isApplicant =
      Boolean(latestApplication && !isCadet && !isGraduate) ||
      (roleKeys.includes("OFFICER_CANDIDATE") && !isCadet && !isGraduate);
    const applicantStage = latestApplication?.status ?? null;

    const permissionOverride = overridesMap[user.id] ?? null;
    const effectiveRoles = hasRestrictedPersonnelStatus
      ? roleKeys.filter((key) => key === "OFFICER_CANDIDATE")
      : roleKeys;

    const subject: AuthorizationSubject = {
      userId: user.id,
      status: user.status,
      roles: effectiveRoles,
      rolePermissions,
      positionCode: position?.code ?? null,
      officeCode,
      permissionOverride: hasRestrictedPersonnelStatus ? null : permissionOverride,
      oicDelegation: hasRestrictedPersonnelStatus ? null : oicDelegation,
      isCadet,
      isApplicant,
      isGraduate,
      applicantStage,
    };

    const now = new Date();
    const effectivePermissions = resolveEffectivePermissions(subject, now);
    const dashboards = resolveAuthorizedDashboards(subject, now);
    const defaultDashboard = resolveDefaultDashboard(subject, now);

    return {
      subject,
      effectivePermissions,
      deniedPermissions: permissionOverride?.deniedPermissions ?? [],
      dashboards,
      defaultDashboard,
      position,
      officeCode,
      personnelStatus: effectivePersonnelStatus,
      oicDelegation,
      isActingOic: isActingOic(subject, now),
      isCadet,
      isApplicant,
      isGraduate,
      applicantStage,
      unreadNotifications,
      roles,
      user: {
        id: user.id,
        displayName: user.displayName,
        email: user.email ?? "",
        robloxUserId: user.robloxUserId,
        robloxUsername: user.robloxUsername,
        status: user.status,
      },
    };
  }
}
