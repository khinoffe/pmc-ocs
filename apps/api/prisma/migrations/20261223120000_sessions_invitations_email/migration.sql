-- Additive changes for session locking, invitation revocation and email history.
ALTER TABLE "attendance_sessions" ADD COLUMN "warningMinutes" INTEGER, ADD COLUMN "cancelledAt" TIMESTAMP(3);
ALTER TABLE "staff_invitations" ADD COLUMN "revokedAt" TIMESTAMP(3);
CREATE TABLE "email_logs" (
  "id" TEXT NOT NULL,
  "recipient" TEXT NOT NULL,
  "subject" TEXT NOT NULL,
  "status" TEXT NOT NULL,
  "error" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "email_logs_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "email_logs_status_createdAt_idx" ON "email_logs"("status", "createdAt");
-- Shared GEN subjects appear in several catalogs, so a code is unique within a phase only.
DROP INDEX "academic_subjects_code_key";
CREATE UNIQUE INDEX "academic_subjects_phaseId_code_key" ON "academic_subjects"("phaseId", "code");
