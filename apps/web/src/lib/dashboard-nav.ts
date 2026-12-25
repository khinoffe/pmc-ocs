import { getApplicantStageCapabilities, type DashboardId } from "@pmc-ocs/shared";
import type { IconName } from "../components/icon";
import type { SignedInSession } from "./session";
import { canOpen } from "./offices";

export interface NavItem {
  href: string;
  label: string;
  shortLabel?: string;
  icon: IconName;
  permission?: string;
  badgeKey?: "notifications";
  stageKey?: "exam" | "results" | "mic" | "final";
}

export interface NavGroup {
  group: string;
  links: NavItem[];
}

const link = (
  href: string,
  label: string,
  icon: IconName,
  extra?: Partial<Omit<NavItem, "href" | "label" | "icon">>,
): NavItem => ({ href, label, icon, ...extra });

/**
 * Exact institutional navigation specifications for all 7 standardized dashboards.
 */
export const DASHBOARD_NAVIGATION: Record<DashboardId, NavGroup[]> = {
  command: [
    {
      group: "School Command",
      links: [
        link("/staff/command", "Command Dashboard", "home", { shortLabel: "Command" }),
        link("/staff/command#approvals", "Approval Center", "clipboard", { shortLabel: "Approvals" }),
        link("/staff/personnel", "Personnel Management", "people", { permission: "personnel.read", shortLabel: "Personnel" }),
        link("/staff/command#appointments", "Staff Appointments", "briefcase", { shortLabel: "Appoint" }),
        link("/staff/departments", "Office Oversight", "building", { permission: "personnel.read", shortLabel: "Offices" }),
        link("/staff/applications", "Admissions Oversight", "file", { permission: "applications.read", shortLabel: "Intake" }),
        link("/staff/academics", "Academic Oversight", "book", { permission: "training.manage", shortLabel: "Academics" }),
        link("/staff/discipline", "Disciplinary Oversight", "scale", { permission: "discipline.read", shortLabel: "Discipline" }),
      ],
    },
    {
      group: "Governance & Accountability",
      links: [
        link("/staff/command#directives", "Command Directives", "send"),
        link("/staff/command#reports", "Reports & Analytics", "chart", { permission: "reports.read" }),
        link("/staff/command#audit", "Audit & Accountability", "lock", { permission: "audit.read" }),
        link("/notifications", "Notifications", "bell", { badgeKey: "notifications" }),
        link("/settings", "Settings", "settings"),
      ],
    },
  ],

  opaa: [
    {
      group: "OPAA Operations",
      links: [
        link("/staff/opaa", "OPAA Dashboard", "home", { shortLabel: "OPAA" }),
        link("/staff/applications", "Applicant Management", "file", { permission: "applications.read", shortLabel: "Applicants" }),
        link("/staff/screening", "Application Processing", "target", { permission: "screening.manage", shortLabel: "Screening" }),
        link("/staff/degree-applications", "Application Verification", "fileCheck", { permission: "registration.manage", shortLabel: "Verify" }),
        link("/staff/recruitment", "Recruitment Monitoring", "calendar", { permission: "recruitment.manage", shortLabel: "Cycles" }),
      ],
    },
    {
      group: "Cadets & Personnel",
      links: [
        link("/staff/cadets", "Cadet Records", "cap", { permission: "cadets.read" }),
        link("/staff/cadets#registration", "Cadet Registration", "clipboard", { permission: "cadets.read" }),
        link("/staff/cadets#batches", "Batch Management", "layers", { permission: "cadets.read" }),
        link("/staff/personnel", "Personnel Records", "people", { permission: "personnel.read" }),
        link("/staff/personnel#status", "Personnel Status", "user", { permission: "personnel.read" }),
        link("/staff/cor", "COR Management", "shield", { permission: "cor.manage" }),
      ],
    },
    {
      group: "Records & Administration",
      links: [
        link("/staff/opaa#documents", "Document Management", "file"),
        link("/staff/alumni", "Records & Archives", "archive", { permission: "cadets.read" }),
        link("/staff/handoffs", "Office Handoffs", "out"),
        link("/staff/opaa#reports", "Reports & Analytics", "chart"),
        link("/notifications", "Notifications", "bell", { badgeKey: "notifications" }),
        link("/settings", "Settings", "settings"),
      ],
    },
  ],

  otaa: [
    {
      group: "OTAA Academics",
      links: [
        link("/staff/otaa", "OTAA Dashboard", "home", { shortLabel: "OTAA" }),
        link("/staff/otaa#overview", "Academic Overview", "chart", { shortLabel: "Overview" }),
        link("/staff/otaa#enrollments", "Enrollment Management", "clipboard", { shortLabel: "Enroll" }),
        link("/staff/academics", "Class Management", "book", { permission: "training.manage", shortLabel: "Classes" }),
        link("/staff/attendance", "Classroom Sessions", "calendar", { permission: "attendance.read", shortLabel: "Sessions" }),
        link("/staff/academics#programs", "Degree Programs", "cap", { permission: "training.manage", shortLabel: "Programs" }),
        link("/staff/academics#catalog", "Academic Catalogs", "layers", { permission: "training.manage", shortLabel: "Catalog" }),
        link("/staff/academics#subjects", "Subject Management", "file", { permission: "training.manage", shortLabel: "Subjects" }),
        link("/staff/otaa#specialization", "Batch Specialization Election", "sparkles", { shortLabel: "Tracks" }),
      ],
    },
    {
      group: "Faculty & Evaluation",
      links: [
        link("/staff/personnel", "Instructor Directory", "people", { permission: "personnel.read", shortLabel: "Faculty" }),
        link("/staff/academics#instructors", "Instructor Assignments", "briefcase", { permission: "training.manage", shortLabel: "Assign" }),
        link("/staff/otaa#faculty", "Faculty Applications", "fileCheck", { shortLabel: "Faculty" }),
        link("/staff/otaa#exams", "Examination Management", "target", { shortLabel: "Exams" }),
        link("/staff/grading", "Assessment Management", "clipboard", { permission: "grades.manage", shortLabel: "Grading" }),
        link("/staff/grading#grades", "Grading Management", "award", { permission: "grades.manage", shortLabel: "Grades" }),
        link("/staff/attendance#records", "Attendance Management", "check", { permission: "attendance.read", shortLabel: "Attend" }),
      ],
    },
    {
      group: "Academic Records",
      links: [
        link("/staff/otaa#inc", "INC Management", "alert"),
        link("/staff/otaa#drops", "Subject Drop Requests", "file"),
        link("/staff/degree-transcripts", "Academic Records", "archive", { permission: "grades.read" }),
        link("/staff/otaa#reports", "Academic Reports", "chart"),
        link("/staff/handoffs", "Office Handoffs", "out"),
        link("/notifications", "Notifications", "bell", { badgeKey: "notifications" }),
        link("/settings", "Settings", "settings"),
      ],
    },
  ],

  odpa: [
    {
      group: "ODPA Intake & Cases",
      links: [
        link("/staff/odpa", "ODPA Dashboard", "home", { shortLabel: "ODPA" }),
        link("/staff/discipline", "Incident Reports", "alert", { permission: "discipline.read", shortLabel: "Cases" }),
        link("/staff/discipline#complaints", "Complaint Management", "file", { permission: "discipline.read" }),
        link("/staff/discipline#cases", "Case Management", "scale", { permission: "discipline.read" }),
        link("/staff/discipline#investigations", "Investigation Management", "target", { permission: "discipline.read" }),
        link("/staff/discipline#assignments", "Investigation Assignments", "briefcase", { permission: "discipline.assign" }),
        link("/staff/discipline#evidence", "Evidence Management", "lock", { permission: "discipline.read" }),
      ],
    },
    {
      group: "Hearings & Accountability",
      links: [
        link("/staff/discipline#hearings", "Hearing Management", "gavel", { permission: "discipline.read" }),
        link("/staff/discipline#sanctions", "Sanctions Management", "shield", { permission: "discipline.read" }),
        link("/staff/odpa#warnings", "Warning Records", "alert"),
        link("/staff/odpa#suspensions", "Suspension Management", "lock"),
        link("/staff/discipline#appeals", "Appeals Management", "fileCheck", { permission: "discipline.read" }),
        link("/staff/odpa#accountability", "Personnel Accountability", "people"),
        link("/staff/odpa#history", "Disciplinary History", "archive"),
      ],
    },
    {
      group: "Reports & Coordination",
      links: [
        link("/staff/odpa#reports", "Reports & Analytics", "chart"),
        link("/staff/handoffs", "Office Handoffs", "out", { shortLabel: "Handoffs" }),
        link("/notifications", "Notifications", "bell", { badgeKey: "notifications", shortLabel: "Alerts" }),
        link("/settings", "Settings", "settings", { shortLabel: "Settings" }),
      ],
    },
  ],

  applicant: [
    {
      group: "Admission Journey",
      links: [
        link("/applicant", "Applicant Dashboard", "home", { shortLabel: "Home" }),
        link("/apply", "My Application", "file", { shortLabel: "Apply" }),
        link("/track", "Application Progress", "target", { shortLabel: "Progress" }),
        link("/applicant#requirements", "Application Requirements", "clipboard", { shortLabel: "Checklist" }),
        link("/candidate/exams", "Entrance Examination", "book", { stageKey: "exam", shortLabel: "Exam" }),
        link("/applicant#results", "Examination Results", "award", { stageKey: "results", shortLabel: "Results" }),
        link("/applicant#mic-check", "Microphone Check", "mic", { stageKey: "mic", shortLabel: "Mic Check" }),
        link("/candidate/degree-applications", "Final Application", "fileCheck", { stageKey: "final", shortLabel: "Final" }),
      ],
    },
    {
      group: "Account & Support",
      links: [
        link("/settings#profile", "My Profile", "user", { shortLabel: "Profile" }),
        link("/notifications", "Notifications", "bell", { badgeKey: "notifications", shortLabel: "Alerts" }),
        link("/help", "Help & Support", "help", { shortLabel: "Help" }),
        link("/settings", "Settings", "settings", { shortLabel: "Settings" }),
      ],
    },
  ],

  cadet: [
    {
      group: "Cadet Academics",
      links: [
        link("/cadet", "Cadet Dashboard", "home", { shortLabel: "Cadet" }),
        link("/settings#profile", "My Profile", "user", { shortLabel: "Profile" }),
        link("/cadet#personnel", "My Personnel Records", "briefcase"),
        link("/cadet#subjects", "My Subjects", "book"),
        link("/cadet#schedule", "Class Schedule", "calendar"),
        link("/candidate/attendance", "Classroom Sessions", "layers", { shortLabel: "Sessions" }),
        link("/candidate/exams", "Examinations", "target", { shortLabel: "Exams" }),
        link("/candidate/transcript", "My Grades", "award", { shortLabel: "Grades" }),
        link("/candidate/attendance#log", "Attendance", "check"),
      ],
    },
    {
      group: "Requests & Records",
      links: [
        link("/cadet#inc", "INC Requests", "alert"),
        link("/cadet#drops", "Subject Drop Requests", "file"),
        link("/candidate/cor", "My Certificate of Registration", "shield", { shortLabel: "COR" }),
        link("/candidate/transcript#records", "My Academic Records", "archive"),
        link("/cadet#documents", "Document Requests", "fileCheck"),
      ],
    },
    {
      group: "Community & Support",
      links: [
        link("/announcements", "Announcements", "megaphone", { shortLabel: "News" }),
        link("/notifications", "Notifications", "bell", { badgeKey: "notifications", shortLabel: "Alerts" }),
        link("/candidate/discipline", "Report an Incident", "scale"),
        link("/help", "Help & Support", "help"),
        link("/settings", "Settings", "settings"),
      ],
    },
  ],

  graduate: [
    {
      group: "Graduate Records",
      links: [
        link("/graduate", "Graduate Dashboard", "home", { shortLabel: "Graduate" }),
        link("/settings#profile", "My Profile", "user", { shortLabel: "Profile" }),
        link("/candidate/graduation", "My Graduation Certificate", "cap", { shortLabel: "Diploma" }),
        link("/candidate/transcript", "Academic History", "book", { shortLabel: "History" }),
        link("/candidate/degree-applications", "Degree Applications", "file", { shortLabel: "Degrees" }),
        link("/graduate#faculty-apply", "Faculty Applications", "briefcase"),
        link("/graduate#application-status", "Application Status", "clipboard"),
      ],
    },
    {
      group: "Alumni Network",
      links: [
        link("/candidate/alumni", "Alumni Directory", "people", { shortLabel: "Alumni" }),
        link("/graduate#activities", "Alumni Activities", "calendar"),
        link("/announcements", "Events & Announcements", "megaphone"),
        link("/graduate#achievements", "Alumni Achievements", "award"),
      ],
    },
    {
      group: "Account & Support",
      links: [
        link("/notifications", "Notifications", "bell", { badgeKey: "notifications" }),
        link("/candidate/discipline", "Report an Incident", "scale"),
        link("/help", "Help & Support", "help"),
        link("/settings", "Settings", "settings"),
      ],
    },
  ],
};

