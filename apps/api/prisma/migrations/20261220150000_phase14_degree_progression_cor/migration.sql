-- Phase 14: persistent degree progression, admission requirements, enrollments and COR records.
CREATE TYPE "AcademicDegreeLevel" AS ENUM ('BACHELORS', 'MASTERS', 'DOCTORATE');
CREATE TYPE "DegreeApplicationStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'FOR_CORRECTION', 'APPROVED', 'REJECTED', 'WITHDRAWN');
CREATE TYPE "AcademicEnrollmentStatus" AS ENUM ('ACTIVE', 'COMPLETED', 'WITHDRAWN', 'SUSPENDED');
CREATE TYPE "CorStatus" AS ENUM ('ISSUED', 'REVOKED');

CREATE TABLE "degree_admission_requirements" (
  "id" TEXT NOT NULL, "targetProgramId" TEXT NOT NULL, "code" TEXT NOT NULL, "title" TEXT NOT NULL,
  "description" TEXT, "isRequired" BOOLEAN NOT NULL DEFAULT true, "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "degree_admission_requirements_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "degree_applications" (
  "id" TEXT NOT NULL, "applicationNumber" TEXT NOT NULL, "userId" TEXT NOT NULL, "targetProgramId" TEXT NOT NULL,
  "previousEnrollmentId" TEXT, "status" "DegreeApplicationStatus" NOT NULL DEFAULT 'DRAFT', "submittedAt" TIMESTAMP(3),
  "reviewedAt" TIMESTAMP(3), "reviewedById" TEXT, "reviewNotes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "degree_applications_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "degree_requirement_submissions" (
  "id" TEXT NOT NULL, "applicationId" TEXT NOT NULL, "requirementId" TEXT NOT NULL, "fileName" TEXT NOT NULL,
  "mimeType" TEXT NOT NULL, "sizeBytes" INTEGER NOT NULL, "storageKey" TEXT NOT NULL, "content" BYTEA,
  "status" TEXT NOT NULL DEFAULT 'PENDING', "reviewedById" TEXT, "reviewedAt" TIMESTAMP(3), "reviewNotes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "degree_requirement_submissions_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "academic_enrollments" (
  "id" TEXT NOT NULL, "enrollmentNumber" TEXT NOT NULL, "userId" TEXT NOT NULL, "programId" TEXT NOT NULL,
  "degreeLevel" "AcademicDegreeLevel" NOT NULL, "status" "AcademicEnrollmentStatus" NOT NULL DEFAULT 'ACTIVE',
  "degreeApplicationId" TEXT NOT NULL, "previousEnrollmentId" TEXT, "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "completedAt" TIMESTAMP(3), "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "academic_enrollments_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "cor_records" (
  "id" TEXT NOT NULL, "corNumber" TEXT NOT NULL, "verificationCode" TEXT NOT NULL, "userId" TEXT NOT NULL,
  "enrollmentId" TEXT NOT NULL, "status" "CorStatus" NOT NULL DEFAULT 'ISSUED', "pdfStorageKey" TEXT, "pdfContent" BYTEA,
  "issuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "issuedById" TEXT NOT NULL, "revokedAt" TIMESTAMP(3),
  "revocationReason" TEXT, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "cor_records_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "degree_admission_requirements_targetProgramId_code_key" ON "degree_admission_requirements"("targetProgramId","code");
CREATE INDEX "degree_admission_requirements_targetProgramId_isActive_idx" ON "degree_admission_requirements"("targetProgramId","isActive");
CREATE UNIQUE INDEX "degree_applications_applicationNumber_key" ON "degree_applications"("applicationNumber");
CREATE INDEX "degree_applications_userId_status_createdAt_idx" ON "degree_applications"("userId","status","createdAt");
CREATE INDEX "degree_applications_targetProgramId_status_idx" ON "degree_applications"("targetProgramId","status");
CREATE UNIQUE INDEX "degree_requirement_submissions_applicationId_requirementId_key" ON "degree_requirement_submissions"("applicationId","requirementId");
CREATE INDEX "degree_requirement_submissions_applicationId_status_idx" ON "degree_requirement_submissions"("applicationId","status");
CREATE UNIQUE INDEX "academic_enrollments_enrollmentNumber_key" ON "academic_enrollments"("enrollmentNumber");
CREATE UNIQUE INDEX "academic_enrollments_degreeApplicationId_key" ON "academic_enrollments"("degreeApplicationId");
CREATE INDEX "academic_enrollments_userId_status_idx" ON "academic_enrollments"("userId","status");
CREATE INDEX "academic_enrollments_programId_degreeLevel_status_idx" ON "academic_enrollments"("programId","degreeLevel","status");
CREATE UNIQUE INDEX "cor_records_corNumber_key" ON "cor_records"("corNumber");
CREATE UNIQUE INDEX "cor_records_verificationCode_key" ON "cor_records"("verificationCode");
CREATE UNIQUE INDEX "cor_records_enrollmentId_key" ON "cor_records"("enrollmentId");
CREATE INDEX "cor_records_userId_issuedAt_idx" ON "cor_records"("userId","issuedAt");
CREATE INDEX "cor_records_status_issuedAt_idx" ON "cor_records"("status","issuedAt");

ALTER TABLE "degree_admission_requirements" ADD CONSTRAINT "degree_admission_requirements_targetProgramId_fkey" FOREIGN KEY ("targetProgramId") REFERENCES "training_programs"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "degree_applications" ADD CONSTRAINT "degree_applications_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "degree_applications" ADD CONSTRAINT "degree_applications_targetProgramId_fkey" FOREIGN KEY ("targetProgramId") REFERENCES "training_programs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "degree_applications" ADD CONSTRAINT "degree_applications_previousEnrollmentId_fkey" FOREIGN KEY ("previousEnrollmentId") REFERENCES "academic_enrollments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "degree_requirement_submissions" ADD CONSTRAINT "degree_requirement_submissions_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "degree_applications"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "degree_requirement_submissions" ADD CONSTRAINT "degree_requirement_submissions_requirementId_fkey" FOREIGN KEY ("requirementId") REFERENCES "degree_admission_requirements"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "academic_enrollments" ADD CONSTRAINT "academic_enrollments_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "academic_enrollments" ADD CONSTRAINT "academic_enrollments_programId_fkey" FOREIGN KEY ("programId") REFERENCES "training_programs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "academic_enrollments" ADD CONSTRAINT "academic_enrollments_degreeApplicationId_fkey" FOREIGN KEY ("degreeApplicationId") REFERENCES "degree_applications"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "academic_enrollments" ADD CONSTRAINT "academic_enrollments_previousEnrollmentId_fkey" FOREIGN KEY ("previousEnrollmentId") REFERENCES "academic_enrollments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "cor_records" ADD CONSTRAINT "cor_records_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "cor_records" ADD CONSTRAINT "cor_records_enrollmentId_fkey" FOREIGN KEY ("enrollmentId") REFERENCES "academic_enrollments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
