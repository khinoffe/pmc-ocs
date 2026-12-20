CREATE TYPE "CorStatus" AS ENUM ('ISSUED', 'REVOKED');

CREATE TABLE "cor_records" (
  "id" TEXT NOT NULL,
  "cadetId" TEXT NOT NULL,
  "corNumber" TEXT NOT NULL,
  "verificationCode" TEXT NOT NULL,
  "programCode" TEXT NOT NULL,
  "programName" TEXT NOT NULL,
  "phaseCode" TEXT NOT NULL,
  "phaseName" TEXT NOT NULL,
  "totalUnits" INTEGER NOT NULL DEFAULT 0,
  "status" "CorStatus" NOT NULL DEFAULT 'ISSUED',
  "issuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "revokedAt" TIMESTAMP(3),
  CONSTRAINT "cor_records_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "cor_subjects" (
  "id" TEXT NOT NULL,
  "corId" TEXT NOT NULL,
  "subjectCode" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "units" INTEGER NOT NULL,
  CONSTRAINT "cor_subjects_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "cor_records_corNumber_key" ON "cor_records"("corNumber");
CREATE UNIQUE INDEX "cor_records_verificationCode_key" ON "cor_records"("verificationCode");
CREATE INDEX "cor_records_cadetId_issuedAt_idx" ON "cor_records"("cadetId", "issuedAt");
CREATE INDEX "cor_records_status_issuedAt_idx" ON "cor_records"("status", "issuedAt");
CREATE INDEX "cor_subjects_corId_idx" ON "cor_subjects"("corId");
ALTER TABLE "cor_records" ADD CONSTRAINT "cor_records_cadetId_fkey" FOREIGN KEY ("cadetId") REFERENCES "cadet_records"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "cor_subjects" ADD CONSTRAINT "cor_subjects_corId_fkey" FOREIGN KEY ("corId") REFERENCES "cor_records"("id") ON DELETE CASCADE ON UPDATE CASCADE;
