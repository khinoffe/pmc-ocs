CREATE TYPE "DisciplineCaseStatus" AS ENUM ('REPORTED', 'UNDER_REVIEW', 'HEARING', 'DECIDED', 'APPEALED', 'CLOSED');
CREATE TYPE "DisciplineSeverity" AS ENUM ('MINOR', 'MODERATE', 'MAJOR', 'CRITICAL');
CREATE TYPE "DisciplineSanctionType" AS ENUM ('NO_ACTION', 'WARNING', 'RESTRICTION', 'SUSPENSION', 'DISMISSAL');
CREATE TYPE "DisciplineAppealStatus" AS ENUM ('PENDING', 'ACCEPTED', 'DENIED');
CREATE TABLE "discipline_cases" (
  "id" TEXT NOT NULL,
  "caseNumber" TEXT NOT NULL,
  "cadetId" TEXT NOT NULL,
  "reportedById" TEXT NOT NULL,
  "assignedOfficerId" TEXT,
  "decidedById" TEXT,
  "title" TEXT NOT NULL,
  "category" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "incidentAt" TIMESTAMP(3) NOT NULL,
  "severity" "DisciplineSeverity" NOT NULL DEFAULT 'MINOR',
  "status" "DisciplineCaseStatus" NOT NULL DEFAULT 'REPORTED',
  "sanctionType" "DisciplineSanctionType",
  "sanctionDetails" TEXT,
  "sanctionStartsAt" TIMESTAMP(3),
  "sanctionEndsAt" TIMESTAMP(3),
  "decisionNotes" TEXT,
  "decidedAt" TIMESTAMP(3),
  "closedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "discipline_cases_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "discipline_appeals" (
  "id" TEXT NOT NULL,
  "caseId" TEXT NOT NULL,
  "submittedById" TEXT NOT NULL,
  "reviewerId" TEXT,
  "grounds" TEXT NOT NULL,
  "status" "DisciplineAppealStatus" NOT NULL DEFAULT 'PENDING',
  "response" TEXT,
  "reviewedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "discipline_appeals_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "discipline_cases_caseNumber_key" ON "discipline_cases"("caseNumber");
CREATE INDEX "discipline_cases_cadetId_createdAt_idx" ON "discipline_cases"("cadetId", "createdAt");
CREATE INDEX "discipline_cases_status_severity_createdAt_idx" ON "discipline_cases"("status", "severity", "createdAt");
CREATE INDEX "discipline_cases_assignedOfficerId_status_idx" ON "discipline_cases"("assignedOfficerId", "status");
CREATE INDEX "discipline_appeals_caseId_createdAt_idx" ON "discipline_appeals"("caseId", "createdAt");
CREATE INDEX "discipline_appeals_status_createdAt_idx" ON "discipline_appeals"("status", "createdAt");
ALTER TABLE "discipline_cases" ADD CONSTRAINT "discipline_cases_cadetId_fkey" FOREIGN KEY ("cadetId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "discipline_cases" ADD CONSTRAINT "discipline_cases_reportedById_fkey" FOREIGN KEY ("reportedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "discipline_cases" ADD CONSTRAINT "discipline_cases_assignedOfficerId_fkey" FOREIGN KEY ("assignedOfficerId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "discipline_cases" ADD CONSTRAINT "discipline_cases_decidedById_fkey" FOREIGN KEY ("decidedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "discipline_appeals" ADD CONSTRAINT "discipline_appeals_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "discipline_cases"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "discipline_appeals" ADD CONSTRAINT "discipline_appeals_submittedById_fkey" FOREIGN KEY ("submittedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "discipline_appeals" ADD CONSTRAINT "discipline_appeals_reviewerId_fkey" FOREIGN KEY ("reviewerId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
