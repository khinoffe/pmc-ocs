CREATE TYPE "PersonnelStatus" AS ENUM ('ACTIVE', 'INACTIVE', 'SUSPENDED', 'GRADUATED', 'DISCHARGED');

CREATE TABLE "organization_units" (
  "id" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "parentId" TEXT,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "organization_units_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "ranks" (
  "id" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "level" INTEGER NOT NULL,
  "description" TEXT,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ranks_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "positions" (
  "id" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "positions_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "personnel_records" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "personnelNumber" TEXT NOT NULL,
  "rankId" TEXT NOT NULL,
  "positionId" TEXT,
  "organizationUnitId" TEXT,
  "status" "PersonnelStatus" NOT NULL DEFAULT 'ACTIVE',
  "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "personnel_records_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "organization_units_code_key" ON "organization_units"("code");
CREATE INDEX "organization_units_parentId_isActive_idx" ON "organization_units"("parentId", "isActive");
CREATE UNIQUE INDEX "ranks_code_key" ON "ranks"("code");
CREATE UNIQUE INDEX "ranks_level_key" ON "ranks"("level");
CREATE INDEX "ranks_isActive_level_idx" ON "ranks"("isActive", "level");
CREATE UNIQUE INDEX "positions_code_key" ON "positions"("code");
CREATE INDEX "positions_isActive_title_idx" ON "positions"("isActive", "title");
CREATE UNIQUE INDEX "personnel_records_userId_key" ON "personnel_records"("userId");
CREATE UNIQUE INDEX "personnel_records_personnelNumber_key" ON "personnel_records"("personnelNumber");
CREATE INDEX "personnel_records_status_rankId_idx" ON "personnel_records"("status", "rankId");
CREATE INDEX "personnel_records_organizationUnitId_status_idx" ON "personnel_records"("organizationUnitId", "status");
CREATE INDEX "personnel_records_positionId_status_idx" ON "personnel_records"("positionId", "status");
ALTER TABLE "organization_units" ADD CONSTRAINT "organization_units_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "organization_units"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "personnel_records" ADD CONSTRAINT "personnel_records_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "personnel_records" ADD CONSTRAINT "personnel_records_rankId_fkey" FOREIGN KEY ("rankId") REFERENCES "ranks"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "personnel_records" ADD CONSTRAINT "personnel_records_positionId_fkey" FOREIGN KEY ("positionId") REFERENCES "positions"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "personnel_records" ADD CONSTRAINT "personnel_records_organizationUnitId_fkey" FOREIGN KEY ("organizationUnitId") REFERENCES "organization_units"("id") ON DELETE SET NULL ON UPDATE CASCADE;
