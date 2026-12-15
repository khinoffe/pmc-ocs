CREATE TYPE "RecruitmentCycleStatus" AS ENUM ('DRAFT', 'OPEN', 'CLOSED', 'ARCHIVED');
CREATE TYPE "ApplicationStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'FOR_CORRECTION', 'FOR_EXAMINATION', 'EXAMINATION_COMPLETED', 'PASSED', 'FAILED', 'FINAL_APPLICATION', 'FOR_INTERVIEW', 'FOR_SELECTION_BOARD', 'ACCEPTED', 'REJECTED', 'WAITLISTED');

CREATE TABLE "announcements" (
  "id" TEXT NOT NULL,
  "slug" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "excerpt" TEXT NOT NULL,
  "content" TEXT NOT NULL,
  "isPublished" BOOLEAN NOT NULL DEFAULT false,
  "publishedAt" TIMESTAMP(3),
  "startsAt" TIMESTAMP(3),
  "endsAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "announcements_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "recruitment_cycles" (
  "id" TEXT NOT NULL,
  "slug" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT,
  "status" "RecruitmentCycleStatus" NOT NULL DEFAULT 'DRAFT',
  "opensAt" TIMESTAMP(3),
  "closesAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "recruitment_cycles_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "applications" (
  "id" TEXT NOT NULL,
  "trackingCode" TEXT NOT NULL,
  "applicantId" TEXT NOT NULL,
  "recruitmentCycleId" TEXT,
  "declaredAge" INTEGER NOT NULL,
  "currentRank" TEXT NOT NULL,
  "currentUnit" TEXT NOT NULL,
  "currentPosition" TEXT NOT NULL,
  "course" TEXT NOT NULL,
  "program" TEXT NOT NULL,
  "status" "ApplicationStatus" NOT NULL DEFAULT 'SUBMITTED',
  "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "applications_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "application_reviews" (
  "id" TEXT NOT NULL,
  "applicationId" TEXT NOT NULL,
  "reviewerId" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "application_reviews_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "email_verification_tokens" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "tokenHash" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "usedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "email_verification_tokens_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "announcements_slug_key" ON "announcements"("slug");
CREATE INDEX "announcements_isPublished_publishedAt_idx" ON "announcements"("isPublished", "publishedAt");
CREATE UNIQUE INDEX "recruitment_cycles_slug_key" ON "recruitment_cycles"("slug");
CREATE INDEX "recruitment_cycles_status_opensAt_closesAt_idx" ON "recruitment_cycles"("status", "opensAt", "closesAt");
CREATE UNIQUE INDEX "applications_trackingCode_key" ON "applications"("trackingCode");
CREATE INDEX "applications_applicantId_status_idx" ON "applications"("applicantId", "status");
CREATE INDEX "applications_recruitmentCycleId_status_idx" ON "applications"("recruitmentCycleId", "status");
CREATE INDEX "applications_submittedAt_idx" ON "applications"("submittedAt");
CREATE INDEX "application_reviews_applicationId_createdAt_idx" ON "application_reviews"("applicationId", "createdAt");
CREATE INDEX "application_reviews_reviewerId_createdAt_idx" ON "application_reviews"("reviewerId", "createdAt");
CREATE UNIQUE INDEX "email_verification_tokens_tokenHash_key" ON "email_verification_tokens"("tokenHash");
CREATE INDEX "email_verification_tokens_userId_expiresAt_idx" ON "email_verification_tokens"("userId", "expiresAt");

ALTER TABLE "applications" ADD CONSTRAINT "applications_applicantId_fkey" FOREIGN KEY ("applicantId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "applications" ADD CONSTRAINT "applications_recruitmentCycleId_fkey" FOREIGN KEY ("recruitmentCycleId") REFERENCES "recruitment_cycles"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "application_reviews" ADD CONSTRAINT "application_reviews_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "applications"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "application_reviews" ADD CONSTRAINT "application_reviews_reviewerId_fkey" FOREIGN KEY ("reviewerId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "email_verification_tokens" ADD CONSTRAINT "email_verification_tokens_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