/**
 * Resolves the active dashboard context from the current route + user's authorized dashboards.
 */
export function resolveActiveDashboard(
  pathname: string,
  session: SignedInSession | null,
  explicit?: DashboardId,
): DashboardId {
  if (explicit) return explicit;
  const clean = pathname.replace(/\/$/, "");
  if (clean.startsWith("/staff/command")) return "command";
  if (clean.startsWith("/staff/opaa")) return "opaa";
  if (clean.startsWith("/staff/otaa")) return "otaa";
  if (clean.startsWith("/staff/odpa")) return "odpa";
  if (clean.startsWith("/applicant")) return "applicant";
  if (clean.startsWith("/cadet")) return "cadet";
  if (clean.startsWith("/graduate")) return "graduate";

  if (clean.startsWith("/staff/academics") || clean.startsWith("/staff/grading") || clean.startsWith("/staff/attendance") || clean.startsWith("/staff/degree-transcripts")) {
    return session?.dashboards.includes("otaa") ? "otaa" : (session?.defaultDashboard ?? "otaa");
  }
  if (clean.startsWith("/staff/discipline")) {
    return session?.dashboards.includes("odpa") ? "odpa" : (session?.defaultDashboard ?? "odpa");
  }
  if (clean.startsWith("/staff/")) {
    if (session?.defaultDashboard === "command" && session.dashboards.includes("command")) return "command";
    if (session?.dashboards.includes("opaa")) return "opaa";
  }
  if (clean.startsWith("/candidate/graduation") || clean.startsWith("/candidate/alumni")) {
    if (session?.isGraduate) return "graduate";
  }

  return session?.defaultDashboard ?? (session?.isStaff ? "opaa" : "applicant");
}

