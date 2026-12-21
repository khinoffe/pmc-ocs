CREATE TYPE "CompletionClearanceArea" AS ENUM ('ACADEMIC', 'ATTENDANCE', 'DISCIPLINE', 'LOGISTICS', 'ADMINISTRATIVE');
CREATE TYPE "CompletionClearanceStatus" AS ENUM ('CLEARED', 'NOT_CLEARED');
CREATE TYPE "GraduationRecordStatus" AS ENUM ('ISSUED', 'REVOKED');

CREATE TABLE "completion_clearances" (
  "id" TEXT NOT NULL,
  "cadetId" TEXT NOT NULL,
  "area" "CompletionClearanceArea" NOT NULL,
  "status" "CompletionClearanceStatus" NOT NULL,
  "notes" TEXT NOT NULL,
  "reviewedById" TEXT NOT NULL,
  "reviewedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "completion_clearances_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "completion_clearances_cadetId_area_key" ON "completion_clearances"("cadetId", "area");
CREATE INDEX "completion_clearances_status_reviewedAt_idx" ON "completion_clearances"("status", "reviewedAt");
ALTER TABLE "completion_clearances" ADD CONSTRAINT "completion_clearances_cadetId_fkey" FOREIGN KEY ("cadetId") REFERENCES "cadet_records"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "completion_clearances" ADD CONSTRAINT "completion_clearances_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "graduation_records" (
  "id" TEXT NOT NULL,
  "cadetId" TEXT NOT NULL,
  "graduationNo" TEXT NOT NULL,
  "graduationDate" TIMESTAMP(3) NOT NULL,
  "courseCode" TEXT NOT NULL,
  "programCode" TEXT NOT NULL,
  "batchSnapshot" TEXT,
  "honors" TEXT,
  "status" "GraduationRecordStatus" NOT NULL DEFAULT 'ISSUED',
  "issuedById" TEXT NOT NULL,
  "issuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "revokedAt" TIMESTAMP(3),
  CONSTRAINT "graduation_records_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "graduation_records_cadetId_key" ON "graduation_records"("cadetId");
CREATE UNIQUE INDEX "graduation_records_graduationNo_key" ON "graduation_records"("graduationNo");
CREATE INDEX "graduation_records_status_graduationDate_idx" ON "graduation_records"("status", "graduationDate");
ALTER TABLE "graduation_records" ADD CONSTRAINT "graduation_records_cadetId_fkey" FOREIGN KEY ("cadetId") REFERENCES "cadet_records"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "graduation_records" ADD CONSTRAINT "graduation_records_issuedById_fkey" FOREIGN KEY ("issuedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "commissioning_records" (
  "id" TEXT NOT NULL,
  "cadetId" TEXT NOT NULL,
  "graduationId" TEXT NOT NULL,
  "commissioningNo" TEXT NOT NULL,
  "rankName" TEXT NOT NULL,
  "unitName" TEXT NOT NULL,
  "positionName" TEXT NOT NULL,
  "commissionedAt" TIMESTAMP(3) NOT NULL,
  "approvedById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "commissioning_records_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "commissioning_records_cadetId_key" ON "commissioning_records"("cadetId");
CREATE UNIQUE INDEX "commissioning_records_graduationId_key" ON "commissioning_records"("graduationId");
CREATE UNIQUE INDEX "commissioning_records_commissioningNo_key" ON "commissioning_records"("commissioningNo");
CREATE INDEX "commissioning_records_commissionedAt_idx" ON "commissioning_records"("commissionedAt");
ALTER TABLE "commissioning_records" ADD CONSTRAINT "commissioning_records_cadetId_fkey" FOREIGN KEY ("cadetId") REFERENCES "cadet_records"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "commissioning_records" ADD CONSTRAINT "commissioning_records_graduationId_fkey" FOREIGN KEY ("graduationId") REFERENCES "graduation_records"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "commissioning_records" ADD CONSTRAINT "commissioning_records_approvedById_fkey" FOREIGN KEY ("approvedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
