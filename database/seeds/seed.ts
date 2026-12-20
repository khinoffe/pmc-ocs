import { PrismaClient } from "../../apps/api/src/generated/prisma";

const prisma = new PrismaClient();

const permissionDefinitions = [
  ["accounts.read", "View account profiles"],
  ["personnel.read", "View personnel directory and records"],
  ["personnel.manage", "Create and update personnel records"],
  ["organization.manage", "Manage organizational units, ranks, and positions"],
  ["accounts.manage", "Create, update, suspend, and disable accounts"],
  ["roles.read", "View roles and permission assignments"],
  ["roles.manage", "Manage role and permission assignments"],
  ["applications.read", "View recruitment applications"],
  ["applications.submit", "Submit and view own recruitment applications"],
  ["announcements.manage", "Create and publish public recruitment announcements"],
  ["recruitment.manage", "Open and close recruitment cycles"],
  ["applications.review", "Review and process applications"],
  ["screening.manage", "Configure screening criteria and record evaluations"],
  ["exams.manage", "Manage entrance examinations"],
  ["selection.manage", "Manage interviews and selection decisions"],
  ["registration.manage", "Register accepted candidates and issue candidate IDs"],
  ["cor.manage", "Issue and revoke certificates of registration"],
  ["training.manage", "Manage batches, phases, subjects, and sessions"],
  ["assessments.manage", "Create and manage quizzes and examinations"],
  ["grades.read", "View authorized grade records"],
  ["grades.manage", "Record and approve academic evaluations"],
  ["attendance.read", "View authorized attendance records"],
  ["attendance.manage", "Record and correct attendance"],
  ["cadets.read", "View cadet records and batches"],
  ["cadets.manage", "Manage cadet status and batch records"],
  ["logistics.read", "View inventory and logistics movements"],
  ["logistics.manage", "Manage inventory, receipts, issues, and returns"],
  ["discipline.read", "View authorized disciplinary case records"],
  ["discipline.own.read", "View own disciplinary records and appeal outcomes"],
  ["discipline.manage", "Manage assigned disciplinary cases"],
  ["notifications.read", "Read personal in-system notifications"],
  ["notifications.broadcast", "Send official notifications to academy audiences"],
  ["reports.read", "View high-level academy analytics"],
  ["reports.recruitment.read", "View recruitment and admissions reports"],
  ["reports.academics.read", "View academic performance reports"],
  ["reports.discipline.read", "View restricted disciplinary analytics"],
  ["reports.logistics.read", "View inventory and logistics reports"],
  ["reports.personnel.read", "View staff and department performance reports"],
  ["settings.manage", "Manage platform settings"],
  ["audit.read", "Review security and administrative audit events"],
];

