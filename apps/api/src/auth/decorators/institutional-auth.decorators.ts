import { SetMetadata } from "@nestjs/common";
import type { DashboardId, InstitutionalOfficeCode, OfficialPositionCode } from "../security/institutional-rbac";

export const REQUIRED_DASHBOARD = "required_dashboard";
export const REQUIRED_POSITIONS = "required_positions";
export const REQUIRED_OFFICES = "required_offices";
export const REQUIRE_CURRICULUM_APPROVAL = "require_curriculum_approval";
export const REQUIRE_CONFIDENTIAL_DISCIPLINE = "require_confidential_discipline";
export const REQUIRE_VERIFIED_GRADUATE = "require_verified_graduate";

export const RequireDashboard = (dashboard: DashboardId) =>
  SetMetadata(REQUIRED_DASHBOARD, dashboard);

export const RequirePositions = (...positions: OfficialPositionCode[]) =>
  SetMetadata(REQUIRED_POSITIONS, positions);

export const RequireOffice = (...offices: InstitutionalOfficeCode[]) =>
  SetMetadata(REQUIRED_OFFICES, offices);

export const RequireCurriculumApproval = () =>
  SetMetadata(REQUIRE_CURRICULUM_APPROVAL, true);

export const RequireConfidentialDiscipline = () =>
  SetMetadata(REQUIRE_CONFIDENTIAL_DISCIPLINE, true);

export const RequireVerifiedGraduate = () =>
  SetMetadata(REQUIRE_VERIFIED_GRADUATE, true);
