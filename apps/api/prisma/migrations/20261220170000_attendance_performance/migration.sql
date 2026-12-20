CREATE TYPE "AttendanceSessionType" AS ENUM ('ACADEMIC', 'FORMATION', 'PARADE', 'PHYSICAL_TRAINING', 'OTHER');
CREATE TYPE "AttendanceStatus" AS ENUM ('PRESENT', 'ABSENT', 'LATE', 'EXCUSED');

CREATE TABLE "attendance_sessions" (
  "id" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "sessionType" "AttendanceSessionType" NOT NULL DEFAULT 'ACADEMIC',
  "startsAt" TIMESTAMP(3) NOT NULL,
  "endsAt" TIMESTAMP(3),
  "location" TEXT,
  "notes" TEXT,
  "createdById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "attendance_sessions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "attendance_entries" (
  "id" TEXT NOT NULL,
  "sessionId" TEXT NOT NULL,
  "candidateId" TEXT NOT NULL,
  "recordedById" TEXT NOT NULL,
  "status" "AttendanceStatus" NOT NULL,
  "remarks" TEXT,
  "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "attendance_entries_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "cadet_performance_records" (
  "id" TEXT NOT NULL,
  "candidateId" TEXT NOT NULL,
  "recordedById" TEXT NOT NULL,
  "category" TEXT NOT NULL,
  "rating" INTEGER NOT NULL,
  "notes" TEXT NOT NULL,
  "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "cadet_performance_records_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "attendance_entries_sessionId_candidateId_key" ON "attendance_entries"("sessionId", "candidateId");
CREATE INDEX "attendance_sessions_sessionType_startsAt_idx" ON "attendance_sessions"("sessionType", "startsAt");
CREATE INDEX "attendance_sessions_createdById_createdAt_idx" ON "attendance_sessions"("createdById", "createdAt");
CREATE INDEX "attendance_entries_candidateId_recordedAt_idx" ON "attendance_entries"("candidateId", "recordedAt");
CREATE INDEX "attendance_entries_status_recordedAt_idx" ON "attendance_entries"("status", "recordedAt");
CREATE INDEX "cadet_performance_records_candidateId_recordedAt_idx" ON "cadet_performance_records"("candidateId", "recordedAt");
CREATE INDEX "cadet_performance_records_category_recordedAt_idx" ON "cadet_performance_records"("category", "recordedAt");

ALTER TABLE "attendance_sessions" ADD CONSTRAINT "attendance_sessions_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "attendance_entries" ADD CONSTRAINT "attendance_entries_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "attendance_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "attendance_entries" ADD CONSTRAINT "attendance_entries_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "attendance_entries" ADD CONSTRAINT "attendance_entries_recordedById_fkey" FOREIGN KEY ("recordedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "cadet_performance_records" ADD CONSTRAINT "cadet_performance_records_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "cadet_performance_records" ADD CONSTRAINT "cadet_performance_records_recordedById_fkey" FOREIGN KEY ("recordedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
