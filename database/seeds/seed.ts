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
  ["discipline.read", "View assigned disciplinary cases"],
  ["discipline.manage", "Legacy discipline administration permission; case access remains scoped"],
  ["discipline.report", "Submit an incident report or referral"],
  ["discipline.assign", "Assign and reassign ODPA case handlers"],
  ["discipline.investigate", "Investigate assigned disciplinary cases"],
  ["discipline.decide", "Issue decisions on minor and moderate ODPA cases"],
  ["discipline.command.review", "Review escalated cases within School Command authority"],
  ["discipline.command.decide", "Issue decisions on major and critical cases"],
  ["discipline.appeal", "Submit an appeal against a disciplinary decision"],
  ["discipline.appeal.review", "Independently review disciplinary appeals"],
  ["discipline.close", "Close resolved disciplinary cases"],
  ["discipline.oversight", "View non-closed cases for delegated oversight"],
  ["reports.read", "View authorized reports and analytics"],
  ["settings.manage", "Manage platform settings"],
  ["audit.read", "Review security and administrative audit events"],
];

const roleDefinitions: Record<string, { name: string; description: string; permissions: string[] }> = {
  SUPER_ADMIN: { name: "Super Administrator", description: "Full platform authority.", permissions: permissionDefinitions.map(([key]) => key) },
  SYSTEM_ADMIN: { name: "System Administrator", description: "Technical account, access, and platform administration.", permissions: ["accounts.read","accounts.manage","personnel.read","personnel.manage","organization.manage","roles.read","roles.manage","announcements.manage","recruitment.manage","settings.manage","audit.read","reports.read"] },
  OCS_SUPERINTENDENT: { name: "OCS Superintendent", description: "Overall OCS oversight and School Command-level discipline authority.", permissions: ["applications.read","applications.review","personnel.read","personnel.manage","organization.manage","announcements.manage","recruitment.manage","selection.manage","registration.manage","cadets.read","cadets.manage","training.manage","assessments.manage","grades.read","grades.manage","attendance.read","attendance.manage","discipline.read","discipline.report","discipline.command.review","discipline.command.decide","discipline.appeal.review","discipline.close","logistics.read","logistics.manage","reports.read"] },
  RECRUITMENT_OFFICER: { name: "Recruitment Officer", description: "Recruitment intake and initial application review.", permissions: ["applications.read","applications.review","screening.manage","announcements.manage","recruitment.manage","reports.read"] },
  ADMISSION_OFFICER: { name: "Admission Officer", description: "Admission screening and candidate processing.", permissions: ["applications.read","applications.review","screening.manage","exams.manage","selection.manage","registration.manage"] },
  EVALUATOR: { name: "Evaluator", description: "Assigned interview and selection evaluations.", permissions: ["applications.read","screening.manage","selection.manage"] },
  REGISTRAR: { name: "Registrar", description: "Candidate registration and registration documents.", permissions: ["registration.manage","cadets.read","cor.manage","personnel.read"] },
  TRAINING_OFFICER: { name: "Training Officer", description: "Training structure and instructional assignments.", permissions: ["training.manage","assessments.manage","grades.read","grades.manage","attendance.read","attendance.manage","reports.read"] },
  INSTRUCTOR: { name: "Instructor", description: "Assigned instruction, assessment, grading, and attendance.", permissions: ["training.manage","assessments.manage","grades.read","grades.manage","attendance.read","attendance.manage"] },
  ACADEMIC_OFFICER: { name: "Academic Officer", description: "Academic evaluation and progress oversight.", permissions: ["training.manage","assessments.manage","grades.read","grades.manage","attendance.read","reports.read"] },
  DISCIPLINARY_OFFICER: { name: "Disciplinary Officer", description: "ODPA intake, assignment, investigation, and minor/moderate case administration. Access is case-scoped.", permissions: ["discipline.read","discipline.report","discipline.assign","discipline.investigate","discipline.decide","discipline.appeal","discipline.close"] },
  LOGISTICS_OFFICER: { name: "Logistics Officer", description: "Manage OCS equipment, supplies, and inventory transactions.", permissions: ["logistics.read","logistics.manage","reports.read"] },
  OFFICER_CANDIDATE: { name: "Officer Candidate", description: "Candidate self-service access; record ownership is enforced separately.", permissions: ["applications.submit","discipline.read","discipline.appeal"] },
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

    for (const permissionKey of definition.permissions) {
      const permission = await prisma.permission.findUniqueOrThrow({ where: { key: permissionKey } });
      await prisma.rolePermission.upsert({
        where: { roleId_permissionId: { roleId: role.id, permissionId: permission.id } },
        update: {},
        create: { roleId: role.id, permissionId: permission.id },
      });
    }
  }

  // The registrar belongs to OPAA; grades and attendance are OTAA records.
  await prisma.rolePermission.deleteMany({ where: { role: { key: "REGISTRAR" }, permission: { key: { in: ["grades.read", "attendance.read"] } } } });

  const offices = [
    ["OTAA", "Office of Training and Academic Affairs", "Academic programs, instruction, assessment, attendance, and academic records."],
    ["OPAA", "Office of Personnel and Administrative Affairs", "Admissions, personnel administration, logistics, and records."],
    ["ODPA", "Office of Discipline and Personnel Accountability", "Conduct standards, disciplinary records, and accountability."],
  ] as const;
  for (const [code, name, description] of offices) {
    await prisma.organizationUnit.upsert({ where: { code }, update: { name, description, isActive: true }, create: { code, name, description } });
  }
  // The earlier four departments are kept for history but no longer offered.
  await prisma.organizationUnit.updateMany({ where: { code: { in: ["ACADEMICS", "LOGISTICS", "ADMISSIONS", "DISCIPLINE"] } }, data: { isActive: false } });

  const ranks = [
    ["PVT", "Private"], ["PFC", "Private First Class"], ["CPL", "Corporal"], ["SGT", "Sergeant"],
    ["SSGT", "Staff Sergeant"], ["TSGT", "Technical Sergeant"], ["MSGT", "Master Sergeant"], ["SMS", "Senior Master Sergeant"],
    ["CMS", "Chief Master Sergeant"], ["FCMS", "First Chief Master Sergeant"], ["2LT", "Second Lieutenant"], ["1LT", "First Lieutenant"],
    ["CPT", "Captain"], ["MAJ", "Major"], ["LTCOL", "Lieutenant Colonel"], ["COL", "Colonel"],
    ["BGEN", "Brigadier General"], ["MGEN", "Major General"], ["LTGEN", "Lieutenant General"], ["GEN", "General"],
  ] as const;
  for (const [index, [code, name]] of ranks.entries()) {
    await prisma.rank.upsert({ where: { code }, update: { name, isActive: true }, create: { code, name, level: index + 1 } });
  }

  // [code, position, official title, classification, office]
  const positions = [
    ["SCHOOL_COMMANDANT", "Office of the School Commandant", "School Commandant", "HIGH_COMMAND", null],
    ["DEPUTY_SCHOOL_COMMANDANT", "Office of the Deputy School Commandant", "Deputy School Commandant", "HIGH_COMMAND", null],
    ["SCHOOL_CHIEF_OF_STAFF", "Office of the School Chief of Staff", "School Chief of Staff", "HIGH_COMMAND", null],
    ["COMMANDANT_OF_CADETS", "Office of the Commandant of Cadets", "Commandant of Cadets", "HIGH_COMMAND", null],
    ["DEAN_TRAINING_ACADEMIC", "Office of the Dean of Training and Academic Affairs", "Dean of Training and Academic Affairs", "HIGH_RANK", "OTAA"],
    ["ASSOCIATE_DEAN_TRAINING_ACADEMIC", "Office of the Associate Dean of Training and Academic Affairs", "Associate Dean of Training and Academic Affairs", "HIGH_RANK", "OTAA"],
    ["CHIEF_OF_STAFF_TRAINING_ACADEMIC", "Office of the Chief of Staff for Training and Academic Affairs", "Chief of Staff for Training and Academic Affairs", "HIGH_RANK", "OTAA"],
    ["HEAD_INSTRUCTOR", "Head Instructor", "Head Instructor", "LOW_RANK", "OTAA"],
    ["SENIOR_INSTRUCTOR", "Senior Instructor", "Senior Instructor", "LOW_RANK", "OTAA"],
    ["JUNIOR_INSTRUCTOR", "Junior Instructor", "Junior Instructor", "LOW_RANK", "OTAA"],
    ["DIRECTOR_PERSONNEL_ADMIN", "Office of the Director for Personnel and Administrative Affairs", "Director for Personnel and Administrative Affairs", "HIGH_RANK", "OPAA"],
    ["DEPUTY_DIRECTOR_PERSONNEL_ADMIN", "Office of the Deputy Director for Personnel and Administrative Affairs", "Deputy Director for Personnel and Administrative Affairs", "HIGH_RANK", "OPAA"],
    ["CHIEF_OF_STAFF_PERSONNEL_ADMIN", "Office of the Chief of Staff for Personnel and Administrative Affairs", "Chief of Staff for Personnel and Administrative Affairs", "HIGH_RANK", "OPAA"],
    ["HEAD_ADMIN_OFFICER", "Head Administrative Officer", "Head Administrative Officer", "LOW_RANK", "OPAA"],
    ["SENIOR_ADMIN_OFFICER", "Senior Administrative Officer", "Senior Administrative Officer", "LOW_RANK", "OPAA"],
    ["JUNIOR_ADMIN_OFFICER", "Junior Administrative Officer", "Junior Administrative Officer", "LOW_RANK", "OPAA"],
    ["GUIDANCE_COUNSELOR", "Office of the Guidance Counselor", "Guidance Counselor", "HIGH_RANK", "ODPA"],
    ["DEPUTY_GUIDANCE_COUNSELOR", "Office of the Deputy Guidance Counselor", "Deputy Guidance Counselor", "HIGH_RANK", "ODPA"],
    ["CHIEF_OF_STAFF_DISCIPLINE", "Office of the Chief of Staff for Discipline and Personnel Accountability", "Chief of Staff for Discipline and Personnel Accountability", "HIGH_RANK", "ODPA"],
    ["HEAD_DISCIPLINARIAN", "Head Disciplinarian Officer", "Head Disciplinarian Officer", "LOW_RANK", "ODPA"],
    ["SENIOR_DISCIPLINARIAN", "Senior Disciplinarian Officer", "Senior Disciplinarian Officer", "LOW_RANK", "ODPA"],
    ["JUNIOR_DISCIPLINARIAN", "Junior Disciplinarian Officer", "Junior Disciplinarian Officer", "LOW_RANK", "ODPA"],
  ] as const;
  for (const [code, title, officialTitle, classification, officeCode] of positions) {
    const values = { title, officialTitle, classification, officeCode, isActive: true };
    await prisma.position.upsert({ where: { code }, update: values, create: { code, ...values } });
  }
  // Earlier faculty positions are kept for existing records but no longer offered.
  await prisma.position.updateMany({ where: { code: { in: ["FACULTY_DIRECTOR", "DEPUTY_FACULTY_DIRECTOR", "FACULTY_CHIEF_OF_STAFF", "HEAD_FACULTY", "SENIOR_FACULTY", "JUNIOR_FACULTY"] } }, data: { isActive: false } });

  const degreePrograms = [
    { code: "BMS", name: "BMS — Bachelor's Degree Program", level: "BACHELORS" },
    { code: "BML", name: "BML — Bachelor's Degree Program", level: "BACHELORS" },
    { code: "BNS", name: "BNS — Bachelor's Degree Program", level: "BACHELORS" },
    { code: "MMS", name: "MMS — Master's Degree Program", level: "MASTERS" },
    { code: "MML", name: "MML — Master's Degree Program", level: "MASTERS" },
    { code: "MNS", name: "MNS — Master's Degree Program", level: "MASTERS" },
    { code: "DMS", name: "DMS — Doctorate Degree Program", level: "DOCTORATE" },
    { code: "DML", name: "DML — Doctorate Degree Program", level: "DOCTORATE" },
    { code: "DNS", name: "DNS — Doctorate Degree Program", level: "DOCTORATE" },
  ] as const;

  for (const definition of degreePrograms) {
    const program = await prisma.trainingProgram.upsert({
      where: { code: definition.code },
      update: { name: definition.name, isActive: true },
      create: { code: definition.code, name: definition.name, description: `Eight-phase ${definition.level.toLowerCase()} degree track.` },
    });

    for (let sequence = 1; sequence <= 8; sequence += 1) {
      const phaseCode = `${definition.code}-P${sequence}`;
      await prisma.trainingPhase.upsert({
        where: { programId_code: { programId: program.id, code: phaseCode } },
        update: { name: `Phase ${sequence}`, sequence, isActive: true },
        create: { programId: program.id, code: phaseCode, name: `Phase ${sequence}`, sequence },
      });
    }
  }

  console.log("PMC OCS roles, permissions, offices, and nine eight-phase degree programs seeded.");
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());
