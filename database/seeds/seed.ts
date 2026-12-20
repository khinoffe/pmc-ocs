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
  ["transcripts.issue", "Review and issue immutable official academic transcript records"],
  ["transcripts.revoke", "Revoke issued academic transcript records with a reason"],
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
  ["reports.read", "View authorized reports and analytics"],
  ["settings.manage", "Manage platform settings"],
  ["audit.read", "Review security and administrative audit events"],
];

const roleDefinitions: Record<string, { name: string; description: string; permissions: string[] }> = {
  SUPER_ADMIN: { name: "Super Administrator", description: "Full platform authority.", permissions: permissionDefinitions.map(([key]) => key) },
  SYSTEM_ADMIN: { name: "System Administrator", description: "Technical account, access, and platform administration.", permissions: ["accounts.read","accounts.manage","personnel.read","personnel.manage","organization.manage","roles.read","roles.manage","announcements.manage","recruitment.manage","settings.manage","audit.read","reports.read"] },
  OCS_SUPERINTENDENT: { name: "OCS Superintendent", description: "Overall OCS oversight and authorized reporting.", permissions: ["applications.read","applications.review","personnel.read","personnel.manage","organization.manage","announcements.manage","recruitment.manage","selection.manage","registration.manage","cadets.read","cadets.manage","training.manage","assessments.manage","grades.read","grades.manage","attendance.read","attendance.manage","discipline.read","discipline.manage","logistics.read","logistics.manage","reports.read"] },
  RECRUITMENT_OFFICER: { name: "Recruitment Officer", description: "Recruitment intake and initial application review.", permissions: ["applications.read","applications.review","screening.manage","announcements.manage","recruitment.manage","reports.read"] },
  ADMISSION_OFFICER: { name: "Admission Officer", description: "Admission screening and candidate processing.", permissions: ["applications.read","applications.review","screening.manage","exams.manage","selection.manage","registration.manage"] },
  EVALUATOR: { name: "Evaluator", description: "Assigned interview and selection evaluations.", permissions: ["applications.read","screening.manage","selection.manage"] },
  REGISTRAR: { name: "Registrar", description: "Candidate registration and registration documents.", permissions: ["registration.manage","cadets.read","cor.manage","personnel.read","grades.read","attendance.read","transcripts.issue","transcripts.revoke"] },
  TRAINING_OFFICER: { name: "Training Officer", description: "Training structure and instructional assignments.", permissions: ["training.manage","assessments.manage","grades.read","grades.manage","attendance.read","attendance.manage","reports.read"] },
  INSTRUCTOR: { name: "Instructor", description: "Assigned instruction, assessment, grading, and attendance.", permissions: ["training.manage","assessments.manage","grades.read","grades.manage","attendance.read","attendance.manage"] },
  ACADEMIC_OFFICER: { name: "Academic Officer", description: "Academic evaluation and progress oversight.", permissions: ["training.manage","assessments.manage","grades.read","grades.manage","attendance.read","reports.read"] },
  DISCIPLINARY_OFFICER: { name: "Disciplinary Officer", description: "Restricted disciplinary case handling.", permissions: ["discipline.read","discipline.manage"] },
  LOGISTICS_OFFICER: { name: "Logistics Officer", description: "Manage OCS equipment, supplies, and inventory transactions.", permissions: ["logistics.read","logistics.manage","reports.read"] },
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


  const programCodes = ["BMS", "BML", "BNS", "MMS", "MML", "MNS", "DMS", "DML", "DNS"];
  for (const code of programCodes) {
    const program = await prisma.trainingProgram.upsert({
      where: { code },
      update: { name: code + " Program", isActive: true },
      create: { code, name: code + " Program", description: "PMC OCS academic program.", isActive: true },
    });
    for (let sequence = 1; sequence <= 6; sequence++) {
      const phaseCode = code + "-PH" + String(sequence).padStart(2, "0");
      await prisma.trainingPhase.upsert({
        where: { programId_sequence: { programId: program.id, sequence } },
        update: { code: phaseCode, name: "Phase " + sequence, isActive: true },
        create: { programId: program.id, code: phaseCode, name: "Phase " + sequence, sequence, isActive: true },
      });
    }
  }

  console.log("PMC OCS roles, permissions, departments, and academic program phases seeded.");
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());
