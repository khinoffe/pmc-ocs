CREATE TABLE "academic_assessments" (
  "id" TEXT NOT NULL,
  "subjectId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT,
  "maxScore" INTEGER NOT NULL,
  "dueAt" TIMESTAMP(3),
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "academic_assessments_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "academic_grades" (
  "id" TEXT NOT NULL,
  "assessmentId" TEXT NOT NULL,
  "candidateId" TEXT NOT NULL,
  "score" INTEGER NOT NULL,
  "remarks" TEXT,
  "recordedById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "academic_grades_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "academic_grades_assessmentId_candidateId_key" ON "academic_grades"("assessmentId","candidateId");
CREATE INDEX "academic_assessments_subjectId_isActive_idx" ON "academic_assessments"("subjectId","isActive");
CREATE INDEX "academic_grades_candidateId_updatedAt_idx" ON "academic_grades"("candidateId","updatedAt");
ALTER TABLE "academic_assessments" ADD CONSTRAINT "academic_assessments_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "academic_subjects"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "academic_assessments" ADD CONSTRAINT "academic_assessments_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "academic_grades" ADD CONSTRAINT "academic_grades_assessmentId_fkey" FOREIGN KEY ("assessmentId") REFERENCES "academic_assessments"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "academic_grades" ADD CONSTRAINT "academic_grades_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "academic_grades" ADD CONSTRAINT "academic_grades_recordedById_fkey" FOREIGN KEY ("recordedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
