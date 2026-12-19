CREATE TABLE "training_programs" (
  "id" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "training_programs_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "training_phases" (
  "id" TEXT NOT NULL,
  "programId" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "sequence" INTEGER NOT NULL,
  "description" TEXT,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "training_phases_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "academic_subjects" (
  "id" TEXT NOT NULL,
  "phaseId" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT,
  "units" INTEGER NOT NULL,
  "instructorId" TEXT,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "academic_subjects_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "training_programs_code_key" ON "training_programs"("code");
CREATE UNIQUE INDEX "training_phases_programId_code_key" ON "training_phases"("programId", "code");
CREATE UNIQUE INDEX "training_phases_programId_sequence_key" ON "training_phases"("programId", "sequence");
CREATE UNIQUE INDEX "academic_subjects_code_key" ON "academic_subjects"("code");
CREATE INDEX "academic_subjects_phaseId_isActive_idx" ON "academic_subjects"("phaseId", "isActive");
ALTER TABLE "training_phases" ADD CONSTRAINT "training_phases_programId_fkey" FOREIGN KEY ("programId") REFERENCES "training_programs"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "academic_subjects" ADD CONSTRAINT "academic_subjects_phaseId_fkey" FOREIGN KEY ("phaseId") REFERENCES "training_phases"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "academic_subjects" ADD CONSTRAINT "academic_subjects_instructorId_fkey" FOREIGN KEY ("instructorId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
