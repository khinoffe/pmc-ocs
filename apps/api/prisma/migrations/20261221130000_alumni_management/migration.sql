CREATE TYPE "AlumniStatus" AS ENUM ('ACTIVE', 'INACTIVE');

CREATE TABLE "alumni_records" (
  "id" TEXT NOT NULL,
  "cadetId" TEXT NOT NULL,
  "alumniNumber" TEXT NOT NULL,
  "status" "AlumniStatus" NOT NULL DEFAULT 'ACTIVE',
  "currentRank" TEXT,
  "currentUnit" TEXT,
  "currentPosition" TEXT,
  "bio" TEXT,
  "createdById" TEXT NOT NULL,
  "updatedById" TEXT,
  "activatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "alumni_records_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "alumni_records_cadetId_key" ON "alumni_records"("cadetId");
CREATE UNIQUE INDEX "alumni_records_alumniNumber_key" ON "alumni_records"("alumniNumber");
CREATE INDEX "alumni_records_status_activatedAt_idx" ON "alumni_records"("status", "activatedAt");
CREATE INDEX "alumni_records_currentUnit_status_idx" ON "alumni_records"("currentUnit", "status");
CREATE INDEX "alumni_records_currentRank_status_idx" ON "alumni_records"("currentRank", "status");

ALTER TABLE "alumni_records" ADD CONSTRAINT "alumni_records_cadetId_fkey" FOREIGN KEY ("cadetId") REFERENCES "cadet_records"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "alumni_records" ADD CONSTRAINT "alumni_records_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "alumni_records" ADD CONSTRAINT "alumni_records_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
