CREATE TYPE "DisciplineCaseStatus" AS ENUM ('REPORTED','UNDER_REVIEW','INVESTIGATION','FOR_DECISION','ESCALATED','DECIDED','APPEALED','RESOLVED','CLOSED','DISMISSED');
CREATE TYPE "DisciplineSeverity" AS ENUM ('MINOR','MODERATE','MAJOR','CRITICAL');
CREATE TYPE "DisciplineSubjectType" AS ENUM ('APPLICANT','CADET','STAFF');
CREATE TYPE "DisciplineAppealStatus" AS ENUM ('SUBMITTED','UNDER_REVIEW','UPHELD','MODIFIED','OVERTURNED','REJECTED');

CREATE TABLE "discipline_cases" (
  "id" TEXT NOT NULL,
  "caseNumber" TEXT NOT NULL,
  "subjectId" TEXT NOT NULL,
  "reporterId" TEXT NOT NULL,
  "assignedToId" TEXT,
  "subjectType" "DisciplineSubjectType" NOT NULL,
  "severity" "DisciplineSeverity" NOT NULL,
  "category" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "incidentAt" TIMESTAMP(3) NOT NULL,
  "status" "DisciplineCaseStatus" NOT NULL DEFAULT 'REPORTED',
  "confidential" BOOLEAN NOT NULL DEFAULT true,
  "decisionOutcome" TEXT,
  "decisionRationale" TEXT,
  "decidedById" TEXT,
  "decidedAt" TIMESTAMP(3),
  "resolvedAt" TIMESTAMP(3),
  "closedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "discipline_cases_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "discipline_cases_caseNumber_key" ON "discipline_cases"("caseNumber");
CREATE INDEX "discipline_cases_subjectId_createdAt_idx" ON "discipline_cases"("subjectId","createdAt");
CREATE INDEX "discipline_cases_reporterId_createdAt_idx" ON "discipline_cases"("reporterId","createdAt");
CREATE INDEX "discipline_cases_assignedToId_status_idx" ON "discipline_cases"("assignedToId","status");
CREATE INDEX "discipline_cases_status_severity_createdAt_idx" ON "discipline_cases"("status","severity","createdAt");
ALTER TABLE "discipline_cases" ADD CONSTRAINT "discipline_cases_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "discipline_cases" ADD CONSTRAINT "discipline_cases_reporterId_fkey" FOREIGN KEY ("reporterId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "discipline_cases" ADD CONSTRAINT "discipline_cases_assignedToId_fkey" FOREIGN KEY ("assignedToId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "discipline_case_events" (
  "id" TEXT NOT NULL, "caseId" TEXT NOT NULL, "actorId" TEXT NOT NULL, "action" TEXT NOT NULL, "notes" TEXT, "metadata" JSONB, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "discipline_case_events_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "discipline_case_events_caseId_createdAt_idx" ON "discipline_case_events"("caseId","createdAt");
CREATE INDEX "discipline_case_events_actorId_createdAt_idx" ON "discipline_case_events"("actorId","createdAt");
ALTER TABLE "discipline_case_events" ADD CONSTRAINT "discipline_case_events_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "discipline_cases"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "discipline_case_events" ADD CONSTRAINT "discipline_case_events_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "discipline_evidence" (
  "id" TEXT NOT NULL, "caseId" TEXT NOT NULL, "uploadedById" TEXT NOT NULL, "label" TEXT NOT NULL, "storageKey" TEXT NOT NULL, "mimeType" TEXT NOT NULL, "sizeBytes" INTEGER NOT NULL, "description" TEXT, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "discipline_evidence_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "discipline_evidence_caseId_createdAt_idx" ON "discipline_evidence"("caseId","createdAt");
ALTER TABLE "discipline_evidence" ADD CONSTRAINT "discipline_evidence_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "discipline_cases"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "discipline_evidence" ADD CONSTRAINT "discipline_evidence_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "discipline_evidence" ADD COLUMN "content" BYTEA;

CREATE TABLE "discipline_decisions" (
  "id" TEXT NOT NULL, "caseId" TEXT NOT NULL, "decidedById" TEXT NOT NULL, "outcome" TEXT NOT NULL, "rationale" TEXT NOT NULL, "decidedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "discipline_decisions_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "discipline_decisions_caseId_key" ON "discipline_decisions"("caseId");
ALTER TABLE "discipline_decisions" ADD CONSTRAINT "discipline_decisions_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "discipline_cases"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "discipline_decisions" ADD CONSTRAINT "discipline_decisions_decidedById_fkey" FOREIGN KEY ("decidedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "discipline_appeals" (
  "id" TEXT NOT NULL, "caseId" TEXT NOT NULL, "submittedById" TEXT NOT NULL, "reviewerId" TEXT, "reason" TEXT NOT NULL, "status" "DisciplineAppealStatus" NOT NULL DEFAULT 'SUBMITTED', "reviewNotes" TEXT, "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "reviewedAt" TIMESTAMP(3),
  CONSTRAINT "discipline_appeals_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "discipline_appeals_caseId_submittedAt_idx" ON "discipline_appeals"("caseId","submittedAt");
ALTER TABLE "discipline_appeals" ADD CONSTRAINT "discipline_appeals_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "discipline_cases"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "discipline_appeals" ADD CONSTRAINT "discipline_appeals_submittedById_fkey" FOREIGN KEY ("submittedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "discipline_appeals" ADD CONSTRAINT "discipline_appeals_reviewerId_fkey" FOREIGN KEY ("reviewerId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
