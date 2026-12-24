CREATE TYPE "DisciplineHearingStatus" AS ENUM ('SCHEDULED', 'COMPLETED', 'ADJOURNED', 'CANCELLED');

CREATE TABLE "discipline_hearings" (
  "id" TEXT NOT NULL,
  "caseId" TEXT NOT NULL,
  "scheduledAt" TIMESTAMP(3) NOT NULL,
  "location" TEXT,
  "agenda" TEXT NOT NULL,
  "status" "DisciplineHearingStatus" NOT NULL DEFAULT 'SCHEDULED',
  "outcome" TEXT,
  "notes" TEXT,
  "createdById" TEXT NOT NULL,
  "completedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "discipline_hearings_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "discipline_hearings_caseId_scheduledAt_idx" ON "discipline_hearings"("caseId", "scheduledAt");
CREATE INDEX "discipline_hearings_status_scheduledAt_idx" ON "discipline_hearings"("status", "scheduledAt");

ALTER TABLE "discipline_hearings" ADD CONSTRAINT "discipline_hearings_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "discipline_cases"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "discipline_hearings" ADD CONSTRAINT "discipline_hearings_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
