CREATE TYPE "CadetStatus" AS ENUM ('ACTIVE', 'ON_LEAVE', 'SUSPENDED', 'GRADUATED', 'DISMISSED');
CREATE TABLE "cadet_batches" (
  "id" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "startsAt" TIMESTAMP(3),
  "endsAt" TIMESTAMP(3),
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "cadet_batches_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "cadet_records" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "applicationId" TEXT NOT NULL,
  "cadetNumber" TEXT NOT NULL,
  "batchId" TEXT,
  "status" "CadetStatus" NOT NULL DEFAULT 'ACTIVE',
  "admittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "cadet_records_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "cadet_batches_code_key" ON "cadet_batches"("code");
CREATE UNIQUE INDEX "cadet_records_userId_key" ON "cadet_records"("userId");
CREATE UNIQUE INDEX "cadet_records_applicationId_key" ON "cadet_records"("applicationId");
CREATE UNIQUE INDEX "cadet_records_cadetNumber_key" ON "cadet_records"("cadetNumber");
CREATE INDEX "cadet_records_batchId_status_idx" ON "cadet_records"("batchId","status");
ALTER TABLE "cadet_records" ADD CONSTRAINT "cadet_records_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "cadet_records" ADD CONSTRAINT "cadet_records_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "applications"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "cadet_records" ADD CONSTRAINT "cadet_records_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "cadet_batches"("id") ON DELETE SET NULL ON UPDATE CASCADE;
