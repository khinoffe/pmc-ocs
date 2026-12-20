CREATE TYPE "CorStatus" AS ENUM ('ISSUED', 'REVOKED');

CREATE TABLE "cor_certificates" (
  "id" TEXT NOT NULL,
  "cadetId" TEXT NOT NULL,
  "certificateNo" TEXT NOT NULL,
  "verificationCode" TEXT NOT NULL,
  "courseCode" TEXT NOT NULL,
  "programCode" TEXT NOT NULL,
  "phaseCode" TEXT NOT NULL,
  "phaseName" TEXT NOT NULL,
  "batchName" TEXT,
  "subjectSnapshot" JSONB NOT NULL,
  "totalUnits" INTEGER NOT NULL DEFAULT 0,
  "issuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "status" "CorStatus" NOT NULL DEFAULT 'ISSUED',
  "revokedAt" TIMESTAMP(3),
  CONSTRAINT "cor_certificates_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "cor_certificates_certificateNo_key" ON "cor_certificates"("certificateNo");
CREATE UNIQUE INDEX "cor_certificates_verificationCode_key" ON "cor_certificates"("verificationCode");
CREATE INDEX "cor_certificates_cadetId_issuedAt_idx" ON "cor_certificates"("cadetId", "issuedAt");
CREATE INDEX "cor_certificates_status_issuedAt_idx" ON "cor_certificates"("status", "issuedAt");
ALTER TABLE "cor_certificates" ADD CONSTRAINT "cor_certificates_cadetId_fkey"
  FOREIGN KEY ("cadetId") REFERENCES "cadet_records"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