const roleDefinitions: Record<string, { name: string; description: string; permissions: string[] }> = {
  SUPER_ADMIN: { name: "Super Administrator", description: "Full platform authority.", permissions: permissionDefinitions.map(([key]) => key) },
  SYSTEM_ADMIN: { name: "System Administrator", description: "Technical account, access, and platform administration.", permissions: ["accounts.read","accounts.manage","personnel.read","personnel.manage","organization.manage","roles.read","roles.manage","announcements.manage","recruitment.manage","settings.manage","audit.read","reports.read","reports.recruitment.read","reports.academics.read","reports.discipline.read","reports.logistics.read","reports.personnel.read"] },
  OCS_SUPERINTENDENT: { name: "OCS Superintendent", description: "Overall OCS oversight and authorized reporting.", permissions: ["applications.read","applications.review","personnel.read","personnel.manage","organization.manage","announcements.manage","recruitment.manage","selection.manage","registration.manage","cadets.read","cadets.manage","training.manage","assessments.manage","grades.read","grades.manage","attendance.read","attendance.manage","discipline.read","discipline.manage","logistics.read","logistics.manage","reports.read","reports.recruitment.read","reports.academics.read","reports.discipline.read","reports.logistics.read","reports.personnel.read"] },
  RECRUITMENT_OFFICER: { name: "Recruitment Officer", description: "Recruitment intake and initial application review.", permissions: ["applications.read","applications.review","screening.manage","announcements.manage","recruitment.manage","reports.read","reports.recruitment.read"] },
  ADMISSION_OFFICER: { name: "Admission Officer", description: "Admission screening and candidate processing.", permissions: ["applications.read","applications.review","screening.manage","exams.manage","selection.manage","registration.manage","reports.read","reports.recruitment.read"] },
  EVALUATOR: { name: "Evaluator", description: "Assigned interview and selection evaluations.", permissions: ["applications.read","screening.manage","selection.manage"] },
  REGISTRAR: { name: "Registrar", description: "Candidate registration and registration documents.", permissions: ["registration.manage","cadets.read","cor.manage","personnel.read","grades.read","attendance.read"] },
  TRAINING_OFFICER: { name: "Training Officer", description: "Training structure and instructional assignments.", permissions: ["training.manage","assessments.manage","grades.read","grades.manage","attendance.read","attendance.manage","reports.read","reports.academics.read"] },
  INSTRUCTOR: { name: "Instructor", description: "Assigned instruction, assessment, grading, and attendance.", permissions: ["training.manage","assessments.manage","grades.read","grades.manage","attendance.read","attendance.manage"] },
  ACADEMIC_OFFICER: { name: "Academic Officer", description: "Academic evaluation and progress oversight.", permissions: ["training.manage","assessments.manage","grades.read","grades.manage","attendance.read","reports.read","reports.academics.read"] },
  DISCIPLINARY_OFFICER: { name: "Disciplinary Officer", description: "Restricted disciplinary case handling.", permissions: ["discipline.read","discipline.manage","reports.read","reports.discipline.read"] },
  LOGISTICS_OFFICER: { name: "Logistics Officer", description: "Manage OCS equipment, supplies, and inventory transactions.", permissions: ["logistics.read","logistics.manage","reports.read","reports.logistics.read"] },
  OFFICER_CANDIDATE: { name: "Officer Candidate", description: "Candidate self-service access; record ownership is enforced separately.", permissions: ["applications.submit","discipline.own.read"] },
};

async function main() {
  for (const [key, description] of permissionDefinitions) {
    await prisma.permission.upsert({
      where: { key },
      update: { description },
      create: { key, description },
    });
  }

  for (const [key, definition] of Object.entries(roleDefinitions)) {
    const role = await prisma.role.upsert({
      where: { key },
      update: { name: definition.name, description: definition.description },
      create: { key, name: definition.name, description: definition.description, isSystem: true },
    });

    for (const permissionKey of [...definition.permissions, "notifications.read", ...(["SUPER_ADMIN", "SYSTEM_ADMIN", "OCS_SUPERINTENDENT"].includes(key) ? ["notifications.broadcast"] : [])]) {
      const permission = await prisma.permission.findUniqueOrThrow({ where: { key: permissionKey } });
      await prisma.rolePermission.upsert({
        where: { roleId_permissionId: { roleId: role.id, permissionId: permission.id } },
        update: {},
        create: { roleId: role.id, permissionId: permission.id },
      });
    }
  }

  const departments = [
    ["ACADEMICS", "Department of Academics", "Academic programs, instruction, assessment, and cadet performance."],
    ["LOGISTICS", "Department of Logistics", "Equipment, supplies, facilities, and operational support."],
    ["ADMISSIONS", "Department of Admissions", "Applicant intake, screening coordination, and candidate registration."],
    ["DISCIPLINE", "Department of Discipline", "Conduct standards, disciplinary records, and corrective processes."],
  ] as const;
  for (const [code, name, description] of departments) {
    await prisma.organizationUnit.upsert({ where: { code }, update: { name, description }, create: { code, name, description } });
  }

  console.log("PMC OCS roles, permissions, and departments seeded.");
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());