export function getFilteredDashboardNav(
  dashboard: DashboardId,
  session: SignedInSession | null,
): NavGroup[] {
  const groups = DASHBOARD_NAVIGATION[dashboard] ?? [];
  const permissions = session?.permissions ?? [];
  const dashboards = session?.dashboards ?? [];
  const stageCaps = dashboard === "applicant" ? getApplicantStageCapabilities(session?.applicantStage) : null;

  return groups
    .map((group) => ({
      ...group,
      links: group.links.filter((entry) => {
        if (entry.stageKey && stageCaps) {
          if (entry.stageKey === "exam" && !stageCaps.showEntranceExam) return false;
          if (entry.stageKey === "results" && !stageCaps.showExamResults) return false;
          if (entry.stageKey === "mic" && !stageCaps.showMicrophoneCheck) return false;
          if (entry.stageKey === "final" && !stageCaps.showFinalApplication) return false;
        }
        if (entry.permission && !permissions.includes(entry.permission)) return false;
        const basePath = entry.href.split("#")[0] ?? entry.href;
        if (basePath.startsWith("/staff/")) {
          return canOpen(basePath, permissions, dashboards);
        }
        return true;
      }),
    }))
    .filter((group) => group.links.length > 0);
}

export function buildBreadcrumbs(pathname: string, dashboard: DashboardId): { label: string; href?: string }[] {
  const clean = pathname.replace(/\/$/, "");
  const rootNames: Record<DashboardId, { label: string; href: string }> = {
    command: { label: "School Command", href: "/staff/command" },
    opaa: { label: "OPAA", href: "/staff/opaa" },
    otaa: { label: "OTAA", href: "/staff/otaa" },
    odpa: { label: "ODPA", href: "/staff/odpa" },
    applicant: { label: "Applicant", href: "/applicant" },
    cadet: { label: "Cadet", href: "/cadet" },
    graduate: { label: "Graduate & Alumni", href: "/graduate" },
  };
  const root = rootNames[dashboard];
  if (clean === root.href || clean === "/staff" || clean === "/candidate") {
    return [{ label: root.label }, { label: "Dashboard" }];
  }
  const segment = clean.split("/").pop() ?? "";
  const formatted = segment
    .replaceAll("-", " ")
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
  return [
    { label: root.label, href: root.href },
    { label: formatted || "Workspace" },
  ];
}
